import { expect, test } from "vitest";
import { grid } from "../src/server/navigation.ts";
import { Simulation } from "../src/server/simulation.ts";
import { advanceWalkers, createWalker } from "../src/server/walkers.ts";
import { balance, count, scheduled, spawnPoint, Waves } from "../src/server/waves.ts";
import { trace } from "../src/shared/aim.ts";
import { equip } from "../src/shared/combat.ts";
import { difficultyFactors, type Enemy, enemies, toxicZone } from "../src/shared/enemies.ts";
import { rescue } from "../src/shared/protocol.ts";
import { encounter } from "./scenario.ts";

const player = (x = 0, z = 11) => ({
  state: { x, z },
  combat: { state: { ...equip(), armor: 0 } },
});
const center = { x: 0, z: 0 };

test("a bounded repeating schedule introduces specials progressively and scales boss slots", () => {
  const types = (wave: number) => Array.from({ length: 100 }, (_, i) => scheduled(wave, i));
  expect(new Set(types(2))).toEqual(new Set(["walker"]));
  for (const [type, wave] of [
    ["runner", 3],
    ["brute", 5],
    ["toxic", 7],
    ["boss", 10],
  ] as const) {
    expect(types(wave - 1)).not.toContain(type);
    expect(types(wave)).toContain(type);
  }
  expect(types(11)).not.toContain("boss");
  expect(types(1000).filter((t) => t === "boss")).toHaveLength(50);
});

test.each([
  ["easy", 0.75, 0.9, 0.65],
  ["normal", 1, 1, 1],
  ["hard", 1.2, 1.1, 1.5],
  ["nightmare", 1.5, 1.2, 2],
] as const)("preset %s applies each factor once, separately from solo scaling", (name, n, h, d) => {
  expect(difficultyFactors[name]).toEqual({ count: n, health: h, damage: d });
  expect(count(10, false, balance, name)).toBe(Math.round(100 * n));
  expect(count(10, true, balance, name)).toBe(Math.round(65 * n));
  const w = new Waves(
    { ...encounter, spawnDelay: 0, locations: [{ x: 0, z: 10 }], safeDistance: 0 },
    () => 0,
  );
  w.run.difficulty = name;
  const p = player(),
    players = new Map([["a", p]]);
  w.begin(players);
  expect(w.active[0]?.health).toBe(Math.round(80 * h));
  for (let i = 0; i < 13; i++) w.step(players, () => {});
  expect(p.combat.state.health).toBe(100 - Math.round(10 * d));
});

test.each(Object.keys(enemies) as Enemy["type"][])(
  "%s uses its own head, body, movement radius and melee attack",
  (type) => {
    const def = enemies[type],
      p = player(0, 0),
      players = new Map([["a", p]]);
    const e = createWalker(1, { x: 0, z: 1 }, 0, type);
    const hit = (x: number, y: number) =>
      trace({ x, y, z: 3 }, { x: 0, y: 0, z: -1 }, 3, [e], []).hit?.zone;
    expect(e.health).toBe(def.health);
    expect(hit(0, def.zones.head.top - 0.01)).toBe("head");
    expect(hit(0, def.zones.head.top + 0.01)).toBeUndefined();
    expect(hit(def.zones.body.width / 2 - 0.01, 1)).toBe("body");
    expect(hit(def.zones.body.width / 2 + 0.01, 1)).toBeUndefined();
    e.areaCooldown = 300;
    for (let i = 0; i < Math.ceil(def.attack.windup * 30); i++) advanceWalkers([e], players, i, 1);
    expect(p.combat.state.health).toBe(100);
    advanceWalkers([e], players, 40, 1);
    expect(p.combat.state.health).toBe(100 - def.attack.damage);
    const nav = grid(type);
    expect(nav.clear({ x: 1.41 - def.radius, z: 5.6 }, center)).toBe(false);
    for (const side of [-1, 1]) {
      const attacker = createWalker(2, { x: 3, z: side * 7 }, 0, type);
      p.combat.state.health = 100;
      for (let i = 0; i < 260 && p.combat.state.health === 100; i++) {
        advanceWalkers([attacker], players, i, 1);
        expect(nav.clear(attacker, attacker)).toBe(true);
      }
      expect(Math.abs(attacker.z)).toBeLessThan(4);
      expect(p.combat.state.health).toBeLessThan(100);
    }
  },
);

