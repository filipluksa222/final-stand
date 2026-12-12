import * as T from "three";
import { config } from "../../shared/config.ts";
import { activeCaps, enemies, toxicZone } from "../../shared/enemies.ts";
import { drops, grenades, type Projectile, throwing } from "../../shared/equipment.ts";
import type { Frame } from "../../shared/protocol.ts";

// Two draw calls for every pool and the boss warning. The solid rim is the damage radius.
export function groundEffects(scene: T.Scene) {
  function layer(geometry: T.BufferGeometry, opacity: number) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      toxicZone.limit + throwing.fires + 1,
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
  const pieces = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    drops.limit * 4 + throwing.projectiles * 3 + throwing.fires * 16 + 96 + activeCaps.coop,
  );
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
    const time = frame.tick / config.targetHz;
    for (const item of frame.loot) {
      const { x, z, type } = item;
      const y = 0.32 + 0.05 * Math.sin(time * 3 + item.id);
      if (type === "health") {
        block(x, y, z, 0.42, 0.32, 0.3, 0xda3442);
        block(x, y, z, 0.07, 0.24, 0.32, 0xffffff);
        block(x, y, z, 0.22, 0.07, 0.32, 0xffffff);
      } else if (type === "ammo") {
        block(x, y, z, 0.42, 0.3, 0.28, 0x346799);
        for (const i of [-1, 0, 1]) block(x + i * 0.1, y + 0.06, z, 0.05, 0.25, 0.3, 0xffcf76);
      } else {
        block(x, y, z, 0.46, 0.17, 0.26, 0x61d995);
        block(x, y, z, 0.12, 0.18, 0.27, 0xffefb5);
      }
    }
    for (const p of frame.projectiles) {
      const y = p.y + 0.12;
      block(p.x, y, p.z, 0.17, 0.23, 0.17, 0x344452, time * 6);
      block(p.x, y, p.z, 0.19, 0.08, 0.19, colors[p.type], time * 6);
      block(p.x, y + 0.15, p.z, 0.08, 0.06, 0.08, 0xfffcca);
    }
    if (reset) bursts = [];
    else
      for (const p of previous)
        if (p.remaining <= frame.tick - tick) {
          if (bursts.length === 6) bursts.shift();
          bursts.push({ ...p, remaining: tick + p.remaining });
        }
    previous = frame.projectiles;
    tick = frame.tick;
    bursts = bursts.filter((p) => tick - p.remaining < config.targetHz * 0.4);
    for (const p of bursts) {
      const t = (tick - p.remaining) / config.targetHz;
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4,
          r = t * (4 + (i % 5));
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
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4,
          r = Math.sqrt(i / 16) * grenades.incendiary.radius;
        const h = 0.5 + 0.35 * Math.sin(time * 9 + i);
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
    for (const h of frame.hazards) mark(h.x, h.z, toxicZone.radius, 0x93f72c);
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
    pieces.instanceMatrix.needsUpdate = true;
    if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
    const boss = frame.enemies.find((e) => e[1] === "boss");
    if (boss && frame.bossWindup) {
      const area = boss[6] === "area";
      mark(
        boss[2] / 100,
        boss[3] / 100,
        area ? enemies.boss.area.reach : enemies.boss.attack.reach,
        area ? 0xff3229 : 0xffad25,
      );
    }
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
