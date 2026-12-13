import { PerspectiveCamera } from "three";
import { expect, test } from "vitest";
import { clearance, followCamera } from "../src/client/game/camera.ts";
import { controls } from "../src/client/game/input.ts";
import { advance, movement, type PlayerInput, simulate, spawn } from "../src/shared/movement.ts";
import { arena, cabin, move, type Solid, world } from "../src/shared/world.ts";

const forward: PlayerInput = {
  forward: 1,
  right: 0,
  yaw: 0,
  sprint: false,
  crouch: false,
  dodge: false,
  aim: false,
};
function run(count: number, input = forward, p = spawn()) {
  for (let i = 0; i < count; i++) simulate(p, input);
  return p;
}

test("camera yaw rotates forward and strafe", () => {
  const p = run(30, { ...forward, yaw: Math.PI / 2 });
  expect(p.x).toBeCloseTo(4);
  expect(p.z).toBeCloseTo(arena.spawnZ);
  run(30, { ...forward, forward: 0, right: 1, yaw: Math.PI / 2 }, p);
  expect(p.z).toBeCloseTo(arena.spawnZ + 3.6);
});
test("diagonal speed is normalized", () => {
  const p = run(30, { ...forward, right: 1 });
  expect(Math.hypot(p.x, p.z - arena.spawnZ)).toBeCloseTo(4 * Math.sqrt(0.905));
});
test("different render schedules execute the same 30 Hz commands", () => {
  for (const hz of [15, 30, 60, 144]) {
    let remainder = 0;
    const p = spawn();
    for (let i = 0; i < hz; i++) remainder = advance(remainder, 1 / hz, () => simulate(p, forward));
    expect(p).toEqual(run(30));
    expect(remainder).toBeCloseTo(0);
  }
});
test("sprint spends stamina only while moving and stops at exhaustion", () => {
  const sprint = { ...forward, sprint: true };
  const p = run(30, sprint);
  expect(p.stamina).toBe(85);
  expect(p.z).toBeCloseTo(arena.spawnZ - 6.5);
  p.stamina = 0.5;
  run(2, sprint, p);
  expect(p.stamina).toBe(0);
  expect(p.mode).toBe("walk");
  run(1, { ...sprint, forward: 0 }, p);
  expect(p.mode).toBe("idle");
});
test("regeneration waits after sprint, recovers 12 per second and caps", () => {
  const p = run(60, { ...forward, sprint: true });
  run(90, forward, p);
  expect(p.stamina).toBe(70);
  run(30, forward, p);
  expect(p.stamina).toBeCloseTo(82);
  run(46, forward, p);
  expect(p.stamina).toBe(100);
});
test("dodge locks direction and cost for ten ticks and requires enough stamina", () => {
  const p = run(1, { ...forward, dodge: true });
  run(9, { ...forward, forward: -1, dodge: true, aim: true }, p);
  expect(p.z).toBeCloseTo(arena.spawnZ - 3);
  expect(p.stamina).toBe(75);
  expect(p.aiming).toBe(false);
  p.stamina = 24;
  run(1, { ...forward, dodge: true }, p);
  expect(p.mode).toBe("walk");
  expect(p.stamina).toBe(24);
});
test("flat movement and dodge respect all four boundaries", () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const p = spawn();
    p.x = 35.75 * Math.sin(yaw);
    p.z = -35.75 * Math.cos(yaw);
    run(10, { ...forward, yaw, dodge: true }, p);
    expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeCloseTo(arena.halfSize - movement.radius);
    expect(p).not.toHaveProperty("y");
  }
});
test("spawn has a walkable path through both entrances in either direction", () => {
  const p = run(135);
  expect(p.z).toBeCloseTo(-7);
  run(193, { ...forward, forward: -1 }, p);
  expect(p.z).toBeCloseTo(-7 + (193 * 2.8) / 30);
});
test("walls stop forward motion while allowing sliding", () => {
  const p = spawn();
  p.x = 2;
  run(60, forward, p);
  const stop = cabin.halfDepth + 0.12 + movement.radius;
  expect(p.z).toBeCloseTo(stop);
  expect(p.mode).toBe("idle");
  run(10, { ...forward, right: 1 }, p);
  expect(p.x).toBeGreaterThan(2.8);
  expect(p.z).toBeCloseTo(stop);
});
test("dodge and high displacement cannot tunnel through thin obstacles", () => {
  const p = spawn();
  p.x = 2;
  p.z = 6.6;
  run(10, { ...forward, dodge: true }, p);
  expect(p.z).toBeCloseTo(6.08);
  const barrier: Solid = { kind: "wall", x: 0, z: 0, width: 10, depth: 0.01, top: 2, bottom: 0 };
  move(p, 0, -20, movement.radius, [barrier]);
  expect(p.z).toBeCloseTo(0.365);
});
test("input reset clears held and queued actions without rotating view", () => {
  const keys = controls();
  keys.look(100, 3000, 2);
  expect(keys.pitch).toBeCloseTo(-1.12);
  for (const code of ["KeyA", "ShiftRight", "Space"]) keys.key(code, true);
  keys.input.aim = true;
  const p = run(1, keys.input);
  expect(p.mode).toBe("dodge");
  keys.input.dodge = false;
  keys.key("Space", true);
  expect(keys.input.dodge).toBe(false);
  keys.reset();
  expect(keys.input).toEqual({ ...forward, forward: 0, yaw: 0.4 });
  run(10, keys.input, p);
  expect(p.mode).toBe("idle");
});
test("camera stays clear of trunks, walls, lintels, floor and roof", () => {
  const tree = world.find((s) => s.kind === "tree");
  if (!tree) throw new Error("Missing tree");
  expect(clearance({ x: tree.x, z: tree.z - 2 }, 0, 0, 3)).toBeLessThan(0.6);
  expect(clearance({ x: 2, z: 4.6 }, 0, 0, 3)).toBeLessThan(0.3);
  expect(clearance({ x: 0, z: 4.6 }, 0, 0, 3)).toBe(1);
  expect(clearance({ x: 0, z: 4.6 }, 0, 2.4, 3)).toBeLessThan(0.5);
  expect(clearance({ x: 0, z: 0 }, 0, 3, 0)).toBeLessThan(0.5);
  expect(clearance({ x: 0, z: 0 }, 0, -3, 0)).toBeLessThan(0.5);
});
test("camera retracts immediately then smoothly returns", () => {
  const update = followCamera(new PerspectiveCamera());
  const blocked = update({ x: 2, z: 4.6 }, 0, 0, false, 65, 1 / 60);
  const free = update({ x: 0, z: 0 }, 0, 0, false, 65, 1 / 60);
  expect(blocked).toBeLessThan(1);
  expect(free).toBeGreaterThan(blocked);
  expect(free).toBeLessThan(3);
  expect(update({ x: 0, z: 0 }, 0, 0, false, 65, 1)).toBeCloseTo(3.35);
});
test("aiming overrides sprint and turns independently of movement", () => {
  const p = run(12, {
    ...forward,
    aim: true,
    sprint: true,
    right: 1,
    forward: 0,
    yaw: Math.PI / 2,
  });
  expect(p.mode).toBe("walk");
  expect(p.stamina).toBe(100);
  expect(p.yaw).toBeCloseTo(Math.PI / 2);
  expect(p.aiming).toBe(true);
});
test("straight movement stops short of physical trees and rocks", () => {
  for (const kind of ["tree", "rock"]) {
    const s = world.find((s) => s.kind === kind);
    if (!s) throw new Error("Missing obstacle");
    const p = { x: s.x, z: s.z - 2 };
    move(p, 0, 4, movement.radius, [s]);
    expect(p.z).toBeCloseTo(s.z - s.depth / 2 - movement.radius);
  }
});