test("a boss can spawn and reach a survivor flush against the inside of a wall", () => {
  const p = player(6.72, 0),
    players = new Map([["a", p]]);
  const site = spawnPoint(
    0,
    [p],
    [],
    {
      ...balance,
      safeDistance: 0,
      locations: [
        { x: 7.7, z: 0 },
        { x: 8.5, z: 0 },
      ],
    },
    "boss",
  );
  expect(site).toEqual({ x: 8.5, z: 0 });
  const e = createWalker(1, site ?? center, 0, "boss");
  for (let i = 0; i < 500; i++) advanceWalkers([e], players, i, 1);
  expect(p.combat.state.health).toBeLessThan(100);
});

test("slam telegraphs, checks cover and distance at impact and respects recovery", () => {
  const e = createWalker(1, { x: 2, z: 6.6 }, 0, "boss");
  const a = player(2, 7.6),
    b = player(2, 4.6);
  const players = new Map([
    ["a", a],
    ["b", b],
  ]);
  let tick = 0;
  const step = () => advanceWalkers([e], players, ++tick, 1);
  step();
  expect(e).toMatchObject({ behavior: "area", windup: 42 });
  for (let i = 0; i < 41; i++) step();
  expect(a.combat.state.health).toBe(100);
  step();
  expect(a.combat.state.health).toBe(35);
  expect(b.combat.state.health).toBe(100);
  expect(e).toMatchObject({ behavior: "recover", areaCooldown: 180, cooldown: 36 });
  e.cooldown = e.areaCooldown = 0;
  step();
  a.state.z = 11;
  b.state.z = 7;
  for (let i = 0; i < 42; i++) step();
  expect(a.combat.state.health).toBe(35);
  expect(b.combat.state.health).toBe(35);
});

test.each([true, false])(
  "every pending and active enemy gates boss wave completion, boss first = %s",
  (first) => {
    const players = new Map([
      ["a", player()],
      ["b", player(2)],
    ]);
    const w = new Waves({ ...balance, firstWave: 10, spawnInterval: 1, spawnDelay: 300 }, () => 0);
    w.begin(players);
    const boss = w.active[0];
    if (!boss) throw Error("missing boss");
    expect(boss.type).toBe("boss");
    if (first) boss.health = 0;
    let clears = 0;
    const step = () => w.step(players, () => clears++);
    for (let i = 0; i < 150; i++) {
      step();
      expect(w.active.length).toBeLessThanOrEqual(120);
      expect(w.run.killed + w.run.pending + w.active.length).toBe(100);
      expect(w.run.bossWave).toBe(true);
      if (i > 60) for (const e of w.active) if (e !== boss) e.health = 0;
      if (w.run.phase === "intermission") break;
    }
    if (!first) {
      expect(w.run).toMatchObject({ killed: 99, pending: 0, phase: "active" });
      expect(clears).toBe(0);
      boss.health = 0;
      step();
    }
    expect(w.run).toMatchObject({ killed: 100, completed: 10, phase: "intermission" });
    expect(clears).toBe(1);
  },
);

test("toxic pools tick once a second, respect walls, expire, cap and clear with the wave", () => {
  const p = player(2, 6.6),
    players = new Map([["a", p]]);
  const w = new Waves({ ...encounter, spawnDelay: 1000 });
  w.begin(players);
  function kill(id: number, z: number) {
    w.active.push({ ...createWalker(id, { x: 2, z }, 0, "toxic"), health: 0 });
    w.run.total++;
  }
  const step = (n: number) => {
    while (n--) w.step(players, () => {});
  };
  kill(2, 6.6);
  kill(3, 4.6);
  step(30);
  expect(p.combat.state.health).toBe(100);
  step(1);
  expect(p.combat.state.health).toBe(92);
  p.state.x = 6;
  step(120);
  p.state.x = 2;
  step(30);
  expect(p.combat.state.health).toBe(84);
  expect(w.hazards).toHaveLength(0);
  for (let i = 4; i < 24; i++) kill(i, 6.6);
  step(1);
  expect(w.hazards).toHaveLength(toxicZone.limit);
  for (const e of w.active) e.health = 0;
  step(1);
  expect(w.run.phase).toBe("intermission");
  expect(w.hazards).toHaveLength(0);
});

