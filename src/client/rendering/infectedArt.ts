import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { batch } from "./batch.ts";
import type { Part, Variant } from "./enemyAssets.ts";

// Sculpt in the GLB bind pose. Pack rigid details into the enamel primitive
// so the existing instancing, stencil and death poses all share the same mesh.
export function infectedArt(key: Variant, parts: Part[]) {
  const elite = key.startsWith("elite-"),
    brute = key.endsWith("brute"),
    toxic = key.endsWith("toxic"),
    runner = key.endsWith("runner");
  const skin = parts.find((p) => p.material.name === "Blighted skin");
  const detail = parts.find((p) => p.material.name === "Enamel");
  if (!skin || !detail) return;
  const head = detail.skeleton.bones.findIndex((b) => b.name === "Head");
  if (head < 0) return;
  const ink = 0x17121c,
    red = 0x9e2328,
    bone = 0xffdf9f;
  for (const { geometry, material: m } of parts) {
    if (m.name === "Sinew") m.color.setHex(0x922631);
    if (m.name === "Bile membrane") m.color.setHex(elite ? 0xff963b : 0xc2ec4a);
    if (m.name === "Waxed leather") m.color.setHex(0x382630);
    if (m.name === "Blighted skin")
      m.color
        .set(toxic ? 0xd9ff9a : brute ? 0xffbbb2 : runner ? 0xffa995 : 0xffe4cb)
        .multiplyScalar(1.38);
    const pos = geometry.getAttribute("position"),
      joints = geometry.getAttribute("skinIndex");
    // Exaggerated jaw, narrow sprinter waist and asymmetric striking arm.
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i),
        j = joints.getX(i);
      const arm = brute && j >= 5 && j <= 12;
      const scale = arm
        ? 1 + Math.min(1, Math.max(0, (Math.abs(x) - 0.29) * 4)) * (x > 0 ? 0.37 : 0.08)
        : runner && j <= 2
          ? 0.84
          : toxic && j <= 2
            ? 1.12
            : 1;
      pos.setXYZ(i, x * scale, y, z + (scale - 1) * z);
    }
    geometry.computeBoundingSphere();
  }
  const b = batch(),
    ball = new T.SphereGeometry(0.5, 8, 5),
    fang = new T.ConeGeometry(0.5, 1, 6);
  const y = brute ? 2.23 : toxic ? 1.91 : 1.83;
  const z = brute ? 0.25 : toxic ? 0.2 : 0.18;
  const s = brute ? 1.4 : toxic ? 1.13 : 1;
  function mark(
    g: T.BufferGeometry,
    c: number,
    x: number,
    h: number,
    d: number,
    w: number,
    l: number,
    t: number,
    r = 0,
  ) {
    b.shape(g, c, x * s, y + h * s, z + d * s, w * s, l * s, t * s, 0, r);
  }
  for (const side of [-1, 1]) {
    const eye = side * 0.048;
    mark(ball, ink, eye, -0.131, 0.103, 0.101, 0.058, 0.052, side * 0.27);
    mark(ball, elite ? 0xff5428 : bone, eye, -0.133, 0.128, 0.049, 0.018, 0.014, side * 0.28);
    mark(ball, red, eye, -0.171, 0.098, 0.017, 0.067, 0.017, side * 0.13);
    if (toxic) {
      for (let i = 0; i < 4; i++)
        mark(
          ball,
          i % 2 ? 0xa2bd24 : 0xd9e643,
          side * (0.089 + 0.014 * (i % 2)),
          -0.12 + i * 0.038,
          0.047 - i * 0.032,
          0.083,
          0.086,
          0.084,
        );
    } else if (brute) {
      mark(fang, bone, side * 0.076, -0.204, 0.131, 0.044, 0.11, 0.045, -side * 0.35);
    } else if (!runner) {
      for (let i = 0; i < 5; i++)
        mark(
          fang,
          ink,
          side * (0.081 + 0.008 * i),
          -0.1 - i * 0.015,
          0.07 - 0.038 * i,
          0.06,
          0.24 + 0.025 * i,
          0.08,
          Math.PI + side * 0.17,
        );
    }
  }
  if (!brute && !toxic) {
    mark(ball, ink, 0, -0.041, -0.015, runner ? 0.17 : 0.242, 0.146, 0.265);
    for (let i = -3; i <= 3; i++)
      mark(
        fang,
        runner ? red : ink,
        runner ? 0 : i * 0.032,
        0,
        runner ? i * 0.038 : 0.065,
        0.062,
        runner ? 0.17 + 0.014 * i : 0.102 + 0.018 * (i % 3),
        0.076,
        runner ? 0 : -0.48,
      );
  }
  if (elite)
    for (let i = -2; i <= 2; i++)
      mark(
        fang,
        i % 2 ? red : bone,
        i * 0.046,
        -0.012,
        -0.037,
        0.057,
        0.27 - 0.044 * Math.abs(i),
        0.068,
        -i * 0.34,
      );
  const mesh = b.bake(),
    extra = mesh.geometry,
    base = detail.geometry;
  const n = extra.getAttribute("position").count;
  const weights = new Float32Array(n * 4),
    indices = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    weights[i * 4] = 1;
    indices[i * 4] = head;
  }
  extra.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
  extra.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  if (base.hasAttribute("uv"))
    extra.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
  const count = base.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) detail.material.color.toArray(colors, 3 * i);
  base.setAttribute("color", new T.BufferAttribute(colors, 3));
  base.setAttribute(
    "skinIndex",
    new T.Uint16BufferAttribute(base.getAttribute("skinIndex").array, 4),
  );
  extra.setIndex(Array.from({ length: n }, (_, i) => i));
  const merged = mergeGeometries([base, extra]);
  if (merged) {
    detail.geometry = merged;
    detail.material.color.setHex(0xffffff);
    detail.material.vertexColors = true;
    base.dispose();
  }
  extra.dispose();
  mesh.material.dispose();
  ball.dispose();
  fang.dispose();
}
