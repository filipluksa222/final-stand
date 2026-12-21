import { chainCall, chainCalls } from "../../shared/chains.ts";
import { type CombatState, maximum } from "../../shared/combat.ts";
import { tuning } from "../../shared/equipment.ts";
import type { Frame, Shot } from "../../shared/protocol.ts";

export function criticalHealth(state: CombatState) {
  const threshold = maximum(state.levels).health * tuning.criticalHealth;
  return state.health > 0 && state.health <= threshold
    ? 0.35 + 0.65 * (1 - state.health / threshold)
    : 0;
}
export function damageFlash(loss: number) {
  return Number.isFinite(loss) && loss > 0 ? Math.min(0.86, 1.4 * (0.15 + loss / 95)) : 0;
}
// A hit refreshes the pulse without stacking or shortening lighter hits.
export class DamagePulse {
  private start = 0;
  private peak = 0;

  opacity(now: number) {
    const t = Math.min(1, Math.max(0, (now - this.start) / 500));
    return this.peak * (1 - t * t * (3 - 2 * t));
  }

  hit(loss: number, now: number) {
    const intensity = damageFlash(loss);
    if (!intensity) return;
    this.peak = Math.max(intensity, this.opacity(now));
    this.start = now;
  }

  clear() {
    this.peak = 0;
  }
}
export function broken(before: CombatState, after: CombatState) {
  return before.armor > 0 && after.armor === 0;
}
export function finalEnemy(frame: Frame) {
  const enemy = frame.enemies[0];
  return frame.run.phase === "active" &&
    !frame.run.pending &&
    frame.enemies.length === 1 &&
    enemy &&
    enemy[5] > 0
    ? enemy
    : undefined;
}
export function hitKind(hit: NonNullable<Shot["hit"]>) {
  return hit.zone === "head" && !hit.mixed ? "head" : hit.critical ? "critical" : "hit";
}
export const announcements = {
  ...chainCalls,
  bossKill: "Boss eliminated",
  headKill: "Headshot kill",
  kill: "Elimination",
};
export function announcement(frame: Frame, id: string) {
  const event = frame.eliminations?.findLast((e) => e.owner === id);
  if (!event) return;
  return chainCall(event.streak) ?? (event.boss ? "bossKill" : event.head ? "headKill" : "kill");
}

export function bossStart(last: Frame, frame: Frame) {
  return (
    frame.run.phase === "active" &&
    frame.run.bossWave &&
    (last.run.phase !== "active" || last.run.wave !== frame.run.wave)
  );
}
