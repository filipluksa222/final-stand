import { config } from "../shared/config.ts";
import { bossLimit, testCapacity } from "../shared/developer.ts";
import {
  activeCaps,
  difficultyFactors,
  type Enemy,
  enemies,
  type Hazard,
  scaling,
  toxicZone,
  waveLimit,
} from "../shared/enemies.ts";
import type { Difficulty, Run } from "../shared/protocol.ts";
import { arena, type Position } from "../shared/world.ts";
import { distance, grid, visible } from "./navigation.ts";
import { advanceWalkers, createWalker, hurt, type Survivor, type Walker } from "./walkers.ts";

const perimeter: Position[] = [];
const edge = arena.halfSize - 1;
for (let i = -edge + 1; i < edge; i += 2)
  for (const side of [-edge, edge]) perimeter.push({ x: i, z: side }, { x: side, z: i });

export const balance = {
  firstWave: 1,
  bossInterval: 10,
  // Repeat a short pattern instead of allocating an unbounded spawn queue.
  pattern: [
    "walker",
    "runner",
    "walker",
    "brute",
    "walker",
    "runner",
    "toxic",
    "walker",
    "walker",
    "walker",
  ] as Exclude<Enemy["type"], "boss">[],
  introduction: { walker: 1, runner: 3, brute: 5, toxic: 7 },
  counts: [12, 18, 25, 33, 42, 52, 63, 75, 88, 100],
  growth: 13,
  solo: 0.65,
  speedStep: 0.025,
  maxSpeedFactor: 1.35,
  caps: activeCaps,
  spawnInterval: 30,
  spawnDelay: 9,
  safeDistance: 8,
  locations: perimeter,
  intermission: Number(config.breakTicks),
};
export type Rules = typeof balance & { combatRandom?: () => number };

export function count(
  wave: number,
  solo: boolean,
  rules = balance,
  difficulty: Difficulty = "normal",
) {
  wave = Math.min(wave, waveLimit);
  const { counts, growth } = rules;
  const total = counts[wave - 1] ?? (counts.at(-1) ?? 0) + (wave - counts.length) * growth;
  return Math.max(
    1,
    Math.round(total * difficultyFactors[difficulty].count * (solo ? rules.solo : 1)),
  );
}
export function scheduled(wave: number, index: number, rules = balance): Enemy["type"] {
  if (
    wave % rules.bossInterval === 0 &&
    index < Math.ceil(Math.min(wave, waveLimit) / rules.bossInterval / 2)
  )
    return "boss";
  const type = rules.pattern[index % rules.pattern.length] ?? "walker";
  return wave >= rules.introduction[type] ? type : "walker";
}
export function spawnPoint(
  start: number,
  players: Survivor[],
  active: Walker[],
  rules = balance,
  type: Enemy["type"] = "walker",
  wrap = true,
) {
  const navigation = grid(type);
  const goals = players.flatMap((s) => {
    const goal = s.combat.state.health && navigation.approach(s.state, enemies[type].attack.reach);
    return goal ? [goal] : [];
  });
  const sites = rules.locations;
  for (let i = 0; i < (wrap ? sites.length : sites.length - start); i++) {
    const p = sites[(start + i) % sites.length];
    if (
      p &&
      players.every((s) => distance(p, s.state) >= rules.safeDistance) &&
      active.every(
        (e) => distance(p, e) > Math.max(1, enemies[e.type].radius + enemies[type].radius),
      ) &&
      goals.some((goal) => navigation.reachable(p, goal))
    )
      return p;
  }
}

