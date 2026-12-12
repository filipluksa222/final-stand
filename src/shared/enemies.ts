import type { Position } from "./world.ts";

export const activeCaps = { solo: 40, coop: 60 };
export const difficultyFactors = {
  easy: { count: 0.75, health: 0.75, damage: 0.65 },
  normal: { count: 1, health: 1, damage: 1 },
  hard: { count: 1.2, health: 1.3, damage: 1.4 },
  nightmare: { count: 1.5, health: 1.7, damage: 1.8 },
};

function zones(width: number, height: number) {
  return {
    body: { width: 0.64 * width, depth: 0.56 * width, bottom: 0.05, top: 1.48 * height },
    head: { width: 0.4 * width, depth: 0.4 * width, bottom: 1.48 * height, top: 1.9 * height },
  };
}

export const enemies = {
  walker: {
    health: 100,
    speed: 1.8,
    radius: 0.34,
    zones: zones(1, 1),
    attack: { damage: 10, reach: 1.15, windup: 0.4, cooldown: 1.2 },
  },
  runner: {
    health: 70,
    speed: 4.5,
    radius: 0.29,
    zones: zones(0.85, 0.9),
    attack: { damage: 15, reach: 1.1, windup: 0.3, cooldown: 1.1 },
  },
  brute: {
    health: 500,
    speed: 1.5,
    radius: 0.49,
    zones: zones(1.48, 1.12),
    attack: { damage: 35, reach: 1.55, windup: 0.75, cooldown: 1.6 },
  },
  toxic: {
    health: 160,
    speed: 2.2,
    radius: 0.34,
    zones: zones(1.05, 0.97),
    attack: { damage: 20, reach: 1.2, windup: 0.5, cooldown: 1.2 },
  },
  boss: {
    health: 3500,
    speed: 2.5,
    radius: 0.6,
    zones: zones(1.8, 1.22),
    attack: { damage: 50, reach: 1.85, windup: 0.8, cooldown: 1.4 },
    area: { damage: 50, reach: 4, windup: 1.4, cooldown: 6, recovery: 1.2 },
  },
};
export const toxicZone = { radius: 2.4, seconds: 6, interval: 1, damage: 8, limit: 12 };
export interface Hazard extends Position {
  id: number;
  remaining: number;
}

export type Behavior = "stunned" | "spawn" | "idle" | "chase" | "attack" | "area" | "recover";
export interface Enemy extends Position {
  id: number;
  type: keyof typeof enemies;
  yaw: number;
  health: number;
  behavior: Behavior;
}

// Centimeters and milliradians only on the wire.
export type EnemySample = [
  id: number,
  type: Enemy["type"],
  x: number,
  z: number,
  yaw: number,
  health: number,
  behavior: Behavior,
];
export function pack(e: Enemy): EnemySample {
  return [
    e.id,
    e.type,
    Math.round(e.x * 100),
    Math.round(e.z * 100),
    Math.round(e.yaw * 1000),
    e.health,
    e.behavior,
  ];
}
export function unpack([id, type, x, z, yaw, health, behavior]: EnemySample): Enemy {
  return { id, type, x: x / 100, z: z / 100, yaw: yaw / 1000, health, behavior };
}
