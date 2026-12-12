import { config } from "../shared/config.ts";
import { advance, simulate, spawn } from "../shared/movement.ts";
import type { Command, Snapshot } from "../shared/protocol.ts";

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
    }
    this.round++;
    this.last = now;
    this.fraction = 0;
    for (const body of this.bodies.values()) {
      body.clear();
      body.latest = body.ack;
    }
  }
  input(id: string, command: unknown, now: number) {
    if (!valid(command) || command.round !== this.round) return false;
    return this.bodies.get(id)?.accept(command, now) ?? false;
  }
  update(now: number) {
    const elapsed = Math.min(
      config.catchUpTicks / config.targetHz,
      Math.max(0, now - this.last) / 1000,
    );
    this.last = now;
    this.fraction = advance(this.fraction, elapsed, () => {
      this.tick++;
      for (const body of this.bodies.values()) body.tick(now);
    });
  }
  snapshot(sessionId: string): Snapshot {
    const players: Snapshot["players"] = {};
    for (const [id, body] of this.bodies) players[id] = { state: { ...body.state }, ack: body.ack };
    return { sessionId, round: this.round, tick: this.tick, players };
  }
}
