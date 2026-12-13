import * as T from "three";
import { expect, test } from "vitest";
import { landscape } from "../src/client/rendering/arena.ts";
import { groundEffects, pieceLimit } from "../src/client/rendering/groundEffects.ts";
import { preset, quality, resolution } from "../src/client/rendering/quality.ts";
import { daylight, sky } from "../src/client/rendering/sky.ts";
import { Simulation } from "../src/server/simulation.ts";
import { config } from "../src/shared/config.ts";
import { activeCaps, enemies, toxicZone } from "../src/shared/enemies.ts";
import { drops, throwing } from "../src/shared/equipment.ts";
import { world } from "../src/shared/world.ts";

const hz = config.targetHz;
test("active ticks give a continuous five, two, six, two minute cycle", () => {
  expect([0, 300, 420, 780, 900].map((s) => daylight(s * hz).phase)).toEqual([
    "day",
    "sunset",
    "night",
    "dawn",
    "day",
  ]);
  for (const s of [300, 420, 780, 900]) {
    expect(Math.abs(daylight(s * hz).day - daylight(s * hz - 1).day)).toBeLessThan(0.001);
  }
  expect(daylight(360 * hz).day).toBeCloseTo(0.5);
  expect(daylight(840 * hz).day).toBeCloseTo(0.5);
  expect(daylight(0)).toEqual(daylight(900 * hz));
});

test("observers joining late derive the same light and fog from one snapshot at any quality", () => {
  const a = new T.Scene(),
    b = new T.Scene();
  const first = sky(a, "low"),
    late = sky(b, "high");
  first.update(302 * hz);
  const ticks = 371 * hz;
  first.update(ticks);
  late.update(ticks);
  const light = (scene: T.Scene) => scene.children.find((o) => o instanceof T.DirectionalLight);
  expect(light(a)?.position).toEqual(light(b)?.position);
  expect(light(a)?.color).toEqual(light(b)?.color);
  expect(a.fog?.color).toEqual(b.fog?.color);
  expect(light(a)?.castShadow).toBe(false);
  expect(light(b)?.shadow.mapSize.x).toBe(2048);
  first.dispose();
  late.dispose();
});

test("old or invalid preferences select Medium and presets scale the drawing buffer", () => {
  for (const v of [undefined, null, {}, "toString", "ultra"]) expect(preset(v)).toBe("medium");
  expect([resolution("low", 1), resolution("medium", 1), resolution("high", 1)]).toEqual([
    0.72, 0.9, 1,
  ]);
  expect(resolution("high", 3)).toBe(2);
});

const modes = ["low", "medium", "high"] as const;
test("baked walls, trunks and open approaches match on every preset, with deterministic disposal", () => {
  const scene = new T.Scene();
  let vertices = 0;
  for (const mode of modes) {
    const terrain = landscape(scene, mode);
    scene.updateMatrixWorld();
    const ray = new T.Raycaster();
    const solids: T.Mesh[] = [];
    scene.traverse((o) => {
      if (o instanceof T.Mesh) solids.push(o);
    });
    for (const side of [-1, 1]) {
      for (const x of [-1.12, 0, 1.12, 2.4]) {
        ray.set(new T.Vector3(x, 1.5, side * 6), new T.Vector3(0, 0, -side));
        ray.far = 12;
        expect(ray.intersectObjects(solids, false).length > 0).toBe(x === 2.4);
      }
    }
    for (const kind of ["tree", "rock"]) {
      const cover = world.find((s) => s.kind === kind);
      if (!cover) throw Error("Missing cover");
      ray.set(new T.Vector3(cover.x, 0.42, cover.z + 2), new T.Vector3(0, 0, -1));
      const first = ray.intersectObjects(solids, false)[0];
      expect(Math.abs((first?.distance ?? Infinity) - (2 - cover.depth / 2))).toBeLessThan(0.18);
    }
    const geometries = new Set<T.BufferGeometry>();
    let count = 0;
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        geometries.add(o.geometry);
        count += o.geometry.getAttribute("position").count;
      }
    });
    expect(count).toBeGreaterThan(vertices);
    vertices = count;
    for (const geometry of geometries)
      geometry.addEventListener("dispose", () => geometries.delete(geometry));
    terrain.dispose();
    expect(geometries.size).toBe(0);
    expect(scene.children).toHaveLength(0);
  }
});
test.each(modes)("simultaneous capped effects preserve boss and zone radii on %s", (graphics) => {
  const scene = new T.Scene();
  const view = groundEffects(scene, { graphics });
  const sim = new Simulation();
  sim.start(["a", "b"], 0);
  const frame = sim.snapshot("session");
  const item = (id: number) => ({ id, x: 0, z: 0, remaining: 1 });
  frame.loot = Array.from({ length: drops.limit }, (_, i) => ({ ...item(i), type: "ammo" }));
  frame.fires = Array.from({ length: throwing.fires }, (_, i) => item(i));
  frame.hazards = Array.from({ length: toxicZone.limit }, (_, i) => item(i));
  frame.projectiles = Array.from({ length: throwing.projectiles }, (_, i) => ({
    ...item(i),
    type: "shock",
    y: 1,
  }));
  frame.enemies = Array.from({ length: activeCaps.coop }, (_, i) => [
    i,
    "walker",
    0,
    0,
    0,
    100,
    "stunned",
  ]);
  frame.enemies[0] = [0, "boss", 0, 0, 0, 7000, "area"];
  frame.bossWindup = 42;
  const layers = scene.children.filter((m) => m instanceof T.InstancedMesh);
  const pieces = layers.find((m) => m.geometry instanceof T.BoxGeometry);
  const ring = layers.find((m) => m.geometry instanceof T.RingGeometry);
  if (!pieces || !ring) throw Error("Missing instance buffers");
  for (let i = 0; i < 24; i++) {
    frame.tick++;
    view.apply(frame, false);
    expect(pieces.count).toBeLessThanOrEqual(pieceLimit);
    expect(ring.count).toBe(1 + throwing.fires + toxicZone.limit);
  }
  const matrix = new T.Matrix4();
  ring.getMatrixAt(ring.count - 1, matrix);
  expect(matrix.elements[0]).toBe(enemies.boss.area.reach);
  const peak = pieces.count;
  view.apply(frame, true);
  expect(peak - pieces.count).toBe(6 * quality[graphics].particles * 3);
  frame.enemies = frame.enemies.map(([id]) => [
    id,
    "boss",
    id * 100,
    0,
    0,
    7000,
    id % 2 ? "attack" : "area",
  ]);
  view.apply(frame, false);
  expect(ring.count).toBe(activeCaps.coop + throwing.fires + toxicZone.limit);
  expect(ring.count).toBeLessThanOrEqual(ring.instanceMatrix.count);
  expect(pieces.count).toBeLessThanOrEqual(pieceLimit);
  ring.getMatrixAt(ring.count - 1, matrix);
  expect(matrix.elements[0]).toBeCloseTo(enemies.boss.attack.reach);
  view.dispose();
  expect(scene.children).toHaveLength(0);
});
