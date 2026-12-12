import type { Result, SaveStatus } from "../shared/protocol.ts";
import type { Checkpoint } from "./checkpoint.ts";
import { finalize, InvalidProfile, type Profile, saveWave } from "./profiles.ts";
import type { RunEvents } from "./sessions.ts";
import { type Storage, storageDiagnostic } from "./storage.ts";

export function failure(error: unknown) {
  if (error instanceof InvalidProfile || (error as NodeJS.ErrnoException)?.code === "ENOENT") {
    console.error("Profile missing, invalid or incompatible");
    return "invalidSave";
  }
  console.error("Profile storage unavailable", storageDiagnostic(error));
  return "saveFailed";
}

type Pending = { runId: string; result: Result };
export class Persistence implements RunEvents {
  private store: Storage;
  private notify: (id: string, status: SaveStatus, profile?: Profile) => void;
  private finals = new Map<string, Pending>();
  private jobs = new Set<Promise<void>>();
  constructor(store: Storage, notify: Persistence["notify"]) {
    this.store = store;
    this.notify = notify;
  }
  private track(job: Promise<void>) {
    this.jobs.add(job);
    void job.finally(() => this.jobs.delete(job));
  }
  checkpoint(data: Checkpoint) {
    const id = data.profileId;
    this.notify(id, "saving");
    this.track(
      this.store
        .update(id, (p) => saveWave(p, data))
        .then((p) => {
          if (
            !this.finals.has(id) &&
            p.checkpoint?.runId === data.runId &&
            p.checkpoint.completed === data.completed
          )
            this.notify(id, "saved", p);
        })
        .catch((error) => this.notify(id, failure(error))),
    );
  }
  complete(id: string, runId: string, result: Result) {
    this.notify(id, "saving");
    this.finals.set(id, { runId, result });
    this.track(
      this.commit(id)
        .catch((error) => {
          failure(error);
          return this.commit(id);
        })
        .catch((error) => this.notify(id, failure(error))),
    );
  }
  private async commit(id: string) {
    const pending = this.finals.get(id);
    if (!pending) return;
    const { runId, result } = pending;
    const p = await this.store.update(id, (p) => {
      // Repeat the durable flush if an earlier rename succeeded but directory sync failed.
      if (!finalize(p, runId, result) && !p.recent.some((r) => r.runId === runId))
        throw new InvalidProfile();
      return true;
    });
    if (this.finals.get(id) === pending) {
      this.finals.delete(id);
      this.notify(id, "saved", p);
    }
  }
  async admission(id: string) {
    // Limit retained failed results even when storage stays offline across many sessions.
    if (this.finals.has(id)) await this.commit(id);
    if (this.finals.size >= 16) throw new Error("Too many pending results");
    return this.store.read(id);
  }
  async drain() {
    await Promise.all(this.jobs);
    for (const id of this.finals.keys()) await this.commit(id).catch(failure);
    await this.store.drain();
    if (this.finals.size) console.error("Uncommitted results at shutdown", this.finals.size);
  }
}
