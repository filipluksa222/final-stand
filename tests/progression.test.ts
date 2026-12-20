import assert from "node:assert/strict";
import { Scene } from "three";
import { expect, test } from "vitest";
import { controls } from "../src/client/game/input.ts";
import { RemoteBuffer, ShotFacing } from "../src/client/game/sync.ts";
import { character } from "../src/client/rendering/character.ts";
import { reloadLabel } from "../src/client/rendering/participants.ts";
import { money, translate } from "../src/client/ui/language.ts";
import { Combat } from "../src/server/combat.ts";
import { transact } from "../src/server/economy.ts";
import { Field } from "../src/server/field.ts";
import { Simulation } from "../src/server/simulation.ts";
import { createWalker } from "../src/server/walkers.ts";
import { scheduled } from "../src/server/waves.ts";
import {
  advanceWeapon,
  effective,
  equip,
  loaded,
  reload,
  resolveDamage,
  select,
  slots,
  weapons,
} from "../src/shared/combat.ts";
import {
  economy,
  type Item,
  price,
  purchaseLimit,
  purchases,
  quote,
  roster,
  unlock,
  waveReward,
} from "../src/shared/economy.ts";
import { difficultyFactors, enemyHealth, scaling } from "../src/shared/enemies.ts";
import { categories, drops, prerequisite, selfRevive, tierTwo } from "../src/shared/equipment.ts";
import { kick, profiles, spread, steady } from "../src/shared/handling.ts";
import { simulate, spawn } from "../src/shared/movement.ts";
import { difficulties } from "../src/shared/protocol.ts";
import { opening } from "./opening-probe.ts";
import { gaitReport, trace } from "./walk-probe.ts";

