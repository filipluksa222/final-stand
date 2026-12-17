import { PerspectiveCamera } from "three";
import { expect, test } from "vitest";
import { followCamera } from "../src/client/game/camera.ts";
import {
  announcement,
  broken,
  criticalHealth,
  damageFlash,
  finalEnemy,
  hitKind,
} from "../src/client/game/feedback.ts";
import { decalLimits, Stains } from "../src/client/rendering/feedback.ts";
import { releases } from "../src/client/ui/releases.ts";
import { languageContext, preferences } from "../src/client/ui/settings.ts";
import { Combat } from "../src/server/combat.ts";
import { Field } from "../src/server/field.ts";
import { grid } from "../src/server/navigation.ts";
import { gameplayRandom, KillChain, Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { boom } from "../src/shared/aim.ts";
import { effective, equip, loaded } from "../src/shared/combat.ts";
import { config } from "../src/shared/config.ts";
import { economy, inShop, roster } from "../src/shared/economy.ts";
import { activeCaps } from "../src/shared/enemies.ts";
import { spawn } from "../src/shared/movement.ts";
import { arena, world } from "../src/shared/world.ts";
import { trace } from "./walk-probe.ts";

// Isolated test fixtures only. No gameplay control is exposed over the network.
const bodyKey = "bodies";

test("expanded fence, station area and two interior routes stay traversable", () => {
  expect((arena.halfSize * 2) ** 2).toBe(5402.25);
  const { x, z, radius } = economy.station;
  expect((radius / 2.65) ** 2).toBeCloseTo(0.5, 2);
  expect(inShop({ x: x + radius, z })).toBe(true);
  expect(inShop({ x: x + radius + 0.001, z })).toBe(false);
  for (const side of [-1, 1]) {
    const nav = grid("boss");
    expect(nav.clear({ x: 0, z: side * 10 }, { x: 0, z: 0 })).toBe(true);
    for (const wing of [-5, 5]) {
      const corridor = { x: wing, z: side * 4 };
      expect(nav.clear({ x: 0, z: corridor.z }, corridor)).toBe(true);
      expect(nav.clear(corridor, { x: wing, z: 0 })).toBe(true);
      expect(nav.path({ x: wing, z: 0 }, economy.station).length).toBeGreaterThan(1);
    }
  }
});
test("camera and boss clearance at high rocks, both doors and lateral transitions", () => {
  const rock = world.find((s) => s.kind === "rock" && s.top > 2);
  if (!rock) throw Error();
  expect(grid("boss").clear(rock, rock)).toBe(false);
  expect(boom({ x: rock.x, z: rock.z - 2.6 }, 0, 0, 0).safe).toBeLessThan(0.5);
  const camera = new PerspectiveCamera(),
    follow = followCamera(camera);
  for (const dir of [-1, 1])
    for (let i = -40; i <= 40; i++) {
      const p = { x: i * 0.055 * dir, z: dir * 4.6 };
      const yaw = dir > 0 ? 0 : Math.PI;
      const b = boom(p, yaw, 0, 0);
      const d = follow(p, yaw, 0, false, 65, 1 / 60);
      expect(d).toBeLessThanOrEqual(b.safe * b.distance + 1e-8);
      expect(camera.rotation.y).toBe(-yaw);
    }
  for (const jitter of [true, false]) {
    const { frames } = trace("tree", false, jitter, "idle");
    for (const [i, f] of frames.entries())
      if (i && f.ms > 180) expect(f.camera).toBeLessThan(frames[i - 1]?.camera ?? 0);
  }
});
test.each([1, 2])("sustained capacity includes both wave 30 bosses with %i seats", (size) => {
  const sim = new Simulation({ ...balance, firstWave: 30, spawnInterval: 1 }, gameplayRandom(301));
  const ids = ["a", "b"].slice(0, size);
  sim.start(ids, 0);
  const cap = size === 1 ? 80 : 120;
  expect(activeCaps[size === 1 ? "solo" : "coop"]).toBe(cap);
  for (const body of sim[bodyKey].values()) body.god = true;
  for (let i = 1; i <= 360; i++) {
    sim.update((i * 1000) / 30);
    expect(sim.waves.active.length).toBeLessThanOrEqual(cap);
    if (i >= cap) expect(sim.waves.active).toHaveLength(cap);
  }
  expect(sim.waves.active.filter((e) => e.type === "boss")).toHaveLength(2);
  expect(sim.waves.active.every((e) => grid(e.type).clear(e, e))).toBe(true);
  expect(sim.waves.run.pending).toBeGreaterThan(0);
});
test("authoritative per-seat chains include the four-second deadline and exclude administrative skips", () => {
  const a = new KillChain(),
    b = new KillChain();
  expect([a.record(10), b.record(10), a.record(130), a.record(131), a.record(252)]).toEqual([
    1, 1, 2, 3, 1,
  ]);
  const sim = new Simulation();
  sim.start(["a", "b"], 0);
  const frame = sim.frame("s");
  for (const [i, cue] of ["kill", "double", "triple", "multi", "dominating"].entries()) {
    frame.eliminations = [{ id: i, owner: "b", streak: i + 1 }];
    expect(announcement(frame, "a")).toBeUndefined();
    expect(announcement(frame, "b")).toBe(cue);
  }
  expect(sim.modify({ type: "skip", target: "a", value: 0 })).toBe(true);
  const next = sim.frame("s");
  expect(next.eliminations).toBeUndefined();
  expect(next.players.a?.balance).toBe(economy.start);
  expect(next.players.b?.score.kills).toBe(0);
});
test("last enemy requires a live sole target, zero pending and an active wave", () => {
  const sim = new Simulation();
  sim.start(["a"], 0);
  const f = sim.frame("s");
  expect(finalEnemy(f)).toBeUndefined();
  f.run.pending = 0;
  expect(finalEnemy(f)).toBe(f.enemies[0]);
  const e = f.enemies[0];
  if (!e) throw Error();
  expect(finalEnemy({ ...f, enemies: [e, e] })).toBeUndefined();
  expect(finalEnemy({ ...f, run: { ...f.run, phase: "intermission" } })).toBeUndefined();
  e[5] = 0;
  expect(finalEnemy(f)).toBeUndefined();
});
test("finite blood lifetime, recycling and critical health thresholds", () => {
  for (const mode of ["low", "medium", "high"] as const) {
    const pool = new Stains();
    for (let x = 0; x < 200; x++) pool.add({ x, z: 0 }, 0.5, mode);
    pool.step(29, mode);
    expect(pool.spots.length).toBe(decalLimits[mode]);
    expect(pool.spots[0]?.x).toBe(200 - decalLimits[mode]);
    pool.step(1, mode);
    expect(pool.spots).toEqual([]);
  }
  const c = equip(),
    empty = { ...c, armor: 0 };
  expect(broken(c, empty)).toBe(true);
  expect(broken(empty, empty)).toBe(false);
  expect(criticalHealth({ ...c, health: 25 })).toBeGreaterThan(0);
  expect(criticalHealth({ ...c, health: 10 })).toBeGreaterThan(
    criticalHealth({ ...c, health: 25 }),
  );
  expect(criticalHealth({ ...c, health: 26 })).toBe(0);
  expect(criticalHealth({ ...c, health: 0 })).toBe(0);
  expect(hitKind({ id: 1, damage: 14, zone: "body", critical: true })).toBe("critical");
  expect(hitKind({ id: 1, damage: 20, zone: "head" })).toBe("head");
});
test.each(roster)(
  "%s low report follows the actual upgraded magazine on accepted shots",
  (weapon) => {
    for (const level of [0, 5])
      for (const extra of [0, 1]) {
        const c = new Combat();
        c.state.levels.capacity = level;
        c.state.levels.extended = level;
        const remaining = Math.floor(effective(weapon, c.state.levels).capacity * 0.15) + extra;
        Object.assign(c.state, loaded(weapon), { magazine: remaining + 1 });
        const intent = {
          type: "fire",
          tick: 0,
          yaw: 0,
          pitch: 0,
          round: 1,
          seq: 1,
          sessionId: "s",
        };
        expect(c.accept(intent, "s", 1, 0, 0)).toBe(true);
        const shot = c.step("a", spawn(), [], 0);
        expect(shot?.weapon).toBe(weapon);
        expect(!!shot?.low).toBe(!extra);
        expect(c.step("a", spawn(), [], 1)).toBeUndefined();
      }
  },
);
test("release order and contextual locale persist through gameplay settings", () => {
  expect(releases[0]?.[0]).toBe(config.version);
  const versions = releases.map((x) => x[0]);
  const key = (version: string) => (version.includes("-") ? version : `${version}-stable`);
  expect(versions).toEqual(
    [...versions].sort((a, b) => key(b).localeCompare(key(a), "en", { numeric: true })),
  );
  for (const lang of config.languages) {
    const c = languageContext({ ...preferences(), language: lang });
    c.gameplay(true);
    c.settings.shake = 0;
    expect(c.settings.language).toBe("en");
    expect(JSON.parse(JSON.stringify(c.settings))).toMatchObject({ language: lang, shake: 0 });
    c.gameplay(false);
    expect(c.settings.language).toBe(lang);
  }
});
test("expanded perimeter stops a confirmed grenade and supports reachable loot", () => {
  const field = new Field(),
    state = equip(),
    origin = { x: 35, z: 0 };
  state.grenades.frag = 1;
  field.launch("a", origin, state, {
    type: "throw",
    sessionId: "s",
    tick: 0,
    yaw: Math.PI / 2,
    pitch: 0,
    round: 1,
    seq: 1,
  });
  field.drop(origin, 0);
  for (let i = 0; i < 30; i++) field.step(new Map(), [], () => {});
  const { projectiles, loot } = field.snapshot();
  expect(loot[0]).toMatchObject(origin);
  expect(projectiles[0]?.x).toBeGreaterThan(36.4);
  expect(projectiles[0]?.x).toBeLessThan(arena.halfSize);
  expect(projectiles[0]?.y).toBe(0);
});
test("confirmed damage has bounded edge intensity", () => {
  expect(damageFlash(-10)).toBe(0);
  expect(damageFlash(0)).toBe(0);
  expect(damageFlash(10)).toBeCloseTo(1.4 * (0.15 + 10 / 95));
  expect(damageFlash(500)).toBe(0.86);
});
