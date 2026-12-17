// Run this same file against both revisions. Only fixture setup accesses internal state.
import { gameplayRandom, Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { config } from "../src/shared/config.ts";
import { spawn } from "../src/shared/movement.ts";

for (const seats of [1, 2]) {
  const ids = seats === 1 ? ["a"] : ["a", "b"];
  const sim = new Simulation({ ...balance, firstWave: 30, spawnInterval: 1 }, gameplayRandom(301));
  sim.start(ids, 0);
  for (const target of ids) sim.modify({ type: "god", target, value: 0 });
  let t = 0;
  const step = () => sim.update((++t * 1000) / 30);
  const cap = seats === 1 ? 80 : 120;
  while (t < 300) step();
  if (sim.waves.active.length !== cap) throw Error("cap");
  const bodies = "bodies";
  const data = sim[bodies];
  const costs: number[] = [];
  let bytes = 0,
    frames = 0;
  for (let i = 0; i < 24; i++) sim.field.drop({ x: 4, z: 9 }, 0);
  for (let i = 0; i < 900; i++) {
    if (i % 180 === 0 && config.protocol >= 13)
      for (const p of data.values()) {
        p.combat.state.effects = {
          damageBoost: 450,
          rapidFire: 450,
          doubleCash: 450,
          unlimitedAmmo: 300,
          instantKill: 240,
          instantReload: 450,
          adrenaline: 300,
        };
      }
    if (i % 6 === 0) for (const p of data.values()) p.chain.record(sim.tick);
    const start = performance.now();
    step();
    costs.push(performance.now() - start);
    if (i % 3 !== 2) {
      const frame = sim.frame("probe");
      if (frame.loot.length !== 24 || frame.enemies.length !== cap)
        throw Error("fixture lost load");
      bytes += Buffer.byteLength(JSON.stringify(frame));
      frames++;
    }
  }
  costs.sort((a, b) => a - b);
  console.log({
    cap,
    frames,
    mean: costs.reduce((sum, c) => sum + c, 0) / costs.length,
    p95: costs[854],
    kBps: bytes / 30000,
  });
  sim.field.clearLoot();
  for (let i = 0; i < 100; i++) {
    for (let j = 0; j < 24; j++) sim.field.drop(spawn(), config.protocol >= 13 ? 0.08 : 0.06);
    step();
    if (sim.frame("probe").loot.length) throw Error("uncollected");
  }
  sim.clearInput();
  console.log("remaining loot", sim.frame("probe").loot.length);
}
