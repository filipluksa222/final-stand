import { expect, test } from "vitest";
import { Prediction } from "../src/client/game/sync.ts";
import { Combat } from "../src/server/combat.ts";
import { reward, transact } from "../src/server/economy.ts";
import { Field, rollDrop } from "../src/server/field.ts";
import { Simulation } from "../src/server/simulation.ts";
import { advanceWalkers, createWalker, type Walker } from "../src/server/walkers.ts";
import {
  advanceWeapon,
  effective,
  fire,
  loaded,
  reload,
  resolveDamage,
  select,
  weapons,
} from "../src/shared/combat.ts";
import { economy, type Item, roster } from "../src/shared/economy.ts";
import {
  categories,
  drops,
  grenades,
  prerequisite,
  throwing,
  types,
  upgrades,
} from "../src/shared/equipment.ts";
import { simulate, spawn } from "../src/shared/movement.ts";
import { accuracy, type Intent } from "../src/shared/protocol.ts";
import { encounter } from "./scenario.ts";

const intent: Intent = {
  sessionId: "s",
  round: 1,
  tick: 0,
  type: "throw",
  seq: 1,
  yaw: 0,
  pitch: 0,
};
function customer(
  solo = true,
  difficulty: import("../src/shared/protocol.ts").Difficulty = "normal",
) {
  const c = new Combat();
  c.wallet.balance = 100000;
  let seq = 0;
  function buy(item: Item, extra = {}) {
    return transact(
      c,
      economy.station,
      { type: "buy", item, sessionId: "s", round: 1, seq: ++seq, ...extra },
      "s",
      1,
      () => undefined,
      solo,
      difficulty,
      10,
      "intermission",
    );
  }
  return { c, s: c.state, buy };
}
test.each(categories)("orders for %s are ordered, priced and capped", (key) => {
  const { c, s, buy } = customer();
  const required = prerequisite(key);
  if (required) s.levels[required] = 5;
  const item = `upgrade-${key}` as const;
  expect(buy(item, { multiplier: 10 })).toBe("invalid");
  expect(buy(item, { seq: 1 })).toBe("invalid");
  c.wallet.balance = upgrades[key].price - 1;
  expect(buy(item)).toBe("poor");
  c.wallet.balance = 100000;
  for (let i = 0; i < 5; i++) {
    const before = c.wallet.balance;
    expect(buy(item)).toBe("bought");
    expect(before - c.wallet.balance).toBe(Math.round(upgrades[key].price * 1.5 ** i));
    expect(s.levels[key]).toBe(i + 1);
  }
  expect(buy(item)).toBe("invalid");
  expect(buy(item, { item: "upgrade-constructor" })).toBe("invalid");
  expect(buy(item, { item: ["selfRevive"] })).toBe("invalid");
});
test("existing and future weapons use the same levels without minting ammo or mutating definitions", () => {
  const { s, buy } = customer();
  const originals = structuredClone(weapons);
  expect(buy("smg")).toBe("bought");
  buy("upgrade-capacity");
  buy("upgrade-damage");
  expect(s).toMatchObject({ magazine: 35, reserve: 175, stowed: loaded("pistol") });
  reload(s);
  while (s.reload) advanceWeapon(s);
  expect(s).toMatchObject({ magazine: 39, reserve: 171 });
  if (s.stowed) select(s, s.stowed);
  expect(s.magazine).toBe(12);
  for (const id of roster) {
    const w = effective(id, s.levels);
    expect(w.damage).toBeCloseTo(originals[id].damage * 1.1);
    expect(w.capacity).toBe(Math.round(originals[id].capacity * 1.1));
    if (id !== "pistol" && id !== "smg") {
      while (s.switching) advanceWeapon(s);
      expect(buy(id)).toBe("bought");
      expect(s.magazine).toBe(w.capacity);
    }
  }
  expect(weapons).toEqual(originals);
});
test.each([1, 2, 3, 4, 5])(
  "level %i cadence carries fractional RPM and reload divides base duration",
  (level) => {
    for (const id of roster) {
      const { s } = customer();
      Object.assign(s, loaded(id), { magazine: 1000 });
      s.levels.fireRate = s.levels.reloadSpeed = level;
      const shots = [];
      for (let i = 0; i < 900; i++) {
        advanceWeapon(s);
        if (fire(s)) shots.push(i);
      }
      const rpm = weapons[id].rpm * (100 + 5 * level);
      expect(shots).toEqual(
        Array.from({ length: 1 + Math.floor((899 * rpm) / 180000) }, (_, i) =>
          Math.ceil((i * 180000) / rpm),
        ),
      );
      s.magazine = 0;
      reload(s);
      expect(s.reload).toBe(Math.ceil((weapons[id].reloadSeconds * 3000) / (100 + level * 10)));
    }
  },
);
test("Hard no refill on purchase, upgraded health and armor pricing and absorption", () => {
  const { c, s, buy } = customer(true, "hard");
  buy("upgrade-maxHealth");
  buy("upgrade-maxArmor");
  expect(s).toMatchObject({ health: 100, armor: 50 });
  const before = c.wallet.balance;
  buy("health");
  buy("armor");
  expect(before - c.wallet.balance).toBe(150);
  expect(resolveDamage(s, 20)).toEqual({ health: 112, armor: 53 });
});
test("reconciliation replays with the confirmed speed, stamina and recovery", () => {
  const prediction = new Prediction();
  const input = {
    yaw: 0,
    forward: 1,
    right: 0,
    sprint: false,
    aim: false,
    crouch: false,
    dodge: false,
  };
  const { s, buy } = customer();
  const state = spawn();
  prediction.predict(input, 1);
  buy("upgrade-moveSpeed");
  buy("upgrade-maxStamina");
  buy("upgrade-recovery");
  prediction.reconcile({ state, ack: 0, combat: s });
  expect(prediction.state.stamina).toBeCloseTo(100 + 13.8 / 30);
  expect(prediction.state.z).toBeCloseTo(11 - 4.2 / 30);
  simulate(state, input, undefined, s.levels);
  for (let i = 0; i < 29; i++) {
    simulate(state, input, undefined, s.levels);
    prediction.predict(input, 1);
  }
  expect(prediction.state).toEqual(state);
  expect(state.stamina).toBeCloseTo(113.8);
});
test("life steal accumulates only actual direct damage, including melee and excluding overkill", () => {
  const { s, c, buy } = customer();
  buy("upgrade-steal");
  buy("upgrade-maxHealth");
  s.health = 90;
  const e = createWalker(1, { x: 0, z: 10 });
  for (let i = 0; i < 15; i++) c.damage("a", e, 1, "body");
  expect(s.health).toBe(90);
  c.accept({ ...intent, type: "melee" }, "s", 1, 0, 0);
  c.step("a", spawn(), [e], 0);
  expect(s.health).toBe(90);
  c.damage("a", e, 29, "area");
  expect(c.damage("a", e, 500, "head")).toBe(1);
  expect(c.damage("a", e, 500, "head")).toBe(0);
  expect(s.health).toBe(90);
  expect(c.score).toMatchObject({ damage: 80, kills: 1, shots: 0, hits: 0 });
  s.health = 119;
  c.damage("a", createWalker(2, spawn()), 100, "body");
  expect(s.health).toBe(120);
});
test("shotgun casts count individually and misses never add hits", () => {
  const { c, buy, s } = customer();
  buy("shotgun");
  buy("upgrade-steal");
  s.health = 50;
  while (s.switching) advanceWeapon(s);
  c.accept({ ...intent, type: "fire", pitch: -0.14 }, "s", 1, 0, 0);
  c.step("a", spawn(), [createWalker(1, { x: 0.68, z: 6.9 }, 0, "walker", 2)], 0, () => 0.5);
  expect(c.score).toMatchObject({ hits: 8, shots: 8, damage: 128 });
  expect(s.health).toBe(51);
  expect(accuracy(c.score)).toBe(100);
  s.cooldown = 0;
  c.accept({ ...intent, type: "fire", seq: 2 }, "s", 1, 0, 0);
  c.step("a", spawn(), [], 0);
  expect(accuracy(c.score)).toBe(50);
});
test.each(types)(
  "%s inventory starts empty, caps at three and charges only for accepted throws",
  (type) => {
    const { s, buy, c } = customer();
    expect(s.grenades[type]).toBe(0);
    for (let i = 0; i < 3; i++) expect(buy(type)).toBe("bought");
    expect(buy(type)).toBe("invalid");
    expect(c.wallet.balance).toBe(100000 - 3 * grenades[type].price);
    const field = new Field();
    s.selected = type;
    for (let i = 0; i < 2; i++) field.launch("a", spawn(), s, intent);
    expect(s.grenades[type]).toBe(2);
    expect(field.snapshot().projectiles).toHaveLength(1);
  },
);

