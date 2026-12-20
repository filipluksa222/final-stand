import * as T from "three";
import { type Enemy, enemies, unpack } from "../../shared/enemies.ts";
import type { Frame } from "../../shared/protocol.ts";
import type { Position } from "../../shared/world.ts";
import {
  announcement,
  announcements,
  bossStart,
  broken,
  criticalHealth,
  DamagePulse,
  finalEnemy,
} from "../game/feedback.ts";
import { element } from "../ui/element.ts";
import type { Preferences } from "../ui/settings.ts";
import type { Graphics } from "./quality.ts";

export const decalLimits = { low: 24, medium: 48, high: 80 };
export const decalSeconds = 30;
export class Stains {
  readonly spots: { x: number; z: number; size: number; age: number }[] = [];
  add(p: Position, size: number, mode: Graphics) {
    if (this.spots.length >= decalLimits[mode]) this.spots.shift();
    this.spots.push({ x: p.x, z: p.z, size, age: 0 });
  }
  step(dt: number, mode: Graphics) {
    for (const spot of this.spots) spot.age += dt;
    while (this.spots.length > decalLimits[mode] || (this.spots[0]?.age ?? 0) >= decalSeconds)
      this.spots.shift();
  }
}

export function feedback(scene: T.Scene, settings: Preferences) {
  const stains = new Stains();
  const blood = new T.InstancedMesh(
    new T.CircleGeometry(1, 8).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x691728, depthWrite: false }),
    decalLimits.high * 3,
  );
  blood.count = 0;
  blood.frustumCulled = false;
  scene.add(blood);
  const matrix = new T.Matrix4(),
    point = new T.Vector3();
  const locate = element("lastEnemy"),
    notice = element("chain"),
    armor = element("broken"),
    vignette = element("wounded"),
    critical = element("critical");
  let previous: Frame | undefined, target: Enemy | undefined;
  const flash = new DamagePulse();
  let pulse = 0,
    shake = 0,
    danger = 0,
    chainTime = 0,
    armorTime = 0;
  function apply(frame: Frame, id: string, reset: boolean) {
    const last = reset ? undefined : previous;
    if (reset) {
      flash.clear();
      vignette.style.opacity = "0";
    }
    previous = frame;
    const enemy = finalEnemy(frame);
    target = enemy ? unpack(enemy) : undefined;
    if (!target && !locate.hidden) locate.hidden = true;
    const player = frame.players[id];
    if (!player) return;
    const state = player.combat,
      old = last?.players[id]?.combat;
    danger = player.alive ? criticalHealth(state) : 0;
    if (critical.hidden === !!danger) critical.hidden = !danger;
    if (
      !old ||
      !last ||
      frame.round !== last.round ||
      frame.tick <= last.tick ||
      frame.sessionId !== last.sessionId
    )
      return;
    const loss = old.health + old.armor - state.health - state.armor;
    if (loss > 0) {
      const now = performance.now();
      flash.hit(loss, now);
      showDamage(now);
      if (loss >= 18) shake = Math.max(shake, Math.min(0.8, loss / 80));
    }
    if (broken(old, state)) {
      armorTime = 1.6;
      armor.hidden = false;
    }
    const cue = announcement(frame, id);
    if (player.chain) {
      notice.hidden = true;
      chainTime = 0;
    } else if (bossStart(last, frame)) {
      notice.textContent = "BOSS WAVE";
      notice.hidden = false;
      chainTime = 1.85;
    } else if (cue) {
      const kill = frame.eliminations?.findLast((e) => e.owner === id);
      notice.textContent =
        kill && kill.streak >= 2
          ? `${announcements[cue]} x${kill.streak} · €${kill.total} TOTAL`
          : announcements[cue];
      notice.hidden = false;
      chainTime = cue === "kill" ? 0.56 : 1.28;
    }
    for (const shot of frame.shots ?? []) {
      if (shot.shooter === id && shot.weapon) {
        const power = {
          pistol: 0.08,
          smg: 0.095,
          ar: 0.16,
          lmg: 0.29,
          shotgun: 0.62,
          sniper: 0.75,
        };
        shake = Math.max(shake, power[shot.weapon]);
      }
    }
    const nearby = (p: Position) => {
      shake = Math.max(shake, 1 - Math.hypot(p.x - player.state.x, p.z - player.state.z) / 12);
    };
    for (const p of last.projectiles)
      if (p.remaining <= frame.tick - last.tick && !frame.projectiles.some((q) => q.id === p.id))
        nearby(p);
    for (const e of last.enemies)
      if (e[6] === "area" && frame.enemies.some((n) => n[0] === e[0] && n[6] === "recover"))
        nearby(unpack(e));
    for (const death of frame.eliminations ?? []) {
      const e = last.enemies.find((n) => n[0] === death.id);
      if (e) stains.add(unpack(e), death.boss ? 0.97 : death.head ? 0.72 : 0.54, settings.graphics);
    }
  }
  function showDamage(now: number) {
    const opacity = Math.max(flash.opacity(now), danger * (0.65 + 0.08 * Math.sin(pulse * 6)));
    if (opacity || vignette.style.opacity !== "0") vignette.style.opacity = String(opacity);
  }
  function draw(camera: T.PerspectiveCamera, dt: number) {
    pulse += dt;
    // Roll around the viewing axis only. Never feed an offset into aim or the boom.
    if (shake > 0 && settings.shake)
      camera.rotateZ((Math.sin(pulse * 87) * shake * 0.015 * settings.shake) / 100);
    shake = Math.max(0, shake - dt * 4);
    showDamage(performance.now());
    chainTime -= dt;
    armorTime -= dt;
    if (chainTime <= 0 && !notice.hidden) notice.hidden = true;
    if (armorTime <= 0 && !armor.hidden) armor.hidden = true;
    if (target) {
      camera.updateMatrixWorld();
      point
        .set(target.x, enemies[target.type].zones.head.top + 0.22, target.z)
        .applyMatrix4(camera.matrixWorldInverse);
      const distance = Math.round(point.length());
      const behind = point.z >= 0;
      if (behind) point.set(Math.sign(point.x) || 1, 0, 0);
      else point.applyMatrix4(camera.projectionMatrix);
      const direction = point.x < -0.88 ? "◀ " : point.x > 0.88 ? "▶ " : "◆ ";
      const label = `${direction}Last enemy · ${distance} m`;
      if (locate.textContent !== label) locate.textContent = label;
      if (locate.hidden) locate.hidden = false;
      locate.style.left = `${Math.max(12, Math.min(88, 50 + point.x * 50))}%`;
      locate.style.top = `${Math.max(15, Math.min(84, 50 - point.y * 50))}%`;
    }
    stains.step(dt, settings.graphics);
    blood.count = 0;
    for (const { x, z, size, age } of stains.spots) {
      const r = size * Math.min(1, (decalSeconds - age) / 2);
      for (let i = 0; i < 3; i++) {
        const a = x * 3 + z + i * 2.4;
        const width = i ? r * 0.24 : r;
        matrix
          .makeScale(width, 1, width * 0.69)
          .setPosition(x + Math.sin(a) * i * r * 0.6, 0.028, z + Math.cos(a) * i * r * 0.6);
        blood.setMatrixAt(blood.count++, matrix);
      }
    }
    if (blood.count) blood.instanceMatrix.needsUpdate = true;
  }
  function clear() {
    previous = target = undefined;
    flash.clear();
    shake = danger = chainTime = armorTime = blood.count = stains.spots.length = 0;
    locate.hidden = critical.hidden = armor.hidden = notice.hidden = true;
    vignette.style.opacity = "0";
  }
  function dispose() {
    clear();
    blood.removeFromParent();
    blood.dispose();
    blood.material.dispose();
    blood.geometry.dispose();
  }
  return { apply, draw, clear, dispose, stains };
}
