import * as T from "three";
import { config } from "../../shared/config.ts";
import { activeCaps, enemies, toxicZone } from "../../shared/enemies.ts";
import { drops, grenades, isPower, type Projectile, throwing } from "../../shared/equipment.ts";
import type { Frame } from "../../shared/protocol.ts";
import { identity } from "./loot.ts";

import { type Graphics, quality } from "./quality.ts";

const burstLimit = 6;
const maxParticles = quality.high.particles;
// Include fixed silhouettes and warnings independently of the cosmetic budget.
export const pieceLimit =
  drops.limit * 6 +
  throwing.projectiles * 5 +
  (throwing.fires + burstLimit) * maxParticles * 3 +
  toxicZone.limit * maxParticles +
  activeCaps.coop * 16;

// Two draw calls for every pool and the boss warning. The solid rim is the damage radius.
export function groundEffects(scene: T.Scene, settings: { graphics: Graphics }) {
  function layer(geometry: T.BufferGeometry, opacity: number) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
      toxicZone.limit + throwing.fires + activeCaps.coop,
    );
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  const layers = [
    layer(new T.CircleGeometry(1, 40), 0.34),
    layer(new T.RingGeometry(0.956, 1, 40), 0.93),
  ];
  const matrix = new T.Matrix4(),
    tint = new T.Color();
  function mark(x: number, z: number, radius: number, color: number) {
    matrix
      .makeRotationX(-Math.PI / 2)
      .scale(scale.setScalar(radius))
      .setPosition(x, 0.045, z);
    for (const layer of layers) {
      layer.setMatrixAt(layer.count, matrix);
      layer.setColorAt(layer.count++, tint.setHex(color));
    }
  }
  const scale = new T.Vector3();
  // One extra instanced draw for pickups, projectiles and transient embers.
  const pieces = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), pieceLimit);
  pieces.count = 0;
  pieces.frustumCulled = false;
  scene.add(pieces);
  const colors = { frag: 0xffda73, incendiary: 0xff6528, shock: 0x55eaff };
  function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    rotation = 0,
  ) {
    matrix
      .makeRotationY(rotation)
      .scale(scale.set(w, h, d))
      .setPosition(x, y, z);
    pieces.setMatrixAt(pieces.count, matrix);
    pieces.setColorAt(pieces.count++, tint.setHex(color));
  }
  let previous: Projectile[] = [];
  let bursts: Projectile[] = [];
  let tick = 0;
  function apply(frame: Frame, reset: boolean) {
    pieces.count = 0;
    const count = quality[settings.graphics].particles;
    const time = frame.tick / config.targetHz;
    for (const item of frame.loot) {
      const { x, z, type } = item;
      const y = 0.32 + 0.05 * Math.sin(time * 3 + item.id);
      const beacon = identity[type][2];
      if (isPower(type)) {
        // Floating, counter-rotating core over a gilded plinth.
        block(x, 0.07, z, 0.47, 0.09, 0.47, 0xf6be58, time);
        block(x, y + 0.12, z, 0.28, 0.35, 0.28, beacon, -time * 2);
        block(x, y + 0.12, z, 0.36, 0.055, 0.36, 0xfff9d1, time * 2);
        block(x, y + 0.45, z, 0.1, 0.1, 0.1, beacon, time);
        continue;
      }
      block(x, y + 0.38, z, 0.12, 0.12, 0.12, beacon, time * 3);
      block(x, y + 0.25, z, 0.045, 0.11, 0.045, 0xffefb5);
      if (type === "health" || type === "medical") {
        block(x, y, z, type === "medical" ? 0.63 : 0.42, 0.32, 0.3, beacon);
        block(x, y, z, 0.07, 0.24, 0.32, 0xffffff);
        block(x, y, z, 0.22, 0.07, 0.32, 0xffffff);
      } else if (type === "ammo" || type === "largeAmmo") {
        block(x, y, z, type === "largeAmmo" ? 0.65 : 0.42, 0.3, 0.28, 0x346799);
        for (const i of [-1, 0, 1]) block(x + i * 0.1, y + 0.06, z, 0.05, 0.25, 0.3, beacon);
      } else if (type === "grenade") {
        block(x, y, z, 0.24, 0.29, 0.24, 0x44583e);
        block(x, y + 0.15, z, 0.14, 0.09, 0.14, beacon);
        block(x, y, z, 0.26, 0.05, 0.26, beacon);
      } else if (type === "armor") {
        block(x, y, z, 0.33, 0.36, 0.24, beacon);
        block(x, y + 0.1, z, 0.46, 0.13, 0.27, 0x516589);
      } else {
        block(x, y, z, 0.46, 0.17, 0.26, beacon);
        block(x, y, z, 0.12, 0.18, 0.27, 0xffefb5);
      }
    }
    for (const p of frame.projectiles) {
      const y = p.y + 0.12;
      block(p.x, y, p.z, 0.17, 0.23, 0.17, 0x344452, time * 6);
      block(p.x, y, p.z, 0.19, 0.08, 0.19, colors[p.type], time * 6);
      if (p.type === "incendiary") block(p.x, y + 0.21, p.z, 0.09, 0.19, 0.09, colors.incendiary);
      else if (p.type === "shock") {
        for (const sign of [-1, 1])
          block(p.x + sign * 0.095, y, p.z, 0.04, 0.24, 0.04, colors.shock);
      } else block(p.x, y - 0.09, p.z, 0.2, 0.04, 0.2, 0x829453);
      block(p.x, y + 0.15, p.z, 0.08, 0.06, 0.08, 0xfffcca);
    }
    if (reset) bursts = [];
    else
      for (const p of previous)
        if (p.remaining <= frame.tick - tick) {
          if (bursts.length === burstLimit) bursts.shift();
          bursts.push({ ...p, remaining: tick + p.remaining });
        }
    previous = frame.projectiles;
    tick = frame.tick;
    bursts = bursts.filter((p) => tick - p.remaining < config.targetHz * 0.4);
    for (const p of bursts) {
      const t = (tick - p.remaining) / config.targetHz;
      for (let i = 0; i < count * 2; i++) {
        const a = i * 2.4,
          r = t * (4 + (i % 5));
        if (i < count) {
          const arc = (i * Math.PI * 2) / count;
          const radius = grenades[p.type].radius * Math.min(1, t * 3);
          block(
            p.x + Math.sin(arc) * radius,
            0.13 + (p.type === "shock" ? 0.18 * Math.sin(i + time * 35) : 0),
            p.z + Math.cos(arc) * radius,
            (radius * 4) / count,
            p.type === "shock" ? 0.055 : 0.23 * (1 - t * 2),
            0.065,
            colors[p.type],
            arc,
          );
        }
        block(
          p.x + r * Math.sin(a),
          0.25 + t * (3 + (i % 4)) - 9 * t * t,
          p.z + r * Math.cos(a),
          0.055,
          0.13,
          0.055,
          colors[p.type],
          a,
        );
      }
    }
    for (const zone of frame.fires) {
      for (let i = 0; i < count * 2; i++) {
        const a = i * 2.4,
          r = Math.sqrt(i / (count * 2)) * grenades.incendiary.radius;
        const h = 0.5 + 0.35 * Math.sin(time * 9 + i);
        if (i % 2 === 0)
          block(
            zone.x + r * Math.sin(a),
            h + 0.34 + 0.21 * Math.sin(time * 7 + i),
            zone.z + r * Math.cos(a),
            0.05,
            0.1,
            0.05,
            0xffda49,
            a,
          );
        block(
          zone.x + r * Math.sin(a),
          h / 2,
          zone.z + r * Math.cos(a),
          0.17,
          h,
          0.17,
          i % 3 ? 0xff8224 : 0xffcf50,
          a,
        );
      }
    }
    for (const layer of layers) layer.count = 0;
    for (const h of frame.hazards) {
      mark(h.x, h.z, toxicZone.radius, 0x93f72c);
      for (let i = 0; i < count; i++) {
        const a = i * 2.4,
          r = toxicZone.radius * Math.sqrt(i / count);
        const t = (time * 1.1 + i * 0.27) % 1;
        block(
          h.x + r * Math.cos(a),
          0.06 + t * 0.6,
          h.z + r * Math.sin(a),
          0.1 * (1 - t),
          0.085,
          0.1 * (1 - t),
          0xc8ff43,
          a,
        );
      }
    }
    for (const f of frame.fires) mark(f.x, f.z, grenades.incendiary.radius, 0xff5420);
    for (const e of frame.enemies)
      if (e[6] === "stunned")
        block(
          e[2] / 100,
          2.4 + 0.07 * Math.sin(time * 12),
          e[3] / 100,
          0.24,
          0.06,
          0.24,
          colors.shock,
          time * 5,
        );

    for (const boss of frame.enemies) {
      if (boss[1] !== "boss" || (boss[6] !== "area" && boss[6] !== "attack")) continue;
      const area = boss[6] === "area";
      const reach = area ? enemies.boss.area.reach : enemies.boss.attack.reach;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        block(
          boss[2] / 100 + Math.sin(a) * reach,
          0.11,
          boss[3] / 100 + Math.cos(a) * reach,
          0.26,
          0.09 + 0.07 * Math.sin(time * 18),
          0.07,
          0xffe6a1,
          a,
        );
      }
      mark(boss[2] / 100, boss[3] / 100, reach, area ? 0xff3229 : 0xffad25);
    }
    pieces.instanceMatrix.needsUpdate = true;
    if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
    for (const layer of layers) {
      layer.instanceMatrix.needsUpdate = true;
      if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
    }
  }
  function dispose() {
    pieces.removeFromParent();
    pieces.material.dispose();
    pieces.geometry.dispose();
    pieces.dispose();
    for (const layer of layers) {
      layer.removeFromParent();
      layer.geometry.dispose();
      layer.material.dispose();
      layer.dispose();
    }
  }
  return { apply, dispose };
}