const center = { x: 0, z: 2.6 };
function scene() {
  const a = customer(false),
    b = customer(false),
    field = new Field(() => 0);
  const players = new Map([
    ["a", { state: spawn(), combat: a.c }],
    ["b", { state: spawn(), combat: b.c }],
  ]);
  const targets: Walker[] = [];
  function step(n = 1) {
    for (let i = 0; i < n; i++)
      field.step(players, targets, (enemy, id) => reward(enemy, id, players));
  }
  return { a, b, field, targets, step, players };
}
test("frag fuse, linear falloff, multi-kill, assists and exactly one reward per target", () => {
  const { a, b, field, targets, step } = scene();
  targets.push(
    createWalker(1, center),
    createWalker(2, { x: 1, z: 2.6 }),
    createWalker(3, { x: 2.5, z: 2.6 }, 0, "brute"),
  );
  for (const e of targets) b.c.damage("b", e, 10, "body");
  a.buy("frag");
  field.launch("a", spawn(), a.s, intent);
  step(59);
  expect(field.snapshot().projectiles[0]).toMatchObject({ ...center, remaining: 1 });
  expect(a.c.score.damage).toBe(0);
  step(3);
  expect(targets.map((e) => e.health)).toEqual([0, 0, 146.04]);
  expect(a.c.score).toMatchObject({ kills: 2, damage: 333.96, earnings: 60, shots: 0 });
  expect(b.c.score).toMatchObject({ assists: 2, earnings: 18 });
  expect(a.s.health).toBe(100);
});
test.each(types)("%s stops at cabin wall and cannot damage through it", (type) => {
  const { a, field, targets, step } = scene();
  a.buy(type);
  a.s.selected = type;
  field.launch("a", { x: 2, z: 6.6 }, a.s, intent);
  targets.push(createWalker(1, { x: 2, z: 4.9 }), createWalker(2, { x: 2, z: 6.3 }));
  step(30);
  expect(field.snapshot().projectiles[0]?.z).toBeGreaterThan(5.72);
  step(240);
  expect(targets[0]?.health).toBe(80);
  expect(targets[1]?.health).toBeLessThan(80);
});
test("overlap never doubles burn, incapacitated owner retains credit, and fire expires", () => {
  const { a, b, field, targets, step } = scene();
  targets.push(createWalker(1, center), createWalker(2, center, 0, "brute"));
  for (const [id, p] of [
    ["a", a],
    ["b", b],
  ] as const) {
    p.buy("incendiary");
    p.s.selected = "incendiary";
    field.launch(id, spawn(), p.s, intent);
  }
  a.s.health = 0;
  step(60 + 179);
  expect(field.snapshot().fires).toHaveLength(2);
  step();
  expect(field.snapshot().fires).toHaveLength(0);
  expect(targets[1]?.health).toBe(110);
  expect(a.c.score).toMatchObject({ kills: 1, damage: 320, earnings: 30 });
  expect(b.c.score.damage).toBe(0);
  expect(a.s.health).toBe(0);
});
test("projectiles and fires remain bounded even under continuous replenishment", () => {
  const { a, b, field, step } = scene();
  for (let i = 0; i < 20; i++) {
    for (const [id, p] of [
      ["a", a],
      ["b", b],
    ] as const) {
      p.buy("incendiary");
      p.s.selected = "incendiary";
      field.launch(id, spawn(), p.s, intent);
    }
    step(30);
    expect(field.snapshot().projectiles.length).toBeLessThanOrEqual(throwing.projectiles);
    expect(field.snapshot().fires.length).toBeLessThanOrEqual(throwing.fires);
  }
  expect(field.snapshot().fires).toHaveLength(throwing.fires);
});
test("shock interrupts wind-up for 90 ticks, then grants immunity and skips bosses", () => {
  const { a, targets, players, step, field } = scene();
  const e = createWalker(1, center, 0, "brute"),
    boss = createWalker(2, center, 0, "boss");
  e.windup = 1;
  targets.push(e, boss);
  a.s.selected = "shock";
  function shock() {
    a.buy("shock");
    field.launch("a", spawn(), a.s, intent);
  }
  shock();
  step(60);
  expect(e).toMatchObject({ health: 290, stun: 90, windup: 0 });
  expect(boss).toMatchObject({ health: 4940, stun: 0 });
  for (let i = 0; i < 90; i++) advanceWalkers([e], players, i, 1);
  expect(e).toMatchObject({ ...center, immunity: 60, stun: 0 });
  shock();
  step(60);
  expect(e.stun).toBe(0);
  advanceWalkers([e], players, 91, 1);
  expect(e.behavior).toBe("chase");
});
test("one roll partitions all fifteen outcomes and loot expires at exactly 45 seconds", () => {
  const rolls = Array.from({ length: 1000 }, (_, i) => rollDrop((i + 0.5) / 1000));
  expect(
    rolls.reduce<Record<string, number>>((counts, v) => {
      const key = v ?? "none";
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {}),
  ).toEqual({
    ammo: 48,
    health: 30,
    money: 30,
    armor: 10,
    grenade: 15,
    largeAmmo: 2,
    medical: 2,
    adrenaline: 7,
    doubleCash: 1,
    rapidFire: 2,
    unlimitedAmmo: 4,
    instantReload: 2,
    damageBoost: 5,
    instantKill: 1,
    none: 841,
  });
  const { field, step } = scene();
  for (let i = 0; i < 40; i++) field.drop(center, 0);
  step(1349);
  expect(new Set(field.snapshot().loot.map((item) => item.id)).size).toBe(drops.limit);
  step();
  expect(field.snapshot().loot).toEqual([]);
});
test("first eligible player wins once, unusable drops stay, upgraded ammo and healing respect caps", () => {
  const { a, b, field, step } = scene();
  field.drop(spawn(), 0);
  field.drop(spawn(), 0.05);
  field.drop(spawn(), 0.08);
  step(2);
  expect(a.c.score.earnings).toBe(75);
  expect(b.c.score.earnings).toBe(0);
  expect(field.snapshot().loot).toHaveLength(2);
  b.buy("upgrade-capacity");
  b.buy("upgrade-maxHealth");
  b.s.health = 100;
  b.s.reserve = 0;
  step();
  expect(b.s.reserve).toBe(13);
  expect(b.s.health).toBe(120);
  expect(field.snapshot().loot).toEqual([]);
  a.s.health = 0;
  b.s.reserve = 95;
  field.drop(spawn(), 0);
  step();
  expect(b.s.reserve).toBe(96);
});

function cabin(ids = ["a"]) {
  const sim = new Simulation(
    { ...encounter, firstWave: 2, counts: [1, 1], spawnDelay: 3000 },
    () => 0,
  );
  sim.start(ids, 0);
  let now = 0,
    seq = 0;
  function step(n = 1) {
    for (let i = 0; i < n; i++) {
      now += 1000 / 30;
      sim.update(now);
    }
    return sim.snapshot("s");
  }
  function buy(item: Item) {
    return sim.transact(
      "a",
      { sessionId: "s", round: sim.round, seq: ++seq, type: "buy", item },
      "s",
    );
  }
  function send(type: Intent["type"], extra = {}) {
    return sim.combat(
      "a",
      { ...intent, round: sim.round, seq: ++seq, type, tick: sim.tick, ...extra },
      "s",
      now,
    );
  }
  expect(buy("upgrade-recovery")).toBe("unavailable");
  for (let i = 1; i <= 80; i++) {
    sim.input(
      "a",
      {
        round: 1,
        seq: i,
        yaw: 0,
        forward: 1,
        right: 0,
        crouch: false,
        dodge: false,
        aim: false,
        sprint: false,
      },
      now,
    );
    step();
  }
  sim.clearInput();
  // Fund through ordinary pickup processing.
  const pos = sim.snapshot("s").players.a?.state;
  if (!pos) throw Error("missing player");
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 20; i++) sim.field.drop(pos, 0.08);
    step();
  }
  return { sim, buy, step, send, pos };
}
test.each(["toxic", "boss", "walker"])(
  "solo %s lethal damage resolves once before game over",
  (source) => {
    const { sim, buy, step, pos } = cabin();
    expect(buy("selfRevive")).toBe("bought");
    expect(buy("selfRevive")).toBe("invalid");
    buy("upgrade-maxHealth");
    buy("smg");
    function lethal() {
      for (let i = 0; i < 24; i++) {
        if (source === "toxic") sim.waves.hazards.push({ id: i, x: pos.x, z: pos.z, remaining: 1 });
        else
          sim.waves.active.push({
            ...createWalker(i + 2, pos, 0, source === "boss" ? "boss" : "walker"),
            target: "a",
            windup: 1,
            rethink: 9999,
            behavior: source === "boss" ? "area" : "attack",
          });
      }
      const result = step();
      sim.waves.active.splice(1);
      return result;
    }
    const fallen = lethal();
    expect(fallen.players.a).toMatchObject({
      life: "downed",
      bleed: 90,
      combat: { health: 0, selfRevive: false },
    });
    expect(buy("selfRevive")).toBe("unavailable");
    expect(step(89).players.a?.bleed).toBe(1);
    const saved = step();
    expect(saved.run.phase).toBe("active");
    expect(saved.players.a).toMatchObject({
      life: "alive",
      balance: 1375,
      combat: { health: 60, weapon: "smg", selfRevive: false, levels: { maxHealth: 1 } },
      protection: 90,
      score: { selfRevives: 1, deaths: 0 },
    });
    step(89);
    expect(lethal().players.a).toMatchObject({ protection: 0, combat: { health: 60 } });
    const lost = lethal();
    expect(lost.run.phase).toBe("over");
    expect(lost.players.a?.score).toMatchObject({ deaths: 1, selfRevives: 1 });
  },
);
test("co-op refuses self-revive and retains equipment on paid respawn", () => {
  const { buy, sim, step, pos } = cabin(["a", "b"]);
  expect(buy("selfRevive")).toBe("invalid");
  for (const item of [
    "upgrade-maxHealth",
    "upgrade-maxArmor",
    "upgrade-maxStamina",
    "shock",
    "smg",
  ] as const)
    expect(buy(item)).toBe("bought");
  for (let i = 0; i < 24; i++) sim.waves.hazards.push({ id: i, x: pos.x, z: pos.z, remaining: 1 });
  expect(step().players.a?.life).toBe("downed");
  for (const enemy of sim.waves.active) enemy.health = 0;
  expect(step().players.a).toMatchObject({
    life: "alive",
    combat: {
      health: 90,
      armor: 20,
      grenades: { shock: 1 },
      weapon: "smg",
      levels: { maxHealth: 1 },
    },
    state: { stamina: 120 },
    score: { deaths: 1 },
  });
});
test("throw validation, frozen active equipment across input rounds and clean new session", () => {
  const { sim, step, send, buy } = cabin();
  buy("incendiary");
  buy("incendiary");
  buy("selfRevive");
  expect(send("cycle")).toBe(true);
  for (const extra of [
    { origin: spawn() },
    { seq: 1 },
    { round: 0 },
    { pitch: 2 },
    { yaw: NaN },
    { sessionId: "wrong" },
  ])
    expect(send("throw", extra)).toBe(false);
  expect(send("throw")).toBe(true);
  expect(send("throw")).toBe(false);
  step();
  send("throw");
  expect(step(60).fires).toHaveLength(1);
  send("throw");
  sim.field.drop(center, 0);
  const old = step();
  expect(old.projectiles).toHaveLength(1);
  expect(old.players.a?.combat.grenades.incendiary).toBe(0);
  sim.clearInput();
  sim.start(["a"], 50000);
  expect(sim.snapshot("s")).toEqual({ ...old, round: 2 });
  const fresh = new Simulation(encounter);
  fresh.start(["a"], 0);
  expect(fresh.snapshot("next")).toMatchObject({
    fires: [],
    loot: [],
    projectiles: [],
    players: {
      a: { combat: { selfRevive: false, selected: "frag", grenades: { incendiary: 0 } } },
    },
  });
});
test("real kills drop loot once, retained during intermission and cleared on next wave", () => {
  const sim = new Simulation({ ...encounter, combatRandom: () => 0.5 }, () => 0.08);
  sim.start(["a"], 0);
  let now = 0;
  for (let i = 0; i < 8; i++) {
    sim.combat(
      "a",
      { ...intent, type: "fire", tick: sim.tick, seq: i + 1, pitch: -0.14 - i * 0.031 * 0.38 },
      "s",
      now,
    );
    for (let j = 0; j < 15; j++) {
      now += 1000 / 30;
      sim.update(now);
    }
  }
  expect(sim.snapshot("s").loot).toHaveLength(1);
  expect(sim.ready("a", 1, 1)).toBe(true);
  sim.update(now + 34);
  expect(sim.snapshot("s").loot).toEqual([]);
});

