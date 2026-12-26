import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type CombatState, effective, switchTicks, weapons } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import { bonus } from "../../shared/equipment.ts";
import { movement, type PlayerState } from "../../shared/movement.ts";
import type { Shot } from "../../shared/protocol.ts";
import { ShotFacing } from "../game/sync.ts";
import { batch } from "./batch.ts";
import { comicEnabled } from "./comic.ts";

// Signed radians from mid-stance. Cancel travel exactly while planted.
// Integrate a quartic velocity from 1 to 0, matching the acceleration of
// the cosine recovery at reversal and zero acceleration at toe-off.
function footReach(angle: number, rate: number, plant: number, turn: number) {
  const q = Math.abs(angle);
  if (q <= plant) return -angle / rate;
  const span = turn - plant;
  const omega = Math.PI / (2 * (Math.PI - turn));
  // Integral over the turn is span * (0.45 + curvature / 12).
  const peak = (plant + span * 0.45) / (1 - (span * omega) ** 2 / 12);
  const curvature = span * peak * omega ** 2;
  const u = (q - plant) / span;
  const reach =
    q < turn
      ? plant +
        span * (u + (curvature / 3 - 1.5) * u ** 3 + (1.25 - curvature / 4) * u ** 4 - 0.3 * u ** 5)
      : peak * Math.cos(omega * (q - turn));
  return (-Math.sign(angle) * reach) / rate;
}

