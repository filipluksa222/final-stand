import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect, test, vi } from "vitest";
import { daylight } from "../src/client/rendering/sky.ts";
import type { Boundary, Checkpoint } from "../src/server/checkpoint.ts";
import { Wallet } from "../src/server/economy.ts";
import { Persistence } from "../src/server/persistence.ts";
import {
  emptyProfile,
  finalize,
  historyLimit,
  InvalidProfile,
  saveWave,
  startRun,
  summary,
  validate,
} from "../src/server/profiles.ts";
import { SessionManager } from "../src/server/sessions.ts";
import { Simulation } from "../src/server/simulation.ts";
import { JsonStorage, maxBytes, storageDiagnostic } from "../src/server/storage.ts";
import { teamId, validateTeam } from "../src/server/team.ts";
import { advanceWeapon, equip } from "../src/shared/combat.ts";
import { legacyCategories as categories } from "../src/shared/equipment.ts";
import { accuracy, type Result } from "../src/shared/protocol.ts";
import { temporary } from "./profiles.ts";
import { encounter } from "./scenario.ts";

vi.mock("node:fs/promises", { spy: true });
const id = "a".repeat(64),
  other = "b".repeat(64);
function checkpoint(): Checkpoint {
  const combat = equip();
  for (const key of categories) combat.levels[key] = 5;
  Object.assign(combat, {
    health: 154,
    armor: 104,
    magazine: 16,
    reserve: 2,
    stowed: { weapon: "smg", magazine: 51, reserve: 100 },
    credit: 12000,
    cooldown: 3,
    reload: 20,
    selected: "shock",
    grenades: { incendiary: 1, shock: 2, frag: 3 },
    throwCooldown: 16,
    selfRevive: true,
    healingCredit: 1234,
  });
  return {
    version: 2,
    profileId: id,
    runId: randomUUID(),
    difficulty: "hard",
    completed: 2,
    next: 3,
    savedAt: Date.now(),
    ticks: 120,
    combat,
    balance: 777,
    score: { ...new Wallet().score, kills: 2, damage: 196.58, earnings: 400 },
    position: { x: 0, z: 11, stamina: 150.01, exhausted: false, yaw: 1.2, regenDelay: 6 },
  };
}
function result(): Result {
  return {
    mode: "singleplayer",
    difficulty: "hard",
    completed: 2,
    attempted: 3,
    ticks: 900,
    score: {
      ...new Wallet().score,
      kills: 2,
      damage: 150.25,
      headshots: 1,
      shots: 4,
      hits: 3,
      deaths: 1,
    },
    finishedAt: Date.now(),
  };
}
function profile(c = checkpoint()) {
  const p = emptyProfile(id);
  startRun(p, "singleplayer", c.runId);
  saveWave(p, c);
  return p;
}

