import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as T from "three";
import { type GLTF, GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, expect, test, vi } from "vitest";
import {
  actions,
  EnemyAssets,
  elites,
  ordinary,
  validateClips,
} from "../src/client/rendering/enemyAssets.ts";
import { sampleRow } from "../src/client/rendering/enemyCrowd.ts";
import { EnemyMotion } from "../src/client/rendering/enemyMotion.ts";
import { infectedArt } from "../src/client/rendering/infectedArt.ts";
import { walkers } from "../src/client/rendering/walkers.ts";
import { preferences } from "../src/client/ui/settings.ts";
import { Simulation } from "../src/server/simulation.ts";
import { advanceWalkers, createWalker } from "../src/server/walkers.ts";
import type { Enemy } from "../src/shared/enemies.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("canonical bytes, four identical maps, seven actions and dedicated Elite emission", () => {
  const inventory = readFileSync("docs/ENEMY_RENDERING_007D41.md", "utf8");
  const pictures = new Map<string, Buffer>();
  for (const key of [...ordinary, ...elites]) {
    const data = readFileSync(`public/enemies/${key}.glb`);
    const hash = createHash("sha256").update(data).digest("hex");
    const row = inventory.split("\n").find((line) => line.includes(`| ${key}.glb `));
    expect(row).toContain(hash);
    expect(row).toContain(data.length.toString());
    const end = 20 + data.readUInt32LE(12);
    const g = JSON.parse(data.toString("utf8", 20, end));
    expect(g.animations.map((a: { name: string }) => a.name).sort()).toEqual([...actions].sort());
    expect(g.samplers).toEqual([{ magFilter: 9729, minFilter: 9987 }]);
    expect(g.images).toHaveLength(4);
    for (const image of g.images) {
      const { byteOffset, byteLength } = g.bufferViews[image.bufferView];
      const start = end + 8 + byteOffset;
      const body = data.subarray(start, start + byteLength);
      expect(body.equals(pictures.get(image.name) ?? body)).toBe(true);
      pictures.set(image.name, body);
    }
    const ember = g.materials.find((m: { name: string }) => m.name === "Ember");
    if (key.startsWith("elite-")) {
      expect(ember.emissiveFactor[0]).toBe(1);
      expect(ember.extensions.KHR_materials_emissive_strength.emissiveStrength).toBe(8);
    } else expect(ember).toBeUndefined();
  }
  expect(pictures.size).toBe(4);
});

function mockModel() {
  const scene = new T.Group();
  const geometry = new T.BufferGeometry();
  for (const name of ["skinIndex", "skinWeight"])
    geometry.setAttribute(name, new T.Float32BufferAttribute([1, 0, 0, 0], 4));
  const material = new T.MeshStandardMaterial({ map: new T.Texture() });
  const mesh = new T.SkinnedMesh(geometry, material);
  mesh.skeleton = new T.Skeleton();
  scene.add(mesh);
  const animations = actions.map(
    (name) => new T.AnimationClip(name, 1, [new T.NumberKeyframeTrack("x", [0, 1], [0, 1])]),
  );
  return {
    asset: { scene, animations } as GLTF,
    geometry,
    material,
    map: material.map as T.Texture,
  };
}

test("deduplicates requests and decoded maps, disposes shared maps only on bank release", async () => {
  const bank = new EnemyAssets();
  const a = mockModel(),
    b = mockModel();
  const first = vi.spyOn(a.map, "dispose"),
    second = vi.spyOn(b.map, "dispose");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("ok")),
  );
  vi.spyOn(GLTFLoader.prototype, "parseAsync")
    .mockResolvedValueOnce(a.asset)
    .mockResolvedValueOnce(b.asset);
  const dispose = vi.fn();
  const build = vi.fn(() => ({ dispose }));
  const pending = bank.load("runner", build);
  expect(bank.load("runner", build)).toBe(pending);
  await pending;
  await bank.load("brute", build);
  await bank.load("runner", build);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(build).toHaveBeenCalledTimes(2);
  expect(a.material.map).toBe(b.material.map);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledOnce();
  bank.dispose();
  bank.dispose();
  expect(first).toHaveBeenCalledOnce();
  expect(dispose).toHaveBeenCalledTimes(2);
});

test("a failed variant stays isolated and retries only in a new scene", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 404 })),
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const bank = new EnemyAssets();
  await bank.load("walker", vi.fn());
  await bank.load("walker", vi.fn());
  expect(bank.failed.has("walker")).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
  bank.dispose();
  expect(() => validateClips(mockModel().asset.animations.slice(1))).toThrow();
});

