// Optional loopback measurement. Run separately from Vitest with node tests/benchmark.ts.
import { once } from "node:events";
import { cpus } from "node:os";
import { io, type Socket } from "socket.io-client";
import { searchStats } from "../src/server/navigation.ts";
import { createApp } from "../src/server/server.ts";
import { Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { config } from "../src/shared/config.ts";
import { unpack } from "../src/shared/enemies.ts";
import type { ClientEvents, Frame, ServerEvents, Ticket } from "../src/shared/protocol.ts";

const app = createApp((_, res) => res.writeHead(404).end(), undefined, {
  ...balance,
  firstWave: 10,
  spawnInterval: 1,
});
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
  if (!started || this.tick === tick) return;
  if (this.waves.active.length !== 60)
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
  const done = new Promise<void>((resolve, reject) => {
    timers.push(setTimeout(() => reject(Error("Timed out")), 25000));
    for (const sign of [-1, 1]) {
      const client: Client = io(url, {
        auth: { protocol: config.protocol },
        transports: ["websocket"],
        reconnection: false,
      });
      clients.push(client);
      let seat: Ticket,
        frame: Frame | undefined,
        seq = 0;
      client.on("welcome", () => client.emit("join", "cooperative", String(sign)));
      client.on("admitted", (t) => {
        seat = t;
        client.emit("action", { type: "loaded" });
        client.emit("action", { type: "ready", value: true });
      });
      client.on("snapshot", (next) => {
        frame = next;
        if (!started && next.enemies.length === 60) {
          console.log(
            "Starting mix",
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
          started = performance.now();
        }
        if (!started) return;
        if (Object.values(next.players).some((p) => !p.alive)) {
          reject(Error("Lost an active client"));
          return;
        }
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
          if (!frame || !started) return;
          const p = frame.players[seat.playerId]?.state;
          if (!p) return;
          const command = {
            round: frame.round,
            seq: ++seq,
            forward: 0,
            right: sign * (Math.floor(seq / 45) % 2 ? 1 : -1),
            yaw: 0,
            sprint: false,
            aim: true,
            dodge: false,
          };
          client.emit("input", command);
          inbound += bytes(command);
          if (seq % 8) return;
          const dist = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
          const e = frame.enemies.map(unpack).sort((a, b) => dist(a) - dist(b))[0];
          if (!e) return;
          const intent = {
            type: "fire" as const,
            seq,
            round: frame.round,
            sessionId: seat.sessionId,
            tick: frame.tick,
            yaw: Math.atan2(e.x - p.x, p.z - e.z) - Math.asin(Math.min(1, 0.52 / dist(e))),
            pitch: -0.68 / dist(e),
          };
          intent.yaw = Math.atan2(Math.sin(intent.yaw), Math.cos(intent.yaw));
          client.emit("combat", intent);
          inbound += bytes(intent);
        }, 1000 / config.targetHz),
      );
    }
  });
  await done;
  const duration = (performance.now() - started) / 1000;
  costs.sort((a, b) => a - b);
  console.log({
    node: process.version,
    cpu: cpus()[0]?.model,
    duration,
    ticks: costs.length,
    meanMs: costs.reduce((a, b) => a + b, 0) / costs.length,
    p95Ms: costs[Math.ceil(costs.length * 0.95) - 1],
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
    peakRssMiB: process.resourceUsage().maxRSS / 1024,
  });
} finally {
  for (const timer of timers) clearInterval(timer);
  for (const client of clients) client.close();
  await app.close();
  Simulation.prototype.update = update;
}
