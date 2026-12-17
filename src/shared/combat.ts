import { config } from "./config.ts";
import {
  bonus,
  type Effects,
  type Grenade,
  initialLevels,
  type Levels,
  powers,
  reserveTrack,
  tuning,
} from "./equipment.ts";
import type { PlayerState } from "./movement.ts";
import type { Difficulty } from "./protocol.ts";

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
  magazinePrice: number;
  pellets: number;
  spread: { hip: number; aim: number; sprint: number };
  recoil: number;
  switchSeconds: number;
  retention: readonly [number, number, number, number, number, number];
}

export const weapons = {
  pistol: {
    price: 0,
    magazinePrice: 6,
    pellets: 1,
    damage: 14,
    headMultiplier: 1.75,
    capacity: 12,
    reserve: 96,
    rpm: 275,
    reloadSeconds: 1,
    range: 65,
    trigger: "semi",
    spread: { hip: 0.008, aim: 0.0015, sprint: 0.045 },
    recoil: 0.16,
    switchSeconds: 0.2,
    retention: [100, 100, 90, 65, 40, 25],
  },
  smg: {
    damage: 13,
    capacity: 35,
    rpm: 900,
    price: 1000,
    reserve: 175,
    magazinePrice: 21,
    pellets: 1,
    trigger: "auto",
    reloadSeconds: 2.1,
    range: 48,
    spread: { hip: 0.019, aim: 0.006, sprint: 0.066 },
    recoil: 0.09,
    headMultiplier: 1.5,
    switchSeconds: 0.3,
    retention: [100, 100, 85, 50, 30, 20],
  },
  shotgun: {
    damage: 16,
    capacity: 8,
    rpm: 90,
    price: 2000,
    reserve: 40,
    magazinePrice: 56,
    pellets: 8,
    trigger: "semi",
    reloadSeconds: 3,
    range: 30,
    spread: { hip: 0.071, aim: 0.052, sprint: 0.105 },
    recoil: 0.29,
    headMultiplier: 2,
    switchSeconds: 0.45,
    retention: [100, 100, 75, 35, 15, 5],
  },
  ar: {
    damage: 34,
    capacity: 30,
    rpm: 600,
    price: 3500,
    reserve: 150,
    magazinePrice: 90,
    pellets: 1,
    trigger: "auto",
    reloadSeconds: 2.4,
    range: 76,
    spread: { hip: 0.012, aim: 0.003, sprint: 0.055 },
    recoil: 0.13,
    headMultiplier: 2,
    switchSeconds: 0.35,
    retention: [100, 100, 100, 95, 85, 75],
  },
  lmg: {
    damage: 24,
    capacity: 100,
    rpm: 700,
    price: 6500,
    reserve: 300,
    magazinePrice: 200,
    pellets: 1,
    trigger: "auto",
    reloadSeconds: 4.75,
    range: 70,
    spread: { hip: 0.024, aim: 0.008, sprint: 0.08 },
    recoil: 0.18,
    headMultiplier: 1.5,
    switchSeconds: 0.65,
    retention: [100, 100, 100, 90, 80, 65],
  },
  sniper: {
    damage: 150,
    capacity: 5,
    rpm: 40,
    price: 5000,
    reserve: 40,
    magazinePrice: 60,
    pellets: 1,
    trigger: "semi",
    reloadSeconds: 3.3,
    range: 90,
    spread: { hip: 0.033, aim: 0.0005, sprint: 0.09 },
    recoil: 0.34,
    headMultiplier: 3,
    switchSeconds: 0.5,
    retention: [100, 100, 100, 100, 100, 100],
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
  effects?: Effects;
  grenades: Record<Grenade, number>;
  selected: Grenade;
  throwCooldown: number;
  selfRevive: boolean;
  healingCredit: number;
  health: number;
  armor: number;
  stowed?: Slot;
  locker?: Slot[];
  reserveLevels?: Partial<Record<Weapon, number>>;
  cooldown: number;
  credit: number;
  reload: number;
  switching: number;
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
export function slots(state: CombatState): Slot[] {
  return [state, ...(state.stowed ? [state.stowed] : []), ...(state.locker ?? [])];
}
export function effective(weapon: Weapon, levels?: Levels, reserveLevel = 0) {
  const base = weapons[weapon];
  return {
    ...base,
    capacity: Math.round(
      (base.capacity * (100 + bonus(levels, "capacity") + bonus(levels, "extended"))) / 100,
    ),
    reserve: Math.round((base.reserve * (100 + reserveTrack.step * reserveLevel)) / 100),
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
    switching: 0,
  };
}

export function select(state: CombatState, next: Slot) {
  const { weapon, magazine, reserve } = state;
  // A shop selection parks the displaced primary. Hotkeys only swap the two active slots.
  if (next.weapon !== "pistol" && next !== state.stowed) {
    const displaced = weapon === "pistol" ? state.stowed : { weapon, magazine, reserve };
    const locker = (state.locker ?? []).filter((s) => s.weapon !== next.weapon);
    if (displaced) locker.push(displaced);
    if (locker.length) state.locker = locker;
    else delete state.locker;
  }
  if (next.weapon === "pistol" || weapon === "pistol") state.stowed = { weapon, magazine, reserve };
  Object.assign(state, next);
  state.credit = state.reload = 0;
  state.switching = switchTicks(next.weapon, bonus(state.levels, "quickDraw"));
  if (!state.magazine) reload(state);
}

// Round damage to whole points, then round the absorbed portion down.
export function resolveDamage(state: typeof vitals & { levels?: Levels }, incoming: number) {
  const limits = maximum(state.levels);
  const low = state.health <= limits.health * tuning.criticalHealth;
  const damage = Math.max(
    incoming > 0 ? 1 : 0,
    Math.round(
      (incoming *
        (100 + bonus(state.levels, "resistance")) *
        (100 + (low ? bonus(state.levels, "secondWind") : 0))) /
        10000,
    ),
  );
  const armor = Math.max(0, Math.min(limits.armor, state.armor));
  const absorbed = Math.min(
    armor,
    Math.floor((damage * (60 + bonus(state.levels, "reinforced"))) / 100),
  );
  return {
    armor: armor - absorbed,
    health: Math.max(0, Math.min(limits.health, state.health) - (damage - absorbed)),
  };
}

export const openingReserve = { easy: 96, normal: 96, hard: 132, nightmare: 216 };
export const reloadPenalty = {
  easy: { walk: 1.2, sprint: 1.6 },
  normal: { walk: 1.3, sprint: 1.9 },
  hard: { walk: 1.4, sprint: 2.2 },
  nightmare: { walk: 1.5, sprint: 2.5 },
};
export function switchTicks(weapon: Weapon, speedPercent = 0) {
  return Math.ceil((weapons[weapon].switchSeconds * config.targetHz) / (1 + speedPercent / 100));
}
export function advanceWeapon(
  state: CombatState,
  mode: PlayerState["mode"] = "idle",
  difficulty: Difficulty = "normal",
) {
  if (state.switching) state.switching--;
  if (state.cooldown) state.cooldown--;
  else state.credit = 0;
  if (!state.reload || state.switching) return;
  const penalty = reloadPenalty[difficulty];
  const duration = mode === "idle" ? 1 : mode === "walk" ? penalty.walk : penalty.sprint;
  const work = mode === "idle" ? 1 + bonus(state.levels, "tactical") / 100 : 1 / duration;
  if (state.reload - work < 1e-8 || state.effects?.instantReload) finishReload(state);
  else state.reload -= work;
}
export function finishReload(state: CombatState) {
  if (state.reload && !state.switching) {
    state.reload = 0;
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
  if (state.effects?.instantReload) finishReload(state);
}

export function fire(state: CombatState) {
  const unlimited = state.effects?.unlimitedAmmo;
  if (state.switching || state.cooldown || state.reload || (!state.magazine && !unlimited))
    return false;
  // Carry only the rounding excess into the very next eligible tick.
  // Use extra precision for fractional boosted pistol RPM. Rate changes
  // discard rounding credit only, never the outstanding shot cooldown.
  const scale = state.effects?.rapidFire ? 100 : 1;
  const rpm =
    weapons[state.weapon].rpm * (100 + bonus(state.levels, "fireRate")) * (scale === 100 ? 135 : 1);
  const interval = 6000 * config.targetHz * scale - state.credit;
  state.cooldown = Math.ceil(interval / rpm);
  state.credit = state.cooldown * rpm - interval;
  if (unlimited) return true;
  state.magazine--;
  if (!state.magazine) reload(state);
  return true;
}

export function tickEffects(state: CombatState) {
  const effects = state.effects;
  if (!effects) return;
  let active = false;
  for (const power of powers) {
    const ticks = effects[power];
    if (!ticks) continue;
    if (ticks > 1) {
      effects[power] = ticks - 1;
      active = true;
    } else {
      delete effects[power];
      if (power === "rapidFire") state.credit = 0;
    }
  }
  if (!active) delete state.effects;
}
