import * as T from "three";
import { economy } from "../../shared/economy.ts";
import { cabin, world } from "../../shared/world.ts";
import { batch } from "./batch.ts";
import { type Graphics, quality } from "./quality.ts";
import { sky } from "./sky.ts";
import { woodland } from "./woodland.ts";

export function landscape(scene: T.Scene, mode: Graphics) {
  const light = sky(scene, mode);
  const group = new T.Group();
  scene.add(group);
  const terrain = woodland(mode);
  group.add(...terrain);
  const { shape, cube, bake } = batch();
  for (const { kind, x, z, width, depth, top, bottom } of world) {
    if (kind === "wall" || kind === "lintel") {
      for (let i = 0; i < Math.round((top - bottom) / 0.2); i++)
        shape(cube, i % 2 ? 0x995135 : 0x8b4329, x, bottom + i * 0.2 + 0.1, z, width, 0.2, depth);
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
  shape(cube, 0x73ddc6, -4.7, 1.38, 0, 0.1, 0.54, 0.79, 0, 0, 3);
  shape(cube, 0x102e38, -4.63, 1.38, 0, 0.05, 0.41, 0.13);
  shape(cube, 0x102e38, -4.63, 1.38, 0, 0.05, 0.13, 0.41);
  shape(cube, 0xffbb4e, -4.7, 2.25, 0, 0.16, 0.13, 3.4);
  shape(cube, 0x223739, -2.36, 0.008, 0, 4.4, 0.015, 3.1);
  for (let i = -6; i <= 6; i++)
    shape(cube, 0xf6b44b, -0.32, 0.018, i * 0.23, 0.26, 0.007, 0.12, 0.38);
  const { x: cx, z: cz, radius } = economy.station;
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    shape(
      cube,
      0x6fdccc,
      cx + radius * Math.sin(a),
      0.025,
      cz + radius * Math.cos(a),
      0.25,
      0.008,
      0.05,
      a,
    );
  }
  // Recessed shelves and three colour-coded supply boxes on the kiosk.
  for (let i = -1; i <= 1; i++) {
    shape(cube, 0x142126, -4.66, 0.74, i * 0.31, 0.12, 0.19, 0.28);
    shape(
      cube,
      i === 0 ? 0xc44032 : i === 1 ? 0x5886bc : 0x5ca783,
      -4.59,
      0.74,
      i * 0.31,
      0.03,
      0.13,
      0.24,
    );
    shape(cube, 0xecc17c, -4.57, 0.74, i * 0.31, 0.02, 0.14, 0.04);
  }
  const lightMaterial = new T.MeshBasicMaterial({ color: 0xffdb82 });
  // All ten lit panes and the ceiling bulb share one unlit draw.
  const panes = new T.InstancedMesh(new T.BoxGeometry(), lightMaterial, 11);
  panes.count = 0;
  group.add(panes);
  const transform = new T.Matrix4();
  // One shared tiny falloff texture for lamp halos. The lit panes remain on Low.
  const pixels = new Uint8Array(32 * 32 * 4).fill(255);
  for (let i = 0; i < 1024; i++)
    pixels[4 * i + 3] =
      255 * Math.max(0, 1 - Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5) / 16) ** 3;
  const halo = new T.DataTexture(pixels, 32, 32);
  halo.magFilter = T.LinearFilter;
  halo.needsUpdate = true;
  const haze = new T.SpriteMaterial({
    map: halo,
    color: 0xff832e,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0.76,
  });
  function glow(x: number, y: number, z: number, size: number) {
    panes.setMatrixAt(panes.count++, transform.makeScale(size, size, 0.035).setPosition(x, y, z));
    if (quality[mode].halos) {
      const sprite = new T.Sprite(haze);
      sprite.position.set(x, y, z + Math.sign(z) * 0.28);
      sprite.scale.setScalar(size * 3.1 + 0.9);
      group.add(sprite);
    }
  }
  for (const side of [-1, 1]) {
    shape(cube, 0x293440, side * 2.8, 4.27, 0, 6.12, 0.24, 9.2, 0, -side * 0.39);
    for (let i = -5; i <= 5; i++)
      shape(cube, 0x394c57, side * 2.8, 4.405, i * 0.84, 6.12, 0.056, 0.067, 0, -side * 0.39);
    shape(cube, 0x1d313e, side * 5.59, 3.14, 0, 0.16, 0.34, 9.24);
    for (let i = 0; i < 4; i++)
      if (side > 0 || i === 0 || i === 3)
        shape(cube, 0x54301e, side * 4.78, 1.58, -3 + i * 2, 0.2, 3.1, 0.18);
    for (let i = 0; i < 12; i++)
      shape(cube, 0x73432a, 0, height + 0.1 + i * 0.19, side * d, 10.6 - i * 0.91, 0.19, 0.2);
    for (const edge of [-1, 1]) {
      shape(cube, 0x4d3222, edge * w, 1.6, side * d, 0.35, height, 0.35);
      shape(cube, 0x4d3222, edge * (door / 2 + 0.11), 1.2, side * d, 0.204, 2.4, 0.36);
      shape(cube, 0x69412a, edge * 2.8, 4.26, side * 4.6, 6.17, 0.28, 0.12, 0, -edge * 0.39);
      const x = edge * 3.1;
      glow(x, 1.63, side * 4.14, 1.35);
      glow(x, 1.63, side * 3.86, 1.35);
      shape(cube, 0x442721, x, 0.89, side * 4.2, 1.9, 0.14, 0.29);
      // Pinned-open door leaves stay against solid wall panels.
      const post = edge * (door / 2 + 0.61);
      shape(cube, 0x394f50, post, 1.16, side * 4.16, 0.85, 2.29, 0.06);
      for (const sign of [-1, 1]) {
        shape(cube, 0x26373b, post, 1.16 + sign * 0.79, side * 4.21, 0.85, 0.11, 0.05);
        shape(cube, 0x344746, x + sign * 0.965, 1.63, side * 4.16, 0.38, 1.45, 0.07);
        for (let i = -3; i <= 3; i++)
          shape(cube, 0x536561, x + sign * 0.965, 1.63 + i * 0.18, side * 4.21, 0.32, 0.1, 0.06);
      }
      shape(
        cube,
        0x202c2f,
        edge * (door / 2 + 0.61),
        1.16,
        side * 4.21,
        1.72,
        0.1,
        0.06,
        0,
        edge * 1.11,
      );
      for (const offset of [-0.69, 0, 0.69]) {
        shape(cube, 0x452a22, x + offset, 1.63, side * 3.82, 0.09, 1.46, 0.1);
        shape(cube, 0x452a22, x, 1.63 + offset, side * 3.82, 1.46, 0.09, 0.1);
      }
      for (const offset of [-0.69, 0, 0.69]) {
        shape(cube, 0x452a22, x + offset, 1.63, side * 4.18, 0.09, 1.46, 0.1);
        shape(cube, 0x452a22, x, 1.63 + offset, side * 4.18, 1.46, 0.09, 0.1);
      }
    }
    shape(cube, 0x47291b, 0, 2.49, side * d, 2.85, 0.18, 0.36);
    glow(0, 2.87, side * 4.16, 0.25);
    for (let i = -1; i <= 1; i++)
      shape(cube, 0x382519, 0, 4.07 + i * 0.17, side * 4.12, 1, 0.11, 0.08);
    for (const y of [2.7, 3.04]) shape(cube, 0x23252b, 0, y, side * 4.19, 0.4, 0.07, 0.26);
    const porch = new T.PointLight(0xff9a41, 20, 6);
    porch.position.set(0, 2.65, side * 4.7);
    group.add(porch);
    shape(cube, 0x452f22, 0, 3, side * 2.2, 10, 0.25, 0.24);
  }
  shape(cube, 0x66544c, 3.55, 4.75, -1.7, 0.85, 2.9, 0.85);
  shape(cube, 0x342f30, 3.55, 6.23, -1.7, 1.06, 0.24, 1.06);
  const lamp = new T.PointLight(0xffae56, 32, 9);
  lamp.position.set(0, 2.6, 0);
  group.add(lamp);
  panes.setMatrixAt(panes.count++, transform.makeScale(0.31, 0.28, 0.31).setPosition(0, 2.72, 0));

  shape(cube, 0x262527, 0, 2.97, 0, 0.064, 0.45, 0.064);
  shape(cube, 0x263638, 0, 2.87, 0, 0.65, 0.083, 0.65);
  const house = bake();
  group.add(house);
  return {
    update: light.update,
    dispose() {
      group.removeFromParent();
      for (const mesh of [house, ...terrain]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      panes.dispose();
      panes.geometry.dispose();
      halo.dispose();
      haze.dispose();
      lightMaterial.dispose();
      light.dispose();
    },
  };
}