test("capture includes kill and wave awards exactly once before catch-up loot or later changes", () => {
  const sim = new Simulation(encounter, () => 0.99);
  let saved: Boundary | undefined;
  sim.onBoundary = (c) => {
    saved = c;
  };
  sim.start(["a"], 0);
  const target = sim.waves.active[0];
  assert(target);
  target.health = 14;
  sim.combat(
    "a",
    { sessionId: "s", type: "fire", tick: 0, round: 1, seq: 1, yaw: 0, pitch: -0.14 },
    "s",
    0,
  );
  sim.update(134);
  expect(saved).toMatchObject({
    ticks: 1,
    completed: 1,
    balance: 699,
    score: { kills: 1, earnings: 199 },
    combat: { magazine: 11, cooldown: 7 },
  });
  expect(sim.snapshot("s").players.a?.combat.cooldown).toBe(4);
  const next = new Simulation(encounter);
  next.start(["b"], 5000, "normal", saved);
  expect(next.snapshot("n").players.b).toMatchObject({
    ack: 0,
    balance: 699,
    score: { earnings: 199 },
  });
  next.ready("b", 1, 1);
  next.update(5034);
  expect(next.waves.run).toMatchObject({ wave: 2, completed: 1, phase: "active" });
  expect(next.snapshot("n").players.b?.balance).toBe(699);
});
test("restore preserves upgraded caps, both slots, all fractional credits, time and equipment", () => {
  const c = checkpoint();
  const valid = validate(JSON.parse(JSON.stringify(profile(c))), id);
  const simulation = new Simulation();
  simulation.start(["fresh"], 800, c.difficulty, valid.checkpoint ?? undefined);
  const snapshot = simulation.snapshot("session");
  expect(snapshot).toMatchObject({
    tick: 120,
    round: 1,
    enemies: [],
    hazards: [],
    loot: [],
    fires: [],
    projectiles: [],
    run: {
      phase: "intermission",
      wave: 2,
      ticks: 120,
      completed: 2,
      difficulty: "hard",
      intermission: 900,
      ready: [],
    },
  });
  expect(snapshot.players.fresh).toMatchObject({
    state: { ...c.position, mode: "idle", dodgeLeft: 0 },
    protection: 0,
    combat: c.combat,
    score: c.score,
    balance: 777,
  });
  expect(daylight(snapshot.run.ticks)).toEqual(daylight(c.ticks));
  simulation.update(900);
  expect(simulation.snapshot("session").run.ticks).toBe(c.ticks + 3);
  expect(c.combat.reload).toBe(20);
});
test("profile and boundary validation rejects unsupported, foreign and inconsistent data", () => {
  const changes: ((c: Checkpoint) => void)[] = [
    (c) => {
      c.profileId = other;
    },
    (c) => {
      c.runId = randomUUID();
    },
    (c) => {
      c.next++;
    },
    (c) => {
      c.position.x = NaN;
    },
    (c) => {
      c.position.z = 37;
    },
    (c) => {
      assert(c.combat.stowed);
      c.combat.stowed.reserve = 999;
    },
    (c) => {
      c.combat.magazine = 19;
    },
    (c) => {
      c.combat.levels.maxHealth = 0;
    },
    (c) => {
      c.combat.levels.steal = 6;
    },
    (c) => {
      c.balance = 1.2;
    },
    (c) => {
      c.score.headshots = 3;
    },
    (c) => {
      c.score.hits = 1;
    },
    (c) => {
      c.combat.grenades.shock = 4;
    },
    (c) => {
      Object.assign(c.combat, { weapon: "unknown" });
    },
    (c) => {
      Object.assign(c, { version: 3 });
    },
    (c) => {
      Object.assign(c, { token: "unexpected" });
    },
  ];
  for (const change of changes) {
    const p = profile();
    assert(p.checkpoint);
    change(p.checkpoint);
    expect(() => validate(p, id)).toThrow(InvalidProfile);
  }
  expect(() => validate(profile(), other)).toThrow(InvalidProfile);
  expect(() => new JsonStorage("relative")).toThrow();
});
test("same-profile writes serialize, flush on drain and cannot resurrect finalized runs after restart", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const c = checkpoint();
  const abandoned = `.profile-${randomUUID()}.tmp`;
  await writeFile(join(temp.directory, abandoned), "unused");
  await store.create(id);
  const operations = [
    store.update(id, (p) => startRun(p, "singleplayer", c.runId)),
    store.update(id, (p) => saveWave(p, c)),
    store.update(id, (p) => finalize(p, c.runId, result())),
    store.update(id, (p) => saveWave(p, c)),
  ];
  await store.drain();
  await Promise.all(operations);
  const restarted = new JsonStorage(temp.directory);
  const p = await restarted.update(id, (p) => finalize(p, c.runId, result()));
  expect(p.checkpoint).toBeNull();
  expect(p.records[0]).toMatchObject({ runs: 1, score: result().score });
  expect(await readdir(temp.directory)).toEqual([`${id}.json`]);
  if (process.platform !== "win32")
    expect((await stat(join(temp.directory, `${id}.json`))).mode & 0o777).toBe(0o600);
  await expect(store.read("../bad")).rejects.toThrow(InvalidProfile);
});
test("create and replace a profile atomically alongside existing documents", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const path = join(temp.directory, `${id}.json`);
  const existing = join(temp.directory, `${other}.json`);
  await writeFile(existing, "untouched");
  const original = await store.create(id);
  await expect(store.create(id)).rejects.toThrow("Already exists");
  expect(await store.read(id)).toEqual(original);

  const fs = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  const run = randomUUID();
  vi.mocked(rename).mockImplementationOnce(async (from, to) => {
    expect(to).toBe(path);
    expect(dirname(String(from))).toBe(temp.directory);
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(original);
    expect(JSON.parse(await readFile(from, "utf8")).active.singleplayer).toBe(run);
    await fs.rename(from, to);
  });
  vi.mocked(rename).mockClear();
  const updated = await store.update(id, (p) => startRun(p, "singleplayer", run));
  expect(rename).toHaveBeenCalledOnce();
  expect(await store.read(id)).toEqual(updated);
  expect(await readFile(existing, "utf8")).toBe("untouched");
});

