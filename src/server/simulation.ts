import { randomInt } from "node:crypto";
import { chainBonus, chainWindow } from "../shared/chains.ts";
import { effective, maximum, openingReserve, slots, tickEffects } from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import {
  type DevelopmentResult,
  type Operation,
  testCapacity,
  testDefaults,
} from "../shared/developer.ts";
import { economy, inShop, type Receipt } from "../shared/economy.ts";
import { activeCaps, pack } from "../shared/enemies.ts";
import { grenades, selfRevive } from "../shared/equipment.ts";
import { advance, movement, simulate, spawn } from "../shared/movement.ts";
import {
  type AdminCommand,
  type Command,
  type Difficulty,
  type Frame,
  type Life,
  rescue,
  type Shot,
  type Snapshot,
} from "../shared/protocol.ts";
import { world } from "../shared/world.ts";
import type { Boundary } from "./checkpoint.ts";
import { Combat } from "./combat.ts";
import type { Wallet } from "./economy.ts";
import { reward, transact } from "./economy.ts";
import { Field } from "./field.ts";
import { distance, grid, visible } from "./navigation.ts";
import { spawnTest } from "./scenario.ts";
import type { Walker } from "./walkers.ts";
import { type Rules, Waves } from "./waves.ts";

const neutral = {
  forward: 0,
  right: 0,
  yaw: 0,
  aim: false,
  sprint: false,
  crouch: false,
  dodge: false,
};

function axis(n: unknown) {
  return n === -1 || n === 0 || n === 1;
}
function valid(value: unknown): value is Command {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 9) return false;
  const c = value as Command;
  return (
    Number.isInteger(c.seq) &&
    c.seq > 0 &&
    c.seq <= 0x7fffffff &&
    axis(c.forward) &&
    axis(c.right) &&
    Number.isFinite(c.yaw) &&
    Math.abs(c.yaw) <= Math.PI &&
    typeof c.aim === "boolean" &&
    typeof c.crouch === "boolean" &&
    typeof c.sprint === "boolean" &&
    typeof c.dodge === "boolean"
  );
}

export class KillChain {
  private deadline = -1;
  private count = 0;
  private window = 0;
  total = 0;
  paid = 0;
  record(tick: number, sniper = false, wallet?: Wallet) {
    if (tick > this.deadline) this.count = this.total = 0;
    const previous = this.count;
    this.count = Math.min(previous + 1, Math.floor(Number.MAX_SAFE_INTEGER / 2) - 30);
    this.window = chainWindow(sniper);
    this.deadline = tick + this.window;
    this.paid = wallet?.earn(chainBonus(this.count) - chainBonus(previous)) ?? 0;
    this.total += this.paid;
    return this.count;
  }
  view(tick: number) {
    if (this.count < 2 || tick > this.deadline) return;
    return {
      count: this.count,
      remaining: this.deadline - tick,
      window: this.window,
      total: this.total,
      paid: this.paid,
    };
  }
}
class Body {
  chain = new KillChain();
  state = spawn();
  life: Life = "alive";
  bleed = 0;
  revive = 0;
  protection = 0;
  holding = false;
  god = false;
  stun = 0;
  immunity = 0;
  burn = 0;
  combat = new Combat();
  waveStart = { ...this.combat.score };
  summary?: Snapshot["players"][string]["summary"];
  selfDelay = 0;

  ack = 0;
  latest = 0;
  received = -Infinity;
  held = neutral;
  edge = false;
  pressed = false;

  // One pending sample. Coalesce movement but preserve one rising edge until consumed.
  accept(command: Command, now: number) {
    if (command.seq <= this.latest) return false;
    this.latest = command.seq;
    this.received = now;
    this.edge ||= command.dodge && !this.pressed && !this.state.dodgeLeft;
    this.pressed = command.dodge;
    this.held = { ...command, dodge: false };
    return true;
  }
  clear() {
    this.received = -Infinity;
    this.held = neutral;
    this.edge = this.pressed = false;
  }
  tick(now: number, difficulty: Difficulty) {
    if (now - this.received >= config.staleMs) this.clear();
    simulate(
      this.state,
      this.edge ? { ...this.held, dodge: true } : this.held,
      undefined,
      this.combat.state.levels,
      difficulty,
      this.combat.state.weapon,
      !!this.combat.state.effects?.adrenaline,
    );
    this.ack = this.latest;
    this.edge = false;
  }
}

