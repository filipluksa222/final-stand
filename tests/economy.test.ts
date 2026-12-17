import { expect, test } from "vitest";
import { Combat } from "../src/server/combat.ts";
import { reward, transact } from "../src/server/economy.ts";
import { Simulation } from "../src/server/simulation.ts";
import { createWalker } from "../src/server/walkers.ts";
import {
  advanceWeapon,
  fire,
  loaded,
  reload,
  select,
  type Weapon,
  weapons,
} from "../src/shared/combat.ts";
import { economy, roster } from "../src/shared/economy.ts";
import { spawn } from "../src/shared/movement.ts";
import type { Intent } from "../src/shared/protocol.ts";
import { encounter } from "./scenario.ts";

function fixture(weapon: Weapon = "pistol") {
  const combat = new Combat(),
    p = spawn();
  if (weapon !== "pistol") {
    select(combat.state, loaded(weapon));
    while (combat.state.switching) advanceWeapon(combat.state);
  }
  let tick = 0,
    seq = 0;
  function send(type: Intent["type"], { duplicate = false, observed = tick } = {}) {
    const intent = {
      type,
      seq: duplicate ? seq : ++seq,
      tick: observed,
      sessionId: "s",
      round: 1,
      yaw: 0,
      pitch: -0.14,
    };
    return combat.accept(intent, "s", 1, tick, (tick * 1000) / 30);
  }
  function step(targets: ReturnType<typeof createWalker>[] = []) {
    return combat.step("a", p, targets, (++tick * 1000) / 30, () => 0.5);
  }
  return { combat, state: combat.state, p, step, send };
}

test.each(roster)(
  "%s follows the configured tick cadence and transfers only missing ammo",
  (weapon) => {
    const { state, send, step } = fixture(weapon);
    const w = weapons[weapon];
    const ticks: number[] = [];
    for (let i = 0; i < 60; i++) {
      if (!i || w.trigger === "semi") send("fire");
      else if (i % 4 === 0) {
        expect(send("hold")).toBe(true);
        expect(send("hold", { duplicate: true })).toBe(false);
      }
      if (step()) ticks.push(i);
    }
    expect(ticks).toEqual(
      Array.from({ length: 1 + Math.floor((59 * w.rpm) / 1800) }, (_, i) =>
        Math.ceil((i * 1800) / w.rpm),
      ),
    );
    expect(state.magazine).toBe(w.capacity - ticks.length);
    reload(state);
    const duration = Math.ceil(w.reloadSeconds * 30);
    expect(state.reload).toBe(duration);
    for (let i = 1; i < duration; i++) {
      advanceWeapon(state);
      reload(state);
      expect(fire(state)).toBe(false);
    }
    expect(state.reserve).toBe(w.reserve);
    advanceWeapon(state);
    expect(state).toMatchObject({
      magazine: w.capacity,
      reserve: w.reserve - ticks.length,
      reload: 0,
    });
  },
);

test("LMG carries the fractional tick for a full six seconds without packet-driven shots", () => {
  const { send, step, state } = fixture("lmg");
  const shots = [];
  for (let i = 0; i < 180; i++) {
    if (!i) send("fire");
    else if (i % 5 === 0 || i % 5 === 1) send("hold");
    if (step()) shots.push(i);
  }
  expect(shots).toEqual(Array.from({ length: 70 }, (_, i) => Math.ceil((i * 18) / 7)));
  expect(state.magazine).toBe(30);
});
test("SMG stalls at 32 during an input gap and resumes at normal cadence on fresh holds", () => {
  const { send, step, state } = fixture("smg");
  send("fire");
  for (let i = 0; i < 10; i++) step();
  expect(state.magazine).toBe(32);
  expect(send("hold", { observed: 0 })).toBe(false);
  expect(step()).toBeUndefined();
  const shots = [];
  for (let i = 0; i < 12; i++) {
    if (i % 3 === 0) expect(send("hold")).toBe(true);
    if (step()) shots.push(i);
  }
  expect(state.magazine).toBeLessThan(32);
  expect(shots).toEqual([0, 2, 4, 6, 8, 10]);
  expect(state.magazine).toBe(26);
});