const shop = { difficulty: "normal", phase: "intermission", wave: 10 } as const;
function fixture() {
  const c = new Combat(),
    s = c.state;
  c.wallet.balance = 5000000;
  let seq = 0;
  function buy(item: Item, count = 1) {
    return transact(
      c,
      economy.station,
      { type: "buy", item, count, sessionId: "s", round: 1, seq: ++seq },
      "s",
      1,
      () => undefined,
      true,
      "normal",
      10,
      "intermission",
    );
  }
  return { s, c, buy };
}
test.each(difficulties)(
  "%s prices round once and every unlock applies in the preceding break",
  (difficulty) => {
    const active = { ...shop, difficulty, phase: "active" } as const;
    const s = equip();
    const factor = { easy: 0.85, normal: 1, hard: 1.25, nightmare: 1.5 }[difficulty];
    for (const weapon of roster) {
      if (weapon === "pistol") continue;
      const wave = unlock(weapon, difficulty) - 1;
      expect(quote(s, weapon, true, { ...active, wave })).toBeUndefined();
      expect(quote(s, weapon, true, { ...shop, wave, difficulty })?.cost).toBe(
        Math.round(weapons[weapon].price * factor),
      );
      expect(quote(s, weapon, true, { ...active, wave: wave + 1 })?.cost).toBe(
        Math.round(weapons[weapon].price * factor * 1.25),
      );
    }
    expect(quote(s, "selfRevive", true, active)?.cost).toBe(selfRevive.price[difficulty] * 1.25);
    expect(quote(s, "selfRevive", false, active)).toBeUndefined();
    s.levels.fireRate = 3;
    expect(quote(s, "upgrade-fireRate", true, active)?.cost).toBe(
      Math.round(600 * 1.5 ** 3 * factor * 1.25),
    );
    expect(price(2, active)).toBe(Math.round(2 * factor * 1.25));
  },
);
test("owned primaries can be reselected from either slot with independent ammo and shared cooldown", () => {
  const { s, c, buy } = fixture();
  expect(buy("smg")).toBe("bought");
  expect(buy("ar")).toBe("invalid");
  while (s.switching) advanceWeapon(s);
  s.magazine = 4;
  s.reserve = 14;
  s.cooldown = 40;
  reload(s);
  expect(buy("ar")).toBe("bought");
  expect(s.reload).toBe(0);
  expect(s.cooldown).toBe(40);
  while (s.switching) advanceWeapon(s);
  assert(s.stowed);
  select(s, s.stowed);
  while (s.switching) advanceWeapon(s);
  const before = c.wallet.balance;
  expect(buy("smg")).toBe("bought");
  expect(s).toMatchObject({
    weapon: "smg",
    magazine: 4,
    reserve: 14,
    stowed: loaded("pistol"),
    locker: [loaded("ar")],
  });
  expect(c.wallet.balance).toBe(before);
  expect(s.cooldown).toBeGreaterThan(0);
  expect(s.switching).toBe(9);
});
test("bulk quotes bill actual rounds, packs and grenades, reject forged quantities and overdrafts", () => {
  const { s, c, buy } = fixture();
  s.reserve = 70;
  s.armor = 21;
  for (const n of [0, 1.5, NaN, Infinity, -1, 21]) expect(buy("ammo-pistol", n)).toBe("invalid");
  expect(buy("armor", 2)).toBe("invalid");
  expect(buy("reserve-smg")).toBe("invalid");
  c.wallet.balance = 12;
  expect(buy("ammo-pistol", 3)).toBe("poor");
  expect(s.reserve).toBe(70);
  c.wallet.balance = 1000;
  expect(buy("ammo-pistol", 3)).toBe("bought");
  expect(s.reserve).toBe(96);
  expect(buy("armor")).toBe("bought");
  expect(s.armor).toBe(46);
  expect(buy("armor")).toBe("bought");
  expect(s.armor).toBe(50);
  expect(buy("frag", 8)).toBe("bought");
  expect(s.grenades.frag).toBe(3);
  expect(c.wallet.balance).toBe(1000 - 13 - 116 - 450);
});
test("all 155 upgrades are purchasable exactly once per level, reserve grants no rounds", () => {
  const { s, buy } = fixture();
  for (const weapon of roster) {
    if (weapon !== "pistol") expect(buy(weapon)).toBe("bought");
    while (s.switching) advanceWeapon(s);
    for (let i = 0; i < 5; i++) expect(buy(`reserve-${weapon}`)).toBe("bought");
    expect(buy(`reserve-${weapon}`)).toBe("invalid");
    expect(s.reserve).toBe(weapons[weapon].reserve);
  }
  expect(slots(s)).toHaveLength(6);
  expect(effective("sniper", s.levels, s.reserveLevels?.sniper).reserve).toBe(100);
  for (const key of categories) {
    for (let i = 0; i < 5; i++) expect(buy(`upgrade-${key}`)).toBe("bought");
    expect(buy(`upgrade-${key}`)).toBe("invalid");
  }
  expect(purchases(s)).toBe(155);
  expect(purchaseLimit).toBe(155);
  expect(buy("shock", 20)).toBe("bought");
  expect(s.grenades.shock).toBe(8);
  expect(effective("smg", s.levels).capacity).toBe(70);
});
test.each(Object.keys(tierTwo) as (keyof typeof tierTwo)[])(
  "%s needs just its matching category and a break",
  (key) => {
    const state = equip(),
      req = prerequisite(key);
    assert(req);
    state.levels[req] = 4;
    const item = `upgrade-${key}` as const;
    expect(quote(state, item, true, shop)).toBeUndefined();
    state.levels[req] = 5;
    expect(quote(state, item, true, { ...shop, phase: "active" })).toBeUndefined();
    expect(quote(state, item, true, shop)?.cost).toBe(tierTwo[key].price);
  },
);
test("stacking keeps damage positive and only accelerates stationary reload ticks", () => {
  const s = equip();
  Object.assign(s.levels, {
    resistance: 5,
    secondWind: 5,
    reinforced: 5,
    maxArmor: 5,
    maxHealth: 5,
    tactical: 5,
    reloadSpeed: 5,
    quickDraw: 5,
  });
  s.health = 50;
  s.armor = 100;
  expect(resolveDamage(s, 100)).toEqual({ health: 38, armor: 52 });
  expect(resolveDamage(s, 1).health).toBe(49);
  s.health = 51;
  expect(resolveDamage(s, 100)).toEqual({ health: 35, armor: 36 });
  s.magazine = 1;
  reload(s);
  expect(s.reload).toBe(20);
  advanceWeapon(s);
  expect(s.reload).toBeCloseTo(18.6);
  advanceWeapon(s, "walk");
  expect(s.reload).toBeCloseTo(18.6 - 1 / 1.3);
  s.cooldown = 30;
  select(s, loaded("smg"));
  expect([s.switching, s.cooldown]).toEqual([6, 30]);
});
test("recoil and growth multiply independently, precision scales the entire cone", () => {
  const p = spawn(),
    s = equip(),
    r = { ...steady(), heat: 4 };
  Object.assign(s.levels, { recoilControl: 5, precision: 5, stabilizer: 5 });
  expect(spread("smg", p, r, s.levels)).toBeCloseTo(spread("smg", p, r) * 0.7, 8);
  kick(r, "smg", p, 0, 1, s.levels);
  expect(r.pitch).toBeCloseTo(profiles.smg.up * 0.6 * (1 + 4 * 0.75 * profiles.smg.growth), 8);
});
test("server rolls determine body criticals, head bonuses, Deadeye and kill healing", () => {
  function shoot(pitch: number, roll: number) {
    const c = new Combat(),
      e = createWalker(1, { x: 0.68, z: 6.9 });
    e.health = 1000;
    c.state.health = 40;
    Object.assign(c.state, loaded("sniper"));
    Object.assign(c.state.levels, { critical: 5, deadeye: 5, overkill: 5, bloodlust: 5 });
    c.accept(
      { sessionId: "s", round: 1, tick: 0, type: "fire", seq: 1, pitch, yaw: 0 },
      "s",
      1,
      0,
      0,
    );
    const rolls = [0.5, 0.5, 0.5, roll];
    const shot = c.step("a", spawn(), [e], 0, () => rolls.shift() ?? 0.5);
    return [shot?.hit?.damage, c.state.health];
  }
  expect(shoot(-0.14, 0.19)).toEqual([225, 40]);
  expect(shoot(-0.14, 0.2)).toEqual([150, 40]);
  expect(shoot(-0.018, 0.47)).toEqual([1000, 50]);
  expect(shoot(-0.018, 0.48)).toEqual([562.5, 40]);
});
test.each(difficulties)(
  "%s ordinary linear scaling, first clear, sustainable five-wave budgets",
  (difficulty) => {
    const base = difficultyFactors[difficulty],
      n = difficulties.indexOf(difficulty) + 1;
    for (const wave of [1, 2, 10]) {
      const f = scaling(wave, difficulty);
      expect(f.health).toBeCloseTo(base.health * (1 + (wave - 1) * 0.005 * (n + 1)));
      expect(f.damage).toBeCloseTo(base.damage * (1 + (wave - 1) * 0.01 * n));
    }
    expect(waveReward(1)).toBe(169);
    for (const solo of [true, false])
      for (const save of [true, false])
        for (const accuracy of [0.65, 0.8])
          for (const p of opening(difficulty, solo, accuracy, save, 301)) {
            expect(p.unfunded).toBe(0);
            expect(p.primary).toBeGreaterThan(1);
            expect(p.funds).toBeGreaterThanOrEqual(0);
          }
  },
);
test("boss cohorts, hit points, priority and saturated loot stacks remain bounded", () => {
  for (let k = 1; k <= 7; k++) {
    expect(enemyHealth("boss", k * 10, "normal")).toBe(5000 + 1250 * (k - 1));
    expect(scheduled(k * 10, Math.ceil(k / 2) - 1)).toBe("boss");
    expect(scheduled(k * 10, Math.ceil(k / 2))).not.toBe("boss");
  }
  expect(Number.isSafeInteger(enemyHealth("boss", Number.MAX_SAFE_INTEGER, "nightmare"))).toBe(
    true,
  );
  const field = new Field(),
    c = new Combat(),
    players = new Map([["a", { state: spawn(), combat: c }]]);
  for (let i = 0; i < drops.limit; i++) field.drop(spawn(), 0);
  for (let i = 0; i < 18; i++) field.drop(spawn(), i < 17 ? 0 : 1, true);
  expect(field.snapshot().loot).toHaveLength(drops.limit);
  expect(field.snapshot().loot.some((d) => d.type === "health")).toBe(true);
  for (let i = 0; i < 30; i++) field.step(players, [], () => {});
  expect(c.score.earnings).toBe(18 * 250);
});
test.each([false, true])(
  "walk, brief Shift, walk with jitter %s and a real wall stop",
  (jitter) => {
    for (const coop of [false, true])
      for (const start of ["fresh", "idle", "spawn", "pause", "reconnect"]) {
        const { frames, ticks } = trace("open", coop, jitter, start);
        const walking = ticks.filter((t) => t.ms > 180);
        expect(
          walking.every((t) => t.dz > 0 && t.forward === 1 && !t.stale && t.ack <= t.received),
        ).toBe(true);
        expect(walking.some((t) => t.mode === "sprint")).toBe(true);
        expect(walking.at(-1)?.mode).toBe("walk");
        expect(
          frames.every((f, i) => {
            const prev = frames[i - 1];
            return (
              !prev ||
              f.ms < 180 ||
              (f.phase > prev.phase && f.rendered < prev.rendered && f.camera < prev.camera)
            );
          }),
        ).toBe(true);
      }
    const stop = trace("blocked", false, jitter, "fresh");
    expect(stop.ticks.at(-1)?.z).toBeCloseTo(6.08);
    expect(stop.frames.every((f) => f.rendered >= 6.08 - 1e-8)).toBe(true);
  },
);
test("directional speeds, sprint cost, dodge and remote animation retain camera facing", () => {
  for (const sprint of [true, false])
    for (const [forward, right, factor] of [
      [1, 0, 1],
      [-1, 0, 0.7],
      [0, 1, 0.9],
      [0, -1, 0.9],
      [-1, 1, Math.sqrt(0.65)],
    ] as const) {
      const p = spawn(),
        s = equip();
      s.levels.endurance = 5;
      s.levels.moveSpeed = 5;
      const input = { forward, right, yaw: 0, dodge: false, sprint, crouch: false, aim: false };
      for (let i = 0; i < 30; i++) simulate(p, input, [], s.levels);
      expect(p.yaw).toBe(0);
      expect(Math.hypot(p.x, p.z - 11)).toBeCloseTo((sprint ? 6.5 : 4) * factor * 1.25);
      expect(p.stamina).toBeCloseTo(sprint ? 88.75 : 100);
      const buffer = new RemoteBuffer();
      buffer.push(p, 1);
      const remote = buffer.sample(2);
      assert(remote);
      const model = character(new Scene());
      model.pose(remote, 0, 0, 1);
      model.root.position.set(remote.x * 0.1, 0, (remote.z - 11) * 0.1);
      model.pose(remote, 0.1, 0, 1);
      const thigh = model.root.children[0]?.children.find((part) => part.position.x === 0.119);
      assert(thigh);
      if (right) expect(Math.sign(thigh.rotation.z)).toBe(right);
      if (forward) {
        const knee = thigh.children[0];
        assert(knee);
        const point = knee.localToWorld(knee.position.clone().set(0, -0.34, 0));
        expect(Math.sign(model.root.position.z - point.z)).toBe(forward);
      }
      model.dispose();
      const old = p.stamina;
      simulate(p, { ...input, dodge: true }, [], s.levels);
      expect(old - p.stamina).toBeCloseTo(18.75);
    }
});
test("toggle edges, Ctrl precedence, reset, burst turn, localized reload cycle and currency", () => {
  const keys = controls();
  keys.key("KeyC", true);
  keys.key("KeyC", true);
  keys.key("KeyC", false);
  expect(keys.input.crouch).toBe(true);
  keys.key("ControlRight", true);
  keys.key("KeyC", true);
  expect(keys.input.crouch).toBe(true);
  keys.key("ControlRight", false);
  expect(keys.input.crouch).toBe(false);
  keys.key("KeyC", false);
  keys.key("KeyC", true);
  keys.reset();
  expect(keys.input.crouch).toBe(false);
  const f = new ShotFacing();
  f.reset(0);
  f.fire(1, 0);
  f.sample(0, 50);
  f.fire(1, 66);
  expect(f.sample(0, 100)).toBeCloseTo(1);
  for (const lang of ["en", "hr"] as const) {
    const label = lang === "en" ? "RELOADING" : "PUNJENJE";
    expect([0, 8, 9, 18, 27, 36].map((t) => reloadLabel(translate(lang).reloading, t))).toEqual([
      label,
      label,
      `${label}.`,
      `${label}..`,
      `${label}...`,
      label,
    ]);
  }
  expect(money("en", 12500)).toBe("€12,500");
  expect(money("hr", 12500)).toMatch(/^12\.500\s€$/);
});
test("solo delay excludes targets and inputs and freezes across a new connection round", () => {
  const sim = new Simulation();
  sim.start(["a"], 0);
  const [saved] = sim.boundaries();
  assert(saved);
  saved.combat.selfRevive = true;
  saved.combat.health = 1;
  saved.combat.armor = 0;
  saved.completed = 1;
  const run = new Simulation();
  run.start(["a"], 0, "normal", saved);
  run.ready("a", 1, 1);
  run.update(34);
  run.waves.hazards.push({ ...spawn(), id: 77, remaining: 1 });
  run.update(67);
  expect(run.snapshot("s").players.a?.bleed).toBe(90);
  run.clearInput();
  run.start(["a"], 10000);
  expect(run.input("a", { ...controls().input, round: 2, seq: 1 }, 10001)).toBe(false);
  for (let i = 1; i <= 89; i++) run.update(10000 + (i * 1000) / 30);
  expect(run.waves.active.every((e) => !e.target)).toBe(true);
  expect(run.snapshot("s").players.a?.bleed).toBe(1);
  run.update(13000);
  expect(run.snapshot("s").players.a).toMatchObject({
    life: "alive",
    protection: 90,
    score: { selfRevives: 1, deaths: 0 },
  });
});