test("late parse releases its model and never attaches to a disposed scene", async () => {
  const bank = new EnemyAssets();
  const { asset, geometry, map } = mockModel();
  const dispose = vi.spyOn(geometry, "dispose"),
    release = vi.spyOn(map, "dispose");
  vi.stubGlobal("fetch", async () => new Response("ok"));
  vi.spyOn(GLTFLoader.prototype, "parseAsync").mockImplementation(async () => {
    bank.dispose();
    return asset;
  });
  const build = vi.fn();
  await bank.load("walker", build);
  expect(build).not.toHaveBeenCalled();
  expect(dispose).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
  expect(bank.failed.size).toBe(0);
});

const enemy: Enemy = { id: 1, type: "walker", x: 0, z: 0, yaw: 0, behavior: "chase", health: 80 };
const clips = { Attack: { duration: 28 / 24 }, Hit: { duration: 14 / 24 } };
test("loops interpolate, one-shots including Death clamp to the final sample", () => {
  const range = { offset: 12, frames: 24, duration: 1 };
  expect(sampleRow(range, 1.25, true)).toBe(18);
  expect(sampleRow(range, 0.5625, false)).toBe(25.5);
  for (const t of [1, 1.3, 50]) expect(sampleRow(range, t, false)).toBe(36);
});

test.each([30, 60, 144])("displacement advances the gait consistently at synthetic %i Hz", (hz) => {
  const m = new EnemyMotion(2),
    seed = m.seconds;
  expect(seed).not.toBe(new EnemyMotion(3).seconds);
  for (let i = 0; i < hz; i++) m.advance("walker", enemy, { ...enemy, x: 1.8 / hz }, 1 / hz);
  expect(m.action).toBe("Walk");
  expect(m.seconds - seed).toBeCloseTo(1);
  m.advance("walker", enemy, enemy, 0);
  expect(m.seconds - seed).toBeCloseTo(1);
  m.advance("walker", enemy, enemy, 0.2);
  expect(m.action).toBe("Idle");
  m.advance("runner", enemy, { ...enemy, x: 6 }, 1 / hz);
  expect(m.action).toBe("Idle");
  m.advance("runner", enemy, { ...enemy, x: 4.5 / hz }, 1 / hz);
  expect(m.action).toBe("Run");
});

test("windup is edge triggered, resists duplicate hits, recovers and re-arms", () => {
  const m = new EnemyMotion(1),
    attack: Enemy = { ...enemy, behavior: "attack" };
  m.observe(enemy, 1, true);
  m.observe(attack, 2, false);
  m.advance("walker", enemy, enemy, 0.2, clips);
  expect(m.seconds).toBeCloseTo(0.285);
  expect(m.observe({ ...attack, health: 70 }, 8, false)).toBe(true);
  expect(m.observe(enemy, 7, false)).toBe(false);
  expect(m.observe(enemy, 8, false)).toBe(false);
  expect(m.action).toBe("Attack");
  expect(m.seconds).toBeCloseTo(0.285);
  m.advance("walker", enemy, enemy, 0.4, clips);
  expect(m.seconds).toBe(0.57);
  m.observe({ ...enemy, behavior: "recover" }, 14, false);
  m.advance("walker", enemy, enemy, 0.61, clips);
  expect(m.action).toBe("Idle");
  m.observe(attack, 20, false);
  expect(m.seconds).toBe(0);
  m.observe({ ...enemy, behavior: "stunned" }, 21, false);
  expect(m.action).toBe("Stunned");
  m.observe(attack, 51, false);
  expect(m.seconds).toBe(0.57);
  m.observe(enemy, 52, false);
  expect(m.action).toBe("Idle");
});

test("rapid damage cannot rewind Hit or replay after full recovery", () => {
  const m = new EnemyMotion(1);
  m.observe(enemy, 1, true);
  m.observe({ ...enemy, health: 63 }, 2, false);
  m.advance("walker", enemy, enemy, 0.15, clips);
  m.observe({ ...enemy, health: 52 }, 3, false);
  expect(m.action).toBe("Hit");
  expect(m.seconds).toBe(0.15);
  m.advance("walker", enemy, enemy, 0.5, clips);
  expect(m.action).toBe("Idle");
  expect(m.observe({ ...enemy, health: 1 }, 21, true)).toBe(false);
  expect(m.action).toBe("Idle");
});

