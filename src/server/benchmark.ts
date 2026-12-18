import { type Stage, scheduledMs, type Transition } from "../shared/benchmark.ts";
import type { Simulation } from "./simulation.ts";

// A single non-transferable plan. No client-supplied stage parameters after approval.
export class Benchmark {
  readonly owner: string;
  readonly host: string;
  readonly list: Stage[];
  readonly deadline: number;
  readonly simulation: Simulation;
  index = 0;
  round: number;
  running = false;
  stageDeadline = 0;
  private earliestNext = 0;
  constructor(owner: string, host: string, list: Stage[], simulation: Simulation, now: number) {
    this.owner = owner;
    this.host = host;
    this.list = list;
    this.simulation = simulation;
    this.round = simulation.round;
    this.deadline = now + scheduledMs(list) + 45000 * list.length;
    this.prepare(now);
  }
  private prepare(now: number) {
    const stage = this.list[this.index];
    if (!stage) throw Error("Invalid stage");
    this.running = false;
    this.stageDeadline = now + 30000;
    this.simulation.stage(this.host, stage);
  }
  expired(now: number) {
    return (
      now >= this.deadline ||
      now >= this.stageDeadline ||
      this.simulation.round !== this.round ||
      this.simulation.over
    );
  }
  advance(request: Transition, now: number) {
    const stage = this.list[this.index];
    if (
      !stage ||
      !request ||
      Object.keys(request).length !== 4 ||
      request.round !== this.round ||
      request.index !== this.index
    )
      return;
    if (request.type === "stop") return "end";
    if (
      !this.running &&
      request.type === "go" &&
      this.simulation.waves.active.length === stage.count
    ) {
      this.running = true;
      this.simulation.start([], now);
      this.round = this.simulation.round;
      this.earliestNext = now + scheduledMs([stage]);
      this.stageDeadline = this.earliestNext + 15000;
      return "running";
    }
    if (this.running && request.type === "next" && now >= this.earliestNext) {
      if (++this.index === this.list.length) return "end";
      this.prepare(now);
      return "paused";
    }
  }
}