test("release ends a press even with a stale observation or a later hold", () => {
  const { send, step, state } = fixture("smg");
  send("fire");
  for (let i = 0; i < 10; i++) step();
  expect(send("release", { observed: 0 })).toBe(true);
  expect(send("hold", { duplicate: true })).toBe(false);
  send("hold");
  step();
  expect(state.magazine).toBe(32);
  send("fire");
  step();
  send("release");
  for (let i = 0; i < 5; i++) step();
  expect(state.magazine).toBe(31);
});

test("a second release in the same tick ends the intervening press", () => {
  const { send, step, state } = fixture("smg");
  send("release");
  send("fire");
  send("release");
  step();
  send("hold");
  for (let i = 0; i < 6; i++) step();
  expect(state.magazine).toBe(34);
});

test.each(["stop", "clear", "switch"] as const)("%s cancels held and pending fire", (reset) => {
  const { send, step, state, combat } = fixture("smg");
  send("hold");
  expect(step()).toBeUndefined();
  send("fire");
  step();
  send("hold");
  if (reset === "switch") {
    send("pistol");
    step();
    while (state.switching) step();
    send("primary");
    step();
    while (state.switching) step();
  } else {
    send("fire");
    combat[reset]();
  }
  send("hold");
  for (let i = 0; i < 6; i++) step();
  expect(state).toMatchObject({ weapon: "smg", magazine: 34 });
  send("fire");
  step();
  expect(state.magazine).toBe(33);
});
test("switching cancels reload without credit and shares the previous interval", () => {
  const { state, send, step } = fixture("sniper");
  send("fire");
  send("reload");
  step();
  expect(state.reload).toBe(99);
  send("pistol");
  send("fire");
  step();
  expect(state).toMatchObject({
    weapon: "pistol",
    magazine: 12,
    reload: 0,
    stowed: { weapon: "sniper", magazine: 4, reserve: 40 },
  });
  for (let i = 2; i < 45; i++) {
    send("fire");
    expect(step()).toBeUndefined();
  }
  send("fire");
  step();
  send("primary");
  step();
  expect(state).toMatchObject({
    weapon: "sniper",
    magazine: 4,
    reserve: 40,
    stowed: { weapon: "pistol", magazine: 11, reserve: 96 },
  });
});
test("one shell resolves eight impacts, capping overkill and counting each target once", () => {
  const { state, send, step, combat } = fixture("shotgun");
  const a = createWalker(1, { x: 0.68, z: 6.9 }),
    b = createWalker(2, { x: 0.68, z: 6 });
  a.health = 20;
  b.health = 150;
  send("fire");
  const shot = step([a, b]);
  expect(shot?.hit).toEqual({ id: 1, zone: "body", damage: 20 });
  expect(shot?.additional?.[0]?.hit).toEqual({ id: 2, zone: "body", damage: 96 });
  expect([a.health, b.health, state.magazine]).toEqual([0, 54, 7]);
  expect(combat.score).toMatchObject({ kills: 1, damage: 116 });
  expect(a.contributions.get("a")).toBe(20);
  for (let i = 0; i < 30; i++) expect(step([a, b])).toBeUndefined();
});
test("melee checks facing, reach, cover and 24 ticks, including dry attacks", () => {
  const { state, p, send, step } = fixture();
  state.magazine = state.reserve = 0;
  const target = createWalker(1, { x: 0, z: 9.5 });
  send("melee");
  expect(step([target])?.hit?.damage).toBe(35);
  for (let i = 1; i < 24; i++) {
    send("melee");
    expect(step([target])).toBeUndefined();
  }
  send("melee");
  step([target]);
  expect(target.health).toBe(10);
  expect(state.magazine).toBe(0);
  for (const [x, z, enemyZ] of [
    [0, 11, 9.49],
    [0, 11, 12],
    [3, 6.1, 5.1],
  ] as const) {
    Object.assign(p, { x, z });
    Object.assign(target, { x, z: enemyZ });
    for (let i = 1; i < 24; i++) step();
    send("melee");
    expect(step([target])?.hit).toBeUndefined();
  }
});
test("catalog rejects unowned, full, forged and unaffordable orders and replaces only the primary", () => {
  const c = new Combat(),
    s = c.state;
  let seq = 0;
  const buy = (item: string, extra = {}, position = economy.station) =>
    transact(
      c,
      position,
      { sessionId: "s", round: 1, seq: ++seq, type: "buy", item, ...extra },
      "s",
      1,
      () => undefined,
      false,
      "normal",
      10,
      "intermission",
    );
  expect(buy("smg", {}, { ...economy.station, z: 11 })).toBe("unavailable");
  expect(buy("smg")).toBe("poor");
  for (const item of ["ammo-smg", "ammo-pistol", "health", "armor", "constructor", "pistol"])
    expect(buy(item)).toBe("invalid");
  expect(buy("smg", { price: 0 })).toBe("invalid");
  expect(c.wallet.balance).toBe(500);
  c.wallet.balance = 5000;
  Object.assign(s, { health: 94, armor: 45, magazine: 7, reserve: 91 });
  for (const item of ["health", "armor", "smg", "ammo-pistol"]) expect(buy(item)).toBe("bought");
  expect(buy("smg")).toBe("invalid");
  expect(c.wallet.balance).toBe(5000 - 18 - 20 - 1000 - 3);
  expect(s).toMatchObject({
    health: 100,
    armor: 50,
    weapon: "smg",
    stowed: { weapon: "pistol", magazine: 7, reserve: 96 },
  });
  s.reserve = 174;
  expect(buy("ammo-smg")).toBe("bought");
  expect(s.reserve).toBe(175);
  while (s.switching) advanceWeapon(s);
  expect(buy("ar")).toBe("bought");
  expect(buy("ammo-smg")).toBe("invalid");
  expect(s.stowed).toEqual({ ...loaded("pistol"), magazine: 7 });
  expect(c.wallet.balance).toBe(458);
  expect(c.score.earnings).toBe(0);
});
test("transfers reject invalid recipients, fractions, overdrafts, overflow and replays atomically", () => {
  const a = new Combat(),
    b = new Combat();
  let seq = 0;
  function send(amount: number, recipient = "b", id = ++seq) {
    return transact(
      a,
      spawn(),
      { sessionId: "s", round: 1, seq: id, type: "send", recipient, amount },
      "s",
      1,
      (id) => (id === "a" ? a : id === "b" ? b : undefined),
    );
  }
  for (const amount of [0, -1, 0.1, NaN, Infinity, 501, 2 ** 53])
    expect(send(amount)).not.toBe("sent");
  expect(send(1, "a")).toBe("invalid");
  expect(send(1, "ghost")).toBe("invalid");
  expect(send(250)).toBe("sent");
  expect(send(250, "b", seq)).toBe("invalid");
  expect([a.wallet.balance, b.wallet.balance, b.score.earnings]).toEqual([250, 750, 0]);
  b.wallet.balance = economy.limit;
  expect(send(1)).toBe("invalid");
  expect(a.wallet.balance).toBe(250);
});
test.each(Object.entries(economy.kill))(
  "%s awards a single qualifying assist, rounded down",
  (type, base) => {
    const killer = new Combat(),
      other = new Combat();
    const players = new Map([
      ["a", { combat: killer }],
      ["b", { combat: other }],
    ]);
    const target = createWalker(1, spawn(), 0, type as keyof typeof economy.kill);
    target.contributions.set("b", economy.minimumDamage - 1);
    reward(target, "a", players);
    expect(other.score.assists).toBe(0);
    target.contributions.set("b", economy.minimumDamage);
    reward(target, "a", players);
    expect(other.score).toMatchObject({ assists: 1, earnings: Math.floor(base * 0.3) });
    expect(killer.score.earnings).toBe(2 * base);
  },
);
test("downing stops automatic fire, preserves purchased ammo and applies the floored penalty once after credit", () => {
  const sim = new Simulation(
    { ...encounter, firstWave: 2, counts: [1, 1], spawnDelay: 3000 },
    () => 0.5,
  );
  sim.start(["a", "b"], 0);
  let tick = 0;
  function step() {
    sim.update((++tick * 1000) / 30);
  }
  const order = { round: 1, sessionId: "s", seq: 1 };
  sim.field.drop(spawn(), 0.06);
  for (let i = 0; i < 9; i++) sim.field.drop({ ...spawn(), x: -0.8 }, 0.06);
  step();
  const gift = { ...order, type: "send", recipient: "a", amount: 351 };
  expect(sim.transact("b", gift, "s")).toBe("sent");
  for (let i = 1; i <= 80; i++) {
    sim.input(
      "a",
      {
        seq: i,
        round: 1,
        forward: 1,
        right: 0,
        yaw: 0,
        aim: false,
        sprint: false,
        crouch: false,
        dodge: false,
      },
      (tick * 1000) / 30,
    );
    step();
  }
  expect(sim.transact("a", { ...order, type: "buy", item: "smg" }, "s")).toBe("bought");
  for (let i = 0; i < 9; i++) step();
  sim.combat("a", { ...order, tick, type: "fire", yaw: 0, pitch: 0 }, "s", (tick * 1000) / 30);
  const me = () => sim.snapshot("s").players.a;
  const position = me()?.state;
  if (!position) throw Error("missing player");
  for (let i = 0; i < 15; i++)
    sim.waves.active.push({
      ...createWalker(2 + i, position),
      target: "a",
      rethink: 5000,
      windup: 1,
    });
  step();
  expect(me()).toMatchObject({ life: "downed", balance: 101, combat: { magazine: 34 } });
  expect(sim.transact("b", { ...gift, seq: 2, amount: 1 }, "s")).toBe("invalid");
  expect(sim.transact("a", { ...order, seq: 2, type: "buy", item: "health" }, "s")).toBe(
    "unavailable",
  );
  sim.waves.active.splice(1);
  for (const enemy of sim.waves.active) enemy.health = 0;
  for (let i = 0; i < 10; i++) step();
  expect(me()).toMatchObject({
    life: "alive",
    balance: 232,
    score: { earnings: 688 },
    combat: {
      health: 75,
      armor: 15,
      weapon: "smg",
      magazine: 34,
      reserve: 175,
      stowed: loaded("pistol"),
    },
  });
  expect(sim.snapshot("s").players.b?.balance).toBe(337);
  const hold = { ...order, seq: 2, tick: sim.tick, type: "hold", yaw: 0, pitch: 0 };
  expect(sim.combat("a", hold, "s", (tick * 1000) / 30)).toBe(true);
  step();
  expect(me()?.combat.magazine).toBe(34);
});
test("semi-auto pistol carries fractional credit across 11 intervals at 30 Hz", () => {
  const { send, step, state } = fixture();
  const ticks: number[] = [];
  for (let i = 0; i <= 72; i++) {
    send("fire");
    if (step()) ticks.push(i);
  }
  expect(ticks).toEqual(Array.from({ length: 12 }, (_, i) => Math.ceil((i * 1800) / 275)));
  expect(state).toMatchObject({ magazine: 0, reserve: 96, reload: 30 });
  for (let i = 0; i < 30; i++) {
    send("hold");
    expect(step()).toBeUndefined();
  }
  expect(state).toMatchObject({ magazine: 12, reserve: 84, reload: 0 });
});
