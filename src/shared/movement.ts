import type { Weapon } from "./combat.ts";
import { config } from "./config.ts";
import { bonus, type Levels } from "./equipment.ts";
import type { Difficulty } from "./protocol.ts";
import { arena, move, type Position, type Solid, world } from "./world.ts";

export const step = 1 / config.targetHz;
export const movement = {
  walk: 4,
  strafe: 0.9,
  backward: 0.7,
  sprint: 6.5,
  maxStamina: 100,
  sprintCost: 15,
  resumeSprintAt: 25,
  dodgeCost: 25,
  regen: { easy: 15, normal: 12, hard: 10, nightmare: 8 },
  regenDelayTicks: 3 * config.targetHz,
  crouchSpeed: 0.55,
  crouchRecovery: 1.25,
  crouchDrop: 0.4,
  lmgSpeed: 0.85,
  adsTicks: 6,
  lmgAdsTicks: 9,
  dodgeTicks: 10,
  dodgeDistance: 3,
  radius: 0.36,
  turnRate: 16,
};

export interface PlayerInput {
  forward: number;
  right: number;
  yaw: number;
  sprint: boolean;
  crouch: boolean;
  aim: boolean;
  dodge: boolean;
}

export interface PlayerState extends Position {
  tick: number;
  yaw: number;
  stamina: number;
  mode: "idle" | "walk" | "sprint" | "dodge";
  travel?: number;
  aiming: boolean;
  crouched: boolean;
  zoom: number;
  dodgeLeft: number;
  dodgeX: number;
  dodgeZ: number;
  regenDelay: number;
  exhausted: boolean;
}

export function staminaLimit(levels?: Levels) {
  return movement.maxStamina + bonus(levels, "maxStamina");
}
export function spawn(levels?: Levels): PlayerState {
  return {
    x: arena.spawnX,
    z: arena.spawnZ,
    tick: 0,
    yaw: 0,
    stamina: staminaLimit(levels),
    mode: "idle",
    aiming: false,
    crouched: false,
    zoom: 0,
    dodgeLeft: 0,
    dodgeX: 0,
    dodgeZ: 0,
    regenDelay: 0,
    exhausted: false,
  };
}

export function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Exactly one tick per command. Dodge is an edge, not a held button.
export function simulate(
  p: PlayerState,
  input: PlayerInput,
  solids: readonly Solid[] = world,
  levels?: Levels,
  difficulty: Difficulty = "normal",
  weapon: Weapon = "pistol",
  adrenaline = false,
) {
  const m = movement;
  p.tick++;
  const length = Math.hypot(input.forward, input.right);
  const sin = Math.sin(input.yaw),
    cos = Math.cos(input.yaw);
  let x = (input.forward * sin + input.right * cos) / (length || 1);
  let z = (-input.forward * cos + input.right * sin) / (length || 1);
  const staminaFactor = adrenaline ? 0 : 1 + bonus(levels, "endurance") / 100;
  const cost = m.sprintCost * step * staminaFactor;
  delete p.travel;
  if (input.dodge && !p.dodgeLeft && p.stamina >= m.dodgeCost * staminaFactor) {
    p.dodgeLeft = m.dodgeTicks;
    p.dodgeX = length ? x : sin;
    p.dodgeZ = length ? z : -cos;
    p.stamina -= m.dodgeCost * staminaFactor;
  }
  if (p.stamina >= m.resumeSprintAt) p.exhausted = false;
  p.aiming = input.aim && !p.dodgeLeft;
  p.crouched = input.crouch && !p.dodgeLeft;
  const heavy = weapon === "lmg";
  const delta = 1 / (heavy ? m.lmgAdsTicks : m.adsTicks);
  p.zoom = Math.max(0, Math.min(1, p.zoom + (p.aiming ? delta : -delta)));
  const oldX = p.x,
    oldZ = p.z;
  if (p.dodgeLeft) {
    p.mode = "dodge";
    x = p.dodgeX;
    z = p.dodgeZ;
    move(
      p,
      (x * m.dodgeDistance) / m.dodgeTicks,
      (z * m.dodgeDistance) / m.dodgeTicks,
      m.radius,
      solids,
    );
    p.dodgeLeft--;
  } else {
    const forward = (input.forward * (input.forward < 0 ? m.backward : 1)) / (length || 1);
    const lateral = (input.right * m.strafe) / (length || 1);
    x = forward * sin + lateral * cos;
    z = -forward * cos + lateral * sin;
    const sprint =
      input.sprint && !p.crouched && !p.aiming && (adrenaline || !p.exhausted) && p.stamina >= cost;
    const distance =
      (sprint ? m.sprint : m.walk) *
      (heavy ? m.lmgSpeed : 1) *
      (p.crouched ? m.crouchSpeed : 1) *
      step *
      (1 + bonus(levels, "moveSpeed") / 100);
    move(p, x * distance, z * distance, m.radius, solids);
    x = p.x - oldX;
    z = p.z - oldZ;
    p.mode = Math.abs(x) + Math.abs(z) < 1e-8 ? "idle" : sprint ? "sprint" : "walk";
    if (p.mode !== "idle") {
      // Milliradians relative to facing input, including a slide along cover.
      const travel = Math.round(angleDelta(input.yaw, Math.atan2(x, -z)) * 1000);
      if (travel) p.travel = travel;
    }
    if (p.mode === "sprint") p.stamina -= cost;
  }
  if (p.stamina < cost) p.exhausted = true;
  if (p.mode === "sprint" || p.mode === "dodge") p.regenDelay = m.regenDelayTicks;
  else if (p.regenDelay) p.regenDelay--;
  else
    p.stamina = Math.min(
      staminaLimit(levels),
      p.stamina +
        m.regen[difficulty] *
          (p.crouched ? m.crouchRecovery : 1) *
          step *
          (1 + bonus(levels, "recovery") / 100),
    );

  const facing =
    p.mode === "dodge" ? Math.atan2(x, -z) : p.mode === "idle" && !p.aiming ? p.yaw : input.yaw;
  p.yaw += angleDelta(p.yaw, facing) * (1 - Math.exp(-m.turnRate * step));
}

// Return the fractional tick to carry into the next frame and use for interpolation.
export function advance(remainder: number, seconds: number, tick: () => void) {
  const total = remainder + seconds * config.targetHz;
  const ticks = Math.floor(total + 1e-9);
  for (let i = 0; i < ticks; i++) tick();
  return Math.max(0, total - ticks);
}