test("reject links without replacing the entry", async ({ onTestFinished }) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const path = join(temp.directory, `${id}.json`);
  const target = join(temp.directory, "target");
  if (process.platform === "win32") {
    await mkdir(target);
    await symlink(target, path, "junction");
  } else {
    await writeFile(target, JSON.stringify(emptyProfile(id)));
    await symlink(target, path);
  }
  const store = new JsonStorage(temp.directory);
  vi.mocked(open).mockClear();
  await expect(store.read(id)).rejects.toThrow();
  await expect(store.create(id)).rejects.toThrow();
  if (process.platform === "win32") expect(open).not.toHaveBeenCalled();
  expect((await lstat(path)).isSymbolicLink()).toBe(true);
});

test.for(["writeFile", "sync"] as const)(
  "file %s failure preserves the previous profile",
  async (method, { onTestFinished }) => {
    const temp = temporary();
    onTestFinished(temp.dispose);
    const store = new JsonStorage(temp.directory);
    const original = await store.create(id);
    const fs = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    const error = Object.assign(new Error(id), {
      syscall: method === "sync" ? "fsync" : "write",
      code: "EPERM",
    });
    vi.mocked(open)
      .mockImplementationOnce(fs.open)
      .mockImplementationOnce(async (...args) => {
        expect(args[1]).toBe("wx");
        const file = await fs.open(...args);
        vi.spyOn(file, method).mockRejectedValueOnce(error);
        return file;
      });
    await expect(store.update(id, (p) => startRun(p, "singleplayer", randomUUID()))).rejects.toBe(
      error,
    );
    expect(storageDiagnostic(error)).toBe(`${error.syscall} EPERM`);
    expect(await store.read(id)).toEqual(original);
    expect(await readdir(temp.directory)).toEqual([`${id}.json`]);
  },
);