test("server and prediction agree on upgraded sprint with a replay after purchase", () => {
  const { sim, buy, step } = cabin();
  buy("upgrade-moveSpeed");
  buy("upgrade-maxStamina");
  const sample = sim.snapshot("s").players.a;
  if (!sample) throw Error("missing player");
  expect(sample.state.stamina).toBe(100);
  const prediction = new Prediction();
  prediction.reset(sample);
  const command = prediction.predict(
    { yaw: 0, forward: 1, right: 0, crouch: false, dodge: false, sprint: true, aim: false },
    1,
  );
  expect(sim.input("a", { ...command, speed: 9 }, (sim.tick * 1000) / 30)).toBe(false);
  expect(sim.input("a", command, (sim.tick * 1000) / 30)).toBe(true);
  prediction.reconcile(sample);
  expect(step().players.a?.state).toEqual(prediction.state);
  expect(sample.state.z - prediction.state.z).toBeCloseTo((6.5 * 1.05) / 30);
});

test("loot stays on the reachable side of cover and cannot be collected through it", () => {
  const { field, players, step, a } = scene();
  field.drop({ x: 3, z: 6.02 }, 0.08);
  field.drop({ x: 3, z: 6.25 }, 0.08);
  const item = field.snapshot().loot[0];
  if (!item) throw Error("missing drop");
  expect(item.z).toBeGreaterThan(5.72);
  const player = players.get("a");
  if (!player) throw Error("missing player");
  player.state.x = 3;
  player.state.z = 5.1;
  step();
  expect(a.c.score.earnings).toBe(0);
  expect(field.snapshot().loot[0]?.id).toBe(item.id);
  player.state.z = 6.1;
  step();
  expect(a.c.score.earnings).toBe(150);
});

test("lethal clearing tick still credits solo completion and preserves protection", () => {
  const { sim, buy, step, pos, send } = cabin();
  buy("selfRevive");
  buy("frag");
  for (let i = 0; i < 24; i++) sim.waves.hazards.push({ id: i, x: pos.x, z: pos.z, remaining: 1 });
  for (const enemy of sim.waves.active) enemy.health = 0;
  expect(step().players.a?.life).toBe("downed");
  const clear = step(90);
  expect(clear.run.phase).toBe("intermission");
  expect(clear.players.a).toMatchObject({
    balance: 3375,
    protection: 90,
    score: { selfRevives: 1, deaths: 0 },
  });
  send("throw");
  const next = step();
  expect(next.players.a).toMatchObject({ protection: 89, combat: { grenades: { frag: 1 } } });
  expect(next.projectiles).toEqual([]);
});
