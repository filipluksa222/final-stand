import { config } from "../../shared/config.ts";
import type { Levels } from "../../shared/equipment.ts";
import {
  angleDelta,
  movement,
  type PlayerInput,
  type PlayerState,
  simulate,
  spawn,
} from "../../shared/movement.ts";
import type { Command, Snapshot } from "../../shared/protocol.ts";
import { move, world } from "../../shared/world.ts";

type Sample = Pick<Snapshot["players"][string], "state" | "ack"> & { combat?: { levels: Levels } };

export class Prediction {
  state = spawn();
  private levels?: Levels;
  private previous = spawn();
  private pending: Command[] = [];
  private seq = 0;
  private correction = { x: 0, z: 0, yaw: 0 };
  private overflow = false;

  reset({ state, ack, combat }: Sample) {
    this.levels = combat?.levels;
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
    simulate(this.state, command, world, this.levels);
    return command;
  }
  reconcile(sample: Sample) {
    if (this.overflow) {
      const seq = this.seq;
      this.reset(sample);
      this.seq = Math.max(this.seq, seq);
      return;
    }
    this.pending = this.pending.filter((c) => c.seq > sample.ack);
    const old = this.state;
    this.levels = sample.combat?.levels;
    this.state = { ...sample.state };
    for (const command of this.pending) simulate(this.state, command, world, this.levels);
    const dx = old.x - this.state.x,
      dz = old.z - this.state.z;
    const dyaw = angleDelta(this.state.yaw, old.yaw);
    const shift = this.correction;
    shift.x += dx;
    shift.z += dz;
    shift.yaw += dyaw;
    if (Math.hypot(shift.x, shift.z) > 0.6 || Math.abs(shift.yaw) > 1) {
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
    const decay = Math.exp(-14 * dt);
    shift.x *= decay;
    shift.z *= decay;
    shift.yaw *= decay;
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
    if (!last || state.tick - last.tick > config.bufferLimit) {
      this.states = [];
      this.offset = offset;
      this.cursor = state.tick;
    } else this.offset = Math.max(offset, this.offset - 0.05);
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
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      yaw: a.yaw + angleDelta(a.yaw, b.yaw) * t,
    };
  }
}
