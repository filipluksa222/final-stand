import * as T from "three";
import type { Variant } from "./enemyAssets.ts";
import { between, ink, ivory, type Point, rust, Sculpt, shift } from "./sculpt.ts";

// Only the joint pivots are read from the animation rig.
export function infectedArt(key: Variant, skeleton: T.Skeleton) {
  const m = new Sculpt();
  const elite = key.startsWith("elite-"),
    diver = key.endsWith("brute"),
    bloom = key.endsWith("toxic"),
    swift = key.endsWith("runner"),
    veil = key.endsWith("walker");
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
  const flesh = swift ? 0xc57964 : bloom ? 0xe1c38f : 0x9ca6a3;
  const cloth = veil
    ? elite
      ? 0x67204a
      : 0x392d45
    : diver
      ? elite
        ? 0x6a2a27
        : 0x20515a
      : bloom
        ? 0x466359
        : 0x372234;
  const metal = elite ? 0xe5bd73 : 0xb8703b,
    glow = elite ? 0xff492b : 0xffe291;
  const w = diver ? 0.375 : bloom ? 0.231 : swift ? 0.128 : 0.171;
  m.oval(cloth, hip, w, 0.15, w * 0.78);
  if (veil || bloom)
    m.form(
      cloth,
      hip,
      [
        [-0.56, w * 1.52, 0.194, 0, -0.045],
        [-0.17, w * 1.19, 0.155],
        [0.099, w, 0.14],
      ],
      18,
      0.29,
    );
  joint("Spine");
  m.stroke(swift ? flesh : cloth, shift(hip, 0, -0.045), chest, w * 0.86, w * 0.91, 12);
  if (diver) m.stroke(ink, hip, shift(hip, 0, 0.094), 0.36, 0.346, 14);
  joint("Chest");
  const top = neck[1] - chest[1];
  m.form(
    swift ? flesh : cloth,
    chest,
    [
      [-0.145, w * 0.81, w * 0.72],
      [-0.021, w, w * 0.81],
      [top * 0.6, w * 1.22, w * 0.91],
      [top, w * 0.82, w * 0.67],
    ],
    14,
  );
  m.stroke(flesh, chest, skull, diver ? 0.18 : 0.088, 0.079);
  for (const side of [-1, 1]) {
    const to = (x: number, y: number, z: number) => shift(chest, side * x, y, z);
    if (swift) {
      for (let i = 0; i < 5; i++) {
        const y = 0.097 - i * 0.052;
        m.stroke(
          i % 2 ? rust : ivory,
          to(0.014, y, 0.126),
          to(0.138, y + 0.046, 0.047),
          0.017,
          0.006,
        );
        m.stroke(ink, to(0.015, y - 0.022, 0.112), to(0.126, y + 0.018, 0.066), 0.012, 0.003);
      }
      if (elite)
        for (let i = 0; i < 3; i++)
          m.stroke(
            ivory,
            to(0.09, 0.15 - i * 0.052, -0.057),
            to(0.255 + i * 0.034, 0.45 - i * 0.14, -0.348),
            0.041,
            0.001,
          );
    } else if (diver) {
      m.stroke(metal, to(0.205, -0.29, 0.226), to(0.231, 0.235, 0.215), 0.047);
      m.stroke(ink, to(0.193, -0.38, -0.315), to(0.193, 0.341, -0.315), 0.141, 0.135, 10);
      m.stroke(metal, to(0.193, 0.236, -0.315), to(0.193, 0.287, -0.315), 0.149);
      m.stroke(metal, to(0.127, 0.167, 0.356), to(0.298, 0.185, 0.294), 0.041);
    } else if (veil) {
      m.form(
        elite ? 0x9e2635 : 0x6f5651,
        chest,
        [
          [-0.094, 0.336, 0.23],
          [0.118, 0.302, 0.179],
          [0.233, 0.135, 0.128],
        ],
        16,
        0.133,
      );
      m.stroke(metal, to(0.179, 0.177, 0.084), to(0, 0.026, 0.222), 0.011);
      if (elite)
        for (let i = 0; i < 4; i++)
          m.stroke(
            0x302339,
            to(0.15, 0.128, -0.078),
            to(0.38 + i * 0.048, 0.455 - i * 0.102, -0.235),
            0.056,
            0.002,
          );
    } else {
      for (let i = 0; i < (elite ? 6 : 3); i++) {
        const o = to(0.132 + 0.094 * (i % 2), 0.08 + i * 0.064, -0.127 - 0.12 * Math.sin(i));
        m.stroke(0xccb58b, chest, o, 0.071, 0.036);
        m.form(
          i % 2 ? 0xb92f28 : 0xd97727,
          o,
          [
            [-0.033, 0.073, 0.065],
            [0, 0.167, 0.139],
            [0.053, 0.121, 0.092],
            [0.107, 0.023, 0.024],
          ],
          10,
        );
        m.stroke(ivory, shift(o, 0, 0.01, 0), shift(o, 0, 0.025, 0), 0.15, 0.146, 10);
      }
    }
  }
  if (veil) {
    for (let j = 0; j < 5; j++)
      m.stroke(
        metal,
        shift(chest, 0, 0.026 - j * 0.037, 0.211 - j * 0.021),
        shift(chest, 0, 0.01 - j * 0.037, 0.202 - j * 0.021),
        0.015,
      );
  }
  if (bloom) {
    for (let j = -2; j <= 2; j++) {
      const o = shift(chest, j * 0.067, 0.015 + 0.054 * (j % 2), 0.145 - 0.009 * j * j);
      m.oval(j % 2 ? 0xb33c1b : 0xe69725, o, 0.068, 0.084, 0.069);
      m.oval(ivory, shift(o, 0, 0.021, 0.063), 0.022, 0.026, 0.008);
    }
  }
  if (diver) {
    const port = shift(chest, 0, 0.03, 0.316);
    m.stroke(ink, port, shift(port, 0, 0, 0.057), 0.132, 0.128, 14);
    m.stroke(metal, shift(port, 0, 0, 0.058), shift(port, 0, 0, 0.069), 0.104, 0.094, 12);
    for (let j = -1; j <= 1; j++)
      m.stroke(
        ink,
        shift(port, -0.063, j * 0.042, 0.074),
        shift(port, 0.063, j * 0.042, 0.074),
        0.012,
      );
  }
  joint("Head");
  const p = (x: number, y: number, z: number) => shift(skull, x, y, z);
  if (diver) {
    m.oval(metal, skull, 0.236, 0.241, 0.228, 14);
    m.stroke(ink, p(0, 0, 0.134), p(0, 0, 0.247), 0.193, 0.165, 14);
    m.stroke(0x311e1e, p(0, 0, 0.248), p(0, 0, 0.254), 0.144, 0.146, 14);
    for (let i = -2; i <= 2; i++) {
      m.stroke(metal, p(i * 0.059, -0.127, 0.261), p(i * 0.059, 0.127, 0.261), 0.011);
      m.stroke(glow, p(i * 0.053, -0.028, 0.255), p(i * 0.053, 0.052, 0.255), 0.015);
    }
    m.stroke(metal, p(-0.167, 0, 0.27), p(0.167, 0, 0.27), 0.009);
    if (elite)
      for (const s of [-1, 1]) {
        m.stroke(metal, p(s * 0.161, 0.106, 0), p(s * 0.321, 0.193, -0.018), 0.059, 0.047);
        m.stroke(ink, p(s * 0.321, 0.193, -0.018), p(s * 0.321, 0.385, -0.032), 0.048, 0.008);
      }
  } else {
    m.form(flesh, skull, [
      [-0.092, 0.056, 0.064, 0, 0.056],
      [-0.026, 0.108, 0.107, 0, 0.023],
      [0.042, 0.118, 0.123],
      [0.133, 0.092, 0.097],
      [0.155, 0.044, 0.058],
    ]);
    if (veil) {
      m.form(
        cloth,
        skull,
        [
          [-0.21, 0.185, 0.122, 0, -0.083],
          [0.011, 0.168, 0.143, 0, -0.054],
          [0.156, 0.136, 0.146],
          [0.241, 0.046, 0.069, 0, -0.054],
        ],
        12,
        0.058,
      );
      m.oval(ink, p(0, 0.018, 0.104), 0.11, 0.146, 0.053);
      if (elite)
        for (let i = 0; i < 14; i++) {
          const a = i * 0.449;
          m.stroke(
            metal,
            p(0.279 * Math.sin(a), 0.279 * Math.cos(a), -0.108),
            p(0.279 * Math.sin(a + 0.45), 0.279 * Math.cos(a + 0.45), -0.108),
            0.016,
          );
        }
    } else if (bloom) {
      for (let i = 0; i < (elite ? 3 : 1); i++) {
        const o = p([-0.04, 0.104, -0.115][i] ?? 0, 0.079 + i * 0.067, -0.067 * i);
        if (i > 0) {
          m.stroke(0xce9b64, skull, o, 0.067, 0.041);
          m.form(
            i === 1 ? 0xe47e23 : 0x912136,
            o,
            [
              [-0.024, 0.043, 0.039],
              [0.013, 0.152, 0.113],
              [0.089, 0.069, 0.056, -0.045],
              [0.101, 0.031, 0.023, -0.067],
            ],
            11,
          );
          continue;
        }
        m.form(
          ivory,
          o,
          [
            [-0.039, 0.094, 0.1],
            [0, 0.26, 0.226],
            [0.02, 0.261, 0.23],
          ],
          14,
        );
        m.form(
          elite ? 0x9c1941 : 0xdd4a20,
          o,
          [
            [0.014, 0.272, 0.235],
            [0.071, 0.201, 0.19],
            [0.148, 0.098, 0.09],
            [0.171, 0.024, 0.021],
          ],
          14,
        );
        for (let j = 0; j < 7; j++)
          m.oval(
            ivory,
            shift(o, 0.199 * Math.sin(j), 0.073, 0.176 * Math.cos(j)),
            0.025,
            0.013,
            0.024,
            6,
          );
      }
    } else {
      for (let i = -3; i <= 3; i++)
        m.stroke(
          ink,
          p(i * 0.028, 0.094, -0.01),
          p(i * 0.037, 0.002 + i * 0.023, -0.291),
          0.041,
          0.002,
        );
    }
    const depth = veil ? 0.162 : 0.128;
    for (const s of [-1, 1]) {
      m.stroke(ink, p(s * 0.009, 0.019, depth), p(s * 0.096, 0.052, depth - 0.019), 0.032, 0.024);
      m.stroke(
        glow,
        p(s * 0.021, 0.021, depth + 0.029),
        p(s * 0.083, 0.042, depth + 0.01),
        0.011,
        0.005,
      );
      if (veil)
        m.stroke(ivory, p(s * 0.102, 0.036, 0.129), p(s * 0.018, -0.179, 0.194), 0.028, 0.013);
      if (swift)
        m.stroke(rust, p(s * 0.076, -0.015, 0.103), p(s * 0.041, -0.174, 0.132), 0.034, 0.021);
    }
    m.oval(ink, p(0, -0.073, depth), 0.065, swift ? 0.12 : 0.061, 0.028);
    for (let i = -2; i <= 2; i++)
      m.stroke(
        ivory,
        p(i * 0.021, -0.027, depth + 0.026),
        p(i * 0.021, -0.058 - 0.013 * (i % 2), depth + 0.034),
        0.011,
        0.001,
        4,
      );
  }
  for (const s of [-1, 1]) {
    const suffix = s === 1 ? ".L" : ".R";
    const hand = joint(`Hand${suffix}`),
      elbow = joint(`Forearm${suffix}`),
      arm = joint(`UpperArm${suffix}`);
    const radius = diver ? 0.155 : swift ? 0.059 : 0.084;
    m.stroke(cloth, arm, elbow, radius * 1.24, radius * 0.81, 9);
    m.oval(diver ? metal : cloth, arm, radius * 1.32, radius * 1.28, radius * 1.25);
    if (veil) m.stroke(cloth, arm, between(arm, elbow, 0.88), 0.104, 0.124);
    if (!swift)
      m.stroke(
        ink,
        between(arm, elbow, 0.68),
        between(arm, elbow, 0.77),
        radius * 1.12,
        radius * 1.09,
      );
    joint(`Forearm${suffix}`);
    m.oval(diver ? metal : flesh, elbow, radius, radius, radius);
    m.stroke(diver ? cloth : flesh, elbow, hand, radius * 1.04, radius * 0.58, 9);
    if (diver || elite)
      m.stroke(
        metal,
        between(elbow, hand, 0.62),
        between(elbow, hand, 0.82),
        radius * 1.18,
        radius * 1.09,
      );
    joint(`Hand${suffix}`);
    m.oval(
      diver ? ink : flesh,
      shift(hand, 0, -0.037),
      radius * 1.03,
      radius * 1.56,
      radius * 0.82,
    );
    for (let i = -1; i <= 2; i++) {
      const o = shift(hand, (i - 0.5) * radius * 0.48, -radius, 0);
      m.stroke(
        diver ? metal : flesh,
        o,
        shift(o, 0.013 * i, -0.102, 0.044),
        radius * 0.27,
        radius * 0.19,
      );
      m.stroke(
        diver ? ink : ivory,
        shift(o, 0.013 * i, -0.102, 0.044),
        shift(o, 0.021 * i, swift ? -0.278 : -0.151, swift ? 0.188 : 0.084),
        radius * 0.22,
        0.001,
      );
    }
    if (diver && s === 1) {
      m.stroke(metal, shift(hand, 0, -0.19, -0.18), shift(hand, 0, 0.19, 0.28), 0.078);
      m.stroke(ink, shift(hand, -0.31, -0.19, -0.18), shift(hand, 0.31, -0.19, -0.18), 0.086);
      for (const dir of [-1, 1])
        m.stroke(
          metal,
          shift(hand, dir * 0.285, -0.19, -0.18),
          shift(hand, dir * 0.363, 0.02, -0.102),
          0.093,
          0.004,
        );
    }
    const foot = joint(`Foot${suffix}`),
      knee = joint(`Shin${suffix}`),
      leg = joint(`Thigh${suffix}`);
    const r = diver ? 0.146 : swift ? 0.071 : 0.09;
    m.stroke(cloth, leg, knee, r * 1.19, r * 0.84, 9);
    joint(`Shin${suffix}`);
    m.oval(diver ? metal : ink, knee, r, r * 1.1, r);
    m.stroke(swift ? flesh : ink, knee, foot, r * 0.983, r * 0.65, 9);
    m.stroke(
      diver ? metal : cloth,
      between(knee, foot, 0.64),
      between(knee, foot, 0.73),
      r * 0.96,
      r * 0.92,
    );
    joint(`Foot${suffix}`);
    m.form(ink, foot, [
      [-foot[1] + 0.01, r * 1.02, r + 0.065, 0, 0.06],
      [-0.022, r * 1.05, r + 0.077, 0, 0.067],
      [0.067, r * 0.73, r * 0.78],
    ]);
  }
  const geometry = m.geometry(true);
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  return { geometry, material };
}