function rescueFixture(wall = false) {
  const sim = new Simulation({ ...encounter, spawnDelay: 3000 }, () => 0);
  sim.start(["a", "b"], 0);
  let seq = 0,
    now = 0;
  const command = (forward = 0, right = 0) => ({
    seq: ++seq,
    round: sim.round,
    forward,
    right,
    yaw: 0,
    aim: false,
    sprint: false,
    crouch: false,
    dodge: false,
  });
  const step = (ticks = 1, send?: () => void) => {
    while (ticks--) {
      send?.();
      now += 1000 / 30;
      sim.update(now);
    }
  };
  if (wall) {
    // Go through the front door and straddle the wall to its right.
    step(48, () => {
      sim.input("a", command(sim.tick < 36 ? 1 : 0), now);
      sim.input("b", command(1), now);
    });
    step(26, () => {
      sim.input("a", command(0, 1), now);
      sim.input("b", command(0, sim.tick < 62 ? 1 : 0), now);
    });
    sim.input("a", command(), now);
  }
  const state = () => sim.snapshot("session").players;
  function attack(id: string) {
    const target = state()[id];
    if (!target) throw Error("missing player");
    for (let i = 0; i < 15; i++)
      sim.waves.active.push({
        ...createWalker(2 + i, target.state),
        target: id,
        rethink: 5000,
        windup: 1,
      });
    step();
    sim.waves.active.splice(1);
  }
  attack("b");
  const input = (value: unknown) => sim.input("a", value, now);
  const hold = () => sim.revive("a", sim.round, 1, true);
  return { sim, step, state, command, input, hold, attack, now: () => now };
}

test("only fresh nearby held input revives, release, stale rounds and movement interrupt progress", () => {
  const { sim, step, state, input, hold, command } = rescueFixture();
  expect(state().b).toMatchObject({ life: "downed", bleed: 1350, revive: 0 });
  expect(state().a?.canRevive).toBe(true);
  for (const fields of [{ revive: 1 }, { progress: 120 }, { round: 0 }, { target: "b" }])
    expect(input({ ...command(), ...fields })).toBe(false);
  expect(sim.input("b", command(), 0)).toBe(false);
  expect(sim.ready("a", 1, 1)).toBe(false);
  step(10, hold);
  expect(state().b?.revive).toBe(10);
  expect(sim.revive("a", 1, 1, false)).toBe(true);
  step();
  expect(state().b?.revive).toBe(0);
  expect(sim.revive("b", 1, 1, true)).toBe(false);
  expect(sim.revive("a", 1, 1, 1)).toBe(false);
  expect(sim.revive("a", 0, 1, true)).toBe(false);
  expect(sim.revive("a", 1, 2, true)).toBe(false);
  step(7);
  expect(state().b?.revive).toBe(0);
  step(10, hold);
  step(9, () => input(command(0, -1)));
  expect(state().a?.canRevive).toBe(false);
  expect(state().b?.revive).toBe(0);
  step(5, hold);
  expect(state().b?.revive).toBe(0);
});

test("walls block otherwise close rescues", () => {
  const { step, state, hold } = rescueFixture(true);
  const a = state().a,
    b = state().b;
  if (!a || !b) throw Error("missing participant");
  expect(b.life).toBe("downed");
  expect(Math.hypot(a.state.x - b.state.x, a.state.z - b.state.z)).toBeLessThan(rescue.range);
  expect(a.state.z).toBeGreaterThan(5.6);
  expect(b.state.z).toBeLessThan(5.6);
  expect(hold()).toBe(false);
  step(120);
  expect(state().b?.revive).toBe(0);
});

test("resume requires a fresh hold, grants one revive at four seconds and protects for two seconds", () => {
  const { sim, step, state, hold, attack, now } = rescueFixture();
  expect(hold()).toBe(true);
  step(60);
  sim.clearInput();
  const frozen = state();
  sim.start(["a", "b"], now());
  expect(state()).toEqual(frozen);
  step(1);
  expect(state().b?.revive).toBe(60);
  expect(hold()).toBe(true);
  step(59);
  expect(state().b).toMatchObject({ life: "downed", revive: 119 });
  step(1, hold);
  expect(state().b).toMatchObject({
    life: "alive",
    revive: 0,
    bleed: 0,
    protection: 60,
    combat: { health: 50 },
  });
  attack("b");
  step(59, hold);
  expect(state().b).toMatchObject({ protection: 0, combat: { health: 50 } });
  expect(state().a?.score.revives).toBe(1);
  attack("b");
  expect(state().b?.life).toBe("downed");
});

test("bleed-out at 45 seconds stops rescue until a penalized wave-boundary respawn", () => {
  const { sim, step, state, hold } = rescueFixture();
  step(1230);
  step(119, hold);
  expect(state().b).toMatchObject({ life: "downed", bleed: 1, revive: 119 });
  step(1, hold);
  expect(state().b).toMatchObject({ life: "dead", bleed: 0, revive: 0 });
  expect(state().a?.score.revives).toBe(0);
  for (const e of sim.waves.active) e.health = 0;
  step();
  expect(state().b).toMatchObject({
    life: "alive",
    balance: 536,
    combat: { ...equip(), health: 75, armor: 15 },
  });
});

