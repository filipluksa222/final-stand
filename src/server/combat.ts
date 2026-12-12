import { castShot, type Point, pitchLimits } from "../shared/aim.ts";
import { advanceWeapon, equip, fire, reload, weapons } from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import type { Enemy } from "../shared/enemies.ts";
import type { PlayerState } from "../shared/movement.ts";
import type { Intent, Score, Shot } from "../shared/protocol.ts";

function valid(value: unknown): value is Intent {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 7) return false;
  const c = value as Intent;
  return (
    (c.type === "fire" || c.type === "reload") &&
    Number.isInteger(c.seq) &&
    c.seq > 0 &&
    c.seq <= 0x7fffffff &&
    Number.isInteger(c.tick) &&
    c.tick >= 0 &&
    Number.isFinite(c.yaw) &&
    Math.abs(c.yaw) <= Math.PI &&
    Number.isFinite(c.pitch) &&
    c.pitch >= pitchLimits.min &&
    c.pitch <= pitchLimits.max
  );
}

function compact(p: Point) {
  return {
    x: Math.round(p.x * 100) / 100,
    y: Math.round(p.y * 100) / 100,
    z: Math.round(p.z * 100) / 100,
  };
}

// The last observed tick includes up to one snapshot interval of sampling delay.
const maxObservationAge = Math.ceil(
  config.targetHz * (config.staleMs / 1000 + 1 / config.snapshotHz),
);
export class Combat {
  state = equip();
  score: Score = { revives: 0, kills: 0, headshots: 0, damage: 0 };
  private latest = 0;
  private pending: { intent: Intent; received: number }[] = [];

  clear() {
    this.latest = 0;
    this.pending.length = 0;
  }
  accept(value: unknown, sessionId: string, round: number, tick: number, now: number) {
    if (
      !valid(value) ||
      value.sessionId !== sessionId ||
      value.round !== round ||
      value.seq <= this.latest ||
      value.tick > tick ||
      tick - value.tick > maxObservationAge
    )
      return false;
    this.latest = value.seq;
    // At most one press of each kind per tick, consumed once in arrival order.
    if (this.pending.some(({ intent }) => intent.type === value.type)) return false;
    this.pending.push({ intent: value, received: now });
    return true;
  }
  step(
    shooter: string,
    p: PlayerState,
    targets: Enemy[],
    now: number,
    random = Math.random,
  ): Shot | undefined {
    const state = this.state;
    advanceWeapon(state);
    let shot: Shot | undefined;
    for (const { intent, received } of this.pending) {
      if (now - received >= config.staleMs) continue;
      if (intent.type === "reload") {
        reload(state);
        continue;
      }
      if (p.mode === "dodge" || !fire(state)) continue;
      const w = weapons[state.weapon];
      const spread = p.mode === "sprint" ? w.spread.sprint : p.aiming ? w.spread.aim : w.spread.hip;
      const deviation = () => spread * (2 * random() - 1);
      const { origin, point, hit } = castShot(
        p,
        intent.yaw,
        intent.pitch,
        p.aiming,
        targets,
        w.range,
        deviation(),
        deviation(),
      );
      shot = { shooter, origin: compact(origin), point: compact(point) };
      const target = hit && targets.find((e) => e.id === hit.id);
      if (hit && target) {
        const damage = w.damage * (hit.zone === "head" ? w.headMultiplier : 1);
        this.score.damage += Math.min(damage, target.health);
        target.health = Math.max(0, target.health - damage);

        if (!target.health) {
          this.score.kills++;
          if (hit.zone === "head") this.score.headshots++;
        }
        shot.hit = { ...hit, damage };
      }
    }
    this.pending.length = 0;
    return shot;
  }
}