test("directory sync is required after rename except on Windows", async ({ onTestFinished }) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const fs = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  const error = Object.assign(new Error(), { code: "EPERM" });
  const spy = vi
    .mocked(open)
    .mockClear()
    .mockImplementation(async (...args) => {
      const file = await fs.open(...args);
      if (args[0] === temp.directory) vi.spyOn(file, "sync").mockRejectedValueOnce(error);
      return file;
    });
  try {
    if (process.platform === "win32") {
      await store.create(id);
      expect(spy).not.toHaveBeenCalledWith(temp.directory, "r");
    } else {
      await expect(store.create(id)).rejects.toBe(error);
    }
    expect((await store.read(id)).id).toBe(id);
  } finally {
    spy.mockImplementation(fs.open);
  }
});
test("truncated, unsupported or oversized documents remain untouched", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const path = join(temp.directory, `${id}.json`);
  const store = new JsonStorage(temp.directory);
  for (const value of [
    "{",
    JSON.stringify({ ...profile(), version: 2 }),
    " ".repeat(maxBytes + 1),
    "[]",
    "null",
  ]) {
    await writeFile(path, value);
    await expect(
      store.update(id, (p) => startRun(p, "singleplayer", randomUUID())),
    ).rejects.toThrow(InvalidProfile);
    await expect(store.create(id)).rejects.toThrow(InvalidProfile);
    expect(await readFile(path, "utf8")).toBe(value);
  }
});
test("failed replacement keeps the last durable checkpoint and never signals success", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const c = checkpoint();
  await store.create(id);
  await store.update(id, (p) => {
    startRun(p, "singleplayer", c.runId);
    return saveWave(p, c);
  });
  const statuses: string[] = [];
  const persistence = new Persistence(store, (_, s) => statuses.push(s));
  vi.mocked(rename).mockRejectedValueOnce(new Error("disk full"));
  persistence.checkpoint({ ...c, completed: 3, next: 4 });
  expect(statuses).toEqual(["saving"]);
  await persistence.drain();
  expect(statuses).toEqual(["saving", "saveFailed"]);
  expect((await store.read(id)).checkpoint).toEqual(c);
  expect(await readdir(temp.directory)).toEqual([`${id}.json`]);
});
test("bounded history preserves long-term records, weighted accuracy and mode separation", () => {
  const p = profile();
  const original = p.checkpoint;
  assert(original);
  for (let i = 0; i < historyLimit + 7; i++) {
    const runId = i === 0 ? original.runId : randomUUID();
    const r = result();
    if (i > 0) {
      r.score.hits = 1;
      r.score.shots = 1;
    }
    startRun(p, r.mode, runId);
    expect(finalize(p, runId, r)).toBe(true);
    expect(finalize(p, runId, r)).toBe(false);
  }
  for (const r of [
    { ...result(), difficulty: "normal" as const },
    { ...result(), mode: "cooperative" as const },
  ]) {
    const runId = randomUUID();
    startRun(p, r.mode, runId);
    finalize(p, runId, r);
  }
  expect(finalize(p, original.runId, result())).toBe(false);
  expect(saveWave(p, original)).toBe(false);
  expect(p.recent).toHaveLength(historyLimit);
  expect(p.records).toHaveLength(3);
  expect(p.records[0]).toMatchObject({
    runs: 27,
    bestAccuracy: 100,
    score: { damage: 4056.75, kills: 54 },
  });
  assert(p.records[0]);
  expect(accuracy(p.records[0].score)).toBe(97);
  expect(JSON.stringify(summary(validate(p, id)))).not.toContain("runId");
});
test("a failed cooperative result retries independently and leaves solo saves untouched", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const runId = randomUUID();
  const c = checkpoint();
  for (const owner of [id, other]) {
    await store.create(owner);
    await store.update(owner, (p) => {
      if (owner === id) {
        startRun(p, "singleplayer", c.runId);
        saveWave(p, c);
      }
      return startRun(p, "cooperative", runId);
    });
  }
  const original = store.update.bind(store);
  let failures = 0;
  store.update = async (owner, change) => {
    if (owner === other && failures++ < 2) throw new Error("unavailable");
    return original(owner, change);
  };
  const notices: string[] = [];
  const persistence = new Persistence(store, (_, s) => notices.push(s));
  for (const owner of [id, other])
    persistence.complete(owner, runId, { ...result(), mode: "cooperative" });
  await persistence.drain();
  expect(notices).toContain("saveFailed");
  expect(notices.filter((s) => s === "saved")).toHaveLength(2);
  for (const owner of [id, other]) expect((await store.read(owner)).records[0]?.runs).toBe(1);
  expect((await store.read(id)).checkpoint).toEqual(c);
});

test("the pending storage limit rejects excess work and recovers after drain", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  await store.create(id);
  const accepted = Array.from({ length: 64 }, () => store.read(id));
  await expect(store.read(id)).rejects.toThrow("queue full");
  await store.drain();
  expect(await Promise.all(accepted)).toHaveLength(64);
  expect((await store.read(id)).id).toBe(id);
});