test("the HUD tracks the most imminent boss impact even if another boss spawned first", () => {
  const sim = new Simulation();
  sim.start(["a"], 0);
  const first = createWalker(11, { x: 1, z: 0 }, 0, "boss");
  const next = createWalker(12, { x: -1, z: 0 }, 0, "boss");
  first.windup = 42;
  next.windup = 12;
  sim.waves.active.push(first, next);
  expect(sim.snapshot("boss")).toMatchObject({ warningBoss: 12, bossWindup: 12 });
  next.windup = 0;
  expect(sim.snapshot("boss")).toMatchObject({ warningBoss: 11, bossWindup: 42 });
});

test.each([30, 60, 90, 120, 144, 165, 240, 0])(
  "ground contact and continuous gait at %i Hz (0 = irregular)",
  (hz) => {
    for (const action of [
      "walk",
      "shift",
      "ctrl",
      "A",
      "D",
      "S",
      "toggle",
      "hold",
      "diagonal",
      "leftDiagonal",
      "combat",
    ]) {
      const { frames, ticks } = trace(
        "open",
        false,
        !hz,
        "fresh",
        hz,
        action,
        action === "walk" ? 10000 : 2200,
      );
      const metrics = gaitReport(frames);
      expect(metrics.floating).toBe(0);
      expect(metrics.low).toBeGreaterThan(0.0999);
      expect(metrics.phase).toBeLessThan(1.7);
      if (hz >= 144) expect(metrics.transition).toBeLessThan(0.2);
      if (action === "walk") {
        expect(metrics.speed).toBeCloseTo(4, 1);
        expect(ticks.every((t) => t.mode !== "sprint")).toBe(true);
      }
      if (action === "combat") {
        expect(frames.at(-1)?.shots).toBe(1);
        expect(frames.some((f) => f.reload > 0)).toBe(true);
      }
      if (["ctrl", "hold", "toggle"].includes(action))
        expect(frames.some((f) => f.crouched)).toBe(true);
    }
  },
);

