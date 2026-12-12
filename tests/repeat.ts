// Optional accelerated run-boundary probe. Only this process uses the staged cabin spawn.
import { Simulation } from "../src/server/simulation.ts";
import { balance, count, scheduled } from "../src/server/waves.ts";
import { weapons } from "../src/shared/combat.ts";
import { economy, inShop } from "../src/shared/economy.ts";
import { difficultyFactors, enemies } from "../src/shared/enemies.ts";
import { difficulties } from "../src/shared/protocol.ts";
import { arena } from "../src/shared/world.ts";

for (const level of difficulties) {
  const walkers = count(1, true, balance, level);
  const hits =
    walkers *
    Math.ceil(
      Math.round(enemies.walker.health * difficultyFactors[level].health) / weapons.pistol.damage,
    );
  const wallet =
    economy.start + walkers * economy.kill.walker + economy.waveBase + economy.waveBonus;
  console.log({
    level,
    walkers,
    hits,
    wallet,
    wave10: count(10, true, balance, level),
    boss: scheduled(10, 0),
  });
}
arena.spawnZ = 1;
if (!inShop({ x: 0, z: arena.spawnZ })) throw Error("Outside shop");
let deaths = 0,
  clears = 0,
  orders = 0,
  ticks = 0;
for (let session = 1; session <= 40; session++) {
  const sim = new Simulation(
    {
      ...balance,
      counts: [1, 1, 1],
      locations: [{ x: 0, z: -2.3 }],
      safeDistance: 0,
      spawnDelay: 65,
    },
    () => 0.5,
  );
  sim.start(["a"], 0);
  let thrown = 0;
  for (let step = 0; step < 1500 && !sim.over; step++) {
    const now = (step * 1000) / 30;
    const { wave, phase } = sim.waves.run;
    if (phase === "intermission") sim.ready("a", 1, wave);
    else if (wave <= 2 && wave > thrown) {
      const key = { seq: wave, sessionId: "probe", round: 1 };
      if (sim.transact("a", { ...key, type: "buy", item: "frag" }, "probe") !== "bought")
        throw Error("Shop rejected purchase");
      orders++;
      if (
        !sim.combat(
          "a",
          { ...key, type: "throw", yaw: 0, pitch: -1.1, tick: sim.tick },
          "probe",
          now,
        )
      )
        throw Error("Throw rejected");
      thrown++;
    }
    sim.update(now + 1000 / 30);
    sim.frame("probe");
  }
  const player = sim.snapshot("probe").players.a;
  if (
    !sim.over ||
    sim.waves.run.completed !== 2 ||
    player?.score.deaths !== 1 ||
    player.score.kills !== 2
  )
    throw Error("Unexpected result");
  clears += sim.waves.run.completed;
  deaths += player.score.deaths;
  ticks += sim.tick;
  if (session % 10 === 0) {
    global.gc?.();
    console.log({
      session,
      ticks,
      deaths,
      clears,
      orders,
      heapMiB: process.memoryUsage().heapUsed / 2 ** 20,
    });
  }
}
