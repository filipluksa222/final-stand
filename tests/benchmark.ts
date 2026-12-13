// Optional loopback measurement. Run separately from Vitest with node tests/benchmark.ts.
import { once } from "node:events";
import { cpus } from "node:os";
import { setTimeout as sampleWindow } from "node:timers/promises";
import { io, type Socket } from "socket.io-client";
import { searchStats } from "../src/server/navigation.ts";
import { createApp } from "../src/server/server.ts";
import { Simulation } from "../src/server/simulation.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { balance } from "../src/server/waves.ts";
import { config } from "../src/shared/config.ts";
import { economy, inShop } from "../src/shared/economy.ts";
import { unpack } from "../src/shared/enemies.ts";
import type { ClientEvents, Frame, ServerEvents, Ticket } from "../src/shared/protocol.ts";
import { cookie, temporary } from "./profiles.ts";

const solo = process.argv.includes("--solo");
const load = Number(process.env.ENEMIES ?? 60);
if (![40, 60, 80, 120].includes(load) || (solo && load > balance.caps.solo))
  throw Error("Unsupported load");
// Isolated fixture. Fund participating wallets before admission.
economy.start = 15000;
let peakLoot = 0,
  peakFlights = 0,
  peakFires = 0,
  seeded = false;
const temp = temporary();
const app = createApp(
  (_, res) => res.writeHead(404).end(),
  new JsonStorage(temp.directory),
  undefined,
  {
    ...balance,
    firstWave: load > 80 || (solo && load > 60) ? 30 : 10,
    caps: { ...balance.caps, [solo ? "solo" : "coop"]: load },
    spawnInterval: 1,
  },
);
function resources() {
  const start = performance.now(),
    cpu = process.cpuUsage();
  return () => {
    const used = process.cpuUsage(cpu);
    const { rss, heapUsed } = process.memoryUsage();
    return {
      cpuPercent: (used.user + used.system) / (performance.now() - start) / 10,
      rssMiB: rss / 2 ** 20,
      heapMiB: heapUsed / 2 ** 20,
    };
  };
}
let active = resources();
const costs: number[] = [];
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
let started = 0,
  searches = 0,
  expanded = 0,
  heap = 0,
  maxRoute = 0,
  maxSearches = 0;
let inbound = 0,
  outbound = 0,
  frames = 0,
  shots = 0,
  hits = 0,
  largest = 0;
