import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, opendir, realpath, rename, unlink } from "node:fs/promises";
import { constants as osConstants } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { emptyProfile, InvalidProfile, type Profile, validate, validId } from "./profiles.ts";

import { type TeamFile, validateTeam } from "./team.ts";

const windows = process.platform === "win32";
const operations = new Set([
  "mkdir",
  "opendir",
  "scandir",
  "unlink",
  "lstat",
  "open",
  "fstat",
  "read",
  "write",
  "fsync",
  "close",
  "rename",
]);

// Native error messages and paths can contain profile identifiers.
export function storageDiagnostic(error: unknown) {
  const { syscall, code } = (error ?? {}) as NodeJS.ErrnoException;
  return syscall && operations.has(syscall) && code && Object.hasOwn(osConstants.errno, code)
    ? `${syscall} ${code}`
    : "unknown";
}

export interface Storage {
  create(id: string): Promise<Profile>;
  read(id: string): Promise<Profile>;
  update(id: string, change: (profile: Profile) => boolean): Promise<Profile>;
  team(id: string, change?: (previous?: TeamFile) => TeamFile): Promise<TeamFile | undefined>;
  drain(): Promise<void>;
}
export const maxBytes = 64 * 1024;
const temporary = /^\.profile-[0-9a-f-]{36}\.tmp$/;
const staticRoots = ["dist/client", "public"];
function checkDirectory(path: string, root: string) {
  const child = relative(root, path);
  if (!isAbsolute(child) && child !== ".." && !child.startsWith(`..${sep}`))
    throw new Error("Use an absolute profile directory outside static files");
}
export class JsonStorage implements Storage {
  private directory: string;
  private tails = new Map<string, Promise<void>>();
  private pending = 0;
  private ready?: Promise<void>;
  constructor(directory: string) {
    const path = resolve(directory);
    if (!isAbsolute(directory))
      throw new Error("Use an absolute profile directory outside static files");
    for (const root of staticRoots) checkDirectory(path, resolve(root));
    this.directory = path;
  }
  private async prepare() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    // Resolve links and Windows junctions before even sweeping abandoned temp files.
    const directory = await realpath(this.directory);
    for (const root of staticRoots) {
      const canonical = await realpath(resolve(root)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
      if (canonical) checkDirectory(directory, canonical);
    }
    for await (const entry of await opendir(this.directory)) {
      if (entry.isFile() && temporary.test(entry.name))
        await unlink(join(this.directory, entry.name));
    }
  }
  private async ordered<T>(id: string, task: (path: string) => Promise<T>, team = false) {
    if (!validId(id)) throw new InvalidProfile();
    if (this.pending >= 64) throw new Error("Profile queue full");
    this.pending++;
    const operation = (this.tails.get(id) ?? Promise.resolve()).then(async () => {
      this.ready ??= this.prepare().catch((error) => {
        this.ready = undefined;
        throw error;
      });
      await this.ready;
      return task(join(this.directory, `${team ? "team-" : ""}${id}.json`));
    });
    const tail = operation.then(
      () => {},
      () => {},
    );
    this.tails.set(id, tail);
    try {
      return await operation;
    } finally {
      this.pending--;
      if (this.tails.get(id) === tail) this.tails.delete(id);
    }
  }
  async drain() {
    while (this.tails.size) await Promise.all(this.tails.values());
  }
  private async load<T>(path: string, id: string, parse: (value: unknown, id: string) => T) {
    // Windows lacks O_NOFOLLOW and O_NONBLOCK. Check the entry before opening,
    // then verify the handle still refers to that regular file before reading.
    const entry = windows ? await lstat(path, { bigint: true }) : undefined;
    if (entry && !entry.isFile()) throw new InvalidProfile();
    const file = await open(
      path,
      windows ? "r" : constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const info = await file.stat({ bigint: true });
      if (entry && (entry.dev !== info.dev || entry.ino !== info.ino)) throw new InvalidProfile();
      if (!info.isFile() || !info.size || info.size > maxBytes) throw new InvalidProfile();
      const bytes = Buffer.alloc(Number(info.size) + 1);
      const { bytesRead } = await file.read(bytes);
      if (bytesRead !== Number(info.size)) throw new InvalidProfile();
      try {
        return parse(JSON.parse(bytes.toString("utf8", 0, bytesRead)), id);
      } catch {
        throw new InvalidProfile();
      }
    } finally {
      await file.close();
    }
  }
  private async commit(path: string, profile: Profile | TeamFile) {
    const json = JSON.stringify(profile);
    if (Buffer.byteLength(json) > maxBytes) throw new InvalidProfile();
    const temp = join(this.directory, `.profile-${randomUUID()}.tmp`);
    const file = await open(temp, "wx", 0o600);
    try {
      try {
        await file.writeFile(json);
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temp, path);
    } catch (error) {
      await unlink(temp).catch(() => {});
      throw error;
    }
    // Node cannot flush the parent directory on Windows.
    if (!windows) {
      const directory = await open(this.directory, "r");
      try {
        await directory.sync();
      } finally {
        await directory.close();
      }
    }
  }
  team(id: string, change?: (previous?: TeamFile) => TeamFile) {
    return this.ordered(
      id,
      async (path) => {
        let current: TeamFile | undefined;
        try {
          current = await this.load(path, id, validateTeam);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
        if (!change) return current;
        const next = validateTeam(change(current), id);
        await this.commit(path, next);
        return next;
      },
      true,
    );
  }
  create(id: string) {
    return this.ordered(id, async (path) => {
      try {
        await this.load(path, id, validate);
        throw new Error("Already exists");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      const p = emptyProfile(id);
      await this.commit(path, p);
      return p;
    });
  }
  read(id: string) {
    return this.ordered(id, (path) => this.load(path, id, validate));
  }
  update(id: string, change: (profile: Profile) => boolean) {
    return this.ordered(id, async (path) => {
      const p = await this.load(path, id, validate);
      if (change(p) !== false) await this.commit(path, validate(p, id));
      return p;
    });
  }
}
