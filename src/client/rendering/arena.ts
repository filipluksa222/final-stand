import * as T from "three";
import { arena, cabin, world } from "../../shared/world.ts";
import { batch } from "./batch.ts";

export function landscape(scene: T.Scene) {
  const { shape, cube, pine, rock, bake } = batch();
  let seed = 92;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  scene.background = new T.Color(0x9bb7cb);
  scene.fog = new T.FogExp2(0x87a9bd, 0.033);
  const sun = new T.DirectionalLight(0xffdfaa, 2.4);
  sun.position.set(13, 20, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, far: 65 });
  sun.shadow.normalBias = 0.035;
  scene.add(sun, new T.HemisphereLight(0xd0eaff, 0x92867c, 1.58));

  shape(cube, 0x49583e, 0, -0.11, 0, 110, 0.2, 110);
  function tree(x: number, z: number, h: number, w: number) {
    shape(cube, 0x4d362d, x, h * 0.36, z, w, h * 0.72, w);
    for (let i = 0; i < 4; i++) {
      const radius = h * (0.2 - i * 0.033);
      shape(
        pine,
        [0x123632, 0x19483c, 0x245748, 0x356856][i] ?? 0,
        x,
        2.8 + (h - 2.8) * (0.2 + i * 0.2),
        z,
        radius,
        (h - 2.8) * 0.4,
        radius,
        random() * 4,
      );
    }
  }
  // Distant pines and a low rail mark the edge of the clearing.
  const limit = arena.halfSize;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 55; i++) {
      tree(side * (36 + random() * 9), random() * 84 - 42, 8 + random() * 13, 0.6);
      tree(random() * 84 - 42, side * (36 + random() * 9), 8 + random() * 13, 0.6);
    }
    for (let i = -limit; i <= limit; i += 3) {
      shape(cube, 0x614738, i, 0.6, side * limit, 0.2, 1.2, 0.2);
      shape(cube, 0x614738, side * limit, 0.6, i, 0.2, 1.2, 0.2);
    }
    for (const y of [0.35, 0.9]) {
      shape(cube, 0x806044, 0, y, side * limit, limit * 2, 0.14, 0.1);
      shape(cube, 0x806044, side * limit, y, 0, 0.1, 0.14, limit * 2);
    }
  }

  for (const s of world) {
    const { x, z, width, depth, top, bottom } = s;
    if (s.kind === "tree") tree(x, z, top, width);
    if (s.kind === "rock")
      shape(rock, 0x677175, x, top * 0.32, z, width * 0.52, top * 0.7, depth * 0.52);
    if (s.kind === "wall" || s.kind === "lintel") {
      for (let i = 0; i < Math.round((top - bottom) / 0.2); i++)
        shape(cube, i % 2 ? 0x975734 : 0x814729, x, bottom + i * 0.2 + 0.1, z, width, 0.2, depth);
      // Recessed seams between the wall planks.
      for (let i = 1; i < (top - bottom) / 0.2; i++)
        shape(cube, 0x593522, x, bottom + i * 0.2, z, width + 0.005, 0.016, depth + 0.005);
    }
  }
  const { halfWidth: w, halfDepth: d, height, door } = cabin;
  for (let i = 0; i < 25; i++)
    shape(cube, i % 2 ? 0x98633e : 0x885532, -w + 0.2 + i * 0.4, -0.05, 0, 0.398, 0.1, 2 * d + 0.3);
  shape(cube, 0x42281b, 0, height, 0, w * 2, 0.14, d * 2);
  // Flush wall kiosk, paired supply lockers and a striped purchase mat.
  shape(cube, 0x172b32, -4.81, 1.22, 0, 0.13, 2.38, 3.4);
  for (const side of [-1, 1]) {
    shape(cube, 0x367670, -4.73, 1.13, side * 1.05, 0.11, 1.95, 0.96);
    for (let i = 0; i < 5; i++)
      shape(cube, 0x192f38, -4.66, 1.47 + 0.09 * i, side * 1.05, 0.03, 0.046, 0.64);
    shape(cube, 0xffbb4e, -4.65, 0.96, side * 0.77, 0.04, 0.32, 0.06);
  }
  shape(cube, 0x73ddc6, -4.7, 1.38, 0, 0.1, 0.54, 0.79);
  shape(cube, 0x102e38, -4.63, 1.38, 0, 0.05, 0.41, 0.13);
  shape(cube, 0x102e38, -4.63, 1.38, 0, 0.05, 0.13, 0.41);
  shape(cube, 0xffbb4e, -4.7, 2.25, 0, 0.16, 0.13, 3.4);
  shape(cube, 0x223739, -2.36, 0.008, 0, 4.4, 0.015, 3.1);
  for (let i = -6; i <= 6; i++)
    shape(cube, 0xf6b44b, -0.32, 0.018, i * 0.23, 0.26, 0.007, 0.12, 0.38);
  const lightMaterial = new T.MeshBasicMaterial({ color: 0xffdb82 });
  const pane = new T.BoxGeometry();
  function glow(x: number, y: number, z: number, size: number) {
    const window = new T.Mesh(pane, lightMaterial);
    window.scale.set(size, size, 0.035);
    window.position.set(x, y, z);
    scene.add(window);
  }
  for (const side of [-1, 1]) {
    shape(cube, 0x293440, side * 2.8, 4.27, 0, 6.12, 0.24, 9.2, 0, -side * 0.39);
    for (let i = 0; i < 12; i++)
      shape(cube, 0x73432a, 0, height + 0.1 + i * 0.19, side * d, 10.6 - i * 0.91, 0.19, 0.2);
    for (const edge of [-1, 1]) {
      shape(cube, 0x4d3222, edge * w, 1.6, side * d, 0.35, height, 0.35);
      shape(cube, 0x4d3222, edge * (door / 2 + 0.1), 1.25, side * d, 0.2, 2.5, 0.36);
      shape(cube, 0x69412a, edge * 2.8, 4.26, side * 4.6, 6.17, 0.28, 0.12, 0, -edge * 0.39);
      const x = edge * 3.1;
      glow(x, 1.63, side * 4.14, 1.35);
      for (const offset of [-0.69, 0, 0.69]) {
        shape(cube, 0x452a22, x + offset, 1.63, side * 4.18, 0.09, 1.46, 0.1);
        shape(cube, 0x452a22, x, 1.63 + offset, side * 4.18, 1.46, 0.09, 0.1);
      }
    }
    shape(cube, 0x47291b, 0, 2.49, side * d, 2.85, 0.18, 0.36);
    glow(0, 2.87, side * 4.16, 0.25);
    for (let i = -1; i <= 1; i++)
      shape(cube, 0x382519, 0, 4.07 + i * 0.17, side * 4.12, 1, 0.11, 0.08);
    const porch = new T.PointLight(0xff9a41, 11, 5);
    porch.position.set(0, 2.65, side * 4.7);
    scene.add(porch);
    shape(cube, 0x452f22, 0, 3, side * 2.2, 10, 0.25, 0.24);
  }
  shape(cube, 0x66544c, 3.55, 4.75, -1.7, 0.85, 2.9, 0.85);
  shape(cube, 0x342f30, 3.55, 6.23, -1.7, 1.06, 0.24, 1.06);
  const lamp = new T.PointLight(0xffae56, 27, 9);
  lamp.position.set(0, 2.6, 0);
  scene.add(lamp);
  glow(0, 2.72, 0, 0.3);

  // Overlapping flat patches form a worn path and break up the grass.
  for (let i = 0; i < 480; i++) {
    const z = (i % 2 ? 1 : -1) * (4.15 + random() * 26);
    const x = random() * 2.2 - 1.1 + Math.sin(z * 0.45) * 0.48;
    shape(
      rock,
      i % 3 ? 0x987452 : 0x856545,
      x,
      -0.021,
      z,
      0.38 + random() * 0.7,
      0.032,
      0.84,
      random() * 3,
    );
  }
  const blade = new T.ConeGeometry(1, 1, 3, 1, true);
  for (let i = 0; i < 1750; i++) {
    const x = random() * 62 - 31,
      z = random() * 62 - 31;
    if ((Math.abs(x) < 5.4 && Math.abs(z) < 4.4) || Math.abs(x - Math.sin(z * 0.45) * 0.48) < 1.39)
      continue;
    if (i % 4 === 0)
      shape(rock, i % 8 ? 0x576442 : 0x3e5239, x, -0.043, z, 1.6, 0.04, 1.3, random() * 3);
    else
      for (let j = -1; j < 2; j++)
        shape(
          blade,
          j === 0 ? 0x839044 : 0x617938,
          x + j * 0.075,
          0.1,
          z,
          0.055,
          0.19 + random() * 0.35,
          0.055,
          0,
          -j * 0.45,
        );
  }
  blade.dispose();
  const terrain = bake();
  scene.add(terrain);
  return () => {
    terrain.geometry.dispose();
    terrain.material.dispose();
    sun.shadow.dispose();
    pane.dispose();
    lightMaterial.dispose();
  };
}
