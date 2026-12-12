import { config } from "./config.ts";
import { bonus, type Grenade, initialLevels, type Levels } from "./equipment.ts";

export interface WeaponDefinition {
  damage: number;
  headMultiplier: number;
  capacity: number;
  reserve: number;
  rpm: number;
  reloadSeconds: number;
  range: number;
  trigger: "semi" | "auto";
  price: number;
  ammoPrice: number;
  pellets: number;
  spread: { hip: number; aim: number; sprint: number };
  recoil: number;
}

export const weapons = {
  pistol: {
    price: 0,
    ammoPrice: 1,
    pellets: 1,
    damage: 20,
    headMultiplier: 3,
    capacity: 12,
    reserve: 96,
    rpm: 300,
    reloadSeconds: 1.5,
    range: 65,
    trigger: "semi",
    spread: { hip: 0.008, aim: 0.0015, sprint: 0.045 },
    recoil: 0.16,
  },
  smg: {
    damage: 14,
    capacity: 35,
    rpm: 900,
    price: 750,
    reserve: 175,
    ammoPrice: 2,
    pellets: 1,
    trigger: "auto",
    reloadSeconds: 1.8,
    range: 48,
    spread: { hip: 0.019, aim: 0.006, sprint: 0.066 },
    recoil: 0.09,
    headMultiplier: 3,
  },
  shotgun: {
    damage: 12,
    capacity: 8,
    rpm: 90,
    price: 1200,
    reserve: 40,
    ammoPrice: 7,
    pellets: 8,
    trigger: "semi",
    reloadSeconds: 2.6,
    range: 30,
    spread: { hip: 0.071, aim: 0.052, sprint: 0.105 },
    recoil: 0.29,
    headMultiplier: 3,
  },
  ar: {
    damage: 30,
    capacity: 30,
    rpm: 600,
    price: 1500,
    reserve: 150,
    ammoPrice: 3,
    pellets: 1,
    trigger: "auto",
    reloadSeconds: 2.1,
    range: 76,
    spread: { hip: 0.012, aim: 0.003, sprint: 0.055 },
    recoil: 0.13,
    headMultiplier: 3,
  },
  lmg: {
    damage: 24,
    capacity: 100,
    rpm: 700,
    price: 2800,
    reserve: 300,
    ammoPrice: 2,
    pellets: 1,
    trigger: "auto",
    reloadSeconds: 3.8,
    range: 70,
    spread: { hip: 0.024, aim: 0.008, sprint: 0.08 },
    recoil: 0.18,
    headMultiplier: 3,
  },
  sniper: {
    damage: 110,
    capacity: 5,
    rpm: 60,
    price: 3500,
    reserve: 25,
    ammoPrice: 12,
    pellets: 1,
    trigger: "semi",
    reloadSeconds: 2.9,
    range: 90,
    spread: { hip: 0.033, aim: 0.0005, sprint: 0.09 },
    recoil: 0.34,
    headMultiplier: 3,
  },
} satisfies Record<string, WeaponDefinition>;

export const vitals = { health: 100, armor: 50 };
export const melee = {
  damage: 35,
  reach: 1.5,
  cooldown: Math.ceil(0.8 * config.targetHz),
  minCos: 0.5,
};
export type Weapon = keyof typeof weapons;
export interface Slot {
  weapon: Weapon;
  magazine: number;
  reserve: number;
}
export interface CombatState extends Slot {
  levels: Levels;
  grenades: Record<Grenade, number>;
  selected: Grenade;
  throwCooldown: number;
  selfRevive: boolean;
  healingCredit: number;
  health: number;
  armor: number;
  stowed?: Slot;
  cooldown: number;
  credit: number;
  reload: number;
}

export function maximum(levels?: Levels) {
  return {
    health: vitals.health + bonus(levels, "maxHealth"),
    armor: vitals.armor + bonus(levels, "maxArmor"),
  };
}
export function heal(state: CombatState, amount: number) {
  const limit = maximum(state.levels).health;
  const grant = Math.min(limit - state.health, amount);
  state.health += grant;
  if (state.health === limit) state.healingCredit = 0;
  return grant;
}
export function effective(weapon: Weapon, levels?: Levels) {
  const base = weapons[weapon];
  return {
    ...base,
    capacity: Math.round((base.capacity * (100 + bonus(levels, "capacity"))) / 100),
    damage: (base.damage * (100 + bonus(levels, "damage"))) / 100,
    rpm: (base.rpm * (100 + bonus(levels, "fireRate"))) / 100,
    reloadSeconds: (base.reloadSeconds * 100) / (100 + bonus(levels, "reloadSpeed")),
  };
}
export function loaded(weapon: Weapon, levels?: Levels): Slot {
  const { capacity, reserve } = effective(weapon, levels);
  return { weapon, magazine: capacity, reserve };
}
export function equip(): CombatState {
  return {
    levels: initialLevels(),
    grenades: { frag: 0, incendiary: 0, shock: 0 },
    selected: "frag",
    throwCooldown: 0,
    selfRevive: false,
    healingCredit: 0,
    ...vitals,
    ...loaded("pistol"),
    cooldown: 0,
    credit: 0,
    reload: 0,
  };
}

export function select(state: CombatState, next: Slot) {
  const { weapon, magazine, reserve } = state;
  // Replacing an equipped primary keeps the stowed pistol.
  if (next.weapon === "pistol" || weapon === "pistol") state.stowed = { weapon, magazine, reserve };
  Object.assign(state, next);
  state.credit = state.reload = 0;
  if (!state.magazine) reload(state);
}

// Round damage to whole points, then round the absorbed portion down.
export function resolveDamage(state: typeof vitals & { levels?: Levels }, incoming: number) {
  const limits = maximum(state.levels);
  const damage = Math.max(0, Math.round(incoming));
  const armor = Math.max(0, Math.min(limits.armor, state.armor));
  const absorbed = Math.min(armor, Math.floor(damage * 0.6));
  return {
    armor: armor - absorbed,
    health: Math.max(0, Math.min(limits.health, state.health) - (damage - absorbed)),
  };
}

export function advanceWeapon(state: CombatState) {
  if (state.cooldown) state.cooldown--;
  else state.credit = 0;
  if (!state.reload) return;
  state.reload--;
  if (state.reload === 0) {
    const transfer = Math.min(
      effective(state.weapon, state.levels).capacity - state.magazine,
      state.reserve,
    );
    state.magazine += transfer;
    state.reserve -= transfer;
  }
}

export function reload(state: CombatState) {
  const weapon = effective(state.weapon, state.levels);
  if (!state.reload && state.reserve && state.magazine < weapon.capacity)
    state.reload = Math.ceil(weapon.reloadSeconds * config.targetHz - 1e-9);
}

export function fire(state: CombatState) {
  if (state.cooldown || state.reload || !state.magazine) return false;
  // Carry only the rounding excess into the very next eligible tick.
  // Hundredths of RPM keep the credit exact even with fractional rates.
  const rpm = weapons[state.weapon].rpm * (100 + bonus(state.levels, "fireRate"));
  const interval = 6000 * config.targetHz - state.credit;
  state.cooldown = Math.ceil(interval / rpm);
  state.credit = state.cooldown * rpm - interval;
  state.magazine--;
  if (!state.magazine) reload(state);
  return true;
}
