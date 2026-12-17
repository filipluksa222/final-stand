import { expect, test } from "vitest";
import { Combat } from "../src/server/combat.ts";
import { reward } from "../src/server/economy.ts";
import { Field } from "../src/server/field.ts";
import { KillChain, Simulation } from "../src/server/simulation.ts";
import { createWalker } from "../src/server/walkers.ts";
import { chainBonus, chainCall, chainCalls } from "../src/shared/chains.ts";
import {
  advanceWeapon,
  effective,
  fire,
  loaded,
  reload,
  tickEffects,
} from "../src/shared/combat.ts";
import { durations, powers } from "../src/shared/equipment.ts";
import { simulate, spawn } from "../src/shared/movement.ts";
import type { Frame } from "../src/shared/protocol.ts";
import { encounter } from "./scenario.ts";

function fixture() {
  const field = new Field(() => 0.99999),
    combat = new Combat(),
    state = combat.state;
  const players = new Map([["a", { combat, state: spawn() }]]);
  const pickups: NonNullable<Frame["pickups"]> = [];
  function take(...rolls: number[]) {
    for (const roll of rolls) field.drop(spawn(), roll / 1000);
    field.step(
      players,
      [],
      () => {},
      false,
      (p) => pickups.push(p),
    );
  }
  return { field, combat, state, take, pickups };
}
test("full packs remain until useful, actual amounts and eligible upgraded grenades", () => {
  const { take, state, pickups, field } = fixture();
  state.levels.grenadeCapacity = 1;
  state.grenades = { frag: 4, incendiary: 4, shock: 4 };
  take(108, 118, 133, 135, 78);
  expect(field.snapshot().loot).toHaveLength(4);
  state.levels.capacity = 1;
  state.reserveLevels = { pistol: 1 };
  Object.assign(state, { reserve: 0, health: 65, armor: 48 });
  state.grenades.incendiary--;
  take();
  expect(pickups.map((p) => p.amount)).toEqual([90, 2, 1, 39, 35]);
  expect(pickups[2]?.grenade).toBe("incendiary");
  expect(state.grenades.incendiary).toBe(4);
  expect(field.snapshot().loot).toHaveLength(0);
});
test("all seven effects coexist, refresh and expire at the exact combat tick", () => {
  const { state, take } = fixture();
  const rolls = [137, 144, 145, 147, 151, 153, 158];
  take(...rolls);
  tickEffects(state);
  take(...rolls);
  expect(state.effects).toEqual(durations);
  for (let t = 1; t <= 450; t++) {
    tickEffects(state);
    for (const key of powers)
      expect(state.effects?.[key]).toBe(Math.max(0, durations[key] - t) || undefined);
  }
  expect(state.effects).toBeUndefined();
});
test("unlimited ammo respects pending reload, accepts empty shots and never mints rounds", () => {
  const { take, state } = fixture();
  state.magazine = state.reserve = 0;
  take(147);
  expect(fire(state)).toBe(true);
  expect(fire(state)).toBe(false);
  for (let i = 0; i < 300; i++) {
    advanceWeapon(state);
    tickEffects(state);
  }
  expect(fire(state)).toBe(false);
  state.reserve = 5;
  reload(state);
  take(147);
  expect(fire(state)).toBe(false);
  take(151);
  expect(state).toMatchObject({ magazine: 5, reserve: 0, reload: 0 });
  expect(fire(state)).toBe(true);
  expect(state.magazine).toBe(5);
  state.reserve = 9;
  reload(state);
  reload(state);
  expect(state).toMatchObject({ magazine: 12, reserve: 2, reload: 0 });
});
test.each(["smg", "sniper", "pistol"] as const)(
  "rapid fire uses upgraded %s cadence and preserves cooldown",
  (weapon) => {
    const { take, state } = fixture();
    Object.assign(state, loaded(weapon), { cooldown: 5 });
    state.levels.fireRate = 5;
    take(145, 147);
    const rpm = effective(weapon, state.levels).rpm * 1.35;
    const shots = [];
    for (let i = 0; i < 300; i++) {
      if (fire(state)) shots.push(i);
      advanceWeapon(state);
    }
    expect(shots).toEqual(
      Array.from(
        { length: Math.floor((294 * rpm) / 1800) + 1 },
        (_, i) => 5 + Math.ceil((i * 1800) / rpm),
      ),
    );
    state.cooldown = 3;
    for (let i = 0; i < 450; i++) tickEffects(state);
    expect(state.cooldown).toBe(3);
    expect(state.credit).toBe(0);
  },
);
test("adrenaline bypasses exhaustion but preserves dodge and underlying stamina", () => {
  const p = { ...spawn(), stamina: 0, exhausted: true };
  const input = {
    forward: 1,
    right: 0,
    yaw: 0,
    sprint: true,
    dodge: false,
    crouch: false,
    aim: false,
  } as const;
  simulate(p, input, [], undefined, "normal", "pistol", true);
  expect(p.mode).toBe("sprint");
  simulate(p, { ...input, dodge: true }, [], undefined, "normal", "pistol", true);
  expect(p.mode).toBe("dodge");
  const left = p.dodgeLeft;
  simulate(p, { ...input, dodge: true }, [], undefined, "normal", "pistol", true);
  expect(p.dodgeLeft).toBe(left - 1);
  expect(p.stamina).toBe(0);
});
test("personal modifiers resolve once per damaging hit, exclude bosses from instant and cash, stop when downed", () => {
  const { take, combat, state } = fixture();
  const ally = new Combat();
  const players = new Map([
    ["a", { combat }],
    ["b", { combat: ally }],
  ]);
  const kill = (e: ReturnType<typeof createWalker>) => reward(e, "a", players);
  take(153, 144);
  const boss = createWalker(1, spawn(), 0, "boss");
  for (const type of ["head", "body", "melee", "area"] as const)
    expect(combat.damage("a", boss, 10, type)).toBe(15);
  take(158);
  expect(combat.damage("a", boss, 10, "area")).toBe(15);
  combat.damage("a", boss, 9999, "area", kill);
  const walker = createWalker(2, spawn());
  ally.damage("b", walker, 10, "body");
  expect(combat.damage("a", walker, 1, "body", kill)).toBe(70);
  expect(combat.damage("a", walker, 1, "body", kill)).toBe(0);
  expect(combat.score).toMatchObject({ earnings: 660, kills: 2, damage: 5070 });
  expect(ally.score.earnings).toBe(9);
  state.health = 0;
  expect(combat.damage("a", createWalker(3, spawn()), 1, "area")).toBe(1);
});
test("co-op first collector owns the effect, frozen on suspend and across intermission without replay", () => {
  const sim = new Simulation(encounter, () => 0.5);
  sim.start(["a", "b"], 0);
  sim.field.drop(spawn(), 0.137);
  sim.update(34);
  const first = sim.frame("s");
  expect(first.pickups).toEqual([{ type: "adrenaline", amount: 1, owner: "a" }]);
  expect(first.players.b?.combat.effects).toBeUndefined();
  sim.clearInput();
  sim.start(["a", "b"], 50000);
  expect(sim.frame("s").pickups).toBeUndefined();
  expect(sim.snapshot("s").players.a?.combat.effects?.adrenaline).toBe(299);
  for (const e of sim.waves.active) e.health = 0;
  sim.update(50034);
  sim.update(50134);
  expect(sim.snapshot("s").players.a?.combat.effects?.adrenaline).toBe(298);
  expect(sim.waves.run.phase).toBe("intermission");
});

