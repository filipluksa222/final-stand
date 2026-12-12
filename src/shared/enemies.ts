import type { Position } from "./world.ts";

export const activeCaps = { solo: 40, coop: 60 };
export const enemies = {
  walker: {
    health: 100,
    speed: 1.8,
    radius: 0.34,
    attack: { damage: 10, reach: 1.15, windup: 0.4, cooldown: 1.2 },
    zones: {
      body: { width: 0.64, depth: 0.56, bottom: 0.05, top: 1.48 },
      head: { width: 0.4, depth: 0.4, bottom: 1.48, top: 1.9 },
    },
  },
};
export type Behavior = "spawn" | "idle" | "chase" | "attack" | "recover";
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
