// Fixed input trace with wall-clock pacing. Measures JSON payloads, excluding transport overhead.
import { setTimeout as pace } from "node:timers/promises";
import { searchStats } from "../src/server/navigation.ts";
import { gameplayRandom, Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { loaded, type Weapon, weapons } from "../src/shared/combat.ts";
import { categories } from "../src/shared/equipment.ts";

// Isolated test fixtures only. No gameplay control is exposed over the network.
const bodyKey = "bodies";

const bytes = (data: unknown) => Buffer.byteLength(JSON.stringify(data));
const heap = () => {
  global.gc?.();
  return process.memoryUsage().heapUsed / 2 ** 20;
};
const seconds = Number(process.env.SECONDS_PER_ROW ?? 15);
async function sample(players: number, cap: number) {
  const ids = ["alpha", "bravo"].slice(0, players);
  const sim = new Simulation(
    { ...balance, firstWave: 30, caps: { solo: cap, coop: cap }, spawnInterval: 1 },
    gameplayRandom(301),
  );
  sim.start(ids, 0);
  for (const body of sim[bodyKey].values()) {
    body.god = true;
    const state = body.combat.state;
    for (const key of categories) state.levels[key] = 5;
    const names = Object.keys(weapons) as Weapon[];
    state.reserveLevels = Object.fromEntries(names.map((w) => [w, 5]));
    Object.assign(state, loaded("lmg", state.levels));
    state.stowed = loaded("pistol", state.levels);
    state.locker = names
      .filter((w) => w !== "pistol" && w !== "lmg")
      .map((w) => loaded(w, state.levels));
  }
  const step = 1000 / 30;
  for (let i = 1; i <= 150; i++) sim.update(i * step);
  if (sim.waves.active.length !== cap) throw Error("Underfilled");
  const costs: number[] = [];
  let inbound = 0,
    out = 0,
    frames = 0,
    peak = 0,
    full = 0,
    seq = 0,
    shots = 0,
    flights = 0;
  const prior = searchStats(),
    initial = heap(),
    cpu = process.cpuUsage(),
    start = performance.now();
  for (let i = 1; i <= 30 * seconds; i++) {
    const wait = start + i * step - performance.now();
    if (wait > 0) await pace(wait);
    const now = (150 + i) * step;
    for (const id of ids) {
      const yaw = id === "alpha" ? 0 : Math.PI;
      const command = {
        round: 1,
        seq: i,
        yaw,
        forward: 0,
        right: Math.floor(i / 40) % 2 ? 1 : -1,
        sprint: false,
        aim: true,
        crouch: false,
        dodge: false,
      };
      inbound += bytes(command);
      sim.input(id, command, now);
      const state = sim[bodyKey].get(id)?.combat.state;
      if (!state) throw Error();
      const send = (type: "hold" | "fire" | "throw" | "cycle" | "reload") => {
        const intent = {
          type,
          round: 1,
          seq: ++seq,
          tick: sim.tick,
          sessionId: "probe",
          yaw,
          pitch: -0.1,
        };
        inbound += bytes(intent);
        sim.combat(id, intent, "probe", now);
      };
      if (i % 3 === 1) send(!state.magazine ? "reload" : i === 1 ? "fire" : "hold");
      if (i % 36 === 2) {
        state.grenades[state.selected] = 5;
        send("throw");
      }
      if (i % 36 === 3) send("cycle");
    }
    const before = performance.now();
    sim.update(now);
    costs.push(performance.now() - before);
    if (sim.waves.active.length === cap) full++;
    if (i % 3 !== 1) {
      const frame = sim.frame("probe");
      shots += frame.shots?.length ?? 0;
      flights = Math.max(flights, frame.projectiles.length);
      const size = bytes(frame);
      peak = Math.max(peak, size);
      out += size;
      frames++;
    }
  }
  const elapsed = (performance.now() - start) / 1000,
    usage = process.cpuUsage(cpu);
  costs.sort((a, b) => a - b);
  console.log(
    JSON.stringify(
      {
        players,
        cap,
        full,
        shots,
        flights,
        bosses: sim.waves.active.filter((e) => e.type === "boss").length,
        mean: costs.reduce((a, b) => a + b) / costs.length,
        p95: costs[Math.ceil(costs.length * 0.95) - 1],
        p99: costs[Math.ceil(costs.length * 0.99) - 1],
        max: costs.at(-1),
        over: costs.filter((c) => c > step).length,
        hz: (sim.tick - 150) / elapsed,
        snap: frames / elapsed,
        avg: out / frames,
        peak,
        inKB: inbound / 1000 / elapsed,
        outKB: (out * players) / 1000 / elapsed,
        cpu: (usage.system + usage.user) / 10000 / elapsed,
        rss: process.resourceUsage().maxRSS / 1024,
        initial,
        heap: heap(),
        searches: searchStats().searches - prior.searches,
        expanded: searchStats().expanded - prior.expanded,
      },
      (_, v) => (typeof v === "number" ? Number(v.toFixed(3)) : v),
    ),
  );
}
if (process.argv.includes("--caps")) {
  await sample(1, 80);
  await sample(2, 120);
} else
  for (const cap of [40, 60, 80, 120]) {
    if (cap !== 60 && cap <= 80) await sample(1, cap);
    await sample(2, cap);
  }