test.each([30, 60, 90, 120, 144, 165, 240, 0])(
  "walking boots alternate without simultaneous dwell at %i Hz",
  (hz) => {
    const { frames, ticks } = trace("open", false, !hz, "fresh", hz, "walk", 10000);
    const metrics = gaitReport(frames);
    expect(metrics.contacts).toBeGreaterThan(30);
    expect(metrics.plantedSpeed).toBeLessThan(0.001);
    expect(metrics.slow).toBe(0);
    expect(ticks.filter((t) => t.ms > 500).every((t) => t.mode === "walk" && t.dz > 0)).toBe(true);
    let plant = 0;
    for (const [i, f] of frames.entries()) {
      const prev = frames[i - 1];
      if (!prev || prev.ms < 500) continue;
      if (
        f.phase <= prev.phase ||
        f.mode !== "walk" ||
        f.camera >= prev.camera ||
        f.rendered >= prev.rendered
      )
        throw Error(`Interrupted walk at ${f.ms} ms`);
      if (Math.floor(f.phase / Math.PI) !== Math.floor(prev.phase / Math.PI)) {
        if (plant && hz) expect(Math.abs(f.ms - plant - Math.PI * 100)).toBeLessThan(1000 / hz + 2);
        plant = f.ms;
      }
    }
  },
);

test.each(["corridor", "exhaust"])(
  "30 seconds holding W through both doors and turns · %s",
  (action) => {
    const { frames, ticks } = trace("open", false, false, "fresh", 144, action, 30000);
    expect(ticks.filter((t) => t.ms > 200).every((t) => t.forward === 1 && t.mode !== "idle")).toBe(
      true,
    );
    expect(frames.every((f, i) => f.phase >= (frames[i - 1]?.phase ?? 0))).toBe(true);
    expect(frames.some((f) => f.rendered < -6)).toBe(true);
    expect(frames.at(-1)?.phase).toBeGreaterThan(290);
    if (action === "exhaust") {
      const modes = ticks.map((t) => t.mode).filter((m, i) => m !== ticks[i - 1]?.mode);
      expect(modes.slice(1, 4)).toEqual(["sprint", "walk", "sprint"]);
    }
  },
);
