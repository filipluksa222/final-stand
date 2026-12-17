import { expect, test } from "vitest";
import { Prediction } from "../src/client/game/sync.ts";
import { SessionManager } from "../src/server/sessions.ts";
import { Simulation } from "../src/server/simulation.ts";
import { config } from "../src/shared/config.ts";
import { movement, simulate, spawn } from "../src/shared/movement.ts";
import type { Command, Ticket } from "../src/shared/protocol.ts";
import { world } from "../src/shared/world.ts";
import { encounter } from "./scenario.ts";

const walk: Command = {
  seq: 1,
  round: 1,
  forward: 1,
  right: 0,
  yaw: 0,
  crouch: false,
  dodge: false,
  sprint: false,
  aim: false,
};

function fixture(solo = false, rules?: typeof encounter) {
  let now = 0;
  const manager = new SessionManager(() => now, rules && { ...rules, combatRandom: () => 0.5 });
  const a = manager.join("a", solo ? "singleplayer" : "cooperative", " Ana ") as Ticket;
  const b = solo ? undefined : (manager.join("b", "cooperative", "Ivan") as Ticket);
  const change = () => {
    const result = manager.takeChange();
    if (!result) throw new Error("Missing session update");
    return result.view;
  };
  function step(ms: number) {
    now += ms;
    return manager.update();
  }
  function ready(socket: string, value = true) {
    manager.action(socket, { type: "ready", value });
  }
  function start() {
    for (const id of manager.connections) {
      manager.action(id, { type: "loaded" });
      if (!solo) ready(id);
    }
    if (!solo) step(3000);
    const view = change();
    expect(view.phase).toBe("running");
    return view.snapshot;
  }
  return { manager, step, change, start, ready, a, b };
}

