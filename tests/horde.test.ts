import { expect, test } from "vitest";
import { distance, Navigation, navigation } from "../src/server/navigation.ts";
import { Simulation } from "../src/server/simulation.ts";
import { advanceWalkers, createWalker, selectTarget } from "../src/server/walkers.ts";
import { balance, count, spawnPoint, Waves } from "../src/server/waves.ts";
import { equip } from "../src/shared/combat.ts";
import { enemies } from "../src/shared/enemies.ts";
import { world } from "../src/shared/world.ts";
import { encounter } from "./scenario.ts";

const player = (x = 0, z = 11) => ({ state: { x, z }, combat: { state: equip() } });
const center = { x: 0, z: 0 };

test("radius-expanded ground blocks walls, rocks and trees but leaves both lintels open", () => {
  for (const box of world.filter((s) => !s.bottom)) {
    const p = { x: box.x + box.width / 2 + enemies.walker.radius - 0.01, z: box.z };
    expect(navigation.clear(p, p)).toBe(false);
  }
  expect(navigation.clear({ x: 0, z: 6 }, { x: 0, z: -6 })).toBe(true);
  expect(navigation.clear({ x: 1.2, z: 6 }, { x: 1.2, z: 0 })).toBe(false);
  expect(navigation.clear(center, { x: 37, z: 0 })).toBe(false);
});
test.each([-1, 1])("A* and actual Walker motion enter the cabin on side %i", (side) => {
  const p = player(0, 0),
    e = createWalker(1, { x: 3, z: side * 7 });
  const path = navigation.path(e, center);
  expect(path.some((n) => n.z === 5.5 * side && Math.abs(n.x) < 1.06)).toBe(true);
  const players = new Map([["a", p]]);
  for (let tick = 0; tick < 240; tick++) {
    const prev = { x: e.x, z: e.z };
    advanceWalkers([e], players, tick, 1);
    expect(distance(prev, e)).toBeLessThanOrEqual(0.060001);
    expect(navigation.clear(e, e)).toBe(true);
  }
  expect(p.combat.state.health).toBeLessThan(100);
});
test("paths around the cabin stay clear and recover when the destination moves", () => {
  const a = { x: -8, z: 0 },
    b = { x: 8, z: 0 };
  const path = navigation.path(a, b);
  expect(path.some((n) => Math.abs(n.z) > 5.6)).toBe(true);
  let prev = a;
  for (const n of path) {
    expect(navigation.clear(prev, n)).toBe(true);
    prev = n;
  }
  expect(prev).toEqual(b);
  const e = createWalker(1, a),
    p = player(b.x, b.z),
    players = new Map([["a", p]]);
  for (let i = 0; i < 500; i++) {
    if (i === 90) p.state = { x: 0, z: 0 };
    advanceWalkers([e], players, i, 1);
  }
  expect(p.combat.state.health).toBeLessThan(100);
});
test("disconnected components cannot produce a path or a teleport", () => {
  const nav = new Navigation(
    [{ kind: "wall", x: 0, z: 0, width: 1, depth: 74, bottom: 0, top: 2 }],
    0.34,
  );
  const a = { x: -2, z: 0 },
    b = { x: 2, z: 0 };
  expect(nav.reachable(a, b)).toBe(false);
  expect(nav.path(a, b)).toEqual([]);
  const e = createWalker(1, center);
  advanceWalkers([e], new Map([["a", player(7.2, 0)]]), 1, 1);
  expect(e).toMatchObject({ behavior: "idle", ...center });
});
test("perimeter selection skips solid, occupied and unsafe spawns and defers if blocked", () => {
  const players = [player()];
  const spots = [
    { x: 7.2, z: 0 },
    { x: 0, z: 12 },
    { x: 0, z: 29 },
    { x: 0, z: -29 },
  ];
  const rules = { ...balance, locations: spots };
  const occupied = [createWalker(1, { x: 0, z: 29 })];
  expect(spawnPoint(0, players, occupied, rules)).toEqual(spots[3]);
  expect(
    spawnPoint(0, players, occupied, { ...rules, locations: spots.slice(0, 3) }),
  ).toBeUndefined();
  for (const site of balance.locations) {
    const valid = spawnPoint(balance.locations.indexOf(site), players, []);
    expect(valid && navigation.reachable(valid, center)).toBe(true);
  }
});
test("nearest reachable target, switching margin and immediate loss of dead targets", () => {
  const a = player(0, 9),
    b = player(0, 8.5),
    e = createWalker(1, { x: 0, z: 6 });
  const players = new Map([
    ["a", a],
    ["b", b],
  ]);
  expect(selectTarget(e, players)).toBe("b");
  e.target = "a";
  expect(selectTarget(e, players)).toBe("a");
  b.state.z = 7;
  advanceWalkers([e], players, 1, 1);
  expect(e.target).toBe("b");
  expect(e.behavior).toBe("attack");
  b.combat.state.health = 0;
  advanceWalkers([e], players, 2, 1);
  expect(e).toMatchObject({ target: "a", windup: 0, behavior: "chase" });
  a.state = { x: 7.2, z: 0 };
  expect(selectTarget(e, players)).toBe("");
});
test("separation spreads coincident Walkers and a blocked crowd shares a two-search budget", () => {
  const players = new Map([["a", player(0, 0)]]);
  const pair = [createWalker(1, { x: 0, z: 7 }), createWalker(2, { x: 0, z: 7 })] as const;
  for (let i = 0; i < 15; i++) advanceWalkers([...pair], players, i, 1);
  expect(distance(...pair)).toBeGreaterThan(0.4);
  const group = Array.from({ length: 60 }, (_, i) =>
    createWalker(i + 1, { x: 7 + (i % 4), z: i % 3 }),
  );
  const before = navigation.searches;
  advanceWalkers(group, players, 1, 1);
  expect(navigation.searches - before).toBe(2);
});
test("attacks require reach and a clear path for the full wind-up, then respect cooldown and armor", () => {
  const e = createWalker(1, { x: 0, z: 10 }),
    p = player(),
    players = new Map([["a", p]]);
  let tick = 0;
  function step(n: number) {
    while (n--) advanceWalkers([e], players, ++tick, 1);
  }
  step(12);
  expect(p.combat.state.health).toBe(100);
  step(1);
  expect(p.combat.state).toMatchObject({ health: 96, armor: 44 });
  step(35);
  expect(e.cooldown).toBe(1);
  expect(e.windup).toBe(0);
  step(12);
  expect(p.combat.state.health).toBe(96);
  p.state.z += 2;
  step(1);
  expect(e.windup).toBe(0);
  Object.assign(e, { x: 3, z: 6.1 });
  p.state = { x: 3, z: 5.1 };
  step(20);
  expect(p.combat.state.health).toBe(96);
  expect(e.z).toBeGreaterThanOrEqual(6.06 - 1e-8);
});
test("endless schedule matches cooperative and rounded solo totals", () => {
  expect(Array.from({ length: 12 }, (_, i) => count(i + 1, false))).toEqual([
    12, 18, 25, 33, 42, 52, 63, 75, 88, 100, 113, 126,
  ]);
  expect(count(1, true)).toBe(8);
  expect(count(10, true)).toBe(65);
  expect(count(1000, true)).toBeGreaterThan(count(999, true));
});
test.each([1, 2])(
  "progressive spawning accounts for every enemy at the cap with %i players",
  (size) => {
    const players = new Map([["a", player()]]);
    if (size === 2) players.set("b", player(2));
    const w = new Waves({ ...balance, counts: [160], spawnInterval: 1, spawnDelay: 300 }, () => 0);
    w.begin(players);
    const cap = size === 1 ? 80 : 120;
    const step = () => w.step(players, () => {});
    for (let i = 0; i < cap + 5; i++) step();
    expect(w.active).toHaveLength(cap);
    expect(w.run.pending).toBe(w.run.total - cap);
    for (const e of w.active) e.health = 0;
    step();
    expect(w.run.phase).toBe("active");
    expect(w.run.killed).toBe(cap);
    expect(w.active).toHaveLength(1);
    expect(w.active[0]?.id).toBe(cap + 1);
    while (w.run.phase === "active" && w.run.ticks < 200) {
      for (const e of w.active) e.health = 0;
      step();
      expect(w.run.killed + w.run.pending + w.active.length).toBe(w.run.total);
    }
    expect(w.run).toMatchObject({ phase: "intermission", completed: 1, pending: 0 });
    for (let i = 0; i < 1799; i++) step();
    expect(w.run.intermission).toBe(1);
    expect(w.active).toHaveLength(0);
    step();
    expect(w.run).toMatchObject({ wave: 2, phase: "active", completed: 1, killed: 0 });
    expect(w.active).toHaveLength(1);
  },
);
test("co-op downing blocks controls, pays once on respawn and requires both separate votes", () => {
  const sim = new Simulation(
    { ...encounter, spawnDelay: 0, locations: [{ x: 0.8, z: 7 }] },
    () => 0,
  );
  sim.start(["a", "b"], 0);
  let t = 0;
  const step = () => sim.update((++t * 1000) / 30);
  while (sim.alive("b") && t < 900) step();
  expect(sim.alive("b")).toBe(false);
  expect(sim.over).toBe(false);
  const before = sim.snapshot("s").players.b;
  expect(
    sim.input(
      "b",
      {
        seq: 1,
        round: 1,
        yaw: 0,
        forward: 1,
        right: 0,
        sprint: false,
        crouch: false,
        dodge: false,
        aim: false,
      },
      t,
    ),
  ).toBe(false);
  expect(
    sim.combat(
      "b",
      { type: "fire", tick: t, seq: 1, sessionId: "s", round: 1, yaw: 0, pitch: 0 },
      "s",
      t,
    ),
  ).toBe(false);
  step();
  expect(before).toMatchObject({ life: "downed", bleed: 1350 });
  expect(sim.snapshot("s").players.b).toEqual({ ...before, bleed: 1349 });
  const e = sim.waves.active[0];
  if (!e) throw Error("Walker missing");
  e.health = 0;
  step();
  const respawn = sim.snapshot("s").players.b;
  expect(respawn).toMatchObject({
    alive: true,
    balance: 536,
    combat: { ...equip(), health: 75, armor: 15 },
  });
  expect(respawn && navigation.clear(respawn.state, respawn.state)).toBe(true);
  expect(sim.ready("a", 1, 1)).toBe(true);
  expect(sim.ready("a", 1, 1)).toBe(false);
  step();
  expect(sim.waves.run.phase).toBe("intermission");
  expect(sim.ready("b", 0, 1)).toBe(false);
  expect(sim.ready("b", 1, 2)).toBe(false);
  expect(sim.ready("b", 1, 1)).toBe(true);
  step();
  step();
  expect(sim.waves.run).toMatchObject({ wave: 2, ready: [], phase: "active" });
});
test.each([["a"], ["a", "b"]].map((ids) => ({ ids })))(
  "game over holds a stable result when nobody survives ($ids)",
  ({ ids }) => {
    const sim = new Simulation({ ...encounter, spawnDelay: 0 }, () => 0);
    sim.start(ids, 0);
    for (let i = 1; i < 2000; i++) sim.update((i * 1000) / 30);
    const final = sim.snapshot("s");
    expect(final.run).toMatchObject({ phase: "over", wave: 1, completed: 0 });
    expect(final.enemies).toEqual([]);
    expect(Object.values(final.players).every((p) => !p.alive)).toBe(true);
    sim.update(100000);
    expect(sim.snapshot("s")).toEqual(final);
  },
);
test("fully dry pistol stays dry through prolonged play and wave completion", () => {
  const sim = new Simulation({ ...encounter, spawnDelay: 3000 });
  sim.start(["a"], 0);
  for (let i = 1; i <= 1500; i++) {
    sim.combat(
      "a",
      { sessionId: "s", round: 1, tick: sim.tick, seq: i, yaw: 2, pitch: 0, type: "fire" },
      "s",
      (i * 1000) / 30,
    );
    sim.update((i * 1000) / 30);
  }
  const dry = { magazine: 0, reserve: 0, reload: 0 };
  expect(sim.snapshot("s").players.a?.combat).toMatchObject(dry);
  for (const e of sim.waves.active) e.health = 0;
  sim.update(50035);
  expect(sim.waves.run.phase).toBe("intermission");
  expect(sim.snapshot("s").players.a?.combat).toMatchObject(dry);
});