// Park-Miller stream for gameplay rolls. Identity and session tokens use separate crypto.
export function gameplayRandom(seed = randomInt(1, 2147483647)) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
export class Simulation {
  private bodies = new Map<string, Body>();
  readonly waves: Waves;
  readonly field: Field;
  private pickups: NonNullable<Frame["pickups"]> = [];
  private random: () => number;
  private combatRandom: () => number;
  private previousTick = 0;
  private tickIntervalMs = 0;
  private timing = { steps: 0, elapsedMs: 0, stepMs: 0, catchUp: 0 };
  constructor(rules?: Rules, random = gameplayRandom()) {
    this.waves = new Waves(rules, random);
    this.random = random;
    this.field = new Field(random);
    this.combatRandom = rules?.combatRandom ?? random;
  }
  get over() {
    return this.waves.run.phase === "over";
  }
  alive(id: string) {
    return !this.over && this.bodies.get(id)?.life === "alive";
  }
  private canShop(id: string) {
    const body = this.bodies.get(id);
    return (
      !!body && this.alive(id) && !!body.combat.state.health && !body.stun && inShop(body.state)
    );
  }
  private validateShoppers() {
    for (const id of this.waves.run.shopping ?? [])
      if (!this.canShop(id)) this.waves.shop(id, false);
  }
  shop(id: string, round: number, wave: number, open: unknown) {
    if (
      round !== this.round ||
      wave !== this.waves.run.wave ||
      typeof open !== "boolean" ||
      !this.bodies.has(id) ||
      (open && !this.canShop(id))
    )
      return false;
    this.waves.shop(id, open);
    return true;
  }
  ready(id: string, round: number, wave: number) {
    return this.round === round && this.alive(id) && this.waves.ready(id, wave);
  }
  private eliminations: NonNullable<Frame["eliminations"]> = [];
  private shots = new Map<string, Shot[]>();
  private last = 0;
  private fraction = 0;
  tick = 0;
  round = 0;
  private roundStart = 0;

