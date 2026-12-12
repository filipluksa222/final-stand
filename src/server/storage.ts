import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, opendir, rename, unlink } from "node:fs/promises";
import { isAbsolute, join, resolve, sep } from "node:path";
import { emptyProfile, InvalidProfile, type Profile, validate, validId } from "./profiles.ts";

export interface Storage {
  create(id: string): Promise<Profile>;
  read(id: string): Promise<Profile>;
  update(id: string, change: (profile: Profile) => boolean): Promise<Profile>;
  drain(): Promise<void>;
}
export const maxBytes = 64 * 1024;
const temporary = /^\.profile-[0-9a-f-]{36}\.tmp$/;
export class JsonStorage implements Storage {
  private directory: string;
  private tails = new Map<string, Promise<void>>();
  private pending = 0;
  private ready?: Promise<void>;
  constructor(directory: string) {
    const path = resolve(directory);
    if (
      !isAbsolute(directory) ||
      ["dist/client", "public"].some(
        (root) => path === resolve(root) || path.startsWith(resolve(root) + sep),
      )
    )
      throw new Error("Use an absolute profile directory outside static files");
    this.directory = path;
  }
  private async prepare() {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    for await (const entry of await opendir(this.directory)) {
      if (entry.isFile() && temporary.test(entry.name))
        await unlink(join(this.directory, entry.name));
    }
  }
  private async ordered(id: string, task: (path: string) => Promise<Profile>) {
    if (!validId(id)) throw new InvalidProfile();
    if (this.pending >= 64) throw new Error("Profile queue full");
    this.pending++;
    const operation = (this.tails.get(id) ?? Promise.resolve()).then(async () => {
      this.ready ??= this.prepare().catch((error) => {
        this.ready = undefined;
        throw error;
      });
      await this.ready;
      return task(join(this.directory, `${id}.json`));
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
  private async load(path: string, id: string) {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = await file.stat();
      if (!info.isFile() || !info.size || info.size > maxBytes) throw new InvalidProfile();
      const bytes = Buffer.alloc(info.size + 1);
      const { bytesRead } = await file.read(bytes);
      if (bytesRead !== info.size) throw new InvalidProfile();
      try {
        return validate(JSON.parse(bytes.toString("utf8", 0, bytesRead)), id);
      } catch {
        throw new InvalidProfile();
      }
    } finally {
      await file.close();
    }
  }
  private async commit(path: string, profile: Profile) {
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
      const directory = await open(this.directory, "r");
      try {
        await directory.sync();
      } finally {
        await directory.close();
      }
    } catch (error) {
      await unlink(temp).catch(() => {});
      throw error;
    }
  }
  create(id: string) {
    return this.ordered(id, async (path) => {
      try {
        await this.load(path, id);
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
    return this.ordered(id, (path) => this.load(path, id));
  }
  update(id: string, change: (profile: Profile) => boolean) {
    return this.ordered(id, async (path) => {
      const p = await this.load(path, id);
      if (change(p) !== false) await this.commit(path, validate(p, id));
      return p;
    });
  }
}
