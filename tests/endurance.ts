// Optional accelerated retention probe. Run in an isolated process with node --expose-gc.
import { searchStats } from "../src/server/navigation.ts";
import { Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { economy, type Item } from "../src/shared/economy.ts";
import { difficultyFactors } from "../src/shared/enemies.ts";
import { drops, throwing } from "../src/shared/equipment.ts";
import type { Intent } from "../src/shared/protocol.ts";

let seed = 123;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const solo = process.argv.includes("--solo");
const ids = solo ? ["b"] : ["a", "b"];
const cap = solo ? balance.caps.solo : balance.caps.coop;
economy.start = 1000000;
difficultyFactors.normal.damage = 0;
const sim = new Simulation(
  { ...balance, firstWave: 10, counts: Array(10).fill(10000), spawnInterval: 1 },
  random,
);
sim.start(ids, 0);
const samples = [];
let peakLoot = 0,
  peakFire = 0,
  peakFlight = 0,
  full = 0,
  seq = 0;
const costs: number[] = [];
const start = performance.now(),
  cpu = process.cpuUsage();
let maxRoute = 0,
  routed = 0,
  peakSearches = 0;
for (let tick = 0; tick < 9000; tick++) {
  const now = (tick * 1000) / 30;
  const frame = sim.frame("probe");
  for (const id of ids) {
    const player = frame.players[id];
    if (!player) throw Error("missing player");
    const buy = (item: Item) =>
      sim.transact(id, { sessionId: "probe", round: 1, type: "buy", item, seq: ++seq }, "probe");
    const press = (type: Intent["type"]) =>
      sim.combat(
        id,
        {
          sessionId: "probe",
          round: 1,
          type,
          seq: ++seq,
          tick,
          yaw: id === "a" ? 0 : Math.PI,
          pitch: -0.14,
        },
        "probe",
        now,
      );
    if (tick < 81)
      sim.input(
        id,
        {
          forward: tick < 6 ? 0 : 1,
          right: tick < 6 ? (id === "a" ? 1 : -1) : 0,
          round: 1,
          seq: tick + 1,
          sprint: false,
          aim: false,
          crouch: false,
          dodge: false,
          yaw: 0,
        },
        now,
      );
    if (tick === 90) {
      for (const item of ["lmg", "upgrade-damage", "upgrade-fireRate", "upgrade-capacity"] as const)
        if (buy(item) !== "bought") throw Error("failed purchase");
    }
    if (
      tick > 90 &&
      player.combat.weapon === "lmg" &&
      !player.combat.switching &&
      !player.score.shots
    )
      press("fire");
    if (tick <= 90) continue;
    if (tick % 4 === 0) press("hold");
    if (tick % 30 === 0) {
      buy("ammo-lmg");
      buy(player.combat.selected);
      press("throw");
      press("cycle");
    }
  }
  // Continuous churn independent of random kill drops.
  if (tick % 15 === 0) sim.field.drop({ x: 0, z: 10 }, 0.04);
  peakLoot = Math.max(peakLoot, frame.loot.length);
  peakFire = Math.max(peakFire, frame.fires.length);
  peakFlight = Math.max(peakFlight, frame.projectiles.length);
  if (frame.enemies.length === cap) full++;
  const previous = searchStats().searches;
  const before = performance.now();
  sim.update(now + 1000 / 30);
  costs.push(performance.now() - before);
  peakSearches = Math.max(peakSearches, searchStats().searches - previous);
  for (const enemy of sim.waves.active) {
    if (enemy.route.length) routed++;
    maxRoute = Math.max(maxRoute, enemy.route.length);
  }
  if ((tick + 1) % 1800 === 0) {
    global.gc?.();
    samples.push({
      tick: sim.tick,
      heapMiB: process.memoryUsage().heapUsed / 2 ** 20,
      loot: frame.loot.length,
      fires: frame.fires.length,
      projectiles: frame.projectiles.length,
    });
  }
}
if (
  !peakFlight ||
  !peakFire ||
  !peakLoot ||
  peakLoot > drops.limit ||
  peakFlight > throwing.projectiles ||
  peakFire > throwing.fires
)
  throw Error("Unexpected field counts");
const seconds = (performance.now() - start) / 1000,
  usage = process.cpuUsage(cpu);
costs.sort((a, b) => a - b);
if (!full || peakSearches > 2 || sim.tick !== 9000) throw Error("Tick or path budget violated");
console.log({
  seconds,
  cpuPercent: (usage.user + usage.system) / 10000 / seconds,
  mean: costs.reduce((sum, c) => sum + c, 0) / costs.length,
  p95: costs[8549],
  p99: costs[8909],
  max: costs.at(-1),
  over: costs.filter((c) => c > 1000 / 30).length,
  ...searchStats(),
  routed,
  maxRoute,
  peakSearches,
  samples,
  full,
  peakLoot,
  peakFire,
  peakFlight,
  kills: sim.waves.run.killed,
  peakRssMiB: process.resourceUsage().maxRSS / 1024,
});
