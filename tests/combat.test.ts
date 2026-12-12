import { expect, test } from "vitest";
import { Simulation } from "../src/server/simulation.ts";
import { castShot, trace } from "../src/shared/aim.ts";
import {
  advanceWeapon,
  equip,
  fire,
  newTargets,
  reload,
  resolveDamage,
  training,
  weapons,
} from "../src/shared/combat.ts";
import { config } from "../src/shared/config.ts";
import { spawn } from "../src/shared/movement.ts";
import type { Intent } from "../src/shared/protocol.ts";
import { world } from "../src/shared/world.ts";

const press: Intent = {
  sessionId: "s",
  round: 1,
  tick: 0,
  type: "fire",
  seq: 1,
  yaw: 0,
  pitch: -0.14,
};
function run(ids = ["a"]) {
  const sim = new Simulation();
  sim.start(ids, 0);
  let now = 0,
    seq = 0;
  function step(n = 1, elapsed = 1000 / config.targetHz) {
    for (let i = 0; i < n; i++) {
      now += elapsed;
      sim.update(now);
    }
    return sim.frame("s");
  }
  function send(data: Partial<Intent> = {}) {
    return sim.combat("a", { ...press, seq: ++seq, tick: sim.tick, ...data }, "s", now);
  }
  return { sim, step, send };
}

test("one press survives movement coalescing, repeated requests cannot advance the clock", () => {
  const { sim, step, send } = run();
  expect(send()).toBe(true);
  for (let seq = 1; seq <= 100; seq++) {
    sim.input(
      "a",
      { seq, round: 1, yaw: 1, forward: 0, right: 0, dodge: false, sprint: false, aim: false },
      0,
    );
    expect(send()).toBe(false);
  }
  expect(sim.snapshot("s").players.a?.combat.magazine).toBe(12);
  const frame = step();
  expect(frame.shots).toHaveLength(1);
  expect(frame.targets.A?.health).toBe(80);
  expect(frame.players.a?.combat).toMatchObject({ magazine: 11, cooldown: 6 });
  for (let i = 0; i < 5; i++) {
    send();
    expect(step().shots).toBeUndefined();
  }
  send();
  expect(step().shots).toHaveLength(1);
  expect(step(30).players.a?.combat.magazine).toBe(10);
  expect(frame.targets.A?.health).toBe(80);
});

test("reload transfers only missing rounds on tick 45 and cannot restart or fire early", () => {
  const { send, step } = run();
  send();
  send({ type: "reload" });
  expect(step().players.a?.combat).toMatchObject({ reload: 45, magazine: 11, reserve: 96 });
  step(43);
  send({ type: "reload" });
  send();
  expect(step().players.a?.combat).toMatchObject({ reload: 1, magazine: 11, reserve: 96 });
  expect(step().players.a?.combat).toMatchObject({ reload: 0, magazine: 12, reserve: 95 });
});

test("last shot starts automatic reload, short reserve and dry presses conserve ammunition", () => {
  const state = equip();
  reload(state);
  expect(state.reload).toBe(0);
  state.magazine = 1;
  state.reserve = 2;
  expect(fire(state)).toBe(true);
  expect(state.reload).toBe(45);
  for (let i = 0; i < 45; i++) advanceWeapon(state);
  expect(state).toMatchObject({ magazine: 2, reserve: 0, reload: 0 });
  expect(fire(state)).toBe(true);
  for (let i = 0; i < 6; i++) advanceWeapon(state);
  expect(fire(state)).toBe(true);
  for (let i = 0; i < 6; i++) advanceWeapon(state);
  reload(state);
  expect(fire(state)).toBe(false);
  expect(state).toMatchObject({ magazine: 0, reserve: 0, reload: 0 });
});

test("dodge consumes the edge without a delayed shot", () => {
  const { sim, send, step } = run();
  sim.input(
    "a",
    { seq: 1, round: 1, yaw: 0, forward: 0, right: 0, dodge: true, sprint: false, aim: false },
    0,
  );
  send();
  expect(step(20).players.a?.combat).toEqual(equip());
});

test("ADS and hip converge from offset camera to body and head, with finite range", () => {
  for (const aim of [false, true]) {
    const shot = (pitch: number, range = 65) =>
      castShot(spawn(), 0, pitch, aim, newTargets(), range);
    expect(shot(-0.14).hit).toEqual({ id: "A", zone: "body" });
    expect(shot(-0.02).hit).toEqual({ id: "A", zone: "head" });
    expect(shot(-0.14, 2).hit).toBeUndefined();
    expect(shot(-0.14).origin.x).not.toBe(shot(-0.14).point.x);
  }
  const { spread } = weapons.pistol;
  expect(spread.aim).toBeLessThan(spread.hip);
  expect(spread.hip).toBeLessThan(spread.sprint);
});

