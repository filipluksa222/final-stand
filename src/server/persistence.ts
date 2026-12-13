import type { Result, SaveStatus } from "../shared/protocol.ts";
import type { Checkpoint } from "./checkpoint.ts";
import { finalize, InvalidProfile, type Profile, saveWave, startRun } from "./profiles.ts";
import type { RunEvents } from "./sessions.ts";
import { type Storage, storageDiagnostic } from "./storage.ts";
import { TeamRun, teamId } from "./team.ts";

export function failure(error: unknown) {
  if (error instanceof InvalidProfile || (error as NodeJS.ErrnoException)?.code === "ENOENT") {
    console.error("Profile missing, invalid or incompatible");
    return "invalidSave";
  }
  console.error("Profile storage unavailable", storageDiagnostic(error));
  return "saveFailed";
}

type Pending = { runId: string; result: Result; team: boolean };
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
  private teamJobs = new Map<string, Promise<void>>();
  private failedTeams = new Map<string, () => Promise<void>>();
  async team(owners: [string, string]) {
    const id = teamId(owners);
    await this.teamJobs.get(id);
    await this.failedTeams.get(id)?.();
    if (this.failedTeams.size >= 16) throw Error("Pending results");
    const previous = await this.store.team(id);
    let revision = previous?.revision;
    let uncertain: string | undefined;
    const notify = (status: SaveStatus) => {
      for (const owner of owners) this.notify(owner, status);
    };
    let latest: string | undefined;
    const handle = new TeamRun(owners, previous, (file, results) => {
      latest = file.revision;
      if (!results && handle.pending >= 4) {
        notify("saveFailed");
        return;
      }
      notify("saving");
      handle.pending++;
      const commit = async () => {
        await this.store.team(id, (current) => {
          if (current?.revision === file.revision) return file;
          if (current?.revision !== revision && (!uncertain || current?.revision !== uncertain))
            throw new InvalidProfile();
          // A directory sync can fail after rename. Only this writer may advance that revision.
          uncertain = file.revision;
          return file;
        });
        revision = file.revision;
        uncertain = undefined;
        if (results) {
          this.failedTeams.delete(id);
          for (const [owner, result] of results) this.complete(owner, file.runId, result, true);
        } else if (file.save) {
          handle.durableWave = file.save.completed;
          if (latest === file.revision) notify("saved");
        }
      };
      const job = (this.teamJobs.get(id) ?? Promise.resolve())
        .then(async () => {
          try {
            await commit();
          } catch (error) {
            if (results) {
              this.failedTeams.set(id, commit);
              try {
                await commit();
                return;
              } catch (error) {
                notify(failure(error));
                return;
              }
            }
            handle.lastManual = -1;
            notify(failure(error));
          }
        })
        .finally(() => {
          handle.pending--;
          if (this.teamJobs.get(id) === job) this.teamJobs.delete(id);
        });
      this.teamJobs.set(id, job);
      this.track(job);
    });
    return handle;
  }
  checkpoint(data: Checkpoint, manual = false, done?: (saved: boolean) => void) {
    const id = data.profileId;
    this.notify(id, "saving");
    let changed = false;
    this.track(
      this.store
        .update(id, (p) => {
          changed = saveWave(p, data, manual);
          return changed;
        })
        .then((p) => {
          done?.(changed);
          if (!changed) return this.notify(id, "saveFailed");
          if (
            !this.finals.has(id) &&
            p.checkpoint?.runId === data.runId &&
            p.checkpoint.completed === data.completed
          )
            this.notify(id, "saved", p);
        })
        .catch((error) => {
          done?.(false);
          this.notify(id, failure(error));
        }),
    );
  }
  complete(id: string, runId: string, result: Result, team = false) {
    this.notify(id, "saving");
    this.finals.set(id, { runId, result, team });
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
      // A team defeat is authorized by the committed pair tombstone.
      if (pending.team && !p.recent.some((r) => r.runId === runId))
        startRun(p, "cooperative", runId);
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
    while (this.jobs.size) await Promise.all(this.jobs);
    for (const commit of this.failedTeams.values()) await commit().catch(failure);
    while (this.jobs.size) await Promise.all(this.jobs);
    if (this.failedTeams.size) console.error("Uncommitted team results", this.failedTeams.size);
    for (const id of this.finals.keys()) await this.commit(id).catch(failure);
    await this.store.drain();
    if (this.finals.size) console.error("Uncommitted results at shutdown", this.finals.size);
  }
}
