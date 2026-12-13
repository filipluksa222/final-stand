import { pitchLimits } from "./aim.ts";
import { type Weapon, weapons } from "./combat.ts";
import { bonus, type Levels } from "./equipment.ts";
import { angleDelta, type PlayerState } from "./movement.ts";

export const distances = [0, 5, 10, 20, 30, 50] as const;
export function retention(weapon: Weapon, meters: number) {
  const points = weapons[weapon].retention;
  let from = 0,
    percent = points[0];
  for (const index of [1, 2, 3, 4, 5] as const) {
    const to = distances[index],
      next = points[index];
    if (meters <= to)
      return (percent + ((next - percent) * Math.max(0, meters - from)) / (to - from)) / 100;
    from = to;
    percent = next;
  }
  return percent / 100;
}

export const handling = {
  walk: 1.3,
  sprint: 2,
  crouch: 0.7,
  aim: 0.72,
  crouchSpread: 0.75,
  walkSpread: 1.25,
  returnFraction: 0.62,
};
// Angles are radians. Growth and bloom are per previous shot up to the heat limit.
export const profiles = {
  pistol: { up: 0.031, side: 0.008, growth: 0.08, bloom: 0.003, delay: 5, recovery: 9 },
  smg: { up: 0.011 * 0.8, side: 0.007 * 0.8, growth: 0.06, bloom: 0.002, delay: 4, recovery: 10 },
  shotgun: { up: 0.075, side: 0.014, growth: 0.04, bloom: 0.004, delay: 8, recovery: 16 },
  ar: { up: 0.018 * 0.67, side: 0.008 * 0.67, growth: 0.08, bloom: 0.0025, delay: 5, recovery: 11 },
  lmg: { up: 0.022 * 0.67, side: 0.012 * 0.67, growth: 0.14, bloom: 0.004, delay: 6, recovery: 15 },
  sniper: { up: 0.09, side: 0.016, growth: 0.04, bloom: 0.004, delay: 9, recovery: 18 },
};
export function steady() {
  return { yaw: 0, pitch: 0, returnYaw: 0, returnPitch: 0, heat: 0, delay: 0, remaining: 0 };
}
export type Recoil = ReturnType<typeof steady>;
export function recover(r: Recoil) {
  if (r.delay) {
    r.delay--;
    return;
  }
  if (!r.remaining) return;
  const part = 1 / r.remaining;
  r.remaining--;
  const dx = r.returnYaw * part,
    dy = r.returnPitch * part;
  r.yaw -= dx;
  r.pitch -= dy;
  r.returnYaw -= dx;
  r.returnPitch -= dy;
  r.heat *= 1 - part;
}
// Between authoritative samples, interpolate at most one recovery tick. The next
// frame always supersedes this projection, including any newly confirmed kick.
export function preview(r: Recoil, fraction: number) {
  if (r.delay || !r.remaining) return r;
  const part = Math.min(1, Math.max(0, fraction)) / r.remaining;
  return {
    ...r,
    pitch: r.pitch - r.returnPitch * part,
    yaw: r.yaw - r.returnYaw * part,
    heat: r.heat * (1 - part),
  };
}
export function spread(weapon: Weapon, p: PlayerState, r: Recoil, levels?: Levels) {
  const { hip, aim, sprint } = weapons[weapon].spread;
  const base =
    p.mode === "sprint"
      ? sprint
      : (hip + (aim - hip) * p.zoom) * (p.mode === "walk" ? handling.walkSpread : 1);
  return (
    (base + profiles[weapon].bloom * r.heat) *
    (p.crouched ? handling.crouchSpread : 1) *
    (1 + bonus(levels, "precision") / 100)
  );
}
export function displaced(yaw: number, pitch: number, r: Recoil) {
  return {
    yaw: angleDelta(0, yaw + r.yaw),
    pitch: Math.max(pitchLimits.min, Math.min(pitchLimits.max, pitch + r.pitch)),
  };
}
export function kick(
  r: Recoil,
  weapon: Weapon,
  p: PlayerState,
  pitch: number,
  lateral: number,
  levels?: Levels,
) {
  const def = profiles[weapon];
  const movement =
    weapon === "shotgun"
      ? 1
      : p.mode === "sprint"
        ? handling.sprint
        : p.mode === "walk"
          ? handling.walk
          : 1;
  const factor =
    movement *
    (p.crouched ? handling.crouch : 1) *
    (1 - (1 - handling.aim) * p.zoom) *
    (1 + def.growth * r.heat * (1 + bonus(levels, "stabilizer") / 100)) *
    (1 + bonus(levels, "recoilControl") / 100);
  const dx = def.side * factor * lateral;
  const dy = Math.max(0, Math.min(def.up * factor, pitchLimits.max - pitch - r.pitch));
  r.yaw = angleDelta(0, r.yaw + dx);
  r.pitch += dy;
  r.returnYaw += dx * handling.returnFraction;
  r.returnPitch += dy * handling.returnFraction;
  r.delay = def.delay;
  r.remaining = def.recovery;
  r.heat = Math.min(8, r.heat + 1);
}
