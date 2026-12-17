import { heal, loaded, maximum, reload, select } from "../shared/combat.ts";
import {
  economy,
  inShop,
  quote,
  type Receipt,
  type Transaction,
  waveReward,
} from "../shared/economy.ts";
import type { Difficulty, Run, Score } from "../shared/protocol.ts";
import type { Position } from "../shared/world.ts";
import type { Combat } from "./combat.ts";
import type { Walker } from "./walkers.ts";

export class Wallet {
  balance = economy.start;
  score: Score = {
    shots: 0,
    hits: 0,
    deaths: 0,
    selfRevives: 0,
    earnings: 0,
    assists: 0,
    revives: 0,
    kills: 0,
    headshots: 0,
    damage: 0,
  };
  private sequence = 0;
  resetRound() {
    this.sequence = 0;
  }
  accept(seq: number) {
    if (!Number.isSafeInteger(seq) || seq <= this.sequence || seq > 0x7fffffff) return false;
    this.sequence = seq;
    return true;
  }
  earn(amount: number) {
    const credit = Math.min(amount, economy.limit - this.balance);
    this.balance += credit;
    this.score.earnings = Math.min(economy.limit, this.score.earnings + credit);
    return credit;
  }
  complete(wave: number, respawn: boolean) {
    this.earn(waveReward(wave));
    if (respawn) this.balance -= Math.floor((this.balance * economy.penaltyPercent) / 100);
  }
}

export function reward(
  target: Walker,
  killer: string,
  players: ReadonlyMap<string, { combat: Combat }>,
) {
  const base = economy.kill[target.type];
  for (const [id, { combat }] of players) {
    if (id === killer) {
      const double =
        target.type !== "boss" && combat.state.health && combat.state.effects?.doubleCash;
      combat.wallet.earn(double ? base * 2 : base);
    } else if ((target.contributions.get(id) ?? 0) >= economy.minimumDamage) {
      combat.score.assists++;
      combat.wallet.earn(Math.floor((base * economy.assistPercent) / 100));
    }
  }
}

export function transact(
  sender: Combat,
  position: Position,
  value: unknown,
  sessionId: string,
  round: number,
  recipient: (id: string) => Combat | undefined,
  solo = false,
  difficulty: Difficulty = "normal",
  wave = 1,
  phase: Run["phase"] = "active",
): Receipt {
  if (!value || typeof value !== "object") return "invalid";
  const request = value as Transaction;
  const wallet = sender.wallet;
  if (request.sessionId !== sessionId || request.round !== round || !wallet.accept(request.seq))
    return "invalid";
  const fields = Object.keys(request).length;
  if (request.type === "send") {
    const { amount, recipient: id } = request;
    if (fields !== 6 || typeof id !== "string" || !Number.isSafeInteger(amount) || amount <= 0)
      return "invalid";
    const other = recipient(id);
    if (!other || other === sender || amount > economy.limit - other.wallet.balance)
      return "invalid";
    if (wallet.balance < amount) return "poor";
    wallet.balance -= amount;
    other.wallet.balance += amount;
    return "sent";
  }
  if (request.type !== "buy" || fields !== (Object.hasOwn(request, "count") ? 6 : 5))
    return "invalid";
  if (!sender.state.health || !inShop(position)) return "unavailable";
  const state = sender.state;
  const offer = quote(state, request.item, solo, { wave, phase, difficulty }, request.count);
  if (!offer || offer.quantity <= 0) return "invalid";
  if (wallet.balance < offer.cost) return "poor";
  if (offer.kind === "primary") {
    sender.stop();
    select(state, offer.slot ?? loaded(offer.weapon, state.levels));
  } else if (offer.kind === "reserve") {
    state.reserveLevels ??= {};
    const tracks = state.reserveLevels;
    tracks[offer.weapon] = (tracks[offer.weapon] ?? 0) + 1;
  } else if (offer.kind === "upgrade") {
    const before = maximum(state.levels);
    state.levels[offer.key] = (state.levels[offer.key] ?? 0) + 1;
    if (state.health && (difficulty === "easy" || difficulty === "normal")) {
      const after = maximum(state.levels);
      if (offer.key === "maxHealth") heal(state, after.health - before.health);
      if (offer.key === "maxArmor")
        state.armor = Math.min(after.armor, state.armor + after.armor - before.armor);
    }
  } else if (offer.kind === "grenade") state.grenades[offer.grenade] += offer.quantity;
  else if (offer.kind === "selfRevive") state.selfRevive = true;
  else if (offer.kind === "vital") {
    if (offer.item === "health") heal(state, offer.quantity);
    else state.armor += offer.quantity;
  } else {
    offer.slot.reserve += offer.quantity;
    if (offer.slot === state && !state.magazine) reload(state);
  }
  wallet.balance -= offer.cost;
  return "bought";
}
