import { vitals } from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import { economy, type Receipt } from "../shared/economy.ts";
import { pack } from "../shared/enemies.ts";
import { advance, simulate, spawn } from "../shared/movement.ts";
import {
  type Command,
  type Difficulty,
  type Frame,
  type Life,
  rescue,
  type Shot,
  type Snapshot,
} from "../shared/protocol.ts";
import { Combat } from "./combat.ts";
import { reward, transact } from "./economy.ts";
import { distance, visible } from "./navigation.ts";
import { type Rules, Waves } from "./waves.ts";

const neutral = { forward: 0, right: 0, yaw: 0, aim: false, sprint: false, dodge: false };

function axis(n: unknown) {
  return n === -1 || n === 0 || n === 1;
}
function valid(value: unknown): value is Command {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 8) return false;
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
    typeof c.sprint === "boolean" &&
    typeof c.dodge === "boolean"
  );
}

class Body {
  state = spawn();
  life: Life = "alive";
  bleed = 0;
  revive = 0;
  protection = 0;
  holding = false;
  combat = new Combat();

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
  tick(now: number) {
    if (now - this.received >= config.staleMs) this.clear();
    simulate(this.state, this.edge ? { ...this.held, dodge: true } : this.held);
    this.ack = this.latest;
    this.edge = false;
  }
}

export class Simulation {
  private bodies = new Map<string, Body>();
  readonly waves: Waves;
  private random: () => number;
  constructor(rules?: Rules, random = Math.random) {
    this.waves = new Waves(rules, random);
    this.random = random;
  }
  get over() {
    return this.waves.run.phase === "over";
  }
  alive(id: string) {
    return !this.over && this.bodies.get(id)?.life === "alive";
  }
  ready(id: string, round: number, wave: number) {
    return this.round === round && this.alive(id) && this.waves.ready(id, wave);
  }
  private shots = new Map<string, Shot[]>();
  private last = 0;
  private fraction = 0;
  tick = 0;
  round = 0;
  private roundStart = 0;

  start(ids: string[], now: number, difficulty: Difficulty = "normal") {
    if (!this.round) {
      ids.forEach((id, index) => {
        const body = new Body();
        // Keep solo centered and distribute co-op in the clear approach to the cabin.
        body.state.x += (index - (ids.length - 1) / 2) * 1.6;
        this.bodies.set(id, body);
      });
      this.waves.run.difficulty = difficulty;
      this.waves.begin(this.bodies);
    }
    this.clearInput();
    this.round++;
    this.roundStart = this.tick;
    this.last = now;
    this.fraction = 0;
  }
  clearInput() {
    this.shots.clear();
    for (const body of this.bodies.values()) {
      body.clear();
      body.combat.clear();
      body.holding = false;
      body.latest = body.ack;
    }
  }
  input(id: string, command: unknown, now: number) {
    if (!this.alive(id) || !valid(command) || command.round !== this.round) return false;
    return this.bodies.get(id)?.accept(command, now) ?? false;
  }
  combat(id: string, value: unknown, sessionId: string, now: number) {
    return (
      this.alive(id) &&
      (this.bodies.get(id)?.combat.accept(value, sessionId, this.round, this.tick, now) ?? false)
    );
  }
  transact(id: string, value: unknown, sessionId: string): Receipt {
    const body = this.bodies.get(id);
    if (!body || !this.alive(id)) return "unavailable";
    return transact(body.combat, body.state, value, sessionId, this.round, (other) =>
      this.alive(other) ? this.bodies.get(other)?.combat : undefined,
    );
  }
  private canReach(helper: Body, target: Body) {
    return (
      helper.life === "alive" &&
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

  private resolveLives() {
    // All incoming damage resolves before rescue. Bleed-out wins a tie.
    for (const body of this.bodies.values()) {
      if (body.protection) body.protection--;
      if (this.over || !body.combat.state.health) body.combat.stop();
      if (body.combat.state.health) continue;
      if (this.over || (body.life === "downed" && !--body.bleed)) {
        body.life = "dead";
        body.bleed = body.revive = 0;
      } else if (body.life === "alive") {
        body.life = "downed";
        body.bleed = rescue.bleed;
        body.clear();
        body.state.mode = "idle";
        body.state.aiming = false;
        body.state.dodgeLeft = 0;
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
        target.combat.state.health = Math.round(vitals.health * rescue.health);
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
    this.fraction = advance(this.fraction, elapsed, () => {
      if (this.over) return;
      this.tick++;
      for (const [id, body] of this.bodies) {
        if (!this.alive(id)) continue;
        body.tick(now);
        const shot = body.combat.step(
          id,
          body.state,
          this.waves.active,
          now,
          this.random,
          (enemy) => reward(enemy, id, this.bodies),
        );
        if (shot) {
          const shots = this.shots.get(id) ?? [];
          // Preserve hits across catch-up ticks. Coalesce consecutive misses.
          if (shots.length && !shots.at(-1)?.hit) shots.pop();
          if (shots.length < config.catchUpTicks) shots.push(shot);
          this.shots.set(id, shots);
        }
      }
      this.waves.step(this.bodies, () => {
        for (const [id, body] of this.bodies) {
          const respawn = !this.alive(id) || !body.combat.state.health;
          body.combat.wallet.complete(this.waves.run.completed, respawn);
          if (respawn) {
            body.combat.stop();
            body.clear();
            Object.assign(body.combat.state, economy.respawn);
            body.life = "alive";
            body.state = spawn();
            // The cabin approach is clear. Choose the side away from the survivor.
            body.state.x = [...this.bodies.values()].some((p) => p !== body && p.state.x > 0)
              ? -0.8
              : 0.8;
          }
          body.bleed = body.revive = body.protection = 0;
        }
      });
      this.resolveLives();
    });
  }
  frame(sessionId: string): Frame {
    const frame: Frame = this.snapshot(sessionId);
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
        combat: {
          ...body.combat.state,
          ...(body.combat.state.stowed ? { stowed: { ...body.combat.state.stowed } } : {}),
        },
        balance: body.combat.wallet.balance,
        score: { ...body.combat.score },
        alive: this.alive(id),
        life: body.life,
        bleed: body.bleed,
        revive: body.revive,
        protection: body.protection,
        canRevive: [...this.bodies.values()].some((p) => this.canReach(body, p)),
      };
    return {
      sessionId,
      round: this.round,
      tick: this.tick,
      players,
      enemies: this.waves.active.map(pack),
      hazards: this.waves.hazards.map((zone) => ({ ...zone })),
      bossWindup: this.waves.active.find((e) => e.type === "boss")?.windup ?? 0,
      run: { ...this.waves.run, ready: [...this.waves.run.ready] },
    };
  }
}