test("admission uses configured capacity, separates identifiers and validates display names", () => {
  const { manager, a, change } = fixture();
  expect(manager.connections).toHaveLength(config.capacity.cooperative);
  expect(new Set([a.playerId, a.sessionId, "a"]).size).toBe(3);
  expect(manager.join("a", "cooperative", "X")).toBe("full");
  expect(manager.join("c", "cooperative", "X")).toBe("full");
  expect(manager.join("c", "singleplayer", "X")).toBe("full");
  for (const name of [" ", "a\nb", "x".repeat(21), null, {}]) {
    expect(manager.action("a", { type: "rename", value: name as string })).toBe("invalidName");
  }
  const view = change();
  expect(view.members[0]?.name).toBe("Ana");
  expect(JSON.stringify(view)).not.toContain(a.token);
});
test("only host chooses difficulty, invalidating readiness, and lobby departure transfers hosting", () => {
  const { manager, change, ready, b } = fixture();
  ready("a");
  ready("b");
  manager.action("b", { type: "difficulty", value: "hard" });
  expect(change().difficulty).toBe("normal");
  manager.action("a", { type: "difficulty", value: "nightmare" });
  const view = change();
  expect(view.difficulty).toBe("nightmare");
  expect(view.members.every((m) => !m.ready)).toBe(true);
  manager.action("a", { type: "leave" });
  expect(change().host).toBe(b?.playerId);
  manager.action("b", { type: "difficulty", value: "easy" });
  expect(change().difficulty).toBe("easy");
  expect(manager.join("c", "cooperative", "New")).toHaveProperty("playerId");
});
test("countdown requires both scenes and explicit readiness, cancels and restarts from three", () => {
  const { manager, change, step, ready } = fixture();
  ready("a");
  ready("b");
  manager.action("a", { type: "loaded" });
  step(5000);
  expect(change().phase).toBe("lobby");
  manager.action("b", { type: "loaded" });
  for (const seconds of [3, 2, 1]) {
    expect(change()).toMatchObject({ phase: "countdown", seconds });
    expect(manager.input("a", walk)).toBe(false);
    step(999);
    if (seconds > 1) step(1);
  }
  ready("a", false);
  step(5000);
  expect(change().phase).toBe("lobby");
  ready("a");
  expect(change().seconds).toBe(3);
  manager.disconnect("b");
  step(3001);
  expect(change().phase).toBe("lobby");
});
test("distinct clear spawns and fixed authoritative movement with full server collision", () => {
  const { a, manager, start, step } = fixture();
  const states = Object.values(start().players).map((p) => p.state);
  expect(new Set(states.map((p) => p.x)).size).toBe(states.length);
  for (const p of states) {
    expect(
      world.some(
        (s) =>
          !s.bottom &&
          Math.abs(s.x - p.x) < s.width / 2 + movement.radius &&
          Math.abs(s.z - p.z) < s.depth / 2 + movement.radius,
      ),
    ).toBe(false);
  }
  if (!states[0]) throw new Error("Missing spawn");
  const reference = { ...states[0] };
  for (let seq = 1; seq <= 100; seq++) {
    const c = { ...walk, seq, forward: seq <= 10 ? 0 : 1, right: seq <= 10 ? -1 : 0, sprint: true };
    expect(manager.input("a", c)).toBe(true);
    simulate(reference, c);
    step(1000 / 30);
  }
  manager.action("a", { type: "pause" });
  const actual = manager.takeChange()?.view.snapshot.players[a.playerId]?.state;
  expect(actual).toEqual(reference);
  expect(actual?.z).toBeCloseTo(6.08);
});
test("invalid fields, authority claims, unknown sockets, stale or duplicate sequences are ignored", () => {
  const { manager, start } = fixture(true);
  start();
  expect(manager.input("x", walk)).toBe(false);
  for (const value of [
    null,
    1,
    {},
    [],
    ...[
      { yaw: NaN },
      { yaw: Infinity },
      { yaw: 4 },
      { right: 2 },
      { forward: -1.1 },
      { forward: "1" },
      { seq: 0 },
      { seq: 1.2 },
      { seq: 2 ** 31 },
      { round: 0 },
      { aim: 1 },
      { sprint: "yes" },
      { dodge: null },
      { tick: 2 },
      { stamina: 100 },
      { x: 1 },
      { dt: 0.1 },
      { speed: 20 },
    ].map((fields) => ({ ...walk, ...fields })),
  ]) {
    expect(manager.input("a", value)).toBe(false);
  }
  expect(manager.input("a", { ...walk, seq: 4 })).toBe(true);
  expect(manager.input("a", { ...walk, seq: 4 })).toBe(false);
  expect(manager.input("a", walk)).toBe(false);
});
test("flood coalesces to one sample, expires and cannot create extra ticks after a stall", () => {
  const sim = new Simulation();
  sim.start(["a"], 0);
  for (let seq = 1; seq <= 1000; seq++) sim.input("a", { ...walk, seq }, 0);
  function player() {
    const sample = sim.snapshot("session").players.a;
    if (!sample) throw new Error("Missing player");
    return sample;
  }
  expect(player().state.tick).toBe(0);
  sim.update(34);
  expect(player().ack).toBe(1000);
  expect(player().state.z).toBeCloseTo(spawn().z - movement.walk / 30);
  const z = player().state.z;
  sim.update(5000);
  sim.update(5000);
  expect(player().state).toMatchObject({ tick: 1 + config.catchUpTicks, mode: "idle", z });
});
test("queued dodge survives coalescing once, held or duplicate edges do not repeat", () => {
  const sim = new Simulation();
  sim.start(["a"], 0);
  sim.input("a", { ...walk, dodge: true }, 0);
  sim.input("a", { ...walk, seq: 2 }, 0);
  for (let i = 1; i <= 20; i++) {
    sim.input("a", { ...walk, seq: i + 2, dodge: true }, i * 34);
    sim.update(i * 34);
  }
  const sample = sim.snapshot("s").players.a;
  if (!sample) throw new Error("Missing player");
  expect(sample.state.stamina).toBe(75);
  expect(sample.state.mode).toBe("walk");
  expect(sim.input("a", { ...walk, dodge: true }, 700)).toBe(false);
});
test("solo pause keeps only sprint movement applied by a server tick", () => {
  const { manager, start, change, step, a } = fixture(true);
  const initial = start().players[a.playerId];
  if (!initial) throw new Error("Missing solo player");
  const prediction = new Prediction();
  prediction.reset(initial);
  const sprint = { ...walk, sprint: true };
  expect(manager.input("a", prediction.predict(sprint, 1))).toBe(true);
  expect(prediction.state.mode).toBe("sprint");
  expect(prediction.state.stamina).toBeLessThan(initial.state.stamina);
  expect(initial.state.z - prediction.state.z).toBeGreaterThan(0.1);

  manager.action("a", { type: "pause" });
  const paused = change().snapshot.players[a.playerId];
  expect(paused).toEqual(initial);
  if (!paused) throw new Error("Missing paused player");
  prediction.reset(paused);
  expect(prediction.state).toEqual(initial.state);

  manager.action("a", { type: "resume" });
  const { round } = change().snapshot;
  expect(manager.input("a", prediction.predict(sprint, round))).toBe(true);
  const moved = step(1000 / config.targetHz)?.players[a.playerId];
  expect(moved?.state.z).toBeLessThan(initial.state.z - 0.1);
  manager.action("a", { type: "pause" });
  expect(change().snapshot.players[a.playerId]).toEqual(moved);
});

