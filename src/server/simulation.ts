import { config } from "../shared/config.ts";
import { pack } from "../shared/enemies.ts";
import { advance, simulate, spawn } from "../shared/movement.ts";
import type { Command, Frame, Shot, Snapshot } from "../shared/protocol.ts";
import { Combat } from "./combat.ts";
import { Supplies } from "./supplies.ts";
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
  alive = true;
  combat = new Combat();
  supplies = new Supplies();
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
    return !this.over && !!this.bodies.get(id)?.alive;
  }
  ready(id: string, round: number, wave: number) {
    return this.round === round && this.alive(id) && this.waves.ready(id, wave);
  }
  private shots = new Map<string, Shot>();
  private last = 0;
  private fraction = 0;
  tick = 0;
  round = 0;

  start(ids: string[], now: number) {
    if (!this.round) {
      ids.forEach((id, index) => {
        const body = new Body();
        // Keep solo centered and distribute co-op in the clear approach to the cabin.
        body.state.x += (index - (ids.length - 1) / 2) * 1.6;
        this.bodies.set(id, body);
      });
      this.waves.begin(this.bodies);
    }
    this.clearInput();
    this.round++;
    this.last = now;
    this.fraction = 0;
  }
  clearInput() {
    this.shots.clear();
    for (const body of this.bodies.values()) {
      body.clear();
      body.combat.clear();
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
        const shot = body.combat.step(id, body.state, this.waves.active, now, this.random);
        if (shot) this.shots.set(id, shot);
        body.supplies.step(body.combat.state);
      }
      this.waves.step(this.bodies, () => {
        for (const [id, body] of this.bodies) {
          if (!this.alive(id)) {
            body.alive = true;
            body.state = spawn();
            // The cabin approach is clear. Choose the side away from the survivor.
            body.state.x = [...this.bodies.values()].some((p) => p !== body && p.state.x > 0)
              ? -0.8
              : 0.8;
          }
          body.supplies.refill(body.combat.state);
        }
      });
      for (const body of this.bodies.values()) {
        if (body.alive && !body.combat.state.health) {
          body.alive = false;
          body.clear();
          body.state.mode = "idle";
          body.state.aiming = false;
          body.state.dodgeLeft = 0;
        }
      }
    });
  }
  frame(sessionId: string): Frame {
    const frame: Frame = this.snapshot(sessionId);
    if (this.shots.size) {
      frame.shots = [...this.shots.values()];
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
        combat: { ...body.combat.state },
        score: { ...body.combat.score },
        alive: this.alive(id),
      };
    return {
      sessionId,
      round: this.round,
      tick: this.tick,
      players,
      enemies: this.waves.active.map(pack),
      run: { ...this.waves.run, ready: [...this.waves.run.ready] },
    };
  }
}
