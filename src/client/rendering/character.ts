import * as T from "three";
import { type CombatState, effective, weapons } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import { movement, type PlayerState } from "../../shared/movement.ts";
import type { Shot } from "../../shared/protocol.ts";

export function character(scene: T.Scene, accent = 0) {
  const root = new T.Group();
  scene.add(root);
  const cube = new T.BoxGeometry();
  const cap = new T.SphereGeometry(0.5, 9, 6);
  const materials = new Map<number, T.MeshStandardMaterial>();
  const jacket = accent % 2 ? 0x16778b : 0xb44624,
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
  ) {
    let material = materials.get(color);
    if (!material) {
      material = new T.MeshStandardMaterial({ color, flatShading: true });
      materials.set(color, material);
    }
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  const hips = joint(root, 0, 0.84, 0);
  const chest = joint(hips, 0, 0, 0);
  part(hips, pants, 0, 0.015, 0, 0.41, 0.19, 0.28);
  part(chest, jacket, 0, 0.34, 0, 0.47, 0.55, 0.32);
  part(chest, leather, 0, 0.105, 0, 0.49, 0.08, 0.34);
  part(chest, 0x542a24, 0, 0.61, 0, 0.41, 0.13, 0.38, cap);
  const head = joint(chest, 0, 0.65, 0);
  part(head, 0xb87b51, 0, 0.12, -0.01, 0.29, 0.31, 0.3);
  part(head, 0x382820, 0, 0.16, 0.08, 0.31, 0.2, 0.18);
  part(head, 0x382820, 0, 0.025, -0.065, 0.3, 0.11, 0.235);
  part(head, 0x21353a, 0, 0.265, 0, 0.38, 0.35, 0.405, cap);
  part(head, 0x172b32, 0, 0.225, 0, 0.345, 0.09, 0.36);
  part(head, trim, 0.087, 0.22, 0.183, 0.06, 0.046, 0.01);
  part(chest, 0x22302f, 0, 0.355, 0.226, 0.39, 0.49, 0.22);
  part(chest, 0x53624b, 0, 0.37, 0.255, 0.36, 0.445, 0.22);
  part(chest, 0x384437, 0, 0.27, 0.36, 0.31, 0.18, 0.08);
  part(chest, 0x788460, 0, 0.51, 0.35, 0.38, 0.14, 0.075);
  part(chest, trim, 0, 0.28, 0.403, 0.1, 0.04, 0.01);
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
    if (id !== "smg") part(model, leather, 0, 0.085, 0.185, 0.115, 0.14, 0.26);
    if (id === "shotgun") part(model, color, 0, 0.06, -0.49, 0.145, 0.09, 0.21);
    if (id === "sniper") {
      part(model, boot, 0, 0.258, -0.14, 0.095, 0.095, 0.36);
      part(model, 0x71d8ed, 0, 0.258, 0.04, 0.08, 0.08, 0.015, cap);
    }
    if (id === "lmg") part(model, color, 0, -0.01, -0.19, 0.25, 0.23, 0.22);
    if (id === "ar" || id === "smg")
      part(model, boot, 0, -0.02, -0.16, 0.09, 0.25, 0.1).rotation.x = id === "ar" ? 0.29 : 0;
  }

  const limbs = [-1, 1].map((side) => {
    part(head, boot, side * 0.067, 0.14, -0.165, 0.04, 0.025, 0.015);
    part(chest, leather, side * 0.16, 0.4, 0, 0.055, 0.46, 0.354);
    part(chest, leather, side * 0.11, 0.415, 0.39, 0.04, 0.265, 0.02);
    const arm = joint(chest, side * 0.315, 0.525, 0);
    part(arm, jacket, 0, -0.105, 0, 0.166, 0.335, 0.2);
    part(arm, trim, 0, -0.085, 0, 0.17, 0.046, 0.205);
    const elbow = joint(arm, 0, -0.255, 0);
    part(elbow, accent % 2 ? 0x13586d : 0x8c3622, 0, -0.118, 0, 0.15, 0.27, 0.175);
    part(elbow, boot, 0, -0.296, 0, 0.14, 0.13, 0.16);
    if (side === 1) {
      elbow.add(grip);
      grip.position.set(0, -0.305, -0.045);
      part(pistol, 0x263238, 0, 0, 0, 0.094, 0.21, 0.103).rotation.x = -0.18;
      part(pistol, 0x182028, 0, 0.095, -0.09, 0.1, 0.09, 0.34);
      part(pistol, 0x718189, 0, 0.143, -0.09, 0.11, 0.058, 0.36);
      part(pistol, trim, 0, 0.183, -0.22, 0.024, 0.028, 0.032);
      part(pistol, boot, 0, 0.006, -0.102, 0.027, 0.022, 0.12);
      part(pistol, boot, 0, 0.035, -0.155, 0.027, 0.075, 0.022);
    }
    const thigh = joint(hips, side * 0.119, 0, 0);
    part(thigh, pants, 0, -0.195, 0, 0.184, 0.415, 0.24);
    part(thigh, 0x25353b, side * 0.088, -0.2, 0, 0.08, 0.16, 0.18);
    const knee = joint(thigh, 0, -0.39, 0);
    part(knee, 0x2a373f, 0, -0.158, 0, 0.167, 0.37, 0.197);
    part(knee, boot, 0, -0.34, -0.035, 0.19, 0.2, 0.28);
    part(knee, leather, 0, -0.25, 0, 0.2, 0.05, 0.23);
    return { side, arm, elbow, thigh, knee };
  });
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
  let phase = 0,
    time = 0;
  let kick = 0,
    shotYaw = 0,
    shotPitch = 0;
  let reloadLeft = 0,
    swap = 0,
    swingLeft = 0;
  let current: CombatState["weapon"] = "pistol";
  function updateWeapon(state: CombatState, shot?: Shot) {
    if (current !== state.weapon) {
      current = state.weapon;
      for (const [id, model] of models) model.visible = id === current;
      swap = 0.3;
    }
    reloadLeft = state.reload
      ? state.reload / (config.targetHz * effective(current, state.levels).reloadSeconds)
      : 0;
    if (shot?.melee) {
      swingLeft = 0.4;
      return;
    }
    if (shot) {
      kick = weapons[state.weapon].recoil;
      const delta = new T.Vector3().subVectors(shot.point, shot.origin);
      shotYaw = Math.atan2(delta.x, -delta.z);
      shotPitch = Math.atan2(delta.y, Math.hypot(delta.x, delta.z));
    }
  }
  function pose(p: PlayerState, dt: number, pitch: number, alpha: number, downed = false) {
    const dip = Math.max(Math.sin((Math.PI * swap) / 0.3), Math.sin(Math.PI * reloadLeft));
    const strike = Math.sin((Math.PI * swingLeft) / 0.4);
    swingLeft = Math.max(0, swingLeft - dt);
    swap = Math.max(0, swap - dt);
    const dodge = p.mode === "dodge";
    if (kick && !dodge) {
      root.rotation.y = -shotYaw;
      pitch = shotPitch;
    }
    const sprint = p.mode === "sprint";
    const moving = sprint || p.mode === "walk";
    time += dt;
    phase += dt * (sprint ? 15 : 10);
    const stride = moving ? Math.sin(phase) : 0;
    const roll = dodge ? 1 - (p.dodgeLeft + 1 - alpha) / movement.dodgeTicks : 0;
    const tuck = Math.sin(roll * Math.PI);
    hips.position.y = 0.84 + 0.009 * Math.sin(time * 3) + 0.04 * Math.abs(stride) - 0.2 * tuck;
    hips.rotation.x = -2 * Math.PI * roll;
    chest.rotation.x = -(sprint ? 0.31 : 0.065) - tuck * 0.78;
    if (dodge) {
      // Keep the head above the floor as the torso passes through the inverted pose.
      hips.position.y = Math.max(
        hips.position.y,
        0.2 - 0.91 * Math.cos(hips.rotation.x + chest.rotation.x),
      );
    }
    chest.rotation.y = p.aiming ? 0.27 : stride * 0.085;
    head.rotation.x = p.aiming ? pitch : 0;
    for (const { side, arm, elbow, thigh, knee } of limbs) {
      const swing = side * stride;
      thigh.rotation.x = swing * (sprint ? 0.88 : 0.55) + tuck * 1.35;
      knee.rotation.x =
        -Math.max(0, -side * Math.cos(phase)) * (moving ? (sprint ? 1.12 : 0.58) : 0) - tuck * 1.55;
      arm.rotation.x = p.aiming ? 1.14 + pitch : -swing * (sprint ? 0.86 : 0.44) + tuck * 1.1;
      arm.rotation.y = p.aiming ? side * 0.32 : 0;
      elbow.rotation.x = p.aiming ? 0.72 : (sprint ? 1.22 : 0.32) + tuck;
      if (side === 1 && !dodge) {
        arm.rotation.x = 1.12 + pitch + kick - 0.58 * dip;
        arm.rotation.y = (p.aiming ? 0.08 : 0) + strike * 1.15;
        elbow.rotation.x = 0.52 + kick + 0.32 * dip - strike * 0.5;
        grip.rotation.x = -0.07 + kick;
        grip.rotation.z = 0.85 * dip;
      }
    }
    if (downed) {
      hips.position.y = 0.44;
      chest.rotation.x = -0.58;
      head.rotation.x = -0.28;
      for (const { arm, thigh, knee } of limbs) {
        thigh.rotation.x = 0.15;
        knee.rotation.x = -1.65;
        arm.rotation.x = 0.58;
      }
    }
    kick = Math.max(0, kick - dt);
  }
  function dispose() {
    root.removeFromParent();
    cube.dispose();
    cap.dispose();
    shadow.geometry.dispose();
    shadow.material.dispose();
    for (const material of materials.values()) material.dispose();
  }
  return { root, pose, updateWeapon, dispose };
}