export function character(scene: T.Scene, accent = 0) {
  const root = new T.Group();
  scene.add(root);
  const cube = new T.BoxGeometry();
  const cap = new T.SphereGeometry(0.5, 9, 6);
  const groups = new Map<T.Group, ReturnType<typeof batch>>();
  const comic = comicEnabled();
  const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.29);
  const lock = new T.ConeGeometry(0.5, 1, 6);
  const jacket = accent % 2 ? 0x16778b : comic ? 0xe59a20 : 0xb44624,
    trim = accent % 2 ? 0x7affed : 0xf5af48,
    leather = 0x513328,
    pants = 0x31434b,
    boot = 0x221f23;
  function joint(parent: T.Group, x: number, y: number, z: number) {
    const group = new T.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }
  function part(
    parent: T.Group,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geometry: T.BufferGeometry = cube,
    tilt = 0,
  ) {
    const parts = groups.get(parent) ?? batch();
    groups.set(parent, parts);
    parts.shape(
      comic && geometry === cube && Math.min(w, h, d) > 0.09 ? rounded : geometry,
      color,
      x,
      y,
      z,
      w,
      h,
      d,
      0,
      tilt,
    );
  }
  const hips = joint(root, 0, 0.84, 0);
  const chest = joint(hips, 0, 0, 0);
  part(hips, pants, 0, 0.015, 0, 0.41, 0.19, 0.28);
  part(chest, jacket, 0, 0.34, 0, 0.47, 0.55, 0.32);
  part(chest, leather, 0, 0.105, 0, 0.49, 0.08, 0.34);
  part(chest, 0x542a24, 0, 0.61, 0, 0.41, 0.13, 0.38, cap);
  const head = joint(chest, 0, 0.65, 0);
  if (comic) {
    const hair = 0x1b171e,
      skin = 0xc4855d;
    part(head, skin, 0, 0.135, 0, 0.291, 0.334, 0.298, cap);
    part(head, skin, 0, 0.069, -0.051, 0.235, 0.198, 0.213, rounded);
    part(head, hair, 0, 0.012, -0.056, 0.226, 0.103, 0.207, rounded);
    part(head, skin, 0, 0.103, -0.156, 0.04, 0.072, 0.054, rounded);
    part(head, 0x793933, 0, 0.058, -0.159, 0.088, 0.009, 0.014, cube, -0.06);
    part(head, hair, 0, 0.237, 0.018, 0.333, 0.209, 0.338, cap);
    part(head, hair, 0, 0.145, 0.085, 0.303, 0.215, 0.185, cap);
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.032;
      part(
        head,
        i % 2 ? hair : 0x332935,
        x,
        0.267 - 0.003 * i * i,
        0.047,
        0.091,
        0.18 + 0.025 * (i % 3),
        0.2,
        lock,
        -0.75,
      );
      part(head, hair, x, 0.213 - 0.002 * i * i, -0.102, 0.065, 0.143, 0.095, lock, 2.62);
      part(head, hair, x, 0.123, 0.139 - 0.004 * i * i, 0.066, 0.132, 0.076, lock, 3.54);
    }
    for (const side of [-1, 1]) {
      part(head, skin, 0.139 * side, 0.107, 0, 0.049, 0.09, 0.056, cap);
      part(head, hair, 0.062 * side, 0.148, -0.143, 0.101, 0.028, 0.026, cube, 0.23 * side);
      part(head, 0xf9dcc2, 0.061 * side, 0.122, -0.148, 0.062, 0.016, 0.015);
      part(head, hair, 0.052 * side, 0.122, -0.158, 0.018, 0.02, 0.008);
      part(head, hair, 0.117 * side, 0.059, -0.06, 0.023, 0.106, 0.106, cap);
      part(chest, jacket, 0.205 * side, 0.559, -0.038, 0.171, 0.218, 0.32, cap, -side * 0.27);
    }
    part(head, 0x973b2a, 0.093, 0.092, -0.144, 0.009, 0.068, 0.011, cube, -0.4);
    part(chest, boot, 0, 0.335, -0.163, 0.022, 0.47, 0.018);
    part(chest, 0x8e1e1f, 0, 0.266, 0.407, 0.132, 0.125, 0.014);
    part(chest, 0xffe6b1, 0, 0.267, 0.417, 0.086, 0.024, 0.011);
    part(chest, 0xffe6b1, 0, 0.267, 0.417, 0.024, 0.085, 0.011);
    for (let i = 0; i < 6; i++)
      part(chest, 0xb7a078, -0.075 + 0.03 * i, 0.478, 0.391, 0.016, 0.005, 0.006);
  } else {
    part(head, 0xb87b51, 0, 0.12, -0.01, 0.29, 0.31, 0.3);
    part(head, 0x382820, 0, 0.16, 0.08, 0.31, 0.2, 0.18);
    part(head, 0x382820, 0, 0.025, -0.065, 0.3, 0.11, 0.235);
    part(head, 0x21353a, 0, 0.265, 0, 0.38, 0.35, 0.405, cap);
    part(head, 0x172b32, 0, 0.225, 0, 0.345, 0.09, 0.36);
    part(head, trim, 0.087, 0.22, 0.183, 0.06, 0.046, 0.01);
  }
  part(chest, 0x22302f, 0, 0.355, 0.226, 0.39, 0.49, 0.22);
  part(chest, 0x53624b, 0, 0.37, 0.255, 0.36, 0.445, 0.22);
  part(chest, 0x384437, 0, 0.27, 0.36, 0.31, 0.18, 0.08);
  part(chest, 0x788460, 0, 0.51, 0.35, 0.38, 0.14, 0.075);
  part(chest, trim, 0, 0.28, 0.403, 0.1, 0.04, 0.01);
  // Quilted hood, rolled canvas, webbing and rescue patch.
  part(chest, comic && !(accent % 2) ? 0xb06912 : 0x79301f, 0, 0.605, 0.095, 0.55, 0.26, 0.41, cap);
  part(chest, jacket, 0, 0.64, 0.095, 0.51, 0.22, 0.39, cap);
  part(chest, 0x84834e, 0, 0.59, 0.3, 0.47, 0.14, 0.16);
  part(chest, trim, 0, 0.28, 0.406, 0.04, 0.1, 0.012);
  part(chest, leather, -0.23, 0.25, 0.26, 0.08, 0.19, 0.15);
  part(chest, 0x859d9c, -0.23, 0.37, 0.26, 0.074, 0.055, 0.08);
  if (!comic) part(head, 0x192329, 0, 0.125, -0.16, 0.32, 0.116, 0.05);
  if (!comic) part(head, 0x1d343c, 0, 0.24, -0.128, 0.34, 0.04, 0.31);
  const grip = new T.Group();
  const pistol = joint(grip, 0, 0, 0);
  const models = new Map<CombatState["weapon"], T.Group>([["pistol", pistol]]);
  // Per-character silhouettes share the existing cube, cap and material palette.
  for (const [id, length, color] of [
    ["smg", 0.48, 0x498e91],
    ["shotgun", 0.84, 0xc57739],
    ["ar", 0.73, 0x879a68],
    ["lmg", 0.9, 0x787585],
    ["sniper", 1.04, 0xa7bacc],
  ] as const) {
    const model = joint(grip, 0, 0, 0);
    models.set(id, model);
    model.visible = false;
    part(model, boot, 0, 0.03, 0, 0.1, 0.22, 0.11);
    part(model, 0x27323b, 0, 0.13, -length * 0.42, 0.12, 0.12, length);
    part(model, color, 0, 0.14, -0.12, 0.14, 0.14, 0.38);
    part(model, trim, 0, 0.21, -0.18, 0.06, 0.02, 0.1);
    part(model, 0x151f26, 0, 0.13, -length * 0.94, 0.085, 0.085, 0.15);
    for (let i = 0; i < 3; i++)
      part(model, 0x1a2328, 0, 0.14, -0.22 + i * 0.046, 0.15, 0.098, 0.022);
    if (id === "smg") part(model, trim, 0, 0.024, -0.31, 0.066, 0.14, 0.06);
    if (id === "shotgun") part(model, 0x3c3028, 0, 0.052, -0.62, 0.067, 0.065, 0.38);
    if (id === "lmg") part(model, boot, 0, 0.255, -0.17, 0.08, 0.08, 0.22);
    if (id !== "smg") part(model, leather, 0, 0.085, 0.185, 0.115, 0.14, 0.26);
    if (id === "shotgun") part(model, color, 0, 0.06, -0.49, 0.145, 0.09, 0.21);
    if (id === "sniper") {
      part(model, boot, 0, 0.258, -0.14, 0.095, 0.095, 0.36);
      part(model, 0x71d8ed, 0, 0.258, 0.04, 0.08, 0.08, 0.015, cap);
    }
    if (id === "lmg") part(model, color, 0, -0.01, -0.19, 0.25, 0.23, 0.22);
    if (id === "ar" || id === "smg")
      part(model, boot, 0, -0.02, -0.16, 0.09, 0.25, 0.1, cube, id === "ar" ? 0.16 : 0);
  }

  const limbs = [-1, 1].map((side) => {
    if (!comic) part(head, 0x242529, side * 0.16, 0.15, 0, 0.065, 0.155, 0.135, cap);
    if (!comic) part(head, 0x83a59c, side * 0.073, 0.13, -0.19, 0.12, 0.065, 0.02);
    part(chest, boot, side * 0.123, 0.575, 0.318, 0.04, 0.19, 0.17);
    part(chest, 0xb6ab87, side * 0.11, 0.39, 0.408, 0.054, 0.045, 0.02);
    if (!comic) part(head, boot, side * 0.067, 0.14, -0.165, 0.04, 0.025, 0.015);
    part(chest, leather, side * 0.16, 0.4, 0, 0.055, 0.46, 0.354);
    part(chest, leather, side * 0.11, 0.415, 0.39, 0.04, 0.265, 0.02);
    const arm = joint(chest, side * 0.315, 0.525, 0);
    part(arm, jacket, 0, 0.016, 0, 0.236, 0.225, 0.231, cap);
    part(arm, jacket, 0, -0.105, 0, 0.166, 0.335, 0.2);
    part(arm, trim, 0, -0.085, 0, 0.17, 0.046, 0.205);
    if (comic) {
      part(arm, boot, side * 0.084, -0.09, 0, 0.018, 0.105, 0.115, rounded);
      for (let i = 0; i < 3; i++)
        part(arm, trim, side * 0.095, -0.065 - i * 0.023, 0, 0.009, 0.011, 0.073);
      for (let i = 0; i < 4; i++)
        part(
          arm,
          i % 2 ? 0x611924 : 0x98272c,
          0.044 * side,
          0.045 - 0.019 * i,
          0.095,
          0.017 + i * 0.009,
          0.046,
          0.023,
          cap,
          0.51,
        );
      part(arm, jacket, 0, -0.214, 0, 0.2, 0.107, 0.232, cap, 0.15 * side);
    }
    const elbow = joint(arm, 0, -0.255, 0);
    part(
      elbow,
      accent % 2 ? 0x13586d : comic ? 0xb66e16 : 0x8c3622,
      0,
      -0.118,
      0,
      0.15,
      0.27,
      0.175,
    );
    part(elbow, leather, 0, -0.206, 0, 0.18, 0.062, 0.19);
    part(elbow, boot, 0, -0.296, 0, 0.14, 0.13, 0.16);
    if (side === 1) {
      elbow.add(grip);
      grip.position.set(0, -0.305, -0.045);
      part(pistol, 0x263238, 0, 0, 0, 0.094, 0.21, 0.103);
      part(pistol, 0x182028, 0, 0.095, -0.09, 0.1, 0.09, 0.34);
      part(pistol, 0x718189, 0, 0.143, -0.09, 0.11, 0.058, 0.36);
      part(pistol, 0x182028, 0, 0.115, -0.29, 0.08, 0.08, 0.058);
      part(pistol, trim, 0, 0.183, -0.22, 0.024, 0.028, 0.032);
      part(pistol, boot, 0, 0.006, -0.102, 0.027, 0.022, 0.12);
      part(pistol, boot, 0, 0.035, -0.155, 0.027, 0.075, 0.022);
    }
    const thigh = joint(hips, side * 0.119, 0, 0);
    part(thigh, pants, 0, -0.195, 0, 0.184, 0.415, 0.24);
    part(thigh, 0x25353b, side * 0.088, -0.2, 0, 0.08, 0.16, 0.18);
    const knee = joint(thigh, 0, -0.39, 0);
    part(knee, 0x2a373f, 0, -0.158, 0, 0.167, 0.37, 0.197);
    if (comic) {
      part(knee, boot, 0, -0.061, -0.092, 0.147, 0.165, 0.075, rounded);
      part(thigh, 0x53624b, side * 0.111, -0.164, 0, 0.065, 0.07, 0.19, rounded);
    }
    const ankle = joint(knee, 0, -0.34, 0);
    ankle.name = "ankle";
    part(ankle, boot, 0, 0, -0.035, 0.19, 0.2, 0.28);
    part(knee, leather, 0, -0.25, 0, 0.2, 0.05, 0.23);
    return { side, arm, elbow, thigh, knee, ankle, x: 0, z: 0, lift: 0, pitch: 0 };
  });
  // One draw per articulated part, including only the equipped model.
  const meshes = Array.from(groups, ([parent, parts]) => {
    const mesh = parts.bake();
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  });
  groups.clear();
  rounded.dispose();
  lock.dispose();
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.42, 14),
    new T.MeshBasicMaterial({
      color: 0x101924,
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);
  let lastX = 0,
    lastZ = 0,
    forward = 0,
    right = 0,
    run = 0,
    bend = 0;
  let crouch = 0,
    phase = 0,
    time = 0;
  const facing = new ShotFacing();
  let kick = 0,
    shotPitch = 0;
  let reloadLeft = 0,
    swapTicks = 1,
    swap = 0,
    swingLeft = 0;
  let current: CombatState["weapon"] = "pistol";
  let health = 0,
    hit = 0,
    rise = 0,
    wasDown = false,
    rescuing = false,
    dead = false;
  function updateWeapon(state: CombatState, shot?: Shot, helping = false, fallen = false) {
    if (state.health < health) hit = 1;
    health = state.health;
    rescuing = helping;
    dead = fallen;
    if (current !== state.weapon) {
      current = state.weapon;
      for (const [id, model] of models) model.visible = id === current;
    }
    swapTicks = switchTicks(current, bonus(state.levels, "quickDraw"));
    swap = Math.min(1, state.switching / swapTicks);
    reloadLeft = state.reload
      ? Math.min(
          1,
          state.reload /
            Math.ceil(config.targetHz * effective(current, state.levels).reloadSeconds - 1e-9),
        )
      : 0;
    if (shot?.melee) {
      swingLeft = 0.4;
      return;
    }
    if (shot) {
      kick = weapons[state.weapon].recoil;
      const delta = new T.Vector3().subVectors(shot.point, shot.origin);
      facing.fire(Math.atan2(delta.x, -delta.z), performance.now());
      shotPitch = Math.atan2(delta.y, Math.hypot(delta.x, delta.z));
    }
  }
  // Inspect the decision actually used by this pose, including zero-time redraws.
  let poses = 0,
    displacement = 0,
    advance = 0;
  let travelReason: "origin" | "dodge" | "still" | "jump" | "travel" = "origin";
  function pose(p: PlayerState, dt: number, pitch: number, alpha: number, downed = false) {
    if (wasDown && !downed && !dead) rise = 1;
    wasDown = downed;
    rise = Math.max(0, rise - dt * 2.5);
    hit = Math.max(0, hit - dt * 5);
    const dip = Math.max(Math.sin(Math.PI * swap), Math.sin(Math.PI * reloadLeft));
    const strike = Math.sin((Math.PI * swingLeft) / 0.4);
    swingLeft = Math.max(0, swingLeft - dt);
    swap = Math.max(0, swap - (dt * config.targetHz) / swapTicks);
    const dodge = p.mode === "dodge";
    if (downed || dead || dodge) facing.reset(-root.rotation.y);
    root.rotation.y = -facing.sample(-root.rotation.y, performance.now());
    if (kick && !dodge) {
      pitch = shotPitch;
    }
    // Follow the displayed path after interpolation and collision. A reset or
    // teleport establishes a new origin without counting it as a stride.
    const dx = root.position.x - lastX,
      dz = root.position.z - lastZ;
    const distance = poses && dt > 0 ? Math.hypot(dx, dz) : 0;
    lastX = root.position.x;
    lastZ = root.position.z;
    poses++;
    displacement = distance;
    if (dt <= 0 || poses === 1) travelReason = "origin";
    else if (dodge) travelReason = "dodge";
    else if (distance <= 0.00001) travelReason = "still";
    else travelReason = distance <= dt * 12 + 0.02 ? "travel" : "jump";
    const travel = travelReason === "travel";
    const angle = Math.atan2(dx, -dz) + root.rotation.y;
    right = T.MathUtils.damp(right, travel ? Math.sin(angle) : 0, 24, dt);
    forward = T.MathUtils.damp(forward, travel ? Math.cos(angle) : 0, 24, dt);
    run = T.MathUtils.damp(run, p.mode === "sprint" ? 1 : 0, 13, dt);
    bend = T.MathUtils.damp(bend, p.crouched ? 1 : 0, 20, dt);
    crouch = T.MathUtils.damp(crouch, bend, 20, dt);
    time += dt;
    const rate = 2.5 - 0.18 * run + 1.1 * crouch;
    advance = travel ? distance * rate : 0;
    phase += advance;
    const cycle = phase % (2 * Math.PI);
    const weight = Math.min(1, Math.hypot(right, forward));
    const stride = Math.sin(phase);
    const lateral = Math.abs(right);
    const contact = 0.36 - 0.14 * T.MathUtils.smoothstep(lateral, 0, 0.55);
    for (const leg of limbs) {
      const angle = leg.side > 0 ? cycle - Math.PI : cycle > Math.PI ? cycle - 2 * Math.PI : cycle;
      const q = Math.abs(angle);
      const width = ((0.109 - 0.05 * T.MathUtils.smoothstep(q, 1.3, 2.17)) * 2.5) / rate;
      leg.x = right * footReach(angle, rate, 0.22, 0.46) + leg.side * width * lateral;
      leg.z = forward * footReach(angle, rate, 0.36, 1.32);
      // Lift sooner behind the body and descend before the forward turn.
      // Both halves share the same velocity through the passing position.
      const t = Math.max(0, q - contact) / (Math.PI - contact);
      const arch = (1 - Math.cos(Math.PI * t)) / 2;
      leg.lift =
        arch *
        (1 + 0.48 * Math.sign(angle) * Math.sin(Math.PI * t)) *
        weight *
        (0.092 + 0.034 * run - 0.02 * crouch);
      // Roll only in the air. Even the longer toe (0.175 m) clears the ground.
      leg.pitch = -forward * leg.lift * (1.5 + 2.8 * Math.sin(angle));
    }
    const roll = dodge ? 1 - (p.dodgeLeft + 1 - alpha) / movement.dodgeTicks : 0;
    const tuck = Math.sin(roll * Math.PI);
    // One weight transfer per step, independent of which leg reaches farther.
    // Leave room for knee flexion at full extension (0.39 + 0.34 m).
    hips.position.y =
      0.807 -
      movement.crouchDrop * crouch +
      0.005 * Math.sin(time * 3) -
      weight *
        (1 - crouch) *
        (0.04 + 0.041 * stride ** 2 + 0.008 * Math.sin(2 * phase) ** 2 + 0.013 * run) -
      0.2 * tuck;
    hips.rotation.x = -2 * Math.PI * roll;
    chest.rotation.x = -0.065 - run * 0.245 - 0.18 * crouch - tuck * 0.78;
    if (dodge) {
      // Keep the head above the floor as the torso passes through the inverted pose.
      hips.position.y = Math.max(
        hips.position.y,
        0.2 - 0.91 * Math.cos(hips.rotation.x + chest.rotation.x),
      );
    }
    chest.rotation.y = p.aiming ? 0.16 : weight * stride * 0.12 - strike * 0.43;
    chest.rotation.z = hit * 0.18 + weight * stride * 0.035;
    chest.rotation.x += hit * 0.13 + 0.013 * Math.sin(time * 2.8);
    head.rotation.y = -chest.rotation.y * 0.7;
    head.rotation.x = p.aiming ? pitch : 0;
    for (const { side, arm, elbow, thigh, knee, ankle, x, z, lift, pitch: footPitch } of limbs) {
      const swing = side * stride * forward;
      // Two-link inverse kinematics. Tilt the leg plane for side steps,
      // alternate the planted boot, and level the soles during stance.
      const y = hips.position.y - 0.1 - lift;
      const vertical = Math.hypot(y, x);
      const length = Math.min(0.73, Math.hypot(vertical, z));
      const flex = Math.acos(
        T.MathUtils.clamp((length * length - 0.39 ** 2 - 0.34 ** 2) / (2 * 0.39 * 0.34), -1, 1),
      );
      const hip =
        Math.atan2(z, vertical) + Math.atan2(0.34 * Math.sin(flex), 0.39 + 0.34 * Math.cos(flex));
      thigh.rotation.set(hip + tuck * 1.35, 0, Math.atan2(x, y), "ZXY");
      knee.rotation.x = -flex - tuck * 1.55;
      ankle.rotation.set(-hip + flex, 0, -thigh.rotation.z, "XYZ");
      ankle.rotateX(footPitch);
      arm.rotation.x = p.aiming ? 1.14 + pitch : -swing * (0.44 + run * 0.42) + tuck * 1.1;
      arm.rotation.y = p.aiming ? side * 0.32 : 0;
      elbow.rotation.x = p.aiming ? 0.72 : 0.32 + run * 0.9 + tuck;
      if (side === -1 && !dodge && (current !== "pistol" || reloadLeft)) {
        arm.rotation.x = 1.13 + pitch - 0.44 * dip;
        arm.rotation.y = -0.75;
        elbow.rotation.x = 0.68 + 0.53 * dip;
      }
      if (side === 1 && !dodge) {
        arm.rotation.x = 1.12 + pitch + kick - 0.58 * dip;
        arm.rotation.y = (p.aiming ? 0.08 : 0) + strike * 1.15;
        elbow.rotation.x = 0.52 + kick + 0.32 * dip - strike * 0.5;
        grip.rotation.x = -1.58 + kick - 0.18 * dip;

        grip.rotation.z = 0.85 * dip;
      }
    }
    if (downed || rescuing || rise || dead) {
      const weight = downed || rescuing || dead ? 1 : rise;
      hips.rotation.x = dead ? 1.5 : 0;
      hips.position.y = dead ? 0.21 : 0.84 - weight * 0.4;
      chest.rotation.x = dead ? 0 : -weight * (0.58 + 0.065 * Math.sin(time * 6));
      head.rotation.x = -0.28 * weight;
      for (const { arm, thigh, knee, side, ankle } of limbs) {
        ankle.rotation.set(0, 0, 0);
        thigh.rotation.y = thigh.rotation.z = 0;
        thigh.rotation.x = weight * (rescuing && side === 1 ? 1.28 : 0.15);
        knee.rotation.x = -1.65 * weight;
        arm.rotation.x = weight * (rescuing ? 1.44 + side * 0.18 * Math.sin(time * 8) : 0.58);
      }
    }
    kick = Math.max(0, kick - dt);
  }
  // Capture the current pose once. This animation has no simulation clock.
  function fall() {
    const startY = hips.position.y;
    const joints = [
      hips,
      chest,
      head,
      ...limbs.flatMap((l) => [l.thigh, l.knee, l.ankle, l.arm, l.elbow]),
    ];
    const start = joints.map((j) => j.quaternion.clone());
    hips.rotation.set(Math.PI / 2, 0, 0);
    chest.rotation.set(0, 0, 0);
    head.rotation.set(-0.09, 0, 0);
    for (const { thigh, knee, ankle, arm, elbow, side } of limbs) {
      thigh.rotation.set(0.14, 0, side * 0.12);
      knee.rotation.set(-0.31, 0, 0);
      ankle.rotation.set(0.17, 0, 0);
      arm.rotation.set(0.08, 0, side * 0.55);
      elbow.rotation.set(0.18, 0, 0);
    }
    const end = joints.map((j) => j.quaternion.clone());
    root.visible = true;
    return (seconds: number) => {
      const t = T.MathUtils.smoothstep(seconds, 0, 1.08);
      hips.position.y = 0.21 + (startY - 0.21) * Math.cos((t * Math.PI) / 2);
      joints.forEach((j, i) => {
        const a = start[i],
          b = end[i];
        if (a && b) j.quaternion.slerpQuaternions(a, b, t);
      });
    };
  }
  function dispose() {
    root.removeFromParent();
    cube.dispose();
    cap.dispose();
    shadow.geometry.dispose();
    shadow.material.dispose();
    for (const mesh of meshes) {
      mesh.material.dispose();
      mesh.geometry.dispose();
    }
  }
  return {
    hips,
    limbs,
    get motion() {
      return { poses, displacement, advance, travelReason, forward, right, run, crouch };
    },
    get phase() {
      return phase;
    },
    root,
    head,
    facing,
    pose,
    updateWeapon,
    fall,
    dispose,
  };
}
