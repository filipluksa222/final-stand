import { config } from "./config.ts";

export interface WeaponDefinition {
  damage: number;
  headMultiplier: number;
  capacity: number;
  reserve: number;
  rpm: number;
  reloadSeconds: number;
  range: number;
  trigger: "semi";
  spread: { hip: number; aim: number; sprint: number };
  recoil: number;
}

export const weapons = {
  pistol: {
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
} satisfies Record<string, WeaponDefinition>;

export const vitals = { health: 100, armor: 50 };
export interface CombatState {
  weapon: keyof typeof weapons;
  health: number;
  armor: number;
  magazine: number;
  reserve: number;
  cooldown: number;
  reload: number;
}

export function equip(): CombatState {
  const { capacity, reserve } = weapons.pistol;
  return { ...vitals, weapon: "pistol", magazine: capacity, reserve, cooldown: 0, reload: 0 };
}

// Round damage to whole points, then round the absorbed portion down.
export function resolveDamage(state: typeof vitals, incoming: number) {
  const damage = Math.max(0, Math.round(incoming));
  const armor = Math.max(0, Math.min(vitals.armor, state.armor));
  const absorbed = Math.min(armor, Math.floor(damage * 0.6));
  return {
    armor: armor - absorbed,
    health: Math.max(0, Math.min(vitals.health, state.health) - (damage - absorbed)),
  };
}

export function advanceWeapon(state: CombatState) {
  if (state.cooldown) state.cooldown--;
  if (!state.reload) return;
  state.reload--;
  if (state.reload === 0) {
    const transfer = Math.min(weapons[state.weapon].capacity - state.magazine, state.reserve);
    state.magazine += transfer;
    state.reserve -= transfer;
  }
}

export function reload(state: CombatState) {
  const weapon = weapons[state.weapon];
  if (!state.reload && state.reserve && state.magazine < weapon.capacity)
    state.reload = Math.ceil(weapon.reloadSeconds * config.targetHz);
}

export function fire(state: CombatState) {
  if (state.cooldown || state.reload || !state.magazine) return false;
  state.cooldown = Math.ceil((60 * config.targetHz) / weapons[state.weapon].rpm);
  state.magazine--;
  if (!state.magazine) reload(state);
  return true;
}