  onBoundary?: (boundary: Boundary) => void;
  private exportBoundary(body: Body): Boundary {
    const { x, z, yaw, stamina, exhausted, regenDelay } = body.state;
    const { ticks, completed } = this.waves.run;
    return {
      ticks,
      completed,
      position: {
        x,
        z,
        yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
        stamina,
        exhausted,
        regenDelay,
      },
      combat: structuredClone(body.combat.state),
      balance: body.combat.wallet.balance,
      score: { ...body.combat.score },
    };
  }
  onTeamBoundary?: (players: Boundary[], remaining: number) => void;
  boundaries() {
    return Array.from(this.bodies.values(), (body) => this.exportBoundary(body));
  }
  private importBoundary(body: Body, saved: Boundary) {
    this.tick = saved.ticks;
    Object.assign(body.state, saved.position, { tick: this.tick });
    body.combat.state = structuredClone(saved.combat);
    body.combat.wallet.balance = saved.balance;
    Object.assign(body.combat.score, saved.score);
  }
  start(
    ids: string[],
    now: number,
    difficulty: Difficulty = "normal",
    saved?: Boundary,
    team?: Boundary[],
    remaining?: number,
  ) {
    if (!this.round) {
      ids.forEach((id, index) => {
        const body = new Body();
        body.combat.state.reserve = openingReserve[difficulty];
        // Keep solo centered and distribute co-op in the clear approach to the cabin.
        body.state.x += (index - (ids.length - 1) / 2) * 1.6;
        const boundary = ids.length === 1 ? saved : team?.[index];
        if (boundary) {
          this.importBoundary(body, boundary);
          const safe = (p: typeof body.state) =>
            grid("walker").reachable(p, spawn()) &&
            world.every(
              (s) =>
                s.bottom > 0 ||
                Math.abs(p.x - s.x) >= s.width / 2 + movement.radius - 1e-9 ||
                Math.abs(p.z - s.z) >= s.depth / 2 + movement.radius - 1e-9,
            ) &&
            Array.from(this.bodies.values()).every(
              (other) => distance(other.state, p) >= 2 * movement.radius,
            );
          if (!safe(body.state)) {
            // At most one other survivor can occupy either of the clear approach pads.
            for (const x of [-0.8, 0.8]) {
              const pad = { ...spawn(), x };
              if (safe(pad)) {
                body.state.x = x;
                body.state.z = pad.z;
                break;
              }
            }
          }
        }
        this.bodies.set(id, body);
      });
      this.waves.run.difficulty = difficulty;
      const boundary = saved ?? team?.[0];
      if (boundary)
        this.waves.restore(
          boundary.completed,
          boundary.ticks,
          difficulty,
          ids.length === 1,
          // Solo v2 had no stored clock and resumed with the old full break.
          remaining ?? saved?.remaining ?? (saved ? 900 : undefined),
        );
      else this.waves.begin(this.bodies);
    }
    this.clearInput();
    this.round++;
    this.roundStart = this.tick;
    this.last = this.previousTick = now;
    if (this.waves.development) this.timing = { steps: 0, elapsedMs: 0, stepMs: 0, catchUp: 0 };
    this.fraction = 0;
  }
  clearInput() {
    for (const id of this.waves.run.shopping ?? []) this.waves.shop(id, false);
    this.eliminations = [];
    this.shots.clear();
    this.pickups = [];
    for (const body of this.bodies.values()) {
      body.clear();
      body.state.crouched = false;
      body.state.zoom = 0;
      body.state.aiming = false;
      body.combat.clear();
      body.holding = false;
      body.latest = body.ack;
    }
  }
  input(id: string, command: unknown, now: number) {
    if (
      !this.alive(id) ||
      this.bodies.get(id)?.stun ||
      !valid(command) ||
      command.round !== this.round
    )
      return false;
    if (
      this.savedPlayers &&
      (command.forward ||
        command.right ||
        command.aim ||
        command.sprint ||
        command.crouch ||
        command.dodge ||
        Math.abs(command.yaw - Math.PI / 2) > 1e-6)
    )
      return false;
    return this.bodies.get(id)?.accept(command, now) ?? false;
  }
  combat(id: string, value: unknown, sessionId: string, now: number) {
    return (
      this.alive(id) &&
      !this.bodies.get(id)?.stun &&
      (this.bodies.get(id)?.combat.accept(value, sessionId, this.round, this.tick, now) ?? false)
    );
  }
  transact(id: string, value: unknown, sessionId: string): Receipt {
    const body = this.bodies.get(id);
    if (!body || body.stun || !this.alive(id)) return "unavailable";
    return transact(
      body.combat,
      body.state,
      value,
      sessionId,
      this.round,
      (other) => (this.alive(other) ? this.bodies.get(other)?.combat : undefined),
      this.bodies.size === 1,
      this.waves.run.difficulty,
      this.waves.run.wave,
      this.waves.run.phase,
    );
  }
  private savedPlayers?: Map<string, Body>;
  stage(host: string, stage: import("../shared/benchmark.ts").Stage) {
    this.savedPlayers ??= this.bodies;
    const ids = [...this.savedPlayers.keys()];
    this.bodies = new Map(
      ids.map((id, i) => {
        const body = new Body();
        body.god = true;
        body.state.x += (i - (ids.length - 1) / 2) * 1.6;
        body.state.yaw = Math.PI / 2;
        body.state.tick = this.tick;
        return [id, body];
      }),
    );
    this.develop(host, { type: "reset" });
    this.develop(host, { type: "time", value: stage.time });
    this.develop(host, { type: "attacks", value: stage.ai === "attacking" });
    this.develop(host, { type: "frozen", value: stage.ai === "frozen" });
    const { placement, seed, bosses, species, count } = stage;
    if (bosses)
      this.develop(host, { type: "spawn", species: "boss", count: bosses, placement, seed });
    if (count > bosses)
      this.develop(host, { type: "spawn", species, count: count - bosses, placement, seed });
  }
  endStages(host: string) {
    if (this.savedPlayers) this.bodies = this.savedPlayers;
    this.savedPlayers = undefined;
    for (const body of this.bodies.values()) body.state.tick = this.tick;
    this.develop(host, { type: "reset" });
  }
  private parked = 0;
  develop(host: string, op: Operation): DevelopmentResult {
    const w = this.waves,
      r = w.run;
    w.development ??= testDefaults();
    const d = w.development;
    delete d.deaths;
    const origin = this.bodies.get(host)?.state;
    if (!origin) throw Error("Missing host");
    if (r.phase === "intermission") {
      r.phase = "active";
      r.intermission = 0;
      r.ready = [];
      delete r.restarting;
      delete r.shopping;
      r.killed = r.total = 0;
    }
    let result: DevelopmentResult = { ok: true, message: "Applied." };
    switch (op.type) {
      case "time":
        d.time = op.value;
        break;
      case "automatic":
      case "attacks":
      case "frozen":
        d[op.type] = op.value;
        break;
      case "spawn":
        result = spawnTest(w, [...this.bodies.values()], origin, w.rules, op);
        break;
      case "kill":
        for (const e of w.active) e.health = 0;
        w.removeDead();
        d.deaths = true;
        break;
      case "reset":
      case "clear":
        w.active = [];
        w.hazards = [];
        r.killed = 0;
        d.revision++;
        if (op.type === "reset") {
          Object.assign(d, testDefaults(), { revision: d.revision });
          delete d.time;
          this.field.clearCombat();
          this.field.clearLoot();
          this.clearInput();
        }
        break;
    }
    if (!d.automatic) {
      this.parked += r.pending;
      r.pending = 0;
    } else {
      r.pending += this.parked;
      this.parked = 0;
    }
    r.total = r.killed + r.pending + w.active.length;
    r.bossWave = w.active.some((e) => e.type === "boss");
    return result;
  }
  modify(command: AdminCommand) {
    if (
      !command ||
      Object.keys(command).length !== 3 ||
      !Number.isSafeInteger(command.value) ||
      this.over
    )
      return false;
    const { target, type, value } = command;
    const body = this.bodies.get(target);
    if (!body) return false;
    const state = body.combat.state;
    const limits = maximum(state.levels);
    switch (type) {
      case "skip":
      case "wave": {
        if (type === "skip" && (this.waves.run.phase !== "active" || value !== 0)) return false;
        const wave = type === "skip" ? this.waves.run.wave + 1 : value;
        if (wave < 1 || wave > 100) return false;
        this.clearInput();
        this.field.clearCombat();
        this.field.clearLoot();
        for (const p of this.bodies.values()) {
          p.chain = new KillChain();
          p.summary = undefined;
          p.selfDelay = 0;
          p.waveStart = { ...p.combat.score };
          p.burn = p.stun = p.immunity = p.revive = 0;
          if (p.life !== "alive") {
            p.life = "alive";
            p.state = spawn(p.combat.state.levels);
            p.bleed = 0;
            p.combat.state.health = maximum(p.combat.state.levels).health;
          }
        }
        this.parked = 0;
        if (this.waves.development) this.waves.development.automatic = true;
        this.waves.jump(this.bodies, wave);
        break;
      }
      case "money":
        if (value < 1 || value > 100000 || body.combat.wallet.balance + value > economy.limit)
          return false;
        body.combat.wallet.balance += value;
        break;
      case "health":
        if (value !== 0 || !this.alive(target)) return false;
        state.health = limits.health;
        state.healingCredit = 0;
        break;
      case "armor":
        if (value !== 0) return false;
        state.armor = limits.armor;
        break;
      case "ammo":
        if (value !== 0) return false;
        for (const slot of slots(state)) {
          const def = effective(slot.weapon, state.levels, state.reserveLevels?.[slot.weapon]);
          slot.magazine = def.capacity;
          slot.reserve = Math.max(
            slot.weapon === "pistol" ? openingReserve[this.waves.run.difficulty] : 0,
            def.reserve,
          );
        }
        state.reload = 0;
        break;
      case "god":
        if (value !== 0 || !this.alive(target)) return false;
        body.god = !body.god;
        break;
      default:
        return false;
    }
    return true;
  }
  rescueState(id: string) {
    const player = this.bodies.get(id);
    return {
      holding: player?.holding,
      life: player?.life,
      progress: Math.max(0, ...Array.from(this.bodies.values(), (b) => b.revive)),
    };
  }
  private canReach(helper: Body, target: Body) {
    return (
      helper.life === "alive" &&
      !helper.stun &&
      target.life === "downed" &&
      distance(helper.state, target.state) <= rescue.range &&
      visible(helper.state, target.state)
    );
  }