export class Waves {
  development?: import("../shared/developer.ts").TestState;
  run: Run = {
    phase: "preparing",
    wave: 0,
    difficulty: "normal",
    bossWave: false,
    completed: 0,
    total: 0,
    pending: 0,
    killed: 0,
    intermission: 0,
    ready: [],
    ticks: 0,
  };
  active: Walker[] = [];
  hazards: Hazard[] = [];
  private nextId = 1;
  private spawnIn = 0;
  readonly rules: Rules;
  private random: () => number;
  constructor(rules: Rules = balance, random = Math.random) {
    this.rules = rules;
    this.random = random;
  }
  restore(
    completed: number,
    ticks: number,
    difficulty: Difficulty,
    solo = true,
    remaining = this.rules.intermission,
  ) {
    const total = count(completed, solo, this.rules, difficulty);
    this.run = {
      phase: "intermission",
      wave: completed,
      completed,
      ticks,
      difficulty,
      total,
      killed: total,
      pending: 0,
      ready: [],
      bossWave: completed % this.rules.bossInterval === 0,
      intermission: remaining,
    };
  }
  begin(players: ReadonlyMap<string, Survivor>) {
    const r = this.run;
    if (r.phase !== "preparing" && r.phase !== "intermission") return;
    delete r.shopping;
    delete r.restarting;
    r.wave = r.phase === "preparing" ? this.rules.firstWave : r.wave + 1;
    r.phase = "active";
    r.bossWave = r.wave % this.rules.bossInterval === 0;
    r.pending = r.total = count(r.wave, players.size === 1, this.rules, r.difficulty);
    r.ready = [];
    r.intermission = r.killed = this.spawnIn = 0;
    this.spawn(players);
  }
  jump(players: ReadonlyMap<string, Survivor>, wave: number) {
    this.active = [];
    this.hazards = [];
    this.run.phase = "intermission";
    this.run.wave = wave - 1;
    this.run.completed = wave - 1;
    this.begin(players);
  }
  private spawn(players: ReadonlyMap<string, Survivor>) {
    if (this.development && !this.development.automatic) return;
    const { caps, locations, spawnInterval, spawnDelay } = this.rules;
    if (
      !this.run.pending ||
      this.active.length >=
        (this.development ? testCapacity : players.size === 1 ? caps.solo : caps.coop)
    )
      return;
    if (this.spawnIn > 0 && --this.spawnIn) return;
    const type = scheduled(this.run.wave, this.run.total - this.run.pending, this.rules);
    if (
      this.development &&
      type === "boss" &&
      this.active.filter((e) => e.type === "boss").length >= bossLimit
    )
      return;
    const p = spawnPoint(
      Math.floor(this.random() * locations.length),
      [...players.values()],
      this.active,
      this.rules,
      type,
    );
    this.spawnIn = spawnInterval;
    if (!p) return;
    this.add(type, p, spawnDelay);
    this.run.pending--;
  }
  add(type: Enemy["type"], p: Position, spawnDelay: number) {
    const factors = scaling(this.run.wave, this.run.difficulty);
    this.active.push(
      createWalker(
        this.nextId++,
        p,
        spawnDelay,
        type,
        type === "boss" ? factors.boss : factors.health,
      ),
    );
  }
  shop(id: string, open: boolean) {
    const r = this.run;
    if (open) {
      if (r.shopping?.includes(id)) return;
      r.shopping = [...(r.shopping ?? []), id];
      r.ready = r.ready.filter((p) => p !== id);
      if (r.restarting) {
        delete r.restarting;
        r.intermission = 0;
      }
    } else if (r.shopping?.includes(id)) {
      r.shopping = r.shopping.filter((p) => p !== id);
      if (!r.shopping.length) {
        delete r.shopping;
        if (r.phase === "intermission" && !r.intermission) {
          r.restarting = true;
          r.intermission = config.restartTicks;
        }
      }
    }
  }
  ready(id: string, wave: number) {
    const r = this.run;
    if (r.phase !== "intermission" || wave !== r.wave || r.ready.includes(id)) return false;
    this.shop(id, false);
    r.ready.push(id);
    return true;
  }
  step(
    players: ReadonlyMap<string, Survivor>,
    complete: () => void,
    afterDamage?: () => boolean | undefined,
  ) {
    const r = this.run;
    if (r.phase === "over" || r.phase === "preparing") return;
    r.ticks++;
    const living = () => [...players].filter(([, p]) => p.combat.state.health);
    if (r.phase === "intermission") {
      afterDamage?.();
      if (r.intermission > 0) r.intermission--;
      if (!r.shopping && (!r.intermission || living().every(([id]) => r.ready.includes(id))))
        this.begin(players);
      return;
    }
    const factor = scaling(r.wave, r.difficulty).damage;
    for (const zone of this.hazards) {
      zone.remaining--;
      if (
        this.development?.attacks !== false &&
        zone.remaining % (toxicZone.interval * config.targetHz) === 0
      )
        for (const p of players.values())
          if (distance(p.state, zone) <= toxicZone.radius && visible(zone, p.state))
            hurt(p, toxicZone.damage * factor);
    }
    while (this.hazards[0]?.remaining === 0) this.hazards.shift();
    this.removeDead();
    const speed = Math.min(this.rules.maxSpeedFactor, 1 + (r.wave - 1) * this.rules.speedStep);
    if (!this.development?.frozen)
      advanceWalkers(
        this.active,
        players,
        r.ticks,
        speed,
        factor,
        difficultyFactors[r.difficulty].damage,
        this.development?.attacks,
      );
    if (afterDamage?.()) return;
    if (!living().length) {
      delete r.shopping;
      delete r.restarting;
      r.phase = "over";
      this.active = [];
      this.hazards = [];
    } else if (this.development && !this.development.automatic) return;
    else if (!r.pending && !this.active.length && r.killed === r.total) {
      r.phase = "intermission";
      r.completed = r.wave;
      r.intermission = this.rules.intermission;
      this.hazards = [];
      complete();
    } else this.spawn(players);
  }
  removeDead() {
    const r = this.run;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const e = this.active[i];
      if (e?.health === 0) {
        if (e.type === "toxic") {
          if (this.hazards.length === toxicZone.limit) this.hazards.shift();
          this.hazards.push({
            id: e.id,
            x: e.x,
            z: e.z,
            remaining: toxicZone.seconds * config.targetHz,
          });
        }
        this.active.splice(i, 1);
        r.killed++;
      }
    }
  }
}
