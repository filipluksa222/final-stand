// Optional local measurement. No real data directory, renderer or wall-clock gameplay.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Checkpoint } from "../src/server/checkpoint.ts";
import { Wallet } from "../src/server/economy.ts";
import { finalize, historyLimit, saveWave, startRun } from "../src/server/profiles.ts";
import { SessionManager } from "../src/server/sessions.ts";
import { gameplayRandom } from "../src/server/simulation.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { balance } from "../src/server/waves.ts";
import { equip } from "../src/shared/combat.ts";
import { config } from "../src/shared/config.ts";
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
} finally {
  temp.dispose();
}

// Identical seeded waves with alternating sample order, excluding socket encoding from tick time.
function sample(watch: boolean) {
  let now = 0;
  const manager = new SessionManager(() => now, { ...balance, firstWave: 10, spawnInterval: 1 });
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