test("global pause freezes timers, rejects inputs and requires every participant to resume", () => {
  const { manager, step, start, change } = fixture();
  start();
  manager.input("a", { ...walk, dodge: true });
  step(70);
  manager.action("b", { type: "pause" });
  const paused = change().snapshot;
  expect(manager.input("b", walk)).toBe(false);
  expect(step(15000)).toBeUndefined();
  manager.action("b", { type: "resume" });
  manager.action("b", { type: "resume" });
  expect(change()).toMatchObject({ phase: "paused", snapshot: paused });
  manager.action("a", { type: "resume" });
  expect(change().phase).toBe("running");
  expect(manager.input("b", walk)).toBe(false);
  const resumed = step(34);
  expect(resumed?.tick).toBe(paused.tick + 1);
  expect(resumed?.run.ticks).toBe(paused.run.ticks + 1);
});
test("only a reserved seat and its credential can rebind, exactly once, with complete state", () => {
  const { manager, a, start, step, change } = fixture();
  start();
  manager.input("a", { ...walk, sprint: true });
  step(100);
  expect(manager.restore("x", a)).toBe("occupied");
  manager.disconnect("a");
  const frozen = change();
  expect(frozen.phase).toBe("reconnecting");
  expect(manager.join("x", "cooperative", "Ana")).toBe("full");
  expect(manager.restore("x", { ...a, token: "" })).toBe("expired");
  expect(manager.restore("x", { ...a, sessionId: "other" })).toBe("expired");
  step(59999);
  expect(manager.restore("new", a)).toEqual(a);
  expect(manager.restore("other", a)).toBe("occupied");
  manager.disconnect("a");
  manager.action("a", { type: "leave" });
  expect(change()).toMatchObject({ phase: "paused", snapshot: frozen.snapshot });
  expect(manager.connections).toEqual(["new", "b"]);
});
test("expiry releases the whole session, invalidates the ticket and permits immediate reuse", () => {
  const { manager, a, start, step, change } = fixture();
  start();
  manager.disconnect("a");
  step(config.reconnectMs);
  expect(change().phase).toBe("ended");
  expect(manager.connections).toEqual([]);
  expect(manager.join("new", "singleplayer", "Player")).toHaveProperty("sessionId");
  expect(manager.restore("a", a)).toBe("expired");
  manager.close();
  expect(manager.connections).toEqual([]);
});
test("solo also waits for load, uses server movement, resumes alone and frees the slot on leave", () => {
  const { manager, a, start, step, change } = fixture(true);
  expect(manager.connections).toHaveLength(config.capacity.singleplayer);
  expect(manager.join("other", "cooperative", "X")).toBe("full");
  expect(manager.input("a", walk)).toBe(false);
  start();
  manager.input("a", walk);
  expect(step(34)?.players[a.playerId]?.state.mode).toBe("walk");
  manager.action("a", { type: "pause" });
  expect(change().phase).toBe("paused");
  manager.action("a", { type: "resume" });
  expect(change().phase).toBe("running");
  manager.action("a", { type: "leave" });
  expect(change().phase).toBe("ended");
  expect(manager.join("b", "cooperative", "Ivan")).toHaveProperty("sessionId");
});

test("two simultaneous disconnects require both seats to rebind, load and confirm again", () => {
  const { manager, a, b, start, change, step } = fixture();
  if (!b) throw new Error("Missing guest");
  const frame = start();
  manager.disconnect("a");
  manager.disconnect("b");
  step(5000);
  manager.restore("a2", a);
  manager.action("a2", { type: "loaded" });
  manager.action("a2", { type: "resume" });
  expect(change()).toMatchObject({ phase: "reconnecting", snapshot: frame });
  manager.restore("b2", b);
  manager.action("b2", { type: "resume" });
  manager.action("a2", { type: "resume" });
  expect(change().phase).toBe("paused");
  manager.action("b2", { type: "loaded" });
  manager.action("b2", { type: "resume" });
  expect(change().phase).toBe("running");
  manager.action("b2", { type: "leave" });
  expect(change().phase).toBe("ended");
  expect(manager.connections).toEqual([]);
});

test("snapshot cadence stays independent of simulation and incoming command counts", () => {
  const { manager, start, step, change } = fixture();
  start();
  let frames = 0;
  for (let i = 0; i < 600; i++) {
    if (step(1000 / 60)) frames++;
  }
  manager.action("a", { type: "pause" });
  expect(change().snapshot.tick).toBe(10 * config.targetHz);
  expect(Math.abs(frames - 10 * config.snapshotHz)).toBeLessThanOrEqual(1);
});

