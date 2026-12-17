// Companion to opening-probe. Conditional budgets, not a survival simulation.
import { Combat, variation } from "../src/server/combat.ts";
import { transact } from "../src/server/economy.ts";
import { rollDrop } from "../src/server/field.ts";
import { gameplayRandom, KillChain } from "../src/server/simulation.ts";
import { count, scheduled } from "../src/server/waves.ts";
import {
  effective,
  heal,
  maximum,
  openingReserve,
  resolveDamage,
  weapons,
} from "../src/shared/combat.ts";
import {
  economy,
  type Item,
  type Market,
  price,
  purchases,
  quote,
  waveReward,
} from "../src/shared/economy.ts";
import { enemies, enemyHealth, scaling } from "../src/shared/enemies.ts";
import { bonus, drops, durations, isPower, type Power, tuning } from "../src/shared/equipment.ts";
import { retention } from "../src/shared/handling.ts";
import { type Difficulty, difficulties } from "../src/shared/protocol.ts";

const pistolOnly = process.argv.includes("--pistol");
const plans = {
  damage: ["upgrade-damage", "upgrade-critical", "upgrade-overkill", "upgrade-reloadSpeed"],
  defense: [
    "upgrade-resistance",
    "upgrade-maxHealth",
    "upgrade-maxArmor",
    "upgrade-damage",
    "upgrade-secondWind",
  ],
  mixed: [
    "upgrade-damage",
    "upgrade-capacity",
    "reserve-smg",
    "upgrade-resistance",
    "upgrade-reloadSpeed",
    "upgrade-extended",
    "upgrade-tactical",
  ],
} satisfies Record<string, Item[]>;
const checkpoints = [1, 5, 10, 20, 30, 50];
function run(
  difficulty: Difficulty,
  solo: boolean,
  accuracy: number,
  plan: keyof typeof plans,
  seed: number,
) {
  const random = gameplayRandom(seed),
    loot = gameplayRandom(seed + 73),
    money = gameplayRandom(seed + 1234),
    travel = gameplayRandom(seed + 711);
  const powerUps = !process.argv.includes("--no-powers");
  const seats = Array.from({ length: solo ? 1 : 2 }, () => {
    const combat = new Combat(),
      s = combat.state,
      wallet = combat.wallet;
    s.reserve = openingReserve[difficulty];
    let seq = 0;
    const stats = {
      cash: 0,
      chain: 0,
      chainKills: 0,
      targets: 0,
      extraCash: 0,
      freeRounds: 0,
      instantKills: 0,
      boostedHits: 0,
      primary: 0,
      rounds: 0,
      reloads: 0,
      seconds: 0,
      ammo: 0,
      orders: 0,
      firstDry: 0,
      shortTargets: 0,
      bossCost: 0,
      bossDry: 0,
      bosses: 0,
      care: 0,
      missedCare: 0,
      penalty: 0,
      upgrades: 0,
    };
    function buy(item: Item, market: Market, count = 1, buffer = 0) {
      const offer = quote(s, item, solo, market, count);
      if (!offer?.quantity || wallet.balance < offer.cost + buffer) return 0;
      const receipt = transact(
        combat,
        economy.station,
        { type: "buy", item, count, sessionId: "probe", round: 1, seq: ++seq },
        "probe",
        1,
        () => undefined,
        solo,
        difficulty,
        market.wave,
        market.phase,
      );
      if (receipt !== "bought") throw Error("Quote mismatch");
      // Travel, lockout and danger are outside this model.
      s.switching = s.reload = 0;
      return offer.cost;
    }
    function refill(market: Market) {
      for (const size of [20, 3, 1]) {
        const paid = buy(`ammo-${s.weapon}`, market, size);
        if (!paid) continue;
        stats.ammo += paid;
        if (market.phase === "active") stats.orders++;
        return true;
      }
      return false;
    }
    const expires: Partial<Record<Power, number>> = {};
    const seat = {
      s,
      wallet,
      stats,
      buy,
      refill,
      clock: 0,
      expires,
      chain: new KillChain(),
      has: (power: Power) => (expires[power] ?? 0) > seat.clock,
    };
    return seat;
  });
  const samples = [];
  for (let wave = 1; wave <= 50; wave++) {
    const active = { difficulty, wave, phase: "active" } as const;
    const shop = { ...active, phase: "intermission" } as const;
    const total = count(wave, solo, undefined, difficulty);
    // Estimate a scaled hit before loot. Each wave starts at full vitals even if
    // care was unaffordable, so missedCare marks an optimistic recovery assumption.
    for (const { s } of seats)
      Object.assign(
        s,
        resolveDamage(
          { ...maximum(s.levels), levels: s.levels },
          enemies.walker.attack.damage * scaling(wave, difficulty).damage,
        ),
      );
    for (const seat of seats) seat.chain = new KillChain();
    for (let i = 0; i < total; i++) {
      const seat = seats[(i + wave - 1) % seats.length];
      if (!seat) throw Error();
      const { s, wallet, stats, refill, has } = seat;
      // Independent seat clocks. Include a gap to acquire the next target.
      seat.clock += 0.6 + travel() * 5.2;
      stats.targets++;
      const type = scheduled(wave, i),
        boss = type === "boss";
      const w = effective(s.weapon, s.levels, s.reserveLevels?.[s.weapon]);
      const base = w.damage * retention(s.weapon, 6 + random() * 14);
      let hp = enemyHealth(type, wave, difficulty) * 100;
      let fallback = false,
        demand = 0;
      while (hp > 0) {
        const free = has("unlimitedAmmo");
        if (!free && !fallback && !s.magazine && !s.reserve && !refill(active)) {
          stats.firstDry ||= wave;
          stats.shortTargets++;
          // Free melee fallback. Keep counting hypothetical rounds for a full boss budget.
          if (!boss) {
            seat.clock += 6;
            break;
          }
          stats.bossDry++;
          fallback = true;
        }
        if (!free && !fallback && !s.magazine) {
          s.magazine = Math.min(w.capacity, s.reserve);
          s.reserve -= s.magazine;
          stats.reloads++;
          const work = has("instantReload")
            ? 0
            : w.reloadSeconds / (1 + bonus(s.levels, "tactical") / 100);
          seat.clock += work;
          stats.seconds += work;
        }
        demand++;
        seat.clock += 60 / (w.rpm * (has("rapidFire") ? 1.35 : 1));
        if (free) stats.freeRounds++;
        else if (!fallback) {
          s.magazine--;
          stats.rounds++;
        }
        if (random() >= accuracy) continue;
        const head = random() < 0.15;
        const factor = head
          ? (1 + (w.headMultiplier - 1) * (boss ? tuning.bossHeadBonus : 1)) *
            (1 + bonus(s.levels, "critical") / 100)
          : random() < bonus(s.levels, "overkill") / 100
            ? tuning.bodyCrit
            : 1;
        if (has("damageBoost")) stats.boostedHits++;
        hp -= Math.round(
          base * variation(random()) * factor * (has("damageBoost") ? 1.5 : 1) * 100,
        );
        if (!boss && has("instantKill") && hp > 0) {
          hp = 0;
          stats.instantKills++;
        }
      }
      if (boss) {
        stats.bosses++;
        stats.bossCost += price((demand * w.magazinePrice) / weapons[s.weapon].capacity, shop);
        wallet.earn(drops.bossMoney);
      }
      wallet.earn(economy.kill[type]);
      if (!boss && has("doubleCash")) stats.extraCash += wallet.earn(economy.kill[type]);
      if (seat.chain.record(Math.round(seat.clock * 30), false, wallet) > 1) stats.chainKills++;
      stats.chain += seat.chain.paid;
      const drop = boss ? (loot() < 0.5 ? "ammo" : "health") : rollDrop(loot());
      if (drop && powerUps && isPower(drop)) seat.expires[drop] = seat.clock + durations[drop] / 30;
      if (drop === "money")
        stats.cash += wallet.earn(
          drops.money + Math.floor(money() * (drops.maxMoney - drops.money + 1)),
        );
      if (drop === "ammo" || drop === "largeAmmo")
        s.reserve = Math.max(
          s.reserve,
          Math.min(w.reserve, s.reserve + w.capacity * (drop === "ammo" ? 1 : 3)),
        );
      if (drop === "health" || drop === "medical") heal(s, drops[drop]);
      if (drop === "armor") s.armor = Math.min(maximum(s.levels).armor, s.armor + drops.armor);
    }
    for (const { s, wallet, stats, buy, refill } of seats) {
      const respawn = !solo && s === seats[1]?.s && wave % 20 === 0;
      const caps = maximum(s.levels);
      const gross = wallet.balance + waveReward(wave);
      wallet.complete(wave, respawn);
      if (respawn) {
        if (seats[1])
          for (const key of Object.keys(durations) as Power[]) delete seats[1].expires[key];
        stats.penalty += gross - wallet.balance;
        s.health = Math.round(caps.health * economy.respawn.health);
        s.armor = Math.round(caps.armor * economy.respawn.armor);
      }
      refill(shop);
      stats.care += buy("health", shop);
      for (let j = 0; j < 5; j++) stats.care += buy("armor", shop);
      if (s.health < caps.health || s.armor < caps.armor) stats.missedCare++;
      if (!pistolOnly && !stats.primary && buy("smg", shop, 1, 100)) stats.primary = wave + 1;
      if (stats.primary || pistolOnly) {
        const track = plans[plan];
        // Strict priority for damage/defense, rotate mixed tracks one level at a time.
        for (let level = 1; level <= 5; level++) {
          let blocked = false;
          for (const item of track) {
            const key =
              item === "reserve-smg"
                ? s.reserveLevels?.smg
                : s.levels[item.slice(8) as keyof typeof s.levels];
            if (plan === "mixed" && (key ?? 0) >= level) continue;
            while (quote(s, item, solo, shop)) {
              const paid = buy(item, shop, 1, 300);
              if (!paid) {
                blocked = true;
                break;
              }
              stats.upgrades += paid;
              if (plan === "mixed") break;
            }
            if (blocked) break;
          }
          if (blocked || plan !== "mixed") break;
        }
      }
      if (checkpoints.includes(wave))
        samples.push({
          wave,
          ...stats,
          balance: wallet.balance,
          levels: purchases(s),
          damage: s.levels.damage,
        });
    }
  }
  return samples;
}
for (const difficulty of difficulties)
  for (const solo of [true, false])
    for (const accuracy of [0.65, 0.8])
      for (const plan of Object.keys(plans) as (keyof typeof plans)[]) {
        if (process.argv.includes("--focused") && plan !== "mixed") continue;
        if (pistolOnly && (plan !== "damage" || !["hard", "nightmare"].includes(difficulty)))
          continue;
        const rows = Array.from({ length: process.argv.includes("--focused") ? 4 : 10 }, (_, i) =>
          run(difficulty, solo, accuracy, plan, 301 + 79 * i),
        ).flat();
        for (const wave of checkpoints) {
          const group = rows.filter((s) => s.wave === wave);
          const first = group[0];
          if (!first) throw Error();
          const out: Record<string, number> = {};
          for (const key of Object.keys(first) as (keyof typeof first)[])
            out[key] = Number(
              (group.reduce((sum, r) => sum + r[key], 0) / group.length).toFixed(2),
            );
          console.log(
            JSON.stringify({
              difficulty,
              solo,
              accuracy,
              pistolOnly,
              plan,
              ...out,
              earliest: Math.min(...group.map((r) => r.firstDry || Infinity)),
              dry: group.filter((s) => s.firstDry).length,
              n: group.length,
            }),
          );
        }
      }
