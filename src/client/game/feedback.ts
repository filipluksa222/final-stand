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
  return loss > 0 ? Math.min(0.86, 1.4 * (0.15 + loss / 95)) : 0;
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
  double: "Double Kill",
  triple: "Triple Kill",
  multi: "Elimination",
  bossKill: "Boss eliminated",
  headKill: "Headshot kill",
  kill: "Elimination",
};
export function announcement(frame: Frame, id: string) {
  const event = frame.eliminations?.findLast((e) => e.owner === id);
  if (!event) return;
  return event.streak >= 4
    ? "multi"
    : event.streak === 3
      ? "triple"
      : event.streak === 2
        ? "double"
        : event.boss
          ? "bossKill"
          : event.head
            ? "headKill"
            : "kill";
}

export function bossStart(last: Frame, frame: Frame) {
  return (
    frame.run.phase === "active" &&
    frame.run.bossWave &&
    (last.run.phase !== "active" || last.run.wave !== frame.run.wave)
  );
}
