import { type CombatState, effective, maximum, type Weapon, weapons } from "./combat.ts";
import {
  categories,
  type Grenade,
  grenades,
  levelLimit,
  nextPrice,
  selfRevive,
  throwing,
  types,
  type Upgrade,
} from "./equipment.ts";
import type { Position } from "./world.ts";

export const economy = {
  start: 500,
  limit: 999_999_999,
  kill: { walker: 50, runner: 65, brute: 180, toxic: 100, boss: 1000 },
  assistPercent: 30,
  minimumDamage: 10,
  waveBase: 200,
  waveBonus: 25,
  penaltyPercent: 20,
  respawn: { health: 0.75, armor: 0.3 },
  health: 3,
  armor: 4,
  station: { x: -2.3, z: 0, radius: 2.65 },
};

export function inShop(p: Position) {
  const { x, z, radius } = economy.station;
  return Math.hypot(p.x - x, p.z - z) <= radius;
}

export const roster = Object.keys(weapons) as Weapon[];
export type Item =
  | `upgrade-${Upgrade}`
  | Grenade
  | "selfRevive"
  | Weapon
  | "health"
  | "armor"
  | `ammo-${Weapon}`;
export type Order =
  | { type: "buy"; item: Item }
  | { type: "send"; recipient: string; amount: number };
export type Transaction = Order & { sessionId: string; round: number; seq: number };
export type Receipt = "bought" | "sent" | "unavailable" | "poor" | "invalid";

// The server recomputes every quote from live state. Clients use the same table for display.
export function quote(state: CombatState, item: Item, solo = false) {
  const key = categories.find((key) => item === `upgrade-${key}`);
  if (key) {
    const level = state.levels[key];
    if (level < levelLimit)
      return { kind: "upgrade" as const, key, quantity: 1, cost: nextPrice(key, level) };
    return;
  }
  const grenade = types.find((type) => type === item);
  if (grenade) {
    if (state.grenades[grenade] < throwing.carry)
      return { kind: "grenade" as const, grenade, quantity: 1, cost: grenades[grenade].price };
    return;
  }
  if (item === "selfRevive" && solo && !state.selfRevive)
    return { kind: "selfRevive" as const, quantity: 1, cost: selfRevive.price };
  if (item === "health" || item === "armor") {
    const quantity = maximum(state.levels)[item] - state[item];
    return { kind: "vital" as const, item, quantity, cost: quantity * economy[item] };
  }
  const weapon = roster.find((id) => item === id || item === `ammo-${id}`);
  if (!weapon) return;
  const slot =
    state.weapon === weapon ? state : state.stowed?.weapon === weapon ? state.stowed : undefined;
  const w = effective(weapon, state.levels);
  if (item === weapon) {
    if (slot || weapon === "pistol") return;
    return { kind: "primary" as const, weapon, quantity: 1, cost: w.price };
  }
  if (!slot) return;
  const quantity = Math.max(0, Math.min(w.capacity, w.reserve - slot.reserve));
  return { kind: "ammo" as const, slot, quantity, cost: quantity * w.ammoPrice };
}
