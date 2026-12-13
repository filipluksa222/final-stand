import {
  accuracy,
  difficulties,
  type Mode,
  type ProfileView,
  type Records,
  type Result,
} from "../shared/protocol.ts";
import {
  type Checkpoint,
  exact,
  integer,
  scoreKeys,
  timestamp,
  validCheckpoint,
  validScore,
} from "./checkpoint.ts";

export const historyLimit = 20;
export interface Profile {
  version: 1;
  id: string;
  createdAt: number;
  active: Record<Mode, string | null>;
  checkpoint: Checkpoint | null;
  recent: (Result & { runId: string })[];
  records: Records[];
}

export function emptyProfile(id: string): Profile {
  return {
    version: 1,
    id,
    createdAt: Date.now(),
    active: { singleplayer: null, cooperative: null },
    checkpoint: null,
    recent: [],
    records: [],
  };
}
export function summary(p: Profile): ProfileView {
  const c = p.checkpoint;
  return {
    ...(c?.version === 1 ? { legacy: true } : {}),
    save: c
      ? { completed: c.completed, next: c.next, difficulty: c.difficulty, savedAt: c.savedAt }
      : undefined,
    records: p.records,
    recent: p.recent.map(({ runId: _, ...result }) => result),
  };
}
export function startRun(p: Profile, mode: Mode, runId: string) {
  if (mode === "singleplayer") p.checkpoint = null;
  p.active[mode] = runId;
  return true;
}
// Only the paused session may submit a manual revision at the same tick (shop orders).
export function saveWave(p: Profile, c: Checkpoint, manual = false) {
  if (
    p.active.singleplayer !== c.runId ||
    c.profileId !== p.id ||
    (p.checkpoint &&
      (p.checkpoint.completed > c.completed ||
        (p.checkpoint.completed === c.completed && (!manual || p.checkpoint.ticks > c.ticks))))
  )
    return false;
  p.checkpoint = c;
  return true;
}
// Only a run registered for this profile can commit. Clearing the marker also
// rejects late deliveries after the corresponding history entry has aged out.
export function finalize(p: Profile, runId: string, result: Result) {
  const { mode, difficulty, completed, attempted, ticks, score } = result;
  if (p.active[mode] !== runId) return false;
  p.active[mode] = null;
  if (p.checkpoint?.runId === runId) p.checkpoint = null;
  p.recent.unshift({ ...result, runId });
  if (p.recent.length > historyLimit) p.recent.pop();
  const record = p.records.find((r) => r.mode === mode && r.difficulty === difficulty);
  if (!record) {
    p.records.push({
      mode,
      difficulty,
      completed,
      attempted,
      ticks,
      score: { ...score },
      runs: 1,
      best: { ...score },
      bestAccuracy: accuracy(score),
      longest: ticks,
    });
  } else {
    record.runs++;
    record.completed = Math.max(record.completed, completed);
    record.attempted = Math.max(record.attempted, attempted);
    record.longest = Math.max(record.longest, ticks);
    record.ticks += ticks;
    record.bestAccuracy = Math.max(record.bestAccuracy, accuracy(score));
    for (const key of scoreKeys) {
      record.best[key] = Math.max(record.best[key], score[key]);
      record.score[key] += score[key];
    }
    record.score.damage = Math.round(record.score.damage * 100) / 100;
  }
  return true;
}

export class InvalidProfile extends Error {}
export function validId(id: string) {
  return typeof id === "string" && /^[0-9a-f]{64}$/.test(id);
}
export function uuid(id: string) {
  return (
    typeof id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
  );
}
const common = ["mode", "difficulty", "completed", "attempted", "ticks", "score"];
function validResult(r: Result | Records, aggregate: boolean) {
  return (
    (r.mode === "singleplayer" || r.mode === "cooperative") &&
    difficulties.includes(r.difficulty) &&
    integer(r.completed) &&
    integer(r.attempted) &&
    r.attempted === r.completed + 1 &&
    integer(r.ticks, Number.MAX_SAFE_INTEGER, 1) &&
    validScore(r.score, aggregate)
  );
}
function valid(p: Profile, id: string) {
  if (
    !exact(p, ["version", "id", "createdAt", "active", "checkpoint", "recent", "records"]) ||
    p.version !== 1 ||
    p.id !== id ||
    !validId(id) ||
    !timestamp(p.createdAt) ||
    !exact(p.active, ["singleplayer", "cooperative"]) ||
    !Object.values(p.active).every((run) => run === null || uuid(run)) ||
    (p.active.singleplayer && p.active.singleplayer === p.active.cooperative) ||
    (p.checkpoint !== null &&
      !validCheckpoint(p.checkpoint, id, p.active.singleplayer ?? undefined)) ||
    !Array.isArray(p.recent) ||
    p.recent.length > historyLimit ||
    !Array.isArray(p.records) ||
    p.records.length > 2 * difficulties.length
  )
    return false;
  const buckets = new Map<string, Records>();
  for (const r of p.records) {
    if (
      !exact(r, [...common, "runs", "best", "bestAccuracy", "longest"]) ||
      !validResult(r, true) ||
      !integer(r.runs, Number.MAX_SAFE_INTEGER, 1) ||
      !integer(r.bestAccuracy, 100) ||
      !integer(r.longest, r.ticks, 1) ||
      !validScore(r.best) ||
      !scoreKeys.every((k) => r.best[k] <= r.score[k])
    )
      return false;
    const key = r.mode + r.difficulty;
    if (buckets.has(key)) return false;
    buckets.set(key, r);
  }
  const ids = new Set(Object.values(p.active));
  const counts = new Map<Records, number>();
  for (const r of p.recent) {
    if (
      !exact(r, [...common, "runId", "finishedAt"]) ||
      !validResult(r, false) ||
      !timestamp(r.finishedAt) ||
      !uuid(r.runId) ||
      ids.has(r.runId)
    )
      return false;
    ids.add(r.runId);
    const record = buckets.get(r.mode + r.difficulty);
    if (
      !record ||
      record.completed < r.completed ||
      record.attempted < r.attempted ||
      record.longest < r.ticks ||
      record.bestAccuracy < accuracy(r.score) ||
      !scoreKeys.every((k) => record.best[k] >= r.score[k])
    )
      return false;
    const count = (counts.get(record) ?? 0) + 1;
    if (count > record.runs) return false;
    counts.set(record, count);
  }
  return (
    p.recent.length ===
    Math.min(
      historyLimit,
      p.records.reduce((n, r) => n + r.runs, 0),
    )
  );
}
export function validate(data: unknown, id: string): Profile {
  const p = data as Profile;
  if (!valid(p, id)) throw new InvalidProfile();
  return p;
}