test("pause freezes reload, cooldown and Walker health, invalidating pending combat", () => {
  const { a, manager, start, step, change } = fixture(true, encounter);
  const press = {
    sessionId: a.sessionId,
    seq: 1,
    round: 1,
    tick: 0,
    type: "fire",
    yaw: 0,
    pitch: -0.14,
  };
  expect(manager.combat("a", press)).toBe(false);
  start();
  expect(manager.combat("other", press)).toBe(false);
  manager.combat("a", press);
  manager.combat("a", { ...press, seq: 2, type: "reload" });
  step(34);
  manager.action("a", { type: "pause" });
  const frozen = change().snapshot;
  expect(frozen.players[a.playerId]?.combat).toMatchObject({ cooldown: 7, reload: 30 });
  expect(frozen.enemies[0]?.[5]).toBe(66);
  expect(manager.combat("a", { ...press, seq: 3 })).toBe(false);
  step(10000);
  manager.action("a", { type: "resume" });
  expect(change().snapshot).toEqual({ ...frozen, round: 2 });
  expect(manager.combat("a", press)).toBe(false);
  for (let i = 0; i < 15; i++) step(100);
  manager.combat("a", { ...press, round: 2, tick: 46 });
  manager.action("a", { type: "pause" });
  manager.action("a", { type: "resume" });
  change();
  expect(step(70)?.players[a.playerId]?.combat.magazine).toBe(12);
});

test("watching never reserves a seat and owner expiry ends observation", () => {
  const { manager, start, step, change } = fixture(true);
  expect(manager.spectate("watcher")).toBeUndefined();
  start();
  expect(manager.spectate("watcher")?.members).toHaveLength(1);
  manager.disconnect("watcher");
  expect(manager.connections).toEqual(["a"]);
  const active = step(67);
  expect(active?.tick).toBe(2);
  const observed = manager.spectate("new");
  expect(observed?.phase).toBe("running");
  expect(observed?.snapshot.run.ticks).toBe(active?.run.ticks);
  manager.disconnect("a");
  expect(change().phase).toBe("reconnecting");
  step(config.reconnectMs);
  expect(manager.takeChange()).toMatchObject({ connections: ["new"], view: { phase: "ended" } });
  expect(manager.connections).toEqual([]);
});

test.each(["singleplayer", "cooperative"] as const)(
  "only players finalize once on %s defeat",
  (mode) => {
    let now = 0;
    const results: string[] = [];
    const manager = new SessionManager(
      () => now,
      {
        ...encounter,
        counts: [1],
        solo: 1,
        spawnDelay: 0,
        safeDistance: 0,
        locations: [{ x: 0, z: 10 }],
        pattern: ["brute"],
        introduction: { ...encounter.introduction, brute: 1 },
      },
      {
        checkpoint: () => {
          throw new Error("Unexpected wave clear");
        },
        complete: (id) => results.push(id),
      },
    );
    const ids = mode === "singleplayer" ? ["a"] : ["a", "b"];
    for (const id of ids) {
      manager.join(id, mode, "Ana", "normal", id);
      manager.action(id, { type: "loaded" });
      manager.action(id, { type: "ready", value: true });
    }
    now = 3000;
    manager.update();
    manager.takeChange();
    if (mode === "singleplayer") expect(manager.spectate("watcher")?.phase).toBe("running");
    for (let i = 0; i < 600; i++) {
      now += 100;
      manager.update();
    }
    expect(results).toEqual(ids);
    expect(manager.spectate("late")).toBeUndefined();
  },
);

test("only a live seat can hold the shop, and disconnect closes it without consuming effects", () => {
  const { manager, a, start, step, change } = fixture(true, { ...encounter, spawnDelay: 3000 });
  const frame = start();
  const current = "current",
    bodies = "bodies";
  const sim = manager[current]?.simulation;
  const seat = sim?.[bodies].get(a.playerId);
  if (!sim || !seat) throw Error();
  seat.state.z = 0;
  sim.field.drop(seat.state, 0.137);
  step(100);
  const action = {
    type: "shop",
    sessionId: a.sessionId,
    wave: 1,
    round: frame.round,
    open: true,
  } as const;
  expect(manager.spectate("watcher")).toBeTruthy();
  expect(manager.action("watcher", action)).toBe("readOnly");
  manager.action("a", { ...action, sessionId: "stale" });
  manager.action("a", Object.assign({}, action, { effects: { instantKill: 240 } }));
  expect(sim.waves.run.shopping).toBeUndefined();
  manager.action("a", action);
  expect(sim.waves.run.shopping).toEqual([a.playerId]);
  manager.disconnect("a");
  const snapshot = change().snapshot;
  expect(snapshot.run.shopping).toBeUndefined();
  expect(snapshot.players[a.playerId]?.combat.effects).toEqual({ adrenaline: 297 });
  step(1000);
  expect(manager.restore("back", a)).toEqual(a);
  manager.action("back", { type: "loaded" });
  manager.action("back", { type: "resume" });
  const resumed = change().snapshot;
  expect(resumed.players[a.playerId]?.combat.effects).toEqual({ adrenaline: 297 });
  manager.action("back", action);
  expect(sim.waves.run.shopping).toBeUndefined();
});