test("closest active zone wins, cabin, tree and rock boxes occlude targets", () => {
  const d = { x: 0, y: 0, z: -1 },
    o = { x: 0, y: 1, z: 10 };
  const targets = newTargets();
  const stations = [
    { id: "A", x: 0, z: 0 },
    { id: "B", x: 0, z: 4 },
  ];
  expect(trace(o, d, 20, targets, [], stations).hit?.id).toBe("B");
  if (targets.B) targets.B.health = 0;
  expect(trace(o, d, 20, targets, [], stations).hit?.id).toBe("A");
  for (const kind of ["wall", "tree", "rock"]) {
    const box = world.find((s) => s.kind === kind);
    if (!box) throw Error(kind);
    const start = { x: box.x, y: 0.6, z: box.z + 10 };
    const result = trace(start, d, 30, targets, [box], [{ id: "A", x: box.x, z: box.z - 10 }]);
    expect(result.hit).toBeUndefined();
    expect(result.distance).toBeCloseTo(10 - box.depth / 2);
  }
});

test("doorway visible over right shoulder cannot bypass a wall at arm's reach", () => {
  const shot = castShot({ x: -1.55, z: 4.48 }, 0, 0, false, newTargets(), 65);
  expect(shot.point.z).toBeCloseTo(4.12);
  expect(shot.hit).toBeUndefined();
  const clear = castShot({ x: 0, z: 4.48 }, 0, 0, true, newTargets(), 65);
  expect(clear.point.z).toBeLessThan(-4);
});

test("head damage is exactly triple, destroyed stations reset on the session clock", () => {
  const { send, step } = run();
  send({ pitch: -0.02 });
  expect(step().shots?.[0]?.hit).toEqual({ id: "A", zone: "head", damage: 60 });
  step(5);
  send({ pitch: -0.02 });
  expect(step().targets.A).toEqual({ health: 0, reset: training.resetTicks });
  step(5);
  send();
  expect(step().shots?.[0]?.hit).toBeUndefined();
  expect(step(training.resetTicks - 7).targets.A?.health).toBe(0);
  expect(step().targets.A?.health).toBe(100);
});

test("a teammate directly on the shot path takes no damage", () => {
  const { send, step } = run(["a", "b"]);
  send({ yaw: Math.acos(0.75 / 1.6), pitch: -0.4 });
  const result = step();
  expect(result.shots?.[0]?.hit).toBeUndefined();
  expect(result.players.b?.combat).toEqual(equip());
});

test("armor rounds absorption down, cannot overspend and clamps health", () => {
  expect(resolveDamage(equip(), 21)).toEqual({ health: 91, armor: 38 });
  expect(resolveDamage({ health: 30, armor: 5 }, 20)).toEqual({ health: 15, armor: 0 });
  expect(resolveDamage(equip(), 500)).toEqual({ health: 0, armor: 0 });
  expect(resolveDamage({ health: 102, armor: 90 }, -2)).toEqual({ health: 100, armor: 50 });
});

test("malformed, stale, future, duplicate and foreign commands never create backlog", () => {
  const { sim, send, step } = run();
  for (const change of [
    { tick: 1 },
    { tick: -1 },
    { round: 0 },
    { sessionId: "old" },
    { seq: 0 },
    { seq: 1.2 },
    { seq: 2 ** 31 },
    { damage: 20 },
    { origin: {} },
    { type: "hit" },
    { yaw: NaN },
    { yaw: 4 },
    { pitch: Infinity },
    { pitch: 1 },
    { pitch: -2 },
  ]) {
    expect(sim.combat("a", { ...press, ...change }, "s", 0)).toBe(false);
  }
  expect(sim.combat("b", press, "s", 0)).toBe(false);
  expect(send()).toBe(true);
  expect(send({ seq: 1 })).toBe(false);
  expect(step(1, 1000).shots).toBeUndefined();
  step(10);
  expect(send({ tick: 0 })).toBe(false);
  expect(step().players.a?.combat).toEqual(equip());
});

test("disposable events are capped per shooter, drained once and excluded from recovery", () => {
  const sim = new Simulation();
  sim.start(["a", "b"], 0);
  for (let i = 1; i <= 40; i++) {
    const now = i * 34;
    for (const id of ["a", "b"]) sim.combat(id, { ...press, seq: i, tick: sim.tick }, "s", now);
    sim.update(now);
  }
  expect(sim.snapshot("s")).not.toHaveProperty("shots");
  expect(sim.frame("s").shots).toHaveLength(2);
  expect(sim.frame("s").shots).toBeUndefined();
});