test("v1 checkpoints remain intact and visible but only an explicit new run replaces them", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const c = checkpoint();
  c.version = 1;
  Reflect.deleteProperty(c.combat, "switching");
  const p = profile(c);
  const run = randomUUID();
  startRun(p, "cooperative", run);
  finalize(p, run, { ...result(), mode: "cooperative" });
  const before = JSON.stringify(p),
    file = join(temp.directory, `${id}.json`);
  await writeFile(file, before);
  const store = new JsonStorage(temp.directory);
  const saved = await store.read(id);
  expect(summary(saved)).toMatchObject({
    legacy: true,
    save: { completed: 2 },
    records: [{ runs: 1 }],
  });
  expect(new SessionManager().join("socket", "singleplayer", "Ana", "hard", id, c)).toBe(
    "invalidSave",
  );
  expect(await readFile(file, "utf8")).toBe(before);
  await store.update(id, (doc) => startRun(doc, "singleplayer", randomUUID()));
  const replaced = await store.read(id);
  expect(replaced.checkpoint).toBeNull();
  expect(replaced.id).toBe(id);
  expect(replaced.records).toEqual(saved.records);
});
test("v2 boundary preserves fractional reload, switch lock, bonus reserve, stamina delay and long cooldown", () => {
  const c = checkpoint();
  Object.assign(c.combat, { switching: 4, reload: 11.5, cooldown: 45, reserve: 132 });
  c.position.regenDelay = 90;
  const valid = validate(profile(c), id);
  const sim = new Simulation();
  sim.start(["a"], 0, "hard", valid.checkpoint ?? undefined);
  const a = sim.snapshot("s").players.a;
  assert(a);
  expect(a.combat).toEqual(c.combat);
  expect(a.state).toMatchObject({ regenDelay: 90, crouched: false, zoom: 0 });
  expect(a.recoil).toBeUndefined();
  for (const bad of [
    { switching: 7 },
    { switching: 1.5 },
    { cooldown: 46 },
    { reserve: 133 },
    { reload: -0.1 },
    { reload: 45.01 },
    { reload: Infinity },
  ]) {
    expect(() => validate(profile({ ...c, combat: { ...c.combat, ...bad } }), id)).toThrow(
      InvalidProfile,
    );
  }
});

test("pair writes are atomic, ordered and independent from solo, including a failed replacement and defeat", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  await store.create(id);
  await store.create(other);
  const solo = checkpoint();
  await store.update(id, (p) => {
    startRun(p, "singleplayer", solo.runId);
    return saveWave(p, solo);
  });
  const notices: string[] = [];
  const persistence = new Persistence(store, (owner, status) => {
    if (owner === id) notices.push(status);
  });
  const current = await persistence.team([id, other]);
  const stale = await persistence.team([other, id]);
  const run = randomUUID();
  const sim = new Simulation(encounter, () => 0);
  sim.start(["a", "b"], 0);
  const enemy = sim.waves.active[0];
  assert(enemy);
  enemy.health = 0;
  for (let i = 0; i < 24; i++) sim.waves.hazards.push({ id: i, x: 1.9, z: 11, remaining: 1 });
  sim.onTeamBoundary = (players, left) => current.checkpoint(run, "normal", players, left);
  sim.update(34);
  expect(notices).toEqual(["saving"]);
  await persistence.drain();
  expect(notices).toEqual(["saving", "saved"]);
  const resume = await persistence.team([other, id]);
  const original = resume.previous;
  assert(original?.save);
  expect(original.save.players[0]?.balance).toBe(669);
  expect(original.save.players[1]).toMatchObject({
    balance: 536,
    combat: { health: 75, armor: 15 },
    score: { deaths: 1 },
  });
  expect(resume.waiting).toBe(true);
  expect(resume.select("continue")).toBe(true);
  expect(resume.select("replace")).toBe(false);
  expect(resume.owners).toEqual([id, other]);
  expect((await store.read(id)).checkpoint).toEqual(solo);
  const malformed = structuredClone(original);
  assert(malformed.save?.players[1]);
  malformed.save.players[1].ticks++;
  await expect(store.team(original.teamId, () => malformed)).rejects.toThrow(InvalidProfile);
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => quiet.mockRestore());
  sim.update(134);
  const players = sim.boundaries();
  vi.mocked(rename).mockRejectedValueOnce(new Error("storage failure"));
  resume.checkpoint(run, "normal", players, 597);
  await persistence.drain();
  expect(notices.at(-1)).toBe("saveFailed");
  expect(await store.team(original.teamId)).toEqual(original);
  stale.checkpoint(randomUUID(), "normal", players, 597);
  await persistence.drain();
  expect(notices.at(-1)).toBe("invalidSave");
  expect(await store.team(original.teamId)).toEqual(original);
  resume.checkpoint(run, "normal", players, 597);
  const results = new Map(
    [id, other].map((owner) => [owner, { ...result(), mode: "cooperative" as const }]),
  );
  resume.write(resume.file(run, null), results);
  await persistence.drain();
  const fresh = new JsonStorage(temp.directory);
  expect((await fresh.team(original.teamId))?.save).toBeNull();
  for (const owner of [id, other]) expect((await fresh.read(owner)).recent).toHaveLength(1);
  expect((await fresh.read(id)).checkpoint).toEqual(solo);
  expect((await readdir(temp.directory)).filter((name) => name.startsWith("team-"))).toHaveLength(
    1,
  );
  expect(quiet).toHaveBeenCalled();
});
test("admin changes freeze ordinary checkpoints and exclude the run from finalization", () => {
  let now = 0;
  const events = { checkpoint: vi.fn(), complete: vi.fn() };
  const manager = new SessionManager(
    () => now,
    { ...encounter, locations: [{ x: 0, z: 10 }], safeDistance: 0, spawnDelay: 0, solo: 1 },
    events,
  );
  const ticket = manager.join("a", "singleplayer", "Ana", "normal", id);
  assert(typeof ticket !== "string");
  manager.action("a", { type: "loaded" });
  manager.action("a", { type: "pause" });
  const command = { target: ticket.playerId, type: "money" as const, value: 10 };
  expect(manager.admin("a", command)).toBe(true);
  expect(manager.save("a")).toBe("development");
  manager.action("a", { type: "resume" });
  let ended = false;
  for (let i = 0; i < 400 && !ended; i++) {
    now += 100;
    ended = manager.update()?.run.phase === "over";
  }
  expect(ended).toBe(true);
  expect(events.checkpoint).not.toHaveBeenCalled();
  expect(events.complete).not.toHaveBeenCalled();
});

