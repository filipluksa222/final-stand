import { config } from "./config.ts";
import type { Position } from "./world.ts";

// Percent bonuses are integer percentage points, all other increments are flat.
const original = {
  damage: { step: 10, price: 750, percent: true },
  fireRate: { step: 5, price: 600, percent: true },
  reloadSpeed: { step: 10, price: 500, percent: true },
  maxHealth: { step: 20, price: 600, percent: false },
  maxArmor: { step: 15, price: 500, percent: false },
  moveSpeed: { step: 5, price: 750, percent: true },
  maxStamina: { step: 20, price: 400, percent: false },
  recovery: { step: 15, price: 400, percent: true },
  capacity: { step: 10, price: 600, percent: true },
  steal: { step: 1, price: 1000, percent: true },
};
export const legacyCategories = Object.keys(original) as (keyof typeof original)[];
export const tierOne = {
  ...original,
  recoilControl: { step: -8, price: 650, percent: true },
  precision: { step: -6, price: 650, percent: true },
  resistance: { step: -4, price: 850, percent: true },
  grenadeCapacity: { step: 1, price: 500, percent: false },
  quickDraw: { step: 10, price: 450, percent: true },
  critical: { step: 5, price: 800, percent: true },
};
export const reserveTrack = { step: 30, price: 400 };
export const tierTwo = {
  overkill: { step: 4, price: 4500, percent: true, requires: "damage" },
  tactical: { step: 8, price: 2625, percent: true, requires: "reloadSpeed" },
  secondWind: { step: -5, price: 3750, percent: true, requires: "maxHealth" },
  reinforced: { step: 4, price: 3375, percent: true, requires: "maxArmor" },
  endurance: { step: -5, price: 2625, percent: true, requires: "maxStamina" },
  extended: { step: 10, price: 3000, percent: true, requires: "capacity" },
  stabilizer: { step: -5, price: 3375, percent: true, requires: "recoilControl" },
  bloodlust: { step: 2, price: 5625, percent: false, requires: "steal" },
  deadeye: { step: 3, price: 6000, percent: true, requires: "critical" },
} as const;
export const upgrades = { ...tierOne, ...tierTwo };
export type Upgrade = keyof typeof upgrades;
export type Levels = Record<keyof typeof original, number> & Partial<Record<Upgrade, number>>;
export const categories = Object.keys(upgrades) as Upgrade[];
export const levelLimit = 5;
export function initialLevels(): Levels {
  return Object.fromEntries(legacyCategories.map((key) => [key, 0])) as Levels;
}
export function bonus(levels: Levels | undefined, key: Upgrade) {
  return (levels?.[key] ?? 0) * upgrades[key].step;
}
export function prerequisite(key: Upgrade) {
  const def = upgrades[key];
  return "requires" in def ? def.requires : undefined;
}
export function carryLimit(levels: Levels) {
  return throwing.carry + bonus(levels, "grenadeCapacity");
}
export const tuning = { criticalHealth: 0.25, bodyCrit: 1.5, bossHeadBonus: 0.5 };

const hz = config.targetHz;
export const grenades = {
  frag: { price: 150, radius: 6, damage: 332.5 },
  incendiary: { price: 200, radius: 3.5, damage: 40, duration: 6 * hz },
  shock: { price: 250, radius: 5, damage: 60, stun: 3 * hz, immunity: 2 * hz },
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
export const selfRevive = {
  price: { easy: 1500, normal: 2500, hard: 7500, nightmare: 20000 },
  delay: 3 * hz,
  protection: 3 * hz,
  health: 0.5,
};
export const durations = {
  adrenaline: 10 * hz,
  doubleCash: 15 * hz,
  rapidFire: 15 * hz,
  unlimitedAmmo: 10 * hz,
  instantReload: 15 * hz,
  damageBoost: 15 * hz,
  instantKill: 8 * hz,
};
export type Power = keyof typeof durations;
export type Effects = Partial<Record<Power, number>>;
export const powers = Object.keys(durations) as Power[];
export function isPower(type: Loot["type"]): type is Power {
  return Object.hasOwn(durations, type);
}
export const drops = {
  // One mutually exclusive roll in thousandths.
  chances: {
    ammo: 48,
    health: 30,
    money: 30,
    armor: 10,
    grenade: 15,
    largeAmmo: 2,
    medical: 2,
    adrenaline: 7,
    doubleCash: 1,
    rapidFire: 2,
    unlimitedAmmo: 4,
    instantReload: 2,
    damageBoost: 5,
    instantKill: 1,
  },
  health: 25,
  medical: 50,
  armor: 25,
  largeAmmo: 3,
  money: 75,
  maxMoney: 90,
  bossMoney: 250,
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
  boss?: boolean;
  units?: number;
}
