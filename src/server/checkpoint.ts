import {
  type CombatState,
  effective,
  maximum,
  openingReserve,
  type Slot,
  slots,
  switchTicks,
  weapons,
} from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import { economy } from "../shared/economy.ts";
import {
  carryLimit,
  categories,
  durations,
  legacyCategories,
  levelLimit,
  type Power,
  prerequisite,
  throwing,
  types,
} from "../shared/equipment.ts";
import { movement, type PlayerState, staminaLimit } from "../shared/movement.ts";
import { difficulties, type SavedGame, type Score } from "../shared/protocol.ts";
import { arena } from "../shared/world.ts";

export interface Boundary {
  remaining?: number;
  ticks: number;
  completed: number;
  position: Pick<PlayerState, "x" | "z" | "yaw" | "stamina" | "regenDelay" | "exhausted">;
  combat: CombatState;
  balance: number;
  score: Score;
}
export interface Checkpoint extends Boundary, SavedGame {
  version: 1 | 2 | 3;
  profileId: string;
  runId: string;
}

export function exact(value: unknown, keys: string[]) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  );
}
export function integer(n: number, max = Number.MAX_SAFE_INTEGER, min = 0) {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}
export function timestamp(n: number) {
  return integer(n, 8640000000000000, 1);
}
export const scoreKeys = [
  "shots",
  "hits",
  "headshots",
  "kills",
  "damage",
  "deaths",
  "selfRevives",
  "assists",
  "earnings",
  "revives",
] as const;
export function validScore(s: Score, aggregate = false) {
  return (
    exact(s, [...scoreKeys]) &&
    scoreKeys.every((k) =>
      k === "damage"
        ? integer(Math.round(s.damage * 100)) && Math.round(s.damage * 100) / 100 === s.damage
        : integer(s[k]),
    ) &&
    s.headshots <= s.kills &&
    s.hits <= s.shots &&
    (aggregate || s.earnings <= economy.limit)
  );
}
function validInventory(c: CombatState, version: 1 | 2 | 3, difficulty: SavedGame["difficulty"]) {
  const legacy = version === 1;
  const slot = ["weapon", "magazine", "reserve"];
  if (
    !exact(c, [
      ...slot,
      "levels",
      "grenades",
      "selected",
      "throwCooldown",
      "selfRevive",
      "healingCredit",
      "health",
      "armor",
      "cooldown",
      "credit",
      "reload",
      ...(legacy ? [] : ["switching"]),
      ...(c?.stowed ? ["stowed"] : []),
      ...(version === 3 && c?.effects ? ["effects"] : []),
      ...(version === 3 && c?.locker ? ["locker"] : []),
      ...(version === 3 && c?.reserveLevels ? ["reserveLevels"] : []),
    ]) ||
    (c.effects &&
      (typeof c.effects !== "object" ||
        Array.isArray(c.effects) ||
        !Object.entries(c.effects).every(
          ([key, ticks]) =>
            Object.hasOwn(durations, key) && integer(ticks, durations[key as Power], 1),
        ))) ||
    !c.levels ||
    typeof c.levels !== "object" ||
    Array.isArray(c.levels) ||
    !legacyCategories.every((k) => integer(c.levels[k], levelLimit)) ||
    (version < 3 && !exact(c.levels, legacyCategories)) ||
    !Object.keys(c.levels).every((k) =>
      categories.some((key) => {
        if (k !== key) return false;
        const required = prerequisite(key);
        return (
          integer(c.levels[key] ?? -1, levelLimit) &&
          (!c.levels[key] || !required || c.levels[required] === levelLimit)
        );
      }),
    ) ||
    !exact(c.grenades, types) ||
    !types.every((k) => integer(c.grenades[k], carryLimit(c.levels)))
  )
    return false;
  if (
    c.locker &&
    (!c.stowed ||
      !Array.isArray(c.locker) ||
      c.locker.length > 4 ||
      !c.locker.every((s) => exact(s, slot)))
  )
    return false;
  if (c.stowed && !exact(c.stowed, slot)) return false;
  const inventory = slots(c);
  if (new Set(inventory.map((s) => s.weapon)).size !== inventory.length) return false;
  if (
    c.reserveLevels &&
    (typeof c.reserveLevels !== "object" ||
      Array.isArray(c.reserveLevels) ||
      !Object.entries(c.reserveLevels).every(
        ([key, n]) => inventory.some((s) => s.weapon === key) && integer(n, levelLimit, 1),
      ))
  )
    return false;
  const validSlot = (s: Slot) =>
    typeof s.weapon === "string" &&
    Object.hasOwn(weapons, s.weapon) &&
    integer(s.magazine, effective(s.weapon, c.levels).capacity) &&
    integer(
      s.reserve,
      legacy && s.weapon === "sniper"
        ? 25
        : Math.max(
            !legacy && s.weapon === "pistol" ? openingReserve[difficulty] : 0,
            effective(s.weapon, c.levels, c.reserveLevels?.[s.weapon]).reserve,
          ),
    );
  if (!inventory.every(validSlot)) return false;
  const caps = maximum(c.levels);
  const oldSeconds = { pistol: 1.5, smg: 1.8, shotgun: 2.6, ar: 2.1, lmg: 3.8, sniper: 2.9 };
  // Upgrades can be bought while reloading. The remaining work can
  // still be the full pre-upgrade, pre-0.9.2 pistol duration.
  const seconds =
    legacy || c.weapon === "pistol" ? oldSeconds[c.weapon] : weapons[c.weapon].reloadSeconds;
  const maxReload = Math.ceil(seconds * config.targetHz);
  const rpm =
    legacy && (c.weapon === "pistol" || c.weapon === "sniper")
      ? (c.weapon === "pistol" ? 300 : 60) * (1 + 0.05 * c.levels.fireRate)
      : effective(c.weapon, c.levels).rpm;
  return (
    (c.stowed
      ? exact(c.stowed, slot) &&
        validSlot(c.stowed) &&
        (c.weapon === "pistol") !== (c.stowed.weapon === "pistol")
      : c.weapon === "pistol") &&
    integer(c.health, caps.health, 1) &&
    integer(c.armor, caps.armor) &&
    types.includes(c.selected) &&
    typeof c.selfRevive === "boolean" &&
    integer(c.throwCooldown, throwing.cooldown) &&
    integer(c.healingCredit, 9999) &&
    (!c.healingCredit || (c.levels.steal > 0 && c.health < caps.health)) &&
    integer(c.cooldown, legacy ? config.targetHz : 45) &&
    (legacy || integer(c.switching, switchTicks(c.weapon))) &&
    integer(c.credit, Math.round(rpm * 100 * (c.effects?.rapidFire ? 135 : 1)) - 1) &&
    (legacy
      ? integer(c.reload, maxReload)
      : Number.isFinite(c.reload) && c.reload >= 0 && c.reload <= maxReload) &&
    (!c.reload || (c.reserve > 0 && c.magazine < effective(c.weapon, c.levels).capacity))
  );
}
export function validCheckpoint(
  c: Checkpoint,
  owner: string,
  active?: string,
  cooperative = false,
) {
  if (
    !exact(c, [
      "version",
      ...(c?.version === 3 && !cooperative ? ["remaining"] : []),
      "profileId",
      "runId",
      "difficulty",
      "savedAt",
      "ticks",
      "completed",
      "next",
      "position",
      "combat",
      "balance",
      "score",
    ]) ||
    (c.version !== 1 && c.version !== 2 && c.version !== 3) ||
    (c.version === 3 && !cooperative && !integer(c.remaining ?? 0, config.breakTicks, 1)) ||
    c.profileId !== owner ||
    c.runId !== active ||
    !timestamp(c.savedAt) ||
    !difficulties.includes(c.difficulty) ||
    !integer(c.completed, Number.MAX_SAFE_INTEGER - 1, 1) ||
    c.next !== c.completed + 1 ||
    !integer(c.ticks, Number.MAX_SAFE_INTEGER, 1) ||
    !integer(c.balance, economy.limit) ||
    !validScore(c.score) ||
    !validInventory(c.combat, c.version, c.difficulty) ||
    (cooperative
      ? c.combat.selfRevive || c.score.selfRevives
      : c.score.deaths || c.score.revives || c.score.assists)
  )
    return false;
  const p = c.position;
  const radius = movement.radius;
  return (
    exact(p, ["x", "z", "yaw", "stamina", "regenDelay", "exhausted"]) &&
    [p.x, p.z, p.yaw, p.stamina].every(Number.isFinite) &&
    Math.abs(p.yaw) <= Math.PI &&
    Math.max(Math.abs(p.x), Math.abs(p.z)) <= arena.halfSize - radius &&
    // Interior geometry can change across releases. Simulation checks placement on import.
    p.stamina >= 0 &&
    p.stamina <= staminaLimit(c.combat.levels) &&
    integer(p.regenDelay, c.version === 1 ? 24 : movement.regenDelayTicks) &&
    typeof p.exhausted === "boolean"
  );
}