test("solo v3 and team v2 restore independent lockers and remaining time after disk restart", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const c = checkpoint();
  c.version = 3;
  c.remaining = 731;
  c.combat.effects = { damageBoost: 353, adrenaline: 35, rapidFire: 40 };
  c.combat.reload = 45; // pre-0.9.2 work acquired before purchasing speed upgrades
  // A formerly legal position now occupied by the hall partition.
  c.position.x = -3.2;
  c.position.z = 0;
  c.combat.locker = [
    { weapon: "sniper", magazine: 2, reserve: 99 },
    { weapon: "shotgun", magazine: 1, reserve: 4 },
  ];
  c.combat.reserveLevels = { sniper: 5, pistol: 1 };
  Object.assign(c.combat.levels, { critical: 5, deadeye: 4, grenadeCapacity: 5, overkill: 3 });
  c.combat.grenades.frag = 8;
  await store.create(id);
  await store.create(other);
  await store.update(id, (p) => {
    startRun(p, "singleplayer", c.runId);
    return saveWave(p, c);
  });
  const { combat, ticks, completed, position, balance, score } = c;
  const first: Boundary = {
    combat: { ...combat, selfRevive: false },
    ticks,
    completed,
    position,
    balance,
    score,
  };
  const second = structuredClone(first);
  second.combat.effects = { instantKill: 120 };
  second.combat.levels.deadeye = 1;
  second.combat.reload = 32.5;
  second.combat.locker = [{ weapon: "sniper", magazine: 1, reserve: 23 }];
  second.combat.reserveLevels = { sniper: 1 };
  second.balance = 421;
  const persistence = new Persistence(store, () => {});
  const team = await persistence.team([id, other]);
  team.checkpoint(randomUUID(), c.difficulty, [first, second], 611);
  await persistence.drain();
  const fresh = new JsonStorage(temp.directory);
  const single = (await fresh.read(id)).checkpoint;
  assert(single);
  const solo = new Simulation();
  solo.start(["a"], 1, "hard", single);
  expect(solo.waves.run.intermission).toBe(731);
  expect(solo.boundaries()[0]).toEqual({
    ticks,
    completed,
    combat,
    balance,
    score,
    position: { ...position, x: -0.8, z: 11 },
  });
  expect(single.position).toEqual(position);
  expect(solo.snapshot("s").players.a?.combat).toEqual(c.combat);
  const file = await fresh.team(team.file(c.runId, null).teamId);
  assert(file?.save);
  expect(file.version).toBe(2);
  const pair = new Simulation();
  pair.start(["a", "b"], 2, "hard", undefined, file.save.players, file.save.remaining);
  expect(pair.waves.run.intermission).toBe(611);
  expect(pair.boundaries()).toEqual([
    { ...first, position: { ...position, x: -0.8, z: 11 } },
    { ...second, position: { ...position, x: 0.8, z: 11 } },
  ]);
  for (const sim of [solo, pair]) {
    for (const { combat: state } of Object.values(sim.snapshot("s").players)) {
      const total = state.magazine + state.reserve;
      for (let i = 0; i < 46; i++) advanceWeapon(state);
      expect(state.reload).toBe(0);
      expect(state.magazine).toBe(18);
      expect(state.magazine + state.reserve).toBe(total);
    }
  }
  const before = pair.snapshot("s");
  expect(pair.modify({ type: "ammo", value: 0, target: "a" })).toBe(true);
  expect(pair.snapshot("s").players.a?.combat.locker?.[0]?.reserve).toBe(100);
  expect(before.players.a?.combat.locker?.[0]?.reserve).toBe(99);
  expect(pair.snapshot("s").players.b?.combat).toEqual(second.combat);
});
test("reject duplicate, foreign, excessive and prerequisite-invalid v3 inventory and bad timers", () => {
  const c = checkpoint();
  c.version = 3;
  c.remaining = 900;
  for (const invalid of [
    { effects: { unknown: 1 } },
    { effects: { adrenaline: 301 } },
    { effects: { instantKill: 0 } },
    { effects: { rapidFire: 1.5 } },
    { locker: [{ weapon: "pistol", magazine: 1, reserve: 0 }] },
    { locker: [{ weapon: "smg", magazine: 1, reserve: 0 }] },
    { locker: [{ weapon: "sniper", magazine: 1, reserve: 41 }] },
    { locker: [{ weapon: "unknown", magazine: 1, reserve: 0 }] },
    { locker: [null] },
    { reserveLevels: { pistol: 6 } },
    { reserveLevels: { sniper: 1 } },
    { levels: { ...c.combat.levels, deadeye: 1 } },
    { levels: { ...c.combat.levels, unknown: 1 } },
    { grenades: { ...c.combat.grenades, shock: 4 } },
  ]) {
    const bad = structuredClone(c);
    Object.assign(bad.combat, invalid);
    expect(() => validate(profile(bad), id)).toThrow(InvalidProfile);
  }
  for (const remaining of [0, 1.5, 1801])
    expect(() => validate(profile({ ...c, remaining }), id)).toThrow(InvalidProfile);
});

