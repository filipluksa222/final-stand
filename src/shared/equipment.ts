import { config } from "./config.ts";
import type { Position } from "./world.ts";

// Percent bonuses are integer percentage points, all other increments are flat.
export const upgrades = {
  damage: { step: 10, price: 750, percent: true },
  fireRate: { step: 5, price: 600, percent: true },
  reloadSpeed: { step: 10, price: 500, percent: true },
  maxHealth: { step: 20, price: 600, percent: false },
  maxArmor: { step: 15, price: 500, percent: false },
  moveSpeed: { step: 5, price: 750, percent: true },
  maxStamina: { step: 20, price: 400, percent: false },
  recovery: { step: 15, price: 400, percent: true },
  capacity: { step: 10, price: 600, percent: true },
  steal: { step: 2, price: 1000, percent: true },
};
export type Upgrade = keyof typeof upgrades;
export type Levels = Record<Upgrade, number>;
export const categories = Object.keys(upgrades) as Upgrade[];
export const levelLimit = 5;
export function initialLevels(): Levels {
  return Object.fromEntries(categories.map((key) => [key, 0])) as Levels;
}
export function bonus(levels: Levels | undefined, key: Upgrade) {
  return (levels?.[key] ?? 0) * upgrades[key].step;
}
export function nextPrice(key: Upgrade, level: number) {
  return Math.round(upgrades[key].price * 1.5 ** level);
}

const hz = config.targetHz;
export const grenades = {
  frag: { price: 150, radius: 5, damage: 250 },
  incendiary: { price: 200, radius: 3.5, damage: 40, duration: 6 * hz },
  shock: { price: 250, radius: 4, damage: 60, stun: 3 * hz, immunity: 2 * hz },
};
export type Grenade = keyof typeof grenades;
export const types = Object.keys(grenades) as Grenade[];
export const throwing = {
  carry: 3,
  cooldown: hz,
  fuse: 2 * hz,
  flight: hz,
  range: 14,
  projectiles: 6,
  fires: 8,
};
export const selfRevive = { price: 1500, protection: 3 * hz, health: 0.5 };
export const drops = {
  chances: { ammo: 0.08, health: 0.05, money: 0.05 },
  health: 25,
  money: 50,
  lifetime: 45 * hz,
  limit: 24,
  reach: 1.2,
};
export interface Timed extends Position {
  id: number;
  remaining: number;
}
export interface Projectile extends Timed {
  type: Grenade;
  y: number;
}
export interface Loot extends Timed {
  type: keyof typeof drops.chances;
}