test("burst deaths leave twelve bodies, pause freezes them, round and reconnect rebuild fresh slots", () => {
  const node = () => ({ append() {}, remove() {}, style: {} });
  vi.stubGlobal("document", { createElement: node });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const h = walkers(scene, node() as unknown as HTMLElement, preferences());
  const sim = new Simulation();
  sim.start(["a"], 0);
  const frame = sim.frame("case");
  frame.enemies = Array.from({ length: 20 }, (_, i) => [i, "walker", 0, -500, 0, 80, "chase"]);
  h.apply(frame, true);
  h.draw(camera, 0.05);
  frame.enemies = [];
  frame.tick++;
  h.apply(frame, false);
  expect(h.fallenCount()).toBe(12);
  expect(h.diagnostics().actors).toHaveLength(0);
  h.clear();
  frame.round++;
  h.apply(frame, true);
  h.draw(camera, 0);
  expect(h.fallenCount()).toBe(12);
  h.draw(camera, 1.31);
  expect(h.fallenCount()).toBe(0);
  frame.enemies = [[0, "toxic", 0, -500, 0, 20, "attack"]];
  frame.tick++;
  h.apply(frame, false);
  expect(h.diagnostics().actors[0]?.[2]).toBe("Attack");
  frame.round++;
  frame.enemies = [[0, "runner", 0, -500, 0, 10, "idle"]];
  h.apply(frame, true);
  expect(h.diagnostics().actors[0]?.slice(0, 3)).toEqual([0, "runner", "Idle"]);
  frame.tick += 30;
  frame.enemies = [];
  h.apply(frame, true);
  expect(h.fallenCount()).toBe(0);
  h.dispose();
  expect(scene.children).toHaveLength(0);
});

test("Brute strike pose cannot extend the server boundary on the damage tick", () => {
  const sim = new Simulation();
  sim.start(["a"], 0);
  const sample = sim.snapshot("session").players.a;
  const player = sample && { state: sample.state, combat: { state: sample.combat } };
  if (!player) throw Error("Missing player");
  const players = new Map([["a", player]]);
  const e = createWalker(1, { x: player.state.x, z: player.state.z - 1.54 }, 0, "brute");
  const hp = player.combat.state.health;
  for (let tick = 0; tick < 23; tick++) advanceWalkers([e], players, tick, 1);
  expect(e.windup).toBe(1);
  const inside = { ...e };
  e.z = player.state.z - 1.56;
  advanceWalkers([e], players, 23, 1);
  expect(player.combat.state.health).toBe(hp);
  expect(e.windup).toBe(0);
  advanceWalkers([inside], players, 23, 1);
  expect(player.combat.state.health).toBeLessThan(hp);
});

test("development fallback holds 240 bodies and 12 simultaneous corpses with limbs and contacts", () => {
  const node = () => ({ append() {}, remove() {}, style: {} });
  vi.stubGlobal("document", { createElement: node });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const h = walkers(scene, node() as unknown as HTMLElement, preferences());
  const sim = new Simulation();
  sim.start(["a"], 0);
  const frame = sim.frame("case");
  const state = { frozen: false, automatic: false, attacks: true, revision: 0 };
  frame.enemies = Array.from({ length: 240 }, (_, i) => [i, "walker", 0, -500, 0, 80, "chase"]);
  h.apply(frame, true, state);
  h.draw(camera, 0);
  expect(h.workload()).toMatchObject({
    capacity: 252,
    submitted: 240,
    procedural: 240,
    contacts: 240,
    culled: 0,
  });
  frame.enemies.forEach((e) => {
    e[0] += 240;
  });
  frame.tick++;
  h.apply(frame, false);
  h.draw(camera, 0.05);
  expect(h.workload()).toMatchObject({
    submitted: 240,
    procedural: 252,
    contacts: 252,
    corpses: 12,
  });
  const batches = scene.children.filter((n) => n instanceof T.InstancedMesh);
  expect(batches.filter((m) => m.count === 504 && m.instanceMatrix.count === 504)).toHaveLength(2);
  h.dispose();
  expect(scene.children).toHaveLength(0);
});

test("comic bodies are built from joint pivots without source meshes", () => {
  const names = [
    "Hips",
    "Spine",
    "Chest",
    "Neck",
    "Head",
    ...[".L", ".R"].flatMap((side) =>
      ["UpperArm", "Forearm", "Hand", "Thigh", "Shin", "Foot"].map((n) => n + side),
    ),
  ];
  const bones = names.map((name, i) => {
    const bone = new T.Bone();
    bone.name = name;
    bone.position.y = i / 10;
    bone.updateMatrixWorld();
    return bone;
  });
  const rig = new T.Skeleton(bones);
  const silhouettes = new Set<number>();
  for (const key of [...ordinary, ...elites]) {
    const { geometry: g, material } = infectedArt(key, rig);
    const count = g.getAttribute("position").count;
    silhouettes.add(count);
    expect(g.getAttribute("skinIndex").count).toBe(count);
    expect(g.getAttribute("color").count).toBe(count);
    expect(g.getAttribute("position").array.every(Number.isFinite)).toBe(true);
    expect(new Set(g.getAttribute("skinIndex").array)).toContain(names.indexOf("Head"));
    g.dispose();
    material.dispose();
  }
  expect(silhouettes.size).toBe(8);
});
