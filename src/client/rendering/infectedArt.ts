import * as T from "three";
import type { Variant } from "./enemyAssets.ts";
import { between, ink, ivory, type Point, rust, Sculpt, shift } from "./sculpt.ts";

// Only the joint pivots are read from the animation rig.
export function infectedArt(key: Variant, skeleton: T.Skeleton) {
  const m = new Sculpt();
  const elite = key.startsWith("elite-"),
    brute = key.endsWith("brute"),
    toxic = key.endsWith("toxic"),
    swift = key.endsWith("runner"),
    walker = key.endsWith("walker");
  function joint(name: string): Point {
    const j = skeleton.bones.findIndex((b) => b.name === name || b.name === name.replace(".", "")),
      inv = skeleton.boneInverses[j];
    if (!inv) throw Error(`Missing joint ${name}`);
    m.joint = j;
    return new T.Vector3().setFromMatrixPosition(inv.clone().invert()).toArray();
  }
  const skull = joint("Head"),
    neck = joint("Neck"),
    chest = joint("Chest"),
    hip = joint("Hips");
  const flesh = brute ? 0xc89b89 : toxic ? 0xabb17a : swift ? 0xc19d8e : 0xb8a794;
  const shirt = walker
    ? elite
      ? 0x365450
      : 0xaf2924
    : swift
      ? 0x685346
      : toxic
        ? 0x677045
        : flesh;
  const pants = brute ? 0x282633 : 0x393844;
  const w = brute ? 0.348 : swift ? 0.134 : toxic ? 0.225 : 0.185;
  const gore = 0x822026;
  m.oval(pants, hip, w, 0.15, w * 0.77);
  joint("Spine");
  m.stroke(shirt, hip, chest, w * 0.94, w * 0.99, 11);
  joint("Chest");
  const top = neck[1] - chest[1];
  m.form(
    shirt,
    chest,
    [
      [-0.18, w * 1.02, w * 0.79],
      [0, w, w * 0.8],
      [top * 0.67, w * 1.23, w * 0.88],
      [top, w * 0.68, w * 0.61],
    ],
    14,
    0.081,
  );
  m.stroke(flesh, chest, skull, brute ? 0.183 : 0.083, 0.077);
  if (walker || swift) {
    m.form(0xb8a487, chest, [
      [-0.201, 0.087, 0.021, 0, w * 0.8],
      [0.04, 0.074, 0.024, 0, w * 0.83],
      [0.175, 0.105, 0.032, 0, w * 0.72],
    ]);
    for (const s of [-1, 1]) {
      m.stroke(
        ink,
        shift(chest, 0.093 * s, 0.146, w * 0.811),
        shift(chest, 0.061 * s, -0.183, w * 0.81),
        0.012,
        0.003,
      );
      m.stroke(
        shirt,
        shift(chest, 0.133 * s, 0.17, 0.093),
        shift(chest, 0.062 * s, 0.038, 0.157),
        0.052,
        0.014,
      );
    }
  }
  if (brute) {
    for (const s of [-1, 1])
      m.oval(flesh, shift(chest, s * 0.174, 0.106, 0.174), 0.216, 0.123, 0.155);
    m.stroke(pants, shift(chest, 0.223, 0.219, 0.225), shift(chest, -0.25, -0.243, 0.17), 0.062);
  }
  if (toxic) {
    m.oval(flesh, shift(chest, 0, -0.153, 0.103), 0.249, 0.243, 0.21);
    for (let i = 0; i < 9; i++) {
      const o = shift(chest, 0.17 * Math.cos(i * 2), -0.154 + 0.163 * Math.sin(i * 2), 0.229);
      m.oval(i % 2 ? 0xa9b541 : 0xe6b839, o, 0.058, 0.068, 0.05, 7);
    }
  }
  if (swift)
    for (const side of [-1, 1]) {
      const o = shift(chest, side * 0.116, 0.138, 0.048);
      m.stroke(0x30222b, o, shift(o, side * 0.088, -0.18, 0.041), 0.045, 0.004);
    }
  if (elite) {
    for (let i = 0; i < (brute ? 6 : toxic ? 5 : swift ? 4 : 3); i++) {
      const x = (i % 2 ? 1 : -1) * (0.081 + i * 0.041);
      m.stroke(
        ivory,
        shift(chest, x, 0.065, -0.059),
        shift(chest, x * 1.76, 0.46 - i * 0.048, -0.259),
        0.055,
        0.003,
      );
    }
  }
  joint("Head");
  const scale = brute ? 1.39 : 1;
  const p = (x: number, y: number, z: number) => shift(skull, x * scale, y * scale, z * scale);
  m.oval(flesh, p(0, 0.039, 0), 0.122 * scale, 0.145 * scale, 0.133 * scale, 12);
  m.oval(flesh, p(0, -0.058, 0.039), 0.092 * scale, 0.107 * scale, 0.105 * scale);
  m.oval(ink, p(0, -0.077, 0.14), 0.071 * scale, 0.084 * scale, 0.036 * scale);
  m.oval(gore, p(0, -0.106, 0.158), 0.048 * scale, 0.034 * scale, 0.022 * scale);
  for (const s of [-1, 1]) {
    m.stroke(
      ink,
      p(s * 0.012, 0.029, 0.134),
      p(s * 0.099, 0.057, 0.091),
      0.031 * scale,
      0.035 * scale,
    );
    m.oval(
      elite ? 0xff4728 : 0xffeba4,
      p(s * 0.054, 0.038, 0.153),
      0.021 * scale,
      0.016 * scale,
      0.012,
    );
    m.stroke(flesh, p(s * 0.087, 0.006, 0.097), p(s * 0.052, -0.014, 0.141), 0.027, 0.007);
    m.stroke(gore, p(s * 0.064, -0.048, 0.135), p(s * 0.059, -0.141, 0.112), 0.012, 0.003);
    m.stroke(ink, p(s * 0.012, 0.01, 0.143), p(s * 0.018, -0.015, 0.15), 0.009);
  }
  for (let i = -2; i <= 2; i++) {
    m.stroke(
      ivory,
      p(i * 0.021, -0.024, 0.165),
      p(i * 0.021, -0.061 + 0.009 * (i % 2), 0.176),
      0.013 * scale,
      0.006,
      4,
    );
    m.stroke(ivory, p(i * 0.021, -0.136, 0.16), p(i * 0.021, -0.113, 0.174), 0.012, 0.004, 4);
  }
  if (!brute) {
    const hair = toxic ? 0x554539 : 0x241d24;
    m.oval(hair, p(0, 0.123, -0.029), 0.139, 0.083, 0.15);
    for (let i = -4; i <= 4; i++) {
      m.stroke(
        hair,
        p(0.028 * i, 0.143, 0.047),
        p(0.031 * i + 0.024, 0.07 + 0.016 * (i % 3), 0.145),
        0.032,
        0.002,
      );
      m.stroke(
        hair,
        p(0.026 * i, 0.131, -0.073),
        p(0.04 * i, swift ? -0.29 : -0.113, -0.131),
        0.046,
        0.003,
      );
    }
    if (elite && walker) {
      m.oval(0x444f45, p(0, 0.164, 0), 0.159, 0.107, 0.166);
      m.oval(ink, p(0, 0.139, 0.129), 0.143, 0.023, 0.127);
    }
  }
  for (const s of [-1, 1]) {
    const suffix = s === 1 ? ".L" : ".R";
    const hand = joint(`Hand${suffix}`),
      elbow = joint(`Forearm${suffix}`),
      arm = joint(`UpperArm${suffix}`);
    const mutant = brute && s === 1;
    const r = brute ? (mutant ? 0.213 : 0.134) : swift ? 0.052 : 0.084;
    m.oval(shirt, arm, r * 1.34, r * 1.34, r * 1.26);
    m.stroke(shirt, arm, elbow, r * 1.16, r * 0.79, 10);
    if (mutant || elite) {
      for (let i = 0; i < 6; i++)
        m.oval(
          i % 2 ? gore : rust,
          shift(between(arm, elbow, i * 0.14), r * 0.56, 0, r * 0.73),
          r * 0.39,
          r * 0.42,
          r * 0.37,
          7,
        );
    }
    joint(`Forearm${suffix}`);
    m.oval(flesh, elbow, r, r, r);
    m.stroke(flesh, elbow, hand, r, r * 0.62, 10);
    m.oval(flesh, between(elbow, hand, 0.39), r * 1.07, r * 1.42, r);
    if (!brute) m.stroke(shirt, elbow, between(elbow, hand, 0.22), r * 1.19, r * 1.23);
    joint(`Hand${suffix}`);
    m.oval(flesh, shift(hand, 0, -0.043), r, r * 1.18, r * 0.82);
    for (let i = -1; i <= 2; i++) {
      const o = shift(hand, (i - 0.5) * r * 0.43, -r, 0);
      m.stroke(flesh, o, shift(o, 0.013 * i, -0.102, 0.044), r * 0.24, r * 0.18);
      m.stroke(
        gore,
        shift(o, 0.013 * i, -0.102, 0.044),
        shift(o, 0.021 * i, swift ? -0.218 : -0.151, 0.084),
        r * 0.18,
        0.002,
      );
    }
    const foot = joint(`Foot${suffix}`),
      knee = joint(`Shin${suffix}`),
      leg = joint(`Thigh${suffix}`);
    const width = brute ? 0.149 : swift ? 0.069 : 0.095;
    m.stroke(pants, leg, knee, width * 1.17, width * 0.83, 9);
    joint(`Shin${suffix}`);
    m.oval(s === -1 ? flesh : pants, knee, width, width, width);
    m.stroke(pants, knee, foot, width, width * 0.64, 9);
    joint(`Foot${suffix}`);
    m.form(ink, foot, [
      [-foot[1] + 0.01, width, width + 0.065, 0, 0.06],
      [-0.022, width * 1.05, width + 0.077, 0, 0.067],
      [0.067, width * 0.73, width * 0.78],
    ]);
  }
  const geometry = m.geometry(true);
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  return { geometry, material };
}
