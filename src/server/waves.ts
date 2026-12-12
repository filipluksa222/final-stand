import { config } from "../shared/config.ts";
import { activeCaps } from "../shared/enemies.ts";
import type { Run } from "../shared/protocol.ts";
import { arena, type Position } from "../shared/world.ts";
import { distance, navigation } from "./navigation.ts";
import { advanceWalkers, createWalker, type Survivor, type Walker } from "./walkers.ts";

const perimeter: Position[] = [];
const edge = arena.halfSize - 1;
for (let i = -edge + 1; i < edge; i += 2)
  for (const side of [-edge, edge]) perimeter.push({ x: i, z: side }, { x: side, z: i });

export const balance = {
  counts: [12, 18, 25, 33, 42, 52, 63, 75, 88, 100],
  growth: 13,
  solo: 0.65,
  speedStep: 0.025,
  maxSpeedFactor: 1.35,
  caps: activeCaps,
  spawnInterval: 18,
  spawnDelay: 9,
  safeDistance: 8,
  locations: perimeter,
  intermission: 20 * config.targetHz,
};
export type Rules = typeof balance;

export function count(wave: number, solo: boolean, rules = balance) {
  const { counts, growth } = rules;
  const total = counts[wave - 1] ?? (counts.at(-1) ?? 0) + (wave - counts.length) * growth;
  return Math.max(1, Math.round(total * (solo ? rules.solo : 1)));
}
export function spawnPoint(start: number, players: Survivor[], active: Walker[], rules = balance) {
  const sites = rules.locations;
  for (let i = 0; i < sites.length; i++) {
    const p = sites[(start + i) % sites.length];
    if (
      p &&
      players.every((s) => distance(p, s.state) >= rules.safeDistance) &&
      active.every((e) => distance(p, e) > 1) &&
      players.some((s) => s.combat.state.health && navigation.reachable(p, s.state))
    )
      return p;
  }
}

export class Waves {
  run: Run = {
    phase: "preparing",
    wave: 0,
    completed: 0,
    total: 0,
    pending: 0,
    killed: 0,
    intermission: 0,
    ready: [],
    ticks: 0,
  };
  active: Walker[] = [];
  private nextId = 1;
  private spawnIn = 0;
  private rules: Rules;
  private random: () => number;
  constructor(rules: Rules = balance, random = Math.random) {
    this.rules = rules;
    this.random = random;
  }
  begin(players: ReadonlyMap<string, Survivor>) {
    const r = this.run;
    if (r.phase !== "preparing" && r.phase !== "intermission") return;
    r.phase = "active";
    r.wave++;
    r.pending = r.total = count(r.wave, players.size === 1, this.rules);
    r.ready = [];
    r.intermission = r.killed = this.spawnIn = 0;
    this.spawn(players);
  }
  private spawn(players: ReadonlyMap<string, Survivor>) {
    const { caps, locations, spawnInterval, spawnDelay } = this.rules;
    if (!this.run.pending || this.active.length >= (players.size === 1 ? caps.solo : caps.coop))
      return;
    if (this.spawnIn > 0 && --this.spawnIn) return;
    const p = spawnPoint(
      Math.floor(this.random() * locations.length),
      [...players.values()],
      this.active,
      this.rules,
    );
    this.spawnIn = spawnInterval;
    if (!p) return;
    this.active.push(createWalker(this.nextId++, p, spawnDelay));
    this.run.pending--;
  }
  ready(id: string, wave: number) {
    const r = this.run;
    if (r.phase !== "intermission" || wave !== r.wave || r.ready.includes(id)) return false;
    r.ready.push(id);
    return true;
  }
  step(players: ReadonlyMap<string, Survivor>, supply: () => void) {
    const r = this.run;
    if (r.phase === "over" || r.phase === "preparing") return;
    r.ticks++;
    const living = () => [...players].filter(([, p]) => p.combat.state.health);
    if (r.phase === "intermission") {
      if (!--r.intermission || living().every(([id]) => r.ready.includes(id))) this.begin(players);
      return;
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      if (this.active[i]?.health === 0) {
        this.active.splice(i, 1);
        r.killed++;
      }
    }
    const speed = Math.min(this.rules.maxSpeedFactor, 1 + (r.wave - 1) * this.rules.speedStep);
    advanceWalkers(this.active, players, r.ticks, speed);
    if (!living().length) {
      r.phase = "over";
      this.active = [];
    } else if (!r.pending && !this.active.length && r.killed === r.total) {
      r.phase = "intermission";
      r.completed = r.wave;
      r.intermission = this.rules.intermission;
      supply();
    } else this.spawn(players);
  }
}
