import { type CombatState, effective, maximum, slots, type Weapon, weapons } from "./combat.ts";
import {
  carryLimit,
  categories,
  type Grenade,
  grenades,
  levelLimit,
  prerequisite,
  reserveTrack,
  selfRevive,
  types,
  type Upgrade,
  upgrades,
} from "./equipment.ts";
import { type Difficulty, difficulties, type Run } from "./protocol.ts";
import type { Position } from "./world.ts";

export const economy = {
  start: 500,
  limit: 999_999_999,
  kill: { walker: 30, runner: 39, brute: 108, toxic: 60, boss: 600 },
  assistPercent: 30,
  minimumDamage: 10,
  waveBase: 200,
  waveBonus: 25,
  penaltyPercent: 20,
  respawn: { health: 0.75, armor: 0.3 },
  health: 3,
  armor: 4,
  station: { x: -1.05, z: 0, radius: 1.87 },
};

export function inShop(p: Position) {
  const { x, z, radius } = economy.station;
  return Math.hypot(p.x - x, p.z - z) <= radius;
}

export const roster = Object.keys(weapons) as Weapon[];
export type Item =
  | `reserve-${Weapon}`
  | `upgrade-${Upgrade}`
  | Grenade
  | "selfRevive"
  | Weapon
  | "health"
  | "armor"
  | `ammo-${Weapon}`;
export type Order =
  | { type: "buy"; item: Item; count?: number }
  | { type: "send"; recipient: string; amount: number };
export type Transaction = Order & { sessionId: string; round: number; seq: number };
export type Receipt = "bought" | "sent" | "unavailable" | "poor" | "invalid";

export const pricePercent = { easy: 85, normal: 100, hard: 125, nightmare: 150 };
export const unlocks = {
  pistol: [1, 1, 1, 1],
  smg: [2, 2, 2, 2],
  shotgun: [3, 3, 4, 4],
  ar: [4, 5, 6, 7],
  sniper: [5, 7, 8, 9],
  lmg: [7, 8, 9, 10],
} satisfies Record<Weapon, number[]>;
export function unlock(weapon: Weapon, difficulty: Difficulty) {
  return unlocks[weapon][difficulties.indexOf(difficulty)] ?? Infinity;
}
export function waveReward(wave: number) {
  return Math.round((economy.waveBase + wave * economy.waveBonus) * 0.75);
}
export const purchaseLimit = (categories.length + roster.length) * levelLimit;
export function purchases(state: CombatState) {
  return [...Object.values(state.levels), ...Object.values(state.reserveLevels ?? {})].reduce(
    (sum, n) => sum + n,
    0,
  );
}
export type Market = Pick<Run, "difficulty" | "phase" | "wave">;
export function price(base: number, market: Market, fixed = false) {
  return Math.round(
    (base *
      (fixed ? 100 : pricePercent[market.difficulty]) *
      (market.phase === "active" ? 125 : 100)) /
      10000,
  );
}
export const bulkLimit = 20;
export function quote(state: CombatState, item: Item, solo: boolean, market: Market, count = 1) {
  if (typeof item !== "string" || !Number.isSafeInteger(count) || count < 1 || count > bulkLimit)
    return;
  const cost = (base: number) => price(base, market);
  const grenade = types.find((type) => item === type);
  if (grenade) {
    const quantity = Math.min(carryLimit(state.levels) - state.grenades[grenade], count);
    return {
      kind: "grenade" as const,
      grenade,
      quantity,
      cost: cost(quantity * grenades[grenade].price),
    };
  }
  const weapon = roster.find(
    (id) => item === id || item === `ammo-${id}` || item === `reserve-${id}`,
  );
  if (weapon) {
    const slot = slots(state).find((s) => s.weapon === weapon);
    const level = state.reserveLevels?.[weapon] ?? 0;
    const w = effective(weapon, state.levels, level);
    if (item === weapon) {
      if (count !== 1 || weapon === "pistol" || state.weapon === weapon || state.switching) return;
      if (
        !slot &&
        market.wave + Number(market.phase === "intermission") < unlock(weapon, market.difficulty)
      )
        return;
      return {
        kind: "primary" as const,
        weapon,
        slot,
        quantity: 1,
        cost: slot ? 0 : cost(w.price),
      };
    }
    if (!slot) return;
    if (item === `reserve-${weapon}`) {
      if (count !== 1 || level >= levelLimit) return;
      return {
        kind: "reserve" as const,
        weapon,
        quantity: 1,
        cost: cost(reserveTrack.price * 1.5 ** level),
      };
    }
    const quantity = Math.max(0, Math.min(w.capacity * count, w.reserve - slot.reserve));
    return {
      kind: "ammo" as const,
      slot,
      quantity,
      cost: quantity
        ? Math.max(1, cost((quantity * w.magazinePrice) / weapons[weapon].capacity))
        : 0,
    };
  }
  if (count !== 1) return;
  const key = categories.find((k) => item === `upgrade-${k}`);
  if (key) {
    const level = state.levels[key] ?? 0,
      required = prerequisite(key);
    if (required && (market.phase !== "intermission" || state.levels[required] !== levelLimit))
      return;
    if (level < levelLimit)
      return {
        kind: "upgrade" as const,
        key,
        quantity: 1,
        cost: cost(upgrades[key].price * 1.5 ** level),
      };
  }
  if (item === "selfRevive" && solo && !state.selfRevive)
    return {
      kind: "selfRevive" as const,
      quantity: 1,
      cost: price(selfRevive.price[market.difficulty], market, true),
    };
  if (item === "health" || item === "armor") {
    const missing = maximum(state.levels)[item] - state[item];
    const quantity = item === "armor" ? Math.min(25, missing) : missing;
    return { kind: "vital" as const, item, quantity, cost: cost(quantity * economy[item]) };
  }
}