test("only sniper eliminations extend the next inclusive window, with personal payouts", () => {
  const chain = new KillChain(),
    c = new Combat();
  c.state.effects = { doubleCash: 450 };
  const record = (tick: number, sniper = false) => chain.record(tick, sniper, c.wallet);
  record(0);
  c.state.weapon = "sniper";
  expect(record(121, true)).toBe(1);
  expect(record(301)).toBe(2);
  expect(chain.view(301)).toMatchObject({ total: 5, paid: 5, remaining: 120 });
  expect(record(421, true)).toBe(3);
  expect(record(602)).toBe(1);
  expect(c.score.earnings).toBe(10);
});
test("WARLORD thresholds, incremental and cumulative bonus beyond ten", () => {
  const c = new Combat(),
    chain = new KillChain();
  const amounts = [0, 5, 10, 15, 20, 25, 30, 40, 50, 60];
  const names = [
    "DOUBLE KILL",
    "TRIPLE KILL",
    "ELIMINATION",
    "DOMINATING",
    "RAMPAGE",
    "UNSTOPPABLE",
    "ANNIHILATION",
    "ERADICATION",
    "FINAL STAND",
  ];
  for (let n = 1; n <= 100; n++) {
    const before = c.score.earnings;
    chain.record(n, false, c.wallet);
    const expected = amounts[n - 1] ?? 60 + 2 * (n - 10);
    expect(chainBonus(n)).toBe(expected);
    expect(c.score.earnings).toBe(expected);
    expect(chain.paid).toBe(expected - before);
    const call = chainCall(n);
    expect(call && chainCalls[call]).toBe(names[Math.min(n, 10) - 2]);
  }
  expect([15, 20, 50, 100].map(chainBonus)).toEqual([70, 80, 140, 240]);
});
test("an attributed burst pays double base plus exact chain increments once across reconnect", () => {
  const sim = new Simulation({ ...encounter, counts: [4], spawnDelay: 3000 }, () => 0.99);
  sim.start(["a", "b"], 0);
  const projectiles = "projectiles",
    bodies = "bodies";
  const a = sim[bodies].get("a");
  if (!a) throw Error();
  sim.field.drop(a.state, 0.144);
  sim.waves.active.push(createWalker(2, { x: 1, z: 7 }), createWalker(3, { x: -1, z: 7 }));
  sim.waves.run.pending -= 2;
  sim.field[projectiles].push({
    id: 900,
    owner: "a",
    type: "frag",
    x: 0,
    z: 7,
    y: 0,
    dx: 0,
    dz: 0,
    remaining: 1,
  });
  sim.update(34);
  const first = sim.frame("s");
  expect(first.players.a).toMatchObject({
    score: { kills: 3, earnings: 190 },
    chain: { count: 3, paid: 5, total: 10 },
  });
  expect(first.players.b?.score.earnings).toBe(0);
  sim.clearInput();
  sim.start(["a", "b"], 5000);
  const resume = sim.frame("s");
  expect(resume.eliminations).toBeUndefined();
  expect(resume.players.a?.chain).toEqual(first.players.a?.chain);
  expect(resume.players.a?.score.earnings).toBe(190);
  a.combat.state.health = 0;
  sim.update(5034);
  expect(a.life).toBe("downed");
  a.bleed = 1;
  sim.update(5068);
  expect(a.life).toBe("dead");
  expect(a.combat.state.effects).toBeUndefined();
  expect(sim.snapshot("s").players.a?.chain).toBeUndefined();
});

test("the lethal shot supplies the sniper deadline, including a later melee with the same gun", () => {
  const combat = new Combat(),
    chain = new KillChain();
  Object.assign(combat.state, loaded("sniper"));
  chain.record(0);
  function hit(tick: number, source: "body" | "melee") {
    combat.damage("a", createWalker(tick, spawn()), 1000, source, (_, __, sniper) =>
      chain.record(tick, sniper, combat.wallet),
    );
  }
  hit(120, "body");
  expect(chain.view(120)).toMatchObject({ count: 2, window: 180 });
  hit(300, "melee");
  expect(chain.view(300)).toMatchObject({ count: 3, window: 120 });
  expect(chain.view(421)).toBeUndefined();
});
