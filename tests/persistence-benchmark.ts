// Optional local measurement. No real data directory, renderer or wall-clock gameplay.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cp, readdir } from "node:fs/promises";
import type { Checkpoint } from "../src/server/checkpoint.ts";
import { Wallet } from "../src/server/economy.ts";
import { finalize, historyLimit, saveWave, startRun } from "../src/server/profiles.ts";
import { SessionManager } from "../src/server/sessions.ts";
import { gameplayRandom } from "../src/server/simulation.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { TeamRun, teamId } from "../src/server/team.ts";
import { balance } from "../src/server/waves.ts";
import { equip, loaded, select } from "../src/shared/combat.ts";
import { config } from "../src/shared/config.ts";
import { purchases, roster } from "../src/shared/economy.ts";
import { categories } from "../src/shared/equipment.ts";
import { temporary } from "./profiles.ts";

function timing(values: number[]) {
  values.sort((a, b) => a - b);
  return {
    meanMs: values.reduce((sum, n) => sum + n, 0) / values.length,
    p95Ms: values[Math.ceil(0.95 * values.length) - 1],
  };
}
const size = (data: unknown) => Buffer.byteLength(JSON.stringify(data));
const temp = temporary();
try {
  const store = new JsonStorage(temp.directory);
  const id = "c".repeat(64);
  await store.create(id);
  const saves: number[] = [],
    loads: number[] = [];
  let first = 0,
    last = 0;
  for (let i = 0; i < 100; i++) {
    const runId = randomUUID();
    await store.update(id, (p) => startRun(p, "singleplayer", runId));
    const data: Checkpoint = {
      version: 3,
      remaining: 900,
      profileId: id,
      runId,
      savedAt: Date.now(),
      completed: 1,
      next: 2,
      position: { x: 0, z: 11, stamina: 100, exhausted: false, yaw: 0, regenDelay: 0 },
      difficulty: "normal",
      balance: 909,
      ticks: 900,
      combat: equip(),
      score: { ...new Wallet().score, kills: 8, earnings: 409, shots: 40, hits: 40, damage: 800 },
    };
    const start = performance.now();
    await store.update(id, (p) => saveWave(p, data));
    const read = performance.now();
    saves.push(read - start);
    const p = await store.read(id);
    loads.push(performance.now() - read);
    assert.deepEqual(p.checkpoint, data);
    first ||= size(p);
    last = size(p);
    const final = await store.update(id, (p) =>
      finalize(p, runId, {
        mode: "singleplayer",
        difficulty: "normal",
        attempted: 2,
        completed: 1,
        ticks: 1300,
        score: { ...data.score, deaths: 1 },
        finishedAt: Date.now(),
      }),
    );
    assert.equal(final.recent.length, Math.min(i + 1, historyLimit));
    assert.equal(final.records[0]?.runs, i + 1);
    assert.equal(final.checkpoint, null);
  }
  console.log({ cycles: 100, first, last, saves: timing(saves), loads: timing(loads) });

  // The same disk now holds a full history, two profiles and a changing team file.
  const partner = "d".repeat(64),
    runId = randomUUID();
  await store.create(partner);
  await store.update(id, (p) => startRun(p, "singleplayer", runId));
  const combat = equip();
  for (const key of categories) combat.levels[key] = 5;
  combat.reserveLevels = Object.fromEntries(roster.map((w) => [w, 5]));
  for (const w of roster) if (w !== "pistol") select(combat, loaded(w, combat.levels));
  assert.equal(purchases(combat), 155);
  const owners: [string, string] = [id, partner];
  const key = teamId(owners),
    pairRun = randomUUID();
  const team = new TeamRun(owners, undefined, () => {
    throw Error("unexpected callback");
  });
  const teams: number[] = [];
  const pending = "pending",
    tails = "tails";
  let peakPending = 0;
  for (let wave = 1; wave <= 100; wave++) {
    const b = {
      ticks: wave * 900,
      completed: wave,
      position: { x: 0, z: 11, stamina: 100, exhausted: false, yaw: 0, regenDelay: 0 },
      combat,
      balance: wave * 500,
      score: { ...new Wallet().score, kills: wave * 8, earnings: wave * 409 },
    };
    const shared = {
      remaining: 731,
      completed: wave,
      next: wave + 1,
      savedAt: Date.now(),
      difficulty: "hard" as const,
    };
    const file = team.file(pairRun, {
      ...shared,
      players: [b, { ...b, balance: b.balance + 200, position: { ...b.position, x: 1 } }],
    });
    const solo = store.update(id, (p) =>
      saveWave(p, { ...b, ...shared, profileId: id, runId, version: 3 }),
    );
    const start = performance.now();
    const write = store.team(key, () => file).then(() => teams.push(performance.now() - start));
    peakPending = Math.max(peakPending, store[pending]);
    await Promise.all([solo, write]);
  }
  await store.drain();
  assert.equal(store[pending], 0);
  assert.equal(store[tails].size, 0);
  const files = await readdir(temp.directory);
  assert.equal(files.length, 3);
  const backup = temporary(),
    restore = temporary();
  try {
    await cp(temp.directory, backup.directory, { recursive: true });
    await cp(backup.directory, restore.directory, { recursive: true });
    const fresh = new JsonStorage(restore.directory);
    const profile = await fresh.read(id),
      pair = await fresh.team(teamId([partner, id]));
    assert.deepEqual(profile, await store.read(id));
    assert.deepEqual(await fresh.read(partner), await store.read(partner));
    assert.deepEqual(pair, await store.team(key));
    assert.equal(profile.checkpoint?.completed, 100);
    assert.equal(pair?.save?.completed, 100);
    assert.deepEqual(pair.save.players[0]?.combat, combat);
    console.log({
      peakPending,
      files: files.length,
      profile: size(profile),
      checkpoint: size(profile.checkpoint),
      team: size(pair),
      teamWrite: timing(teams),
      restored: true,
    });
  } finally {
    backup.dispose();
    restore.dispose();
  }
} finally {
  temp.dispose();
}