test("team v1 keeps the original timer and both legacy inventories without granting a new wave", () => {
  const { ticks, completed, position, combat, score, balance, difficulty, next, savedAt, runId } =
    checkpoint();
  combat.selfRevive = false;
  const first = { ticks, completed, position, combat, score, balance };
  const second = structuredClone(first);
  second.combat.reserve = 7;
  const owners = [id, other];
  const file = {
    version: 1,
    owners,
    teamId: teamId(owners),
    runId,
    revision: randomUUID(),
    save: { difficulty, completed, next, savedAt, players: [first, second], remaining: 378 },
  };
  const { save } = validateTeam(file, file.teamId);
  assert(save);
  const sim = new Simulation();
  sim.start(["a", "b"], 0, difficulty, undefined, save.players, save.remaining);
  expect(sim.boundaries()).toEqual([
    first,
    { ...second, position: { ...second.position, x: -0.8 } },
  ]);
  expect(sim.waves.run.intermission).toBe(378);
  file.save.remaining = 601;
  expect(() => validateTeam(file, file.teamId)).toThrow(InvalidProfile);
});

test("an order between Continue and immediate pause is durable without advancing the clock", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  const c = checkpoint();
  c.version = 3;
  c.remaining = 421;
  c.position.x = -1;
  c.position.z = 0;
  await store.create(id);
  await store.update(id, (p) => {
    startRun(p, "singleplayer", c.runId);
    return saveWave(p, c);
  });
  const events = new Persistence(store, () => {});
  const manager = new SessionManager(() => 0, encounter, events);
  const seat = manager.join("a", "singleplayer", "Ana", "hard", id, c);
  assert(typeof seat !== "string");
  manager.action("a", { type: "loaded" });
  const buy = { sessionId: seat.sessionId, round: 1, seq: 1, type: "buy", item: "shock" };
  expect(manager.transact("a", buy)).toBe("bought");
  expect(manager.transact("a", buy)).toBe("invalid");
  manager.action("a", { type: "pause" });
  expect(manager.save("a")).toBeUndefined();
  expect(manager.save("a")).toBe("saving");
  await events.drain();
  expect(manager.save("a")).toBe("unchanged");
  const restored = await new JsonStorage(temp.directory).read(id);
  expect(restored.checkpoint).toMatchObject({
    ticks: c.ticks,
    remaining: 421,
    balance: 464,
    combat: { grenades: { shock: 3 } },
    score: c.score,
  });
});

