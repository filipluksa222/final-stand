// Optional deterministic comparison. Run with node tests/balance-probe.ts.
import { Combat, variation } from "../src/server/combat.ts";
import { createWalker } from "../src/server/walkers.ts";
import { count } from "../src/server/waves.ts";
import { loaded, openingReserve, weapons } from "../src/shared/combat.ts";
import { economy, roster } from "../src/shared/economy.ts";
import { difficultyFactors } from "../src/shared/enemies.ts";
import { retention } from "../src/shared/handling.ts";
import { spawn } from "../src/shared/movement.ts";
import { difficulties } from "../src/shared/protocol.ts";

function source() {
  let seed = 301;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
for (const weapon of roster) {
  const random = source();
  for (const pitch of [-0.14, -0.018]) {
    let total = 0,
      hits = 0;
    for (let i = 0; i < 500; i++) {
      const c = new Combat(),
        e = createWalker(1, { x: 0.68, z: 6.9 });
      e.health = 1000;
      Object.assign(c.state, loaded(weapon));
      c.accept(
        { type: "fire", tick: 0, yaw: 0, pitch, seq: 1, sessionId: "s", round: 1 },
        "s",
        1,
        0,
        0,
      );
      c.step("a", spawn(), [e], 33, random);
      total += c.score.damage;
      hits += c.score.hits;
    }
    console.log(weapon, pitch, { meanDamage: total / 500, meanHits: hits / 500 });
  }
}
// Deliberately model 80% body accuracy separately from the geometry probe.
// No headshots, drops, melee or purchases. Every miss still spends a round.
for (const difficulty of difficulties) {
  const enemies = count(1, true, undefined, difficulty);
  for (const legacy of [true, false]) {
    const rng = source(),
      rounds: number[] = [];
    const supply = weapons.pistol.capacity + (legacy ? 96 : openingReserve[difficulty]);
    for (let i = 0; i < 2000; i++) {
      let spent = 0;
      for (let j = 0; j < enemies; j++) {
        let hp = 10000 * difficultyFactors[difficulty].health;
        while (hp > 0) {
          spent++;
          if (rng() <= 0.8)
            hp -= Math.round(
              100 *
                (legacy ? 20 : weapons.pistol.damage * retention("pistol", 10) * variation(rng())),
            );
        }
      }
      rounds.push(spent);
    }
    rounds.sort((a, b) => a - b);
    console.log(difficulty, {
      legacy,
      enemies,
      supply,
      median: rounds[999],
      p95: rounds[1899],
      max: rounds.at(-1),
      short: rounds.filter((n) => n > supply).length,
      balance: economy.start + enemies * economy.kill.walker + economy.waveBase + economy.waveBonus,
    });
  }
}