  // Reliable edges are independent of the render-driven movement stream.
  revive(id: string, round: number, wave: number, held: unknown) {
    const run = this.waves.run;
    const helper = this.bodies.get(id);
    if (
      helper?.life !== "alive" ||
      run.phase !== "active" ||
      round !== this.round ||
      wave !== run.wave ||
      typeof held !== "boolean"
    )
      return false;
    const target = [...this.bodies.values()].find((p) => p.life === "downed");
    if (!target || (held && !this.canReach(helper, target))) return false;
    helper.holding = held;
    if (!held) target.revive = 0;
    return true;
  }

  private killed(enemy: Walker, id: string, head = false, sniper = false) {
    const owner = this.bodies.get(id);
    if (owner) {
      const streak =
        owner.life === "dead" ? 1 : owner.chain.record(this.tick, sniper, owner.combat.wallet);
      if (this.eliminations.length >= (this.waves.development ? testCapacity : activeCaps.coop))
        this.eliminations.shift();
      this.eliminations.push({
        id: enemy.id,
        owner: id,
        streak,
        ...(streak >= 2 ? { paid: owner.chain.paid, total: owner.chain.total } : {}),
        ...(head ? { head: true } : {}),
        ...(enemy.type === "boss" ? { boss: true } : {}),
      });
    }
    reward(enemy, id, this.bodies);
    this.field.drop(enemy, this.random(), enemy.type === "boss");
  }
  private afterDamage() {
    // All strikes and pools for this tick are resolved, but the wipe is not committed yet.
    for (const body of this.bodies.values()) {
      if (body.protection) body.protection--;
      const state = body.combat.state;
      if (this.bodies.size !== 1 || state.health) continue;
      if (state.selfRevive) {
        state.selfRevive = false;
        body.selfDelay = selfRevive.delay;
        return true;
      }
      if (body.selfDelay) {
        if (--body.selfDelay) return true;
        body.life = "alive";
        body.bleed = 0;
        state.health = Math.round(maximum(state.levels).health * selfRevive.health);
        body.protection = selfRevive.protection;
        body.combat.score.selfRevives++;
      }
    }
  }
  private removeEffects(body: Body) {
    const state = body.combat.state;
    if (state.effects?.rapidFire) state.credit = 0;
    delete state.effects;
  }
  private resolveLives() {
    // All incoming damage resolves before rescue. Bleed-out wins a tie.
    for (const body of this.bodies.values()) {
      if (this.over || (!body.combat.state.health && body.life === "alive")) {
        body.combat.incapacitate();
        body.stun = body.immunity = body.burn = 0;
        body.state.crouched = false;
        body.state.aiming = false;
        body.state.zoom = 0;
        body.state.dodgeLeft = 0;
        body.state.mode = "idle";
      }
      if (body.combat.state.health) continue;
      if (this.over || (body.life === "downed" && !--body.bleed)) {
        if (body.life !== "dead") {
          body.combat.score.deaths++;
          body.chain = new KillChain();
          this.removeEffects(body);
        }
        body.life = "dead";
        body.bleed = body.revive = 0;
      } else if (body.life === "alive") {
        body.life = "downed";
        body.bleed =
          body.selfDelay || rescue.bleedSeconds[this.waves.run.difficulty] * config.targetHz;
        body.clear();
      }
    }
    for (const helper of this.bodies.values()) {
      if (helper.holding && ![...this.bodies.values()].some((p) => this.canReach(helper, p)))
        helper.holding = false;
    }
    for (const target of this.bodies.values()) {
      if (target.life !== "downed") continue;
      const helper = [...this.bodies.values()].find((p) => this.canReach(p, target));
      if (!helper?.holding) {
        // Wait for the first fresh sample on resume, without crediting idle ticks.
        if (
          helper &&
          helper.received === -Infinity &&
          this.tick - this.roundStart <= (config.staleMs * config.targetHz) / 1000
        )
          continue;
        target.revive = 0;
      } else if (++target.revive === rescue.hold) {
        target.life = "alive";
        target.bleed = target.revive = 0;
        target.protection = rescue.protection;
        target.combat.state.health = Math.round(
          maximum(target.combat.state.levels).health * rescue.health,
        );
        helper.holding = false;
        helper.combat.score.revives++;
      }
    }
  }
  update(now: number) {
    const elapsed = Math.min(
      config.catchUpTicks / config.targetHz,
      Math.max(0, now - this.last) / 1000,
    );
    this.last = now;
    const previous = this.tick;
    this.fraction = advance(this.fraction, elapsed, () => {
      if (this.over) return;
      const start = this.waves.development ? performance.now() : 0;
      this.tick++;
      const phase = this.waves.run.phase;
      const difficulty = this.waves.run.difficulty;
      this.field.step(
        this.bodies,
        this.waves.active,
        (enemy, id) => this.killed(enemy, id),
        difficulty === "hard" || difficulty === "nightmare",
        (pickup) => {
          if (this.pickups.length >= activeCaps.coop) this.pickups.shift();
          this.pickups.push(pickup);
        },
      );
      for (const [id, body] of this.bodies) {
        if (!this.alive(id) || !body.combat.state.health) continue;
        if (body.stun) {
          body.clear();
          body.combat.stop();
          body.holding = false;
          body.state.mode = "idle";
          body.state.dodgeLeft = 0;
          body.state.tick++;
          if (!--body.stun) body.immunity = grenades.shock.immunity;
          continue;
        }
        if (body.immunity) body.immunity--;
        body.tick(now, this.waves.run.difficulty);
        const shot = body.combat.step(
          id,
          body.state,
          this.waves.active,
          now,
          this.combatRandom,
          (enemy, head, sniper) => this.killed(enemy, id, head, sniper),
          (intent) => {
            if (phase === "active") this.field.launch(id, body.state, body.combat.state, intent);
          },
          this.waves.run.difficulty,
        );
        if (shot) {
          const shots = this.shots.get(id) ?? [];
          // Preserve hits across catch-up ticks. Coalesce consecutive misses.
          if (shots.length && !shots.at(-1)?.hit) shots.pop();
          if (shots.length < config.catchUpTicks) shots.push(shot);
          this.shots.set(id, shots);
        }
      }
      if (phase === "active")
        for (const body of this.bodies.values()) tickEffects(body.combat.state);
      if (phase === "intermission" && this.waves.run.shopping) this.validateShoppers();
      this.waves.step(
        this.bodies,
        () => {
          this.field.clearCombat();
          for (const [id, body] of this.bodies) {
            body.chain = new KillChain();
            const respawn = !this.alive(id) || !body.combat.state.health;
            body.combat.wallet.complete(this.waves.run.completed, respawn);
            const score = body.combat.score,
              start = body.waveStart;
            body.summary = {
              earnings: score.earnings - start.earnings,
              kills: score.kills - start.kills,
              assists: score.assists - start.assists,
              damage: Math.round((score.damage - start.damage) * 100) / 100,
            };
            if (respawn) {
              this.removeEffects(body);
              body.combat.incapacitate();
              body.clear();
              if (body.life !== "dead") body.combat.score.deaths++;
              const limits = maximum(body.combat.state.levels);
              body.combat.state.health = Math.round(limits.health * economy.respawn.health);
              body.combat.state.armor = Math.round(limits.armor * economy.respawn.armor);
              body.life = "alive";
              body.state = spawn(body.combat.state.levels);
              // The cabin approach is clear. Choose the side away from the survivor.
              body.state.x = [...this.bodies.values()].some((p) => p !== body && p.state.x > 0)
                ? -0.8
                : 0.8;
            }
            body.stun = body.immunity = body.burn = 0;
            body.bleed = body.revive = 0;
            if (this.bodies.size > 1) body.protection = 0;
            else this.onBoundary?.(this.exportBoundary(body));
          }
          // Both wallets and any respawns must precede the single export.
          this.onTeamBoundary?.(this.boundaries(), this.waves.run.intermission);
        },
        () => this.afterDamage(),
      );
      if (phase === "intermission" && this.waves.run.phase === "active") {
        this.field.clearLoot();
        for (const body of this.bodies.values()) {
          body.summary = undefined;
          body.waveStart = { ...body.combat.score };
        }
      }
      if (this.over) {
        this.field.clearCombat();
        this.field.clearLoot();
      }
      this.resolveLives();
      if (this.waves.development) this.timing.stepMs += performance.now() - start;
      if (phase === "active" && this.waves.run.shopping) this.validateShoppers();
    });
    if (this.tick !== previous) {
      if (this.waves.development) {
        this.timing.steps += this.tick - previous;
        this.timing.elapsedMs += now - this.previousTick;
        this.timing.catchUp += this.tick - previous - 1;
      }
      this.tickIntervalMs = (now - this.previousTick) / (this.tick - previous);
      this.previousTick = now;
    }
  }
  frame(sessionId: string): Frame {
    const frame: Frame = this.snapshot(sessionId);
    if (this.pickups.length) {
      frame.pickups = this.pickups;
      this.pickups = [];
    }
    if (this.eliminations.length) {
      frame.eliminations = this.eliminations;
      this.eliminations = [];
    }
    if (this.shots.size) {
      frame.shots = [...this.shots.values()].flat();
      this.shots.clear();
    }
    return frame;
  }
  snapshot(sessionId: string): Snapshot {
    const players: Snapshot["players"] = {};
    for (const [id, body] of this.bodies)
      players[id] = {
        state: { ...body.state },
        ack: body.ack,
        chain: body.chain.view(this.tick),
        combatAck: body.combat.ack,
        ...(body.combat.recoil.pitch || body.combat.recoil.heat
          ? { recoil: { ...body.combat.recoil } }
          : {}),
        combat: {
          ...body.combat.state,
          ...(body.combat.state.effects ? { effects: { ...body.combat.state.effects } } : {}),
          levels: { ...body.combat.state.levels },
          ...(body.combat.state.locker
            ? { locker: body.combat.state.locker.map((slot) => ({ ...slot })) }
            : {}),
          ...(body.combat.state.reserveLevels
            ? { reserveLevels: { ...body.combat.state.reserveLevels } }
            : {}),
          grenades: { ...body.combat.state.grenades },
          ...(body.combat.state.stowed ? { stowed: { ...body.combat.state.stowed } } : {}),
        },
        ...(body.summary ? { summary: { ...body.summary } } : {}),
        balance: body.combat.wallet.balance,
        score: { ...body.combat.score },
        alive: this.alive(id),
        life: body.life,
        ...(body.stun ? { stun: body.stun } : {}),
        ...(body.god ? { god: true } : {}),
        bleed: body.bleed,
        revive: body.revive,
        protection: body.protection,
        canRevive: [...this.bodies.values()].some((p) => this.canReach(body, p)),
      };
    // Every telegraph is visible on the ground. Highlight the next impact in the HUD.
    let warning: Walker | undefined;
    for (const enemy of this.waves.active)
      if (enemy.type === "boss" && enemy.windup && (!warning || enemy.windup < warning.windup))
        warning = enemy;
    return {
      sessionId,
      ...(this.waves.development ? { timing: { ...this.timing } } : {}),
      tickIntervalMs: Math.round(this.tickIntervalMs * 100) / 100,
      round: this.round,
      tick: this.tick,
      players,
      enemies: this.waves.active.map(pack),
      ...this.field.snapshot(),
      hazards: this.waves.hazards.map((zone) => ({ ...zone })),
      bossWindup: warning?.windup ?? 0,
      ...(warning ? { warningBoss: warning.id } : {}),
      run: {
        ...this.waves.run,
        ...(this.waves.run.shopping ? { shopping: [...this.waves.run.shopping] } : {}),
        ready: [...this.waves.run.ready],
      },
    };
  }
}
