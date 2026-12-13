import { expect, test } from "vitest";
import { Combat } from "../src/server/combat.ts";
import { Simulation } from "../src/server/simulation.ts";
import { createWalker } from "../src/server/walkers.ts";
import { castShot, trace } from "../src/shared/aim.ts";
import {
  advanceWeapon,
  equip,
  fire,
  reload,
  resolveDamage,
  weapons,
} from "../src/shared/combat.ts";
import { config } from "../src/shared/config.ts";
import { spawn } from "../src/shared/movement.ts";
import type { Intent } from "../src/shared/protocol.ts";
import { world } from "../src/shared/world.ts";
import { encounter } from "./scenario.ts";

function targets() {
  return [createWalker(1, encounter.locations[0] ?? { x: 0, z: 0 })];
}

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
  const sim = new Simulation(encounter, () => 0.5);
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
      {
        seq,
        round: 1,
        yaw: 1,
        forward: 0,
        right: 0,
        crouch: false,
        dodge: false,
        sprint: false,
        aim: false,
      },
      0,
    );
    expect(send()).toBe(false);
  }
  expect(sim.snapshot("s").players.a?.combat.magazine).toBe(12);
  const frame = step();
  expect(frame.shots).toHaveLength(1);
  expect(frame.enemies[0]?.[5]).toBe(86);
  expect(frame.players.a?.combat).toMatchObject({ magazine: 11, cooldown: 9 });
  for (let i = 0; i < 8; i++) {
    send();
    expect(step().shots).toBeUndefined();
  }
  send();
  expect(step().shots).toHaveLength(1);
  expect(step(30).players.a?.combat.magazine).toBe(10);
  expect(frame.enemies[0]?.[5]).toBe(86);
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
  for (let i = 0; i < 9; i++) advanceWeapon(state);
  expect(fire(state)).toBe(true);
  for (let i = 0; i < 9; i++) advanceWeapon(state);
  reload(state);
  expect(fire(state)).toBe(false);
  expect(state).toMatchObject({ magazine: 0, reserve: 0, reload: 0 });
});

test("dodge consumes the edge without a delayed shot", () => {
  const { sim, send, step } = run();
  sim.input(
    "a",
    {
      seq: 1,
      round: 1,
      yaw: 0,
      forward: 0,
      right: 0,
      crouch: false,
      dodge: true,
      sprint: false,
      aim: false,
    },
    0,
  );
  send();
  expect(step(20).players.a?.combat).toEqual(equip());
});

test("ADS and hip converge from offset camera to body and head, with finite range", () => {
  for (const aim of [false, true]) {
    const shot = (pitch: number, range = 65) => castShot(spawn(), 0, pitch, aim, targets(), range);
    expect(shot(-0.14).hit).toEqual({ id: 1, zone: "body" });
    expect(shot(-0.02).hit).toEqual({ id: 1, zone: "head" });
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
  const near = createWalker(2, { x: 0, z: 4 });
  const group = [createWalker(1, { x: 0, z: 0 }), near];
  expect(trace(o, d, 20, group, []).hit?.id).toBe(2);
  near.health = 0;
  expect(trace(o, d, 20, group, []).hit?.id).toBe(1);
  for (const kind of ["wall", "tree", "rock"]) {
    const box = world.find((s) => s.kind === kind);
    if (!box) throw Error(kind);
    const start = { x: box.x, y: 0.6, z: box.z + 10 };
    const result = trace(start, d, 30, [createWalker(1, { x: box.x, z: box.z - 10 })], [box]);
    expect(result.hit).toBeUndefined();
    expect(result.distance).toBeCloseTo(10 - box.depth / 2);
  }
});

test("doorway visible over right shoulder cannot bypass a wall at arm's reach", () => {
  // Keep the rear target at its original distance from the relocated wall.
  const behind = [createWalker(1, { x: 0.68, z: 8.5 })];
  const shot = castShot({ x: -1.75, z: 6.08 }, 0, 0, false, behind, 65);
  expect(shot.point.z).toBeCloseTo(5.72);
  expect(shot.hit).toBeUndefined();
  const clear = castShot({ x: 0, z: 6.08 }, 0, 0, true, behind, 65);
  expect(clear.point.z).toBeLessThan(-5.6);
});

test("pistol head damage is exactly 1.75×, dead Walkers never reset or award a second kill", () => {
  const { send, step } = run();
  send({ pitch: -0.02 });
  expect(step().shots?.[0]?.hit).toEqual({ id: 1, zone: "head", damage: 24.5 });
  for (let i = 1; i <= 4; i++) {
    step(14);
    const pitch = -0.02 - i * 0.031 * 0.38;
    send({ pitch });
    if (i < 4) expect(step().shots?.[0]?.hit).toEqual({ id: 1, zone: "head", damage: 24.5 });
  }
  const final = step();
  expect(final.eliminations).toEqual([{ id: 1, owner: "a", streak: 1, head: true }]);
  expect(final.enemies).toEqual([]);
  expect(final.players.a?.score).toEqual({
    hits: 5,
    shots: 5,
    deaths: 0,
    selfRevives: 0,
    assists: 0,
    earnings: 199,
    revives: 0,
    kills: 1,
    damage: 100,
    headshots: 1,
  });
  step(8);
  send();
  expect(step().shots?.[0]?.hit).toBeUndefined();
  const later = step(90);
  expect(later.enemies).toEqual([]);
  expect(later.players.a?.score).toEqual({ ...final.players.a?.score, shots: 6 });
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
  const sim = new Simulation(encounter, () => 0.5);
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

test("20 Hz snapshot sampling plus 200 ms RTT fits the observation window, queued inputs still expire", () => {
  for (let ms = 1000; ms < 2000; ms++) {
    const tick = (t: number) => Math.floor((t * config.targetHz) / 1000);
    const observed = tick(Math.floor((ms - 100) / 50) * 50);
    const combat = new Combat();
    expect(combat.accept({ ...press, tick: observed }, "s", 1, tick(ms + 100), ms)).toBe(true);
    expect(combat.step("a", spawn(), [], ms + 200)).toBeUndefined();
  }
  expect(new Combat().accept(press, "s", 1, 9, 0)).toBe(false);
});

test("an aimed Walker closer than muzzle depth still resolves from the chest in front", () => {
  const e = createWalker(1, { x: 0.18, z: 9.92 });
  const shot = castShot(spawn(), -0.6, -0.14, false, [e], 65);
  expect(shot.origin).toEqual({ x: 0, y: 1.36, z: 11 });
  expect(shot.point.y).toBeCloseTo(1.69);
  expect(shot.hit).toEqual({ id: 1, zone: "head" });
});
test("simultaneous lethal hits give the kill only to the first shooter", () => {
  const sim = new Simulation(encounter, () => 0.5);
  sim.start(["a", "b"], 0);
  const walker = sim.waves.active[0];
  if (!walker) throw Error("Missing Walker");
  walker.health = 14;
  for (const [id, yaw] of [
    ["a", 0.17],
    ["b", -0.214],
  ] as const)
    expect(sim.combat(id, { ...press, yaw }, "s", 0)).toBe(true);
  sim.update(34);
  const result = sim.frame("s");
  expect(result.shots).toHaveLength(2);
  expect(result.shots?.[1]?.hit).toBeUndefined();
  expect(result.run.killed).toBe(1);
  expect(result.players.a?.score.kills).toBe(1);
  expect(result.players.b?.score.kills).toBe(0);
});
