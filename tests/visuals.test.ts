import * as T from "three";
import { expect, test, vi } from "vitest";
import { landscape } from "../src/client/rendering/arena.ts";
import { character } from "../src/client/rendering/character.ts";
import { comicEnabled, pixelScale } from "../src/client/rendering/comic.ts";
import { feedback } from "../src/client/rendering/feedback.ts";
import { groundEffects, pieceLimit } from "../src/client/rendering/groundEffects.ts";
import { preset, quality, resolution } from "../src/client/rendering/quality.ts";
import { daylight, sky } from "../src/client/rendering/sky.ts";
import { walkers } from "../src/client/rendering/walkers.ts";
import { preferences } from "../src/client/ui/settings.ts";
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
test("local fall starts at the displayed pose and settles at ground level", () => {
  const model = character(new T.Scene());
  const y = () => model.head.getWorldPosition(new T.Vector3()).y;
  const before = y();
  const animate = model.fall();
  animate(0);
  expect(y()).toBeCloseTo(before);
  animate(0.65);
  expect(y()).toBeLessThan(before);
  expect(y()).toBeGreaterThan(0.3);
  animate(1.75);
  expect(y()).toBeCloseTo(0.21, 1);
  model.dispose();
});
test("outline shares animated geometry through cover and clears on cull, elimination and exit", () => {
  const node = () => ({ append() {}, remove() {}, style: {} });
  vi.stubGlobal("document", { createElement: node });
  try {
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(70, 1, 0.1, 100);
    camera.position.set(2, 1.3, 10);
    const horde = walkers(scene, node() as unknown as HTMLElement, preferences());
    const sim = new Simulation();
    sim.start(["a"], 0);
    const frame = sim.snapshot("session");
    frame.run.pending = 0;
    const visible = () =>
      scene.children.filter(
        (m): m is T.InstancedMesh =>
          m instanceof T.InstancedMesh && m.visible && m.material.stencilWrite,
      );
    const geometry = new Set();
    for (const type of Object.keys(enemies) as (keyof typeof enemies)[]) {
      frame.enemies = [[1, type, 200, 0, 0, enemies[type].health, "chase"]];
      horde.apply(frame, true);
      horde.draw(camera, 0.01);
      const parts = visible();
      expect(parts).toHaveLength(6);
      expect(
        parts.every(
          (m) => !Array.isArray(m.material) && !m.material.depthTest && !m.material.depthWrite,
        ),
      ).toBe(true);
      const [torso, , leg] = parts;
      if (!torso || !leg) throw Error();
      geometry.add(torso.geometry);
      const prior = leg.instanceMatrix.array.slice();
      horde.draw(camera, 0.15);
      expect(leg.instanceMatrix.array).not.toEqual(prior);
      camera.rotation.y = Math.PI;
      horde.draw(camera, 0);
      expect(visible()).toHaveLength(0);
      camera.rotation.y = 0;
    }
    expect(geometry.size).toBe(5);
    horde.draw(camera, 0);
    frame.enemies = [];
    horde.apply(frame, false);
    expect(visible()).toHaveLength(0);
    horde.dispose();
    expect(scene.children).toHaveLength(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("red edges follow confirmed loss and never replay on restore or duplicate frames", () => {
  const clock = vi.spyOn(performance, "now").mockReturnValue(0);
  const vignette = { style: { opacity: "0" } };
  vi.stubGlobal("document", {
    getElementById: (id: string) => (id === "wounded" ? vignette : { style: {} }),
  });
  try {
    const sim = new Simulation();
    sim.start(["a"], 0);
    const view = feedback(new T.Scene(), preferences());
    const camera = new T.PerspectiveCamera();
    function render(tick: number, hp: number, armor: number, reset = false, dt = 0.1) {
      const f = sim.snapshot("session");
      f.tick = tick;
      const state = f.players.a?.combat;
      if (!state) throw Error();
      state.health = hp;
      state.armor = armor;
      if (hp > 100) state.levels.maxHealth = 1;
      view.apply(f, "a", reset);
      view.draw(camera, dt);
      return Number(vignette.style.opacity);
    }
    expect(render(1, 100, 50, true)).toBe(0);
    expect(render(2, 120, 50)).toBe(0);
    const peak = render(3, 120, 40);
    expect(peak).toBeCloseTo(1.4 * (0.15 + 10 / 95));
    clock.mockReturnValue(250);
    expect(render(3, 120, 40)).toBeCloseTo(peak / 2);
    clock.mockReturnValue(500);
    expect(render(4, 120, 40)).toBe(0);
    expect(render(5, 80, 0)).toBe(0.86);
    expect(render(6, 60, 0, true)).toBe(0);
    view.dispose();
  } finally {
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

test("comic gameplay defaults on and allows classic comparison", () => {
  expect(comicEnabled("")).toBe(true);
  expect(comicEnabled("?style=classic")).toBe(false);
});
test("pixel scale stays integral and retains small viewports", () => {
  expect([240, 720, 1080, 1440].map(pixelScale)).toEqual([1, 2, 3, 4]);
});
