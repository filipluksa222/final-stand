import { expect, test } from "vitest";
import { distance, grid } from "../src/server/navigation.ts";
import { SessionManager } from "../src/server/sessions.ts";
import { Simulation } from "../src/server/simulation.ts";
import { composition, type Operation, type Spawn } from "../src/shared/developer.ts";
import { activeCaps, enemies, toxicZone } from "../src/shared/enemies.ts";

const spawn: Spawn = { type: "spawn", species: "mixed", count: 240, seed: 301, placement: "front" };
test("paused current host alone may commit a development change", () => {
  const s = new SessionManager(() => 0);
  const ticket = s.join("a", "singleplayer", "Owner");
  if (typeof ticket === "string") throw Error(ticket);
  s.action("a", { type: "loaded" });
  const request = { sessionId: ticket.sessionId, round: 1, operation: spawn };
  expect(s.develop("a", request).ok).toBe(false);
  s.action("a", { type: "pause" });
  expect(s.spectate("b")).toBeTruthy();
  expect(s.develop("b", request).ok).toBe(false);
  for (const invalid of [
    { round: 2 },
    { sessionId: "x" },
    ...[
      null,
      { type: "console" },
      ...Object.entries({ count: 241, species: "elite", seed: NaN, placement: "bad", x: 1 }).map(
        ([k, v]) => ({ ...spawn, [k]: v }),
      ),
    ].map((operation) => ({ operation: operation as Operation })),
  ]) {
    expect(s.develop("a", { ...request, ...invalid }).ok).toBe(false);
  }
  expect(s.takeChange()?.view.cheated).toBeUndefined();
  expect(s.develop("a", { ...request, operation: { type: "reset" } }).ok).toBe(true);
  expect(s.develop("a", request).spawned).toBe(240);
  expect(s.save("a")).toBe("development");
  s.disconnect("a");
  expect(s.develop("a", request).ok).toBe(false);
  s.restore("rejoined", ticket);
  expect(s.save("rejoined")).toBe("development");
  expect(s.develop("a", request).ok).toBe(false);
});
test("safe distinct mixed placements and real removal under the development caps", () => {
  expect(activeCaps).toEqual({ solo: 80, coop: 120 });
  const sim = new Simulation();
  sim.start(["a"], 0);
  const act = (op: Operation) => sim.develop("a", op);
  act({ type: "reset" });
  expect(act(spawn).spawned).toBe(240);
  const w = sim.waves;
  expect(new Set(w.active.map((e) => e.id)).size).toBe(240);
  expect(composition(sim.snapshot("").enemies)).toEqual({
    walker: 60,
    runner: 60,
    toxic: 60,
    brute: 60,
    boss: 0,
  });
  for (const e of w.active) {
    expect(grid(e.type).clear(e, e)).toBe(true);
    expect(distance(e, { x: 0, z: 11 })).toBeGreaterThanOrEqual(8);
    expect(
      w.active.every(
        (b) => b === e || distance(e, b) > enemies[e.type].radius + enemies[b.type].radius,
      ),
    ).toBe(true);
  }
  expect(act(spawn).spawned).toBe(0);
  act({ type: "kill" });
  expect(w.active).toHaveLength(0);
  expect(w.hazards).toHaveLength(toxicZone.limit);
  act({ type: "clear" });
  expect(w.hazards).toHaveLength(0);
  sim.update(100);
  expect(w.run.phase).toBe("active");
  expect(w.active).toHaveLength(0);
  expect(act({ ...spawn, species: "boss" }).spawned).toBe(8);
  expect(act({ ...spawn, species: "boss" }).spawned).toBe(0);
  const boss = w.active[0];
  if (!boss) throw Error();
  act({ type: "frozen", value: true });
  const z = boss.z;
  sim.update(200);
  expect(boss.z).toBe(z);
  act({ type: "frozen", value: false });
  act({ type: "attacks", value: false });
  Object.assign(boss, { x: 0, z: 10, behavior: "area", windup: 1 });
  sim.update(300);
  expect(sim.snapshot("").players.a?.combat.health).toBe(100);
  expect(boss.behavior).toBe("idle");
  act({ type: "clear" });
  act({ type: "automatic", value: true });
  for (let t = 400; t <= 2000; t += 100) sim.update(t);
  expect(w.active.length).toBeGreaterThan(0);
});

test("every supported Ordinary uses a safe bounded placement and preserves clocks", () => {
  for (const species of ["walker", "runner", "brute", "toxic"] as const) {
    const sim = new Simulation();
    sim.start(["a", "b"], 0);
    sim.develop("a", { type: "reset" });
    const before = sim.waves.run.ticks;
    sim.develop("a", { type: "time", value: "night" });
    expect(sim.waves.run.ticks).toBe(before);
    expect(sim.develop("a", { ...spawn, species, placement: "around", count: 40 }).spawned).toBe(
      40,
    );
    expect(sim.waves.active.every((e) => e.type === species && grid(species).clear(e, e))).toBe(
      true,
    );
    sim.develop("a", { type: "clear" });
    const result = sim.develop("a", { ...spawn, species, placement: "normal" });
    expect(result.spawned).toBeGreaterThan(0);
    expect(result.spawned).toBeLessThan(240);
    expect(result.message).toMatch(/safe sites/);
  }
});
