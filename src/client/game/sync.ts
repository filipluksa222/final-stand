import type { Weapon } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import type { Effects, Levels } from "../../shared/equipment.ts";
import {
  angleDelta,
  movement,
  type PlayerInput,
  type PlayerState,
  simulate,
  spawn,
} from "../../shared/movement.ts";
import type { Command, Difficulty, Snapshot } from "../../shared/protocol.ts";
import { move, world } from "../../shared/world.ts";

type Sample = Pick<Snapshot["players"][string], "state" | "ack"> & {
  combat?: { effects?: Effects; levels: Levels; weapon?: Weapon };
};

export class Prediction {
  state = spawn();
  private levels?: Levels;
  difficulty: Difficulty = "normal";
  private weapon?: Weapon;
  private adrenaline = 0;
  activeCombat = true;
  private advance(command: Command) {
    simulate(
      this.state,
      command,
      world,
      this.levels,
      this.difficulty,
      this.weapon,
      this.adrenaline > 0,
    );
    if (this.activeCombat && this.adrenaline) this.adrenaline--;
  }
  private velocity = { x: 0, z: 0 };
  get offset() {
    return Math.hypot(this.correction.x, this.correction.z);
  }
  private previous = spawn();
  private pending: Command[] = [];
  private seq = 0;
  private correction = { x: 0, z: 0, yaw: 0 };
  private overflow = false;

  reset({ state, ack, combat }: Sample) {
    this.levels = combat?.levels;
    this.weapon = combat?.weapon;
    this.adrenaline = combat?.effects?.adrenaline ?? 0;
    this.velocity.x = this.velocity.z = 0;
    this.state = { ...state };
    this.previous = { ...state };
    this.seq = ack;
    this.pending = [];
    this.overflow = false;
    this.correction = { x: 0, z: 0, yaw: 0 };
  }
  predict(input: PlayerInput, round: number) {
    const command = { ...input, yaw: angleDelta(0, input.yaw), seq: ++this.seq, round };
    if (this.pending.length === config.historyLimit) {
      this.pending = [];
      this.overflow = true;
    }
    this.pending.push(command);
    Object.assign(this.previous, this.state);
    this.advance(command);
    return command;
  }
  reconcile(sample: Sample) {
    if (this.overflow) {
      const seq = this.seq;
      this.reset(sample);
      this.seq = Math.max(this.seq, seq);
      return;
    }
    let consumed = 0;
    for (const command of this.pending) {
      if (command.seq > sample.ack) break;
      consumed++;
    }
    if (consumed) this.pending.splice(0, consumed);
    const old = this.state;
    this.levels = sample.combat?.levels;
    this.weapon = sample.combat?.weapon;
    this.adrenaline = sample.combat?.effects?.adrenaline ?? 0;
    this.state = { ...sample.state };
    for (const command of this.pending) this.advance(command);
    const dx = old.x - this.state.x,
      dz = old.z - this.state.z;
    const dyaw = angleDelta(this.state.yaw, old.yaw);
    const shift = this.correction;
    shift.x += dx;
    shift.z += dz;
    shift.yaw += dyaw;
    // Facing changes must never discard position easing. Reset only on large displacements.
    if (Math.abs(shift.yaw) > 1) shift.yaw = 0;
    if (this.offset > 1.5) {
      this.velocity.x = this.velocity.z = 0;
      this.correction = { x: 0, z: 0, yaw: 0 };
      Object.assign(this.previous, this.state);
    } else {
      this.previous.x -= dx;
      this.previous.z -= dz;
      this.previous.yaw -= dyaw;
    }
  }
  visual(alpha: number, dt: number) {
    const p = this.state,
      shift = this.correction;
    // Critically damp the presentation offset. Retain velocity across opposite one-tick
    // corrections from coalesced input, without changing simulation or collision state.
    // 8/s trades a longer settling tail for less velocity ripple after short stalls.
    const rate = 8,
      decay = Math.exp(-rate * dt);
    const vx = (this.velocity.x + rate * shift.x) * dt,
      vz = (this.velocity.z + rate * shift.z) * dt;
    this.velocity.x = (this.velocity.x - rate * vx) * decay;
    this.velocity.z = (this.velocity.z - rate * vz) * decay;
    shift.x = (shift.x + vx) * decay;
    shift.z = (shift.z + vz) * decay;
    shift.yaw *= Math.exp(-14 * dt);
    const position = { x: p.x, z: p.z };
    // Keep visual easing on the same side of walls as the reconciled body.
    move(
      position,
      (this.previous.x - p.x) * (1 - alpha) + shift.x,
      (this.previous.z - p.z) * (1 - alpha) + shift.z,
      movement.radius,
      world,
    );
    return {
      ...position,
      yaw: p.yaw + angleDelta(p.yaw, this.previous.yaw) * (1 - alpha) + shift.yaw,
    };
  }
}

export class RemoteBuffer<S extends Pick<PlayerState, "tick" | "x" | "z" | "yaw"> = PlayerState> {
  private states: S[] = [];
  private offset = 0;
  private cursor = 0;
  push(state: S, now: number) {
    const last = this.states.at(-1);
    if (last && state.tick <= last.tick) return;
    // Estimate server time from the least delayed samples. Slowly adjust for drift.
    const offset = state.tick - (now * config.targetHz) / 1000;
    if (
      !last ||
      state.tick - last.tick > config.bufferLimit ||
      Math.hypot(state.x - last.x, state.z - last.z) > 3.1
    ) {
      this.states = [];
      this.offset = offset;
      this.cursor = state.tick;
    } else this.offset = Math.max(offset, this.offset - 0.01);
    this.states.push({ ...state });
    if (this.states.length > config.bufferLimit) this.states.shift();
  }
  sample(now: number) {
    const latest = this.states.at(-1);
    if (!latest) return;
    const target = ((now - config.interpolationMs) * config.targetHz) / 1000 + this.offset;
    this.cursor = Math.max(this.cursor, Math.min(target, latest.tick));
    while (this.states[1] && this.states[1].tick <= this.cursor) this.states.shift();
    const [a, b] = this.states;
    if (!a) return;
    if (!b) return { ...a };
    const t = Math.max(0, (this.cursor - a.tick) / (b.tick - a.tick));
    return {
      ...a,
      ...("zoom" in a && "zoom" in b && typeof a.zoom === "number" && typeof b.zoom === "number"
        ? { zoom: a.zoom + (b.zoom - a.zoom) * t }
        : {}),
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      yaw: a.yaw + angleDelta(a.yaw, b.yaw) * t,
    };
  }
}

// Presentation only. Both predicted and buffered actors use the confirmed shot ray.
export class ShotFacing {
  private start = -Infinity;
  private from = 0;
  private target = 0;
  private shown?: number;
  fire(yaw: number, now: number) {
    // A burst can refresh the hold without restarting the unfinished turn.
    if (now - this.start < 100) return;
    this.from = this.shown ?? yaw;
    this.target = yaw;
    this.start = now;
  }
  reset(yaw: number) {
    this.start = -Infinity;
    this.shown = yaw;
  }
  sample(base: number, now: number) {
    if (this.shown === undefined) this.reset(base);
    const age = now - this.start;
    const ease = (ms: number, duration: number) => {
      const t = Math.max(0, Math.min(1, ms / duration));
      return t * t * (3 - 2 * t);
    };
    this.shown =
      age < 100
        ? this.from + angleDelta(this.from, this.target) * ease(age, 100)
        : age < 300
          ? this.target + angleDelta(this.target, base) * ease(age - 180, 120)
          : base;
    return this.shown;
  }
}
