import assert from "node:assert/strict";
import { expect, test } from "vitest";
import { controls } from "../src/client/game/input.ts";
import { Prediction } from "../src/client/game/sync.ts";
import { Combat, instantChance, variation } from "../src/server/combat.ts";
import { Simulation } from "../src/server/simulation.ts";
import { advanceWalkers, createWalker } from "../src/server/walkers.ts";
import { castShot, pitchLimits } from "../src/shared/aim.ts";
import {
  advanceWeapon,
  equip,
  fire,
  loaded,
  reload,
  select,
  switchTicks,
  type Weapon,
  weapons,
} from "../src/shared/combat.ts";
import {
  displaced,
  distances,
  kick,
  recover,
  retention,
  spread,
  steady,
} from "../src/shared/handling.ts";
import { simulate, spawn } from "../src/shared/movement.ts";
import { difficulties, type Intent } from "../src/shared/protocol.ts";
import { motionProbe } from "./motion-probe.ts";
import { encounter } from "./scenario.ts";

const walk = {
  forward: 1,
  right: 0,
  yaw: 0,
  sprint: false,
  crouch: false,
  dodge: false,
  aim: false,
};
test("uneven rendering and delayed, dropped and coalesced commands keep visual velocity stable", () => {
  const sample = motionProbe();
  expect(sample.samples).toBe(99);
  expect(sample.corrections).toBe(56);
  expect(sample.errorM.max).toBeCloseTo(0.4);
  expect(sample.visualSpeedError.p95).toBeLessThan(0.45);
  expect(sample.visualSpeedError.max).toBeLessThan(0.9);
});
test("both Control keys are held independently and reset", () => {
  const keys = controls();
  keys.key("ControlRight", true);
  keys.key("ControlLeft", true);
  keys.key("ControlLeft", false);
  expect(keys.input.crouch).toBe(true);
  keys.reset();
  expect(keys.input.crouch).toBe(false);
});
test("authoritative crouch, sprint, dodge, stale input and prediction use the same transitions", () => {
  const sim = new Simulation(encounter, () => 0.5);
  sim.start(["a"], 0, "hard");
  const prediction = new Prediction();
  prediction.difficulty = "hard";
  for (let i = 1; i <= 38; i++) {
    const c = prediction.predict(
      { ...walk, crouch: i >= 6 && i < 32, sprint: true, dodge: i === 10 },
      1,
    );
    expect(sim.input("a", { ...c, crouch: 1 }, i * 33)).toBe(false);
    expect(sim.input("a", { ...c, crouched: true }, i * 33)).toBe(false);
    expect(sim.input("a", c, i * 33)).toBe(true);
    sim.update((i * 1000) / 30);
    const sample = sim.snapshot("s").players.a;
    assert(sample);
    expect(sample.state).toEqual(prediction.state);
    expect(sample.state.crouched).toBe(i >= 6 && i < 32 && (i < 10 || i >= 20));
    if (i % 4 === 0) prediction.reconcile(sample);
  }
  sim.input("a", { ...walk, round: 1, crouch: true, seq: 39 }, 1300);
  sim.update(1300);
  expect(sim.snapshot("s").players.a?.state.crouched).toBe(true);
  sim.clearInput();
  expect(sim.snapshot("s").players.a?.state.crouched).toBe(false);
  sim.input("a", { ...walk, round: 1, crouch: true, seq: 40 }, 1310);
  sim.update(1340);
  sim.update(1511);
  expect(sim.snapshot("s").players.a?.state.crouched).toBe(false);
});
test.each(difficulties)(
  "three full seconds before %s recovery with and without crouch",
  (difficulty) => {
    for (const crouch of [false, true]) {
      const p = spawn();
      const input = { ...walk, crouch, forward: 0 };
      simulate(p, { ...walk, sprint: true }, [], undefined, difficulty);
      for (let i = 0; i < 80; i++) simulate(p, input, [], undefined, difficulty);
      simulate(p, { ...walk, dodge: true }, [], undefined, difficulty);
      for (let i = 0; i < 99; i++) simulate(p, input, [], undefined, difficulty);
      expect(p.stamina).toBe(74.5);
      for (let i = 0; i < 30; i++) simulate(p, input, [], undefined, difficulty);
      expect(p.stamina).toBeCloseTo(
        74.5 + { easy: 15, normal: 12, hard: 10, nightmare: 8 }[difficulty] * (crouch ? 1.25 : 1),
      );
    }
  },
);
test("crouch never sprints and LMG handling applies to prediction and both movement speeds", () => {
  for (const sprint of [true, false]) {
    const p = spawn(),
      prediction = new Prediction(),
      combat = { ...equip(), ...loaded("lmg") };
    prediction.reset({ state: p, ack: 0, combat });
    for (let i = 0; i < 30; i++) {
      const command = prediction.predict({ ...walk, sprint }, 1);
      simulate(p, command, undefined, combat.levels, "normal", "lmg");
    }
    expect(p).toEqual(prediction.state);
    expect(11 - p.z).toBeCloseTo(0.85 * (sprint ? 6.5 : 4));
  }
  const p = spawn();
  for (let i = 0; i < 30; i++) simulate(p, { ...walk, sprint: true, crouch: true });
  expect(p.stamina).toBe(100);
  expect(11 - p.z).toBeCloseTo(2.2);
  for (const id of ["ar", "lmg"] as const) {
    const s = spawn();
    for (let i = 0; i < 6; i++) simulate(s, { ...walk, aim: true }, [], undefined, "normal", id);
    expect(s.zoom).toBeCloseTo(id === "ar" ? 1 : 2 / 3);
  }
});
const tuning = [
  ["pistol", 14, 1.75, 220, 1.5, 6, [1, 1, 0.9, 0.65, 0.4, 0.25]],
  ["smg", 13, 1.5, 900, 2.1, 9, [1, 1, 0.85, 0.5, 0.3, 0.2]],
  ["shotgun", 16, 2, 90, 3, 14, [1, 1, 0.75, 0.35, 0.15, 0.05]],
  ["ar", 34, 2, 600, 2.4, 11, [1, 1, 1, 0.95, 0.85, 0.75]],
  ["lmg", 24, 1.5, 700, 4.75, 20, [1, 1, 1, 0.9, 0.8, 0.65]],
  ["sniper", 150, 3, 40, 3.3, 15, [1, 1, 1, 1, 1, 1]],
] as const;
test.each(tuning)(
  "%s tuning, falloff, switch lock and recoil modifiers",
  (id, damage, headMultiplier, rpm, reloadSeconds, ticks, values) => {
    expect(weapons[id]).toMatchObject({ damage, headMultiplier, rpm, reloadSeconds });
    expect(distances).toEqual([0, 5, 10, 20, 30, 50]);
    let from = 0,
      previous = 1;
    for (const i of [0, 1, 2, 3, 4, 5] as const) {
      const m = distances[i];
      expect(retention(id, m)).toBeCloseTo(values[i]);
      if (i) expect(retention(id, (m + from) / 2)).toBeCloseTo((values[i] + previous) / 2);
      from = m;
      previous = values[i];
    }
    expect(retention(id, 60)).toBeCloseTo(values[5]);
    const s = equip();
    if (id === "pistol") select(s, loaded("smg"));
    select(s, loaded(id));
    expect(s.switching).toBe(ticks);
    for (let i = 0; i < ticks; i++) {
      expect(fire(s)).toBe(false);
      advanceWeapon(s);
    }
    expect(fire(s)).toBe(true);
    expect(switchTicks(id, 10)).toBeLessThanOrEqual(ticks);
    function rise(p = spawn()) {
      const r = steady();
      kick(r, id, p, 0, 0.5);
      return r.pitch;
    }
    const idle = rise();
    expect(rise({ ...spawn(), mode: "sprint" })).toBeCloseTo(id === "shotgun" ? idle : idle * 2);
    expect(rise({ ...spawn(), mode: "walk" })).toBeCloseTo(id === "shotgun" ? idle : idle * 1.3);
    expect(rise({ ...spawn(), crouched: true })).toBeCloseTo(idle * 0.7);
    expect(rise({ ...spawn(), zoom: 1 })).toBeCloseTo(idle * 0.72);
    expect(spread(id, { ...spawn(), crouched: true }, steady())).toBeCloseTo(
      weapons[id].spread.hip * 0.75,
    );
  },
);
test.each(difficulties)(
  "dynamic %s reload uses remaining work and preserves upgrades",
  (difficulty) => {
    const walk = { easy: 1.2, normal: 1.3, hard: 1.4, nightmare: 1.5 }[difficulty];
    const sprint = { easy: 1.6, normal: 1.9, hard: 2.2, nightmare: 2.5 }[difficulty];
    const s = equip();
    s.levels.reloadSpeed = 5;
    s.magazine = 1;
    reload(s);
    expect(s.reload).toBe(30);
    for (let i = 0; i < 5; i++) {
      advanceWeapon(s, "walk", difficulty);
      advanceWeapon(s, "sprint", difficulty);
      reload(s);
    }
    const remaining = 30 - 5 / walk - 5 / sprint;
    expect(s.reload).toBeCloseTo(remaining);
    for (let i = 1; i < Math.ceil(remaining); i++) advanceWeapon(s);
    expect(s.magazine).toBe(1);
    advanceWeapon(s);
    expect(s).toMatchObject({ reload: 0, magazine: 12, reserve: 85 });
  },
);
test("recoil moves the actual sight line only once, accumulates and recovers partially", () => {
  const state = spawn(),
    c = new Combat();
  Object.assign(c.state, loaded("lmg"));
  const intent: Intent = {
    type: "fire",
    tick: 0,
    yaw: 0,
    pitch: -0.14,
    sessionId: "s",
    round: 1,
    seq: 1,
  };
  c.accept(intent, "s", 1, 0, 0);
  const first = c.step("a", state, [], 0, () => 0.5);
  assert(first);
  const before = { ...c.recoil };
  expect(before.pitch).toBeCloseTo(0.022 * 0.67, 8);
  expect(spread("lmg", state, before)).toBeGreaterThan(weapons.lmg.spread.hip);
  c.step("a", state, [], 33);
  c.step("a", state, [], 66);
  const second = c.step("a", state, [], 100, () => 0.5);
  assert(second);
  const expected = castShot(state, 0, intent.pitch + before.pitch, false, [], 70);
  expect(second.point.z).toBeCloseTo(expected.point.z, 2);
  expect(second.point.z).toBeLessThan(first.point.z);
  expect(c.recoil.pitch).toBeGreaterThan(2 * before.pitch);
  const peak = c.recoil.pitch;
  for (let i = 0; i < 30; i++) recover(c.recoil);
  expect(c.recoil.heat).toBe(0);
  expect(c.recoil.pitch).toBeCloseTo(peak * 0.38);
  expect(displaced(0, -c.recoil.pitch, c.recoil).pitch).toBe(0);
  kick(c.recoil, "sniper", state, pitchLimits.max, 1);
  expect(displaced(Math.PI, pitchLimits.max, c.recoil).yaw).toBeLessThan(0);
  expect(displaced(0, pitchLimits.max, c.recoil).pitch).toBe(pitchLimits.max);
});
function trigger(id: Weapon, pitch: number, roll: number, type: "walker" | "boss" = "walker") {
  const c = new Combat(),
    e = createWalker(1, { x: 0.68, z: 6.9 }, 0, type);
  Object.assign(c.state, loaded(id));
  c.state.health = 1;
  c.state.levels.steal = 5;
  e.health = 1000;
  c.accept(
    { type: "fire", sessionId: "s", seq: 1, round: 1, tick: 0, pitch, yaw: 0 },
    "s",
    1,
    0,
    0,
  );
  let calls = 0;
  const shot = c.step("a", spawn(), [e], 0, () => (++calls === 4 ? roll : 0.5));
  return { c, e, shot, calls };
}
test("server variation and sniper instant outcome respect eligibility and effective healing", () => {
  expect(variation(0)).toBe(0.9);
  expect(variation(1)).toBe(1.1);
  expect(instantChance()).toBe(0.33);
  expect(instantChance(5)).toBe(0.48);
  expect(instantChance(6)).toBe(0.48);
  const { c, e, shot } = trigger("sniper", -0.018, 0.329);
  expect(shot?.hit).toEqual({ id: 1, zone: "head", damage: 1000, instant: true });
  expect(c.score).toMatchObject({ kills: 1, headshots: 1, damage: 1000 });
  expect(c.state.health).toBe(51);
  expect(e.health).toBe(0);
  expect(trigger("sniper", -0.018, 0.33).shot?.hit).toEqual({ id: 1, zone: "head", damage: 450 });
  const body = trigger("sniper", -0.14, 0);
  expect(body.shot?.hit).toEqual({ id: 1, zone: "body", damage: 150 });
  expect(body.e.stun).toBe(7);
  const boss = trigger("sniper", 0.02, 0, "boss");
  expect(boss.shot?.hit).toEqual({ id: 1, zone: "head", damage: 300 });
  expect(boss.e.stun).toBe(0);
  expect(body.calls).toBe(4);
  expect(boss.calls).toBe(4);
  expect(trigger("sniper", 0.6, 0).calls).toBe(3);
});
test("all eight close pellets resolve before a single bounded stagger and push", () => {
  const { e, c, shot } = trigger("shotgun", -0.018, 0.5);
  expect(shot?.hit).toEqual({ id: 1, zone: "head", damage: 256 });
  expect(c.score).toMatchObject({ shots: 8, hits: 8, damage: 256 });
  expect(Math.hypot(e.x - 0.68, e.z - 6.9)).toBeCloseTo(0.38);
  for (let i = 0; i < 7; i++) advanceWalkers([e], new Map(), i, 1);
  expect(e.stun).toBe(0);
  expect(e.immunity).toBe(60);
  expect(trigger("shotgun", -0.14, 0.5, "boss").e.z).toBe(6.9);
});
test("an early automatic press cannot fire after switching, including a forged modifier", () => {
  const c = new Combat(),
    p = spawn();
  select(c.state, loaded("smg"));
  const press: Intent = {
    sessionId: "s",
    round: 1,
    tick: 0,
    type: "fire",
    seq: 1,
    pitch: 0,
    yaw: 0,
  };
  for (const extra of [
    { recoil: 0 },
    { spread: 0 },
    { crouched: true },
    { instant: true },
    { meters: 0 },
  ])
    expect(c.accept({ ...press, ...extra }, "s", 1, 0, 0)).toBe(false);
  c.accept(press, "s", 1, 0, 0);
  for (let i = 0; i < 14; i++) {
    if (i % 3 === 2) c.accept({ ...press, type: "hold", seq: i + 2, tick: i }, "s", 1, i, i * 33);
    expect(c.step("a", p, [], i * 33)).toBeUndefined();
  }
  expect(c.state.magazine).toBe(35);
  expect(c.recoil).toEqual(steady());
});
test("shotgun push stops at the cabin and immunity blocks a second stagger", () => {
  const c = new Combat();
  Object.assign(c.state, loaded("shotgun"));
  const p = { ...spawn(), x: 2, z: 10.2 },
    e = createWalker(1, { x: 2.68, z: 6.15 }, 0, "walker", 10);
  for (let seq = 1; seq <= 2; seq++) {
    c.accept(
      {
        sessionId: "s",
        round: 1,
        tick: 0,
        seq,
        type: "fire",
        pitch: -0.14 - c.recoil.pitch,
        yaw: 0,
      },
      "s",
      1,
      0,
      0,
    );
    const hit = c.step("a", p, [e], 0, () => 0.5)?.hit;
    expect(hit?.damage).toBe(128);
    expect(e.z).toBeCloseTo(6.06);
    if (seq === 1) {
      expect(e.stun).toBe(7);
      for (let i = 0; i < 7; i++) advanceWalkers([e], new Map(), i, 1);
      for (let i = 1; i < 20; i++) c.step("a", p, [], i * 34);
    } else expect(e.stun).toBe(0);
  }
});
test("a solid blocks the sniper before the server can roll damage or an instant kill", () => {
  const c = new Combat();
  Object.assign(c.state, loaded("sniper"));
  const p = { ...spawn(), x: 2, z: 7.6 },
    e = createWalker(1, { x: 2.75, z: 2 });
  c.accept(
    { sessionId: "s", round: 1, tick: 0, seq: 1, type: "fire", pitch: -0.018, yaw: 0 },
    "s",
    1,
    0,
    0,
  );
  let calls = 0;
  expect(
    c.step("a", p, [e], 0, () => {
      calls++;
      return 0.5;
    })?.hit,
  ).toBeUndefined();
  expect(calls).toBe(3);
  expect(e.health).toBe(100);
  expect(e.stun).toBe(0);
});