const update = Simulation.prototype.update;
// Instrument the isolated process only. Exclude serialization, socket handling and idle pumps.
Simulation.prototype.update = function (now) {
  const tick = this.tick,
    prior = searchStats().searches;
  const start = performance.now();
  update.call(this, now);
  const elapsed = performance.now() - start;
  if (!seeded && this.waves.active.length === load) {
    for (const enemy of this.waves.active.slice(0, 6))
      this.field.drop(enemy, [0, 0.04, 0.06][enemy.id % 3] ?? 0);
    seeded = true;
  }
  if (!started || this.tick === tick) return;
  if (this.waves.active.length !== load)
    throw Error(`Lost full load at tick ${this.tick}: ${JSON.stringify(this.waves.run)}`);
  for (let i = tick; i < this.tick; i++) costs.push(elapsed / (this.tick - tick));
  maxSearches = Math.max(maxSearches, searchStats().searches - prior);
  for (const e of this.waves.active) maxRoute = Math.max(maxRoute, e.route.length);
};
type Client = Socket<ServerEvents, ClientEvents>;
const clients: Client[] = [];
const timers: NodeJS.Timeout[] = [];
try {
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const address = app.http.address();
  if (!address || typeof address === "string") throw Error("Missing port");
  const url = `http://127.0.0.1:${address.port}`;
  const idle = resources();
  await sampleWindow(3000);
  console.log("Server only, idle for 3 seconds", idle());
  const cookies = await Promise.all(Array.from({ length: solo ? 1 : 2 }, () => cookie(url)));
  const done = new Promise<void>((resolve, reject) => {
    timers.push(setTimeout(() => reject(Error("Timed out")), 25000));
    for (const [index, credential] of cookies.entries()) {
      const sign = index === 0 ? -1 : 1;
      const client: Client = io(url, {
        extraHeaders: { Cookie: credential },
        auth: { protocol: config.protocol },
        transports: ["websocket"],
        reconnection: false,
      });
      clients.push(client);
      let seat: Ticket,
        frame: Frame | undefined,
        seq = 0,
        combatSeq = 0,
        throws = 0,
        ordered = false,
        firing = false;
      client.on("welcome", () =>
        client.emit("join", solo ? "singleplayer" : "cooperative", String(sign)),
      );
      client.on("admitted", (t) => {
        seat = t;
        client.emit("action", { type: "loaded" });
        client.emit("action", { type: "ready", value: true });
      });
      client.on("snapshot", (next) => {
        frame = next;
        const player = next.players[seat.playerId];
        if (!ordered && player && inShop(player.state)) {
          ordered = true;
          const list = [
            sign === 1 ? "lmg" : "ar",
            "upgrade-damage",
            "upgrade-capacity",
            "upgrade-fireRate",
            "upgrade-moveSpeed",
            "frag",
            "incendiary",
            "shock",
          ] as const;
          for (const [index, item] of list.entries()) {
            client.emit("transact", {
              type: "buy",
              item,
              seq: index + 1,
              sessionId: seat.sessionId,
              round: next.round,
            });
          }
        }
        if (
          !started &&
          next.enemies.length === load &&
          Object.values(next.players).every(
            (p) =>
              p.combat.weapon !== "pistol" &&
              !p.combat.switching &&
              p.combat.levels.damage &&
              p.combat.grenades.shock,
          )
        ) {
          console.log(
            "Starting mix",
            Object.values(next.players).map((p) => p.combat.weapon),
            Object.fromEntries(
              ["walker", "runner", "brute", "toxic", "boss"].map((type) => [
                type,
                next.enemies.filter((e) => e[1] === type).length,
              ]),
            ),
          );
          searches = searchStats().searches;
          expanded = searchStats().expanded;
          heap = process.memoryUsage().heapUsed;
          active = resources();
          started = performance.now();
        }
        if (!started) return;
        if (Object.values(next.players).some((p) => !p.alive)) {
          reject(Error("Lost an active client"));
          return;
        }
        peakLoot = Math.max(peakLoot, next.loot.length);
        peakFlights = Math.max(peakFlights, next.projectiles.length);
        peakFires = Math.max(peakFires, next.fires.length);
        const size = bytes(next);
        outbound += size;
        largest = Math.max(largest, size);
        frames++;
        for (const s of next.shots ?? []) {
          shots++;
          if (s.hit) hits++;
        }
        if (performance.now() - started >= 6000) resolve();
      });
      timers.push(
        setInterval(() => {
          if (!frame) return;
          const p = frame.players[seat.playerId]?.state;
          if (!p) return;
          const command = {
            round: frame.round,
            seq: ++seq,
            forward: !started && !ordered ? 1 : 0,
            right: !started ? (p.x > 0.05 ? -1 : 0) : sign * (Math.floor(seq / 45) % 2 ? 1 : -1),
            yaw: 0,
            sprint: !started,
            aim: !!started,
            crouch: false,
            dodge: false,
          };
          client.emit("input", command);
          if (!started) return;
          inbound += bytes(command);
          if (seq % 3) return;
          const dist = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
          const e = frame.enemies.map(unpack).sort((a, b) => dist(a) - dist(b))[0];
          if (!e) return;
          const intent = {
            type: firing ? ("hold" as const) : ("fire" as const),
            seq: ++combatSeq,
            round: frame.round,
            sessionId: seat.sessionId,
            tick: frame.tick,
            yaw: Math.atan2(e.x - p.x, p.z - e.z) - Math.asin(Math.min(1, 0.52 / dist(e))),
            pitch: -0.68 / dist(e),
          };
          intent.yaw = Math.atan2(Math.sin(intent.yaw), Math.cos(intent.yaw));
          client.emit("combat", intent);
          firing = true;
          inbound += bytes(intent);
          if (throws < 3 && performance.now() - started >= throws * 1250 + (sign === 1 ? 300 : 0)) {
            for (const type of (throws ? ["cycle", "throw"] : ["throw"]) as ("cycle" | "throw")[]) {
              const action = { ...intent, seq: ++combatSeq, type };
              client.emit("combat", action);
              inbound += bytes(action);
            }
            throws++;
          }
        }, 1000 / config.targetHz),
      );
    }
  });
  await done;
  if (!peakLoot || !peakFlights || !peakFires) throw Error("Missing field load");
  const duration = (performance.now() - started) / 1000;
  costs.sort((a, b) => a - b);
  function afterGC() {
    if (!global.gc) return;
    global.gc();
    return process.memoryUsage().heapUsed / 2 ** 20;
  }
  console.log({
    node: process.version,
    cpu: cpus()[0]?.model,
    duration,
    combined: active(),
    peakLoot,
    peakFlights,
    peakFires,
    ticks: costs.length,
    overruns: costs.filter((ms) => ms > 1000 / config.targetHz).length,
    hz: costs.length / duration,
    snapshotsPerClient: frames / clients.length / duration,
    meanMs: costs.reduce((a, b) => a + b, 0) / costs.length,
    p95Ms: costs[Math.ceil(costs.length * 0.95) - 1],
    p99Ms: costs[Math.ceil(costs.length * 0.99) - 1],
    maxMs: costs.at(-1),
    searches: searchStats().searches - searches,
    expanded: searchStats().expanded - expanded,
    maxSearches,
    maxRoute,
    frames,
    shotsDelivered: shots,
    hitsDelivered: hits,
    meanBytes: outbound / frames,
    largest,
    outboundKBs: outbound / duration / 1000,
    inboundKBs: inbound / duration / 1000,
    initialHeapMB: heap / 1e6,
    finalHeapMB: process.memoryUsage().heapUsed / 1e6,
    postGCHeapMiB: afterGC(),
    peakRssMiB: process.resourceUsage().maxRSS / 1024,
  });
} finally {
  for (const timer of timers) clearInterval(timer);
  for (const client of clients) client.close();
  await app.close();
  temp.dispose();
  Simulation.prototype.update = update;
}