// Identical seeded waves with alternating sample order, excluding socket encoding from tick time.
function sample(watch: boolean) {
  let now = 0;
  // Retain the historical 40-enemy observer comparison as production limits grow.
  const manager = new SessionManager(() => now, {
    ...balance,
    caps: { ...balance.caps, solo: 40 },
    firstWave: 10,
    spawnInterval: 1,
  });
  manager.join("owner", "singleplayer", "Ana");
  // Inject only the test spawn sequence. This benchmark never fires or rolls loot.
  const current = "current",
    random = "random";
  const session = manager[current];
  assert(session);
  session.simulation.waves[random] = gameplayRandom(100);
  manager.action("owner", { type: "loaded" });
  manager.takeChange();
  if (watch) assert(manager.spectate("watcher"));
  const times: number[] = [];
  let bytes = 0,
    frames = 0;
  for (let i = 1; i <= 180; i++) {
    now = (i * 1000) / config.targetHz;
    const start = performance.now();
    const frame = manager.update();
    const elapsed = performance.now() - start;
    if (i <= 60) continue;
    times.push(elapsed);
    if (!frame) continue;
    assert.equal(frame.enemies.length, 40);
    assert.equal(Object.keys(frame.players).length, 1);
    frames++;
    bytes += size(frame) * manager.connections.length;
  }
  return { times, frames, kBs: bytes / 4 / 1000 };
}
sample(false);
sample(true);
const solo: number[] = [],
  observed: number[] = [];
for (let i = 0; i < 8; i++) {
  const first = sample(i % 2 === 0);
  const second = sample(i % 2 !== 0);
  (i % 2 === 0 ? observed : solo).push(...first.times);
  (i % 2 === 0 ? solo : observed).push(...second.times);
  if (!i) console.log({ frames: first.frames, soloKBs: second.kBs, withSpectatorKBs: first.kBs });
}
console.log({ solo: timing(solo), withSpectator: timing(observed) });