test("incapacitating the last rescuer at completion ends the run without credit", () => {
  const { sim, step, state, hold, attack } = rescueFixture();
  step(119, hold);
  attack("a");
  expect(sim.over).toBe(true);
  expect(state().a).toMatchObject({ life: "dead", score: { revives: 0 } });
  expect(state().b).toMatchObject({ life: "dead", revive: 0 });
});

test("recovery reproduces an active slam and a live pool without replaying either impact", () => {
  const sim = new Simulation(
    { ...encounter, firstWave: 10, spawnDelay: 0, locations: [{ x: 0, z: 8 }], safeDistance: 0 },
    () => 0,
  );
  sim.start(["a", "b"], 0);
  sim.waves.active.push({ ...createWalker(100, { x: 0, z: 11 }, 0, "toxic"), health: 0 });
  sim.update(34);
  const saved = sim.snapshot("session");
  expect(saved.bossWindup).toBe(42);
  expect(saved.hazards).toEqual([{ id: 100, x: 0, z: 11, remaining: 180 }]);
  sim.clearInput();
  sim.start(["a", "b"], 30000);
  expect(sim.snapshot("session")).toEqual({ ...saved, round: 2 });
  for (let i = 1; i <= 42; i++) sim.update(30000 + (i * 1000) / 30);
  const impact = sim.snapshot("session");
  expect(impact.bossWindup).toBe(0);
  expect(impact.hazards[0]?.remaining).toBe(138);
  expect(impact.run.killed).toBe(1);
  for (const p of Object.values(impact.players))
    expect(p.combat).toMatchObject({ health: 70, armor: 6 });
  sim.update(31434);
  expect(sim.snapshot("session").players.a?.combat).toEqual(impact.players.a?.combat);
});

test("simultaneous slams, then a final blast settle a mixed wave and respawn exactly once", () => {
  const sim = new Simulation({ ...balance, firstWave: 30 }, () => 0.99);
  sim.start(["a", "b"], 0);
  const a = createWalker(1, { x: -1, z: 9 }, 0, "boss");
  const b = createWalker(2, { x: 1, z: 9 }, 0, "boss");
  for (const boss of [a, b]) {
    boss.behavior = "area";
    boss.windup = 1;
  }
  sim.waves.active = [a, b, createWalker(3, { x: 0, z: 8 }, 90)];
  Object.assign(sim.waves.run, { total: 3, pending: 0 });
  expect(sim.snapshot("s").warningBoss).toBe(1);
  sim.update(34);
  const hit = sim.frame("s");
  expect(hit.enemies.filter((e) => e[6] === "recover")).toHaveLength(2);
  for (const p of Object.values(hit.players))
    expect(p.combat).toMatchObject({ health: 20, armor: 0 });
  const bodies = "bodies";
  const guest = sim[bodies].get("b");
  if (!guest) throw Error();
  guest.combat.state.health = 0;
  sim.update(67);
  expect(sim.revive("a", 1, 30, true)).toBe(true);
  for (const enemy of sim.waves.active) enemy.health = 1;
  const projectiles = "projectiles";
  for (const owner of ["a", "b"])
    sim.field[projectiles].push({
      id: owner === "a" ? 11 : 12,
      owner,
      type: "frag",
      x: 0,
      y: 0,
      z: 9,
      dx: 0,
      dz: 0,
      remaining: 1,
    });
  let saves = 0;
  sim.onTeamBoundary = (players, remaining) => {
    saves++;
    expect(remaining).toBe(1800);
    expect(players.map((p) => p.balance)).toEqual([2453, 971]);
  };
  sim.update(100);
  const clear = sim.frame("s");
  expect(clear.run).toMatchObject({ completed: 30, killed: 3, phase: "intermission", pending: 0 });
  expect(clear.eliminations?.map((e) => [e.owner, e.streak])).toEqual([
    ["a", 1],
    ["a", 2],
    ["a", 3],
  ]);
  expect(clear.loot).toHaveLength(4);
  expect(clear.players.a?.score).toMatchObject({ revives: 0, kills: 3, damage: 3 });
  expect(clear.players.b).toMatchObject({
    life: "alive",
    revive: 0,
    score: { deaths: 1, kills: 0 },
  });
  sim.update(134);
  const next = sim.frame("s");
  expect(next.eliminations).toBeUndefined();
  expect(next.players.a?.balance).toBe(2453);
  expect(next.players.b?.balance).toBe(971);
  expect(saves).toBe(1);
});
