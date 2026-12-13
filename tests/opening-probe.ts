// Budget model only. Players split targets, return to the cabin as needed and take no damage.
import { variation } from "../src/server/combat.ts";
import { rollDrop } from "../src/server/field.ts";
import { gameplayRandom } from "../src/server/simulation.ts";
import { count, scheduled } from "../src/server/waves.ts";
import { equip, loaded, openingReserve, select, weapons } from "../src/shared/combat.ts";
import { economy, price, quote, waveReward } from "../src/shared/economy.ts";
import { enemyHealth } from "../src/shared/enemies.ts";
import { drops } from "../src/shared/equipment.ts";
import { retention } from "../src/shared/handling.ts";
import { type Difficulty, difficulties } from "../src/shared/protocol.ts";

export function opening(
  difficulty: Difficulty,
  solo: boolean,
  accuracy: number,
  save: boolean,
  seed: number,
) {
  const rng = gameplayRandom(seed);
  const people = Array.from({ length: solo ? 1 : 2 }, () => ({
    state: { ...equip(), reserve: openingReserve[difficulty] },
    funds: economy.start,
    primary: 0,
    first: 0,
    rounds: 0,
    reloads: 0,
    reloadSeconds: 0,
    combatOrders: 0,
    short: 0,
    unfunded: 0,
  }));
  for (let wave = 1; wave <= 5; wave++) {
    const active = { wave, difficulty, phase: "active" } as const;
    const shop = { ...active, phase: "intermission" } as const;
    for (let i = 0; i < count(wave, solo, undefined, difficulty); i++) {
      const p = people[(i + wave - 1) % people.length];
      if (!p) throw Error();
      const s = p.state,
        w = weapons[s.weapon],
        type = scheduled(wave, i);
      let hp = enemyHealth(type, wave, difficulty) * 100;
      while (hp > 0) {
        if (!s.magazine) {
          if (!s.reserve) {
            if (wave === 1) p.short = 1;
            const deal = quote(s, `ammo-${s.weapon}`, solo, active);
            if (deal?.kind !== "ammo") throw Error();
            if (p.funds < deal.cost) {
              if (!p.unfunded) p.unfunded = wave;
              // Free melee fallback when even one magazine is unaffordable.
              hp -= 3500;
              continue;
            }
            p.combatOrders++;
            p.funds -= deal.cost;
            s.reserve += deal.quantity;
          }
          s.magazine = Math.min(w.capacity, s.reserve);
          s.reserve -= s.magazine;
          p.reloads++;
          p.reloadSeconds += w.reloadSeconds;
        }
        s.magazine--;
        p.rounds++;
        if (rng() < accuracy)
          hp -= Math.round(
            w.damage *
              retention(s.weapon, 10) *
              variation(rng()) *
              (rng() < 0.15 ? w.headMultiplier : 1) *
              100,
          );
      }
      p.funds += economy.kill[type];
      const loot = rollDrop(rng());
      if (loot === "money") p.funds += drops.money;
      if (loot === "ammo")
        s.reserve = Math.max(s.reserve, Math.min(w.reserve, s.reserve + w.capacity));
    }
    for (const p of people) {
      p.funds += waveReward(wave);
      if (wave === 1) p.first = p.funds;
      if (wave === 5) continue;
      const s = p.state;
      const refill = () => {
        const order = quote(s, `ammo-${s.weapon}`, solo, shop, 20);
        if (order?.kind === "ammo" && order.cost <= p.funds) {
          p.funds -= order.cost;
          s.reserve += order.quantity;
        }
      };
      if (!save) refill();
      const smg = quote(s, "smg", solo, shop);
      if (
        !p.primary &&
        smg &&
        p.funds >= smg.cost + (save ? 0 : price(weapons.smg.magazinePrice, shop))
      ) {
        p.primary = wave + 1;
        p.funds -= smg.cost;
        select(s, loaded("smg"));
        s.switching = 0;
      }
      if (save) refill();
    }
  }
  return people;
}
if (import.meta.main) {
  for (const difficulty of difficulties)
    for (const solo of [true, false]) {
      const row = [];
      for (const accuracy of [0.8, 0.65])
        for (const save of [true, false]) {
          const runs = Array.from({ length: 500 }, (_, i) =>
            opening(difficulty, solo, accuracy, save, 301 + i * 79),
          );
          const summary = runs[0]?.map((_, index) => {
            const samples = runs.flatMap((r) => r[index] ?? []);
            const avg = (key: keyof Omit<(typeof samples)[number], "state">) =>
              Number((samples.reduce((sum, s) => sum + s[key], 0) / samples.length).toFixed(2));
            const primary = samples.map((p) => p.primary || 6).sort()[249];
            return [
              primary,
              avg("first"),
              avg("short"),
              avg("rounds"),
              avg("reloadSeconds"),
              avg("combatOrders"),
              samples.filter((s) => s.unfunded).length,
            ];
          });
          row.push(summary);
        }
      console.log(difficulty, solo ? "SP" : "pair", JSON.stringify(row));
    }
}