test("a data directory alias into static files is rejected before writes or cleanup", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const target = join(temp.directory, "public");
  await mkdir(target);
  const alias = join(temp.directory, "alias");
  await symlink(target, alias, process.platform === "win32" ? "junction" : "dir");
  const cwd = vi.spyOn(process, "cwd").mockReturnValue(temp.directory);
  try {
    await expect(new JsonStorage(alias).create(id)).rejects.toThrow("outside static files");
    expect(await readdir(target)).toEqual([]);
  } finally {
    cwd.mockRestore();
  }
});

test("a disposable run on Continue preserves the stored checkpoint and excludes final results", async ({
  onTestFinished,
}) => {
  const temp = temporary();
  onTestFinished(temp.dispose);
  const store = new JsonStorage(temp.directory);
  await store.create(id);
  const c = checkpoint();
  await store.update(id, (p) => {
    startRun(p, "singleplayer", c.runId);
    return saveWave(p, c);
  });
  const prior = await store.read(id);
  const persistence = new Persistence(store, () => {});
  let now = 0;
  const manager = new SessionManager(() => now, undefined, persistence);
  const seat = manager.join("a", "singleplayer", "Ana", "hard", id, c);
  assert(typeof seat !== "string");
  manager.action("a", { type: "loaded" });
  manager.action("a", { type: "pause" });
  const request = { sessionId: seat.sessionId, round: 1, operation: { type: "reset" as const } };
  expect(manager.develop("a", request).ok).toBe(true);
  expect(
    manager.develop("a", {
      ...request,
      operation: { type: "spawn", species: "boss", count: 8, placement: "around", seed: 301 },
    }).spawned,
  ).toBe(8);
  expect(manager.save("a")).toBe("development");
  manager.action("a", { type: "resume" });
  let ended = false;
  for (let i = 0; i < 600 && !ended; i++) {
    now += 100;
    ended = manager.update()?.run.phase === "over";
  }
  expect(ended).toBe(true);
  await persistence.drain();
  expect(await store.read(id)).toEqual(prior);
});

test("development cannot cross a pending legitimate solo checkpoint", () => {
  let now = 0,
    settle: ((saved: boolean) => void) | undefined;
  const c = checkpoint();
  const manager = new SessionManager(() => now, undefined, {
    checkpoint: (_c, _manual, done) => {
      settle = done;
    },
    complete: vi.fn(),
  });
  const seat = manager.join("a", "singleplayer", "Ana", "normal", id, c);
  assert(typeof seat !== "string");
  manager.action("a", { type: "loaded" });
  now = 80;
  manager.update();
  manager.action("a", { type: "pause" });
  manager.save("a");
  expect(settle).toBeTypeOf("function");
  const request = { sessionId: seat.sessionId, round: 1, operation: { type: "reset" as const } };
  expect(manager.develop("a", request).ok).toBe(false);
  expect(manager.takeChange()?.view.cheated).toBeUndefined();
  settle?.(true);
  expect(manager.develop("a", request).ok).toBe(true);
});
