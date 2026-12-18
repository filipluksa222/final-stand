import { config } from "../../shared/config.ts";
import { type Behavior, type Enemy, enemies } from "../../shared/enemies.ts";
import type { Action, Ordinary } from "./enemyAssets.ts";

// Reference belt speed (m/s) and strike time (clip seconds) in the approved studies.
const gait = {
  walker: { action: "Walk", speed: 1.8, strike: 0.57 },
  runner: { action: "Run", speed: 4.5, strike: 7 / 24 },
  brute: { action: "Walk", speed: 1.5, strike: 0.75 },
  toxic: { action: "Walk", speed: 2.2, strike: 0.5 },
} as const;

export class EnemyMotion {
  action: Action = "Idle";
  seconds = 0;
  private gaitTime = 0;
  private idle = 0;
  private moving = 0;
  private behavior?: Behavior;
  private health = 0;
  private attackTick = 0;
  private tick = -1;

  constructor(id: number) {
    this.seconds = this.idle = this.gaitTime = ((id * 0.61803398875) % 1) * 2;
  }

  // Consume accepted snapshots independently of interpolation and visibility.
  observe(e: Enemy, tick: number, reset: boolean) {
    if (e.type === "boss" || tick <= this.tick) return false;
    const stale = reset || (this.tick >= 0 && tick - this.tick > config.bufferLimit);
    const hit = !stale && e.health < this.health;
    const { strike } = gait[e.type];
    const prior = this.behavior;
    this.behavior = e.behavior;
    this.health = e.health;
    this.tick = tick;
    if (e.behavior === "stunned") {
      if (prior !== "stunned") this.seconds = this.idle;
      this.action = "Stunned";
    } else if (e.behavior === "attack") {
      if (prior !== "attack" || stale) {
        this.attackTick = tick;
        this.action = "Attack";
        // Full views lack a windup counter. Don't replay an old anticipation.
        this.seconds = stale ? strike : 0;
      }
    } else {
      if (this.action === "Attack" && e.behavior === "recover") {
        if (prior === "attack") this.seconds = strike;
      } else if (this.action === "Attack" || this.action === "Stunned" || stale) {
        this.action = "Idle";
        this.seconds = this.idle;
      }
      if (hit && this.action !== "Attack" && this.action !== "Hit") {
        this.action = "Hit";
        this.seconds = 0;
      }
    }
    return hit;
  }

  advance(
    type: Ordinary,
    previous: Enemy | undefined,
    shown: Enemy,
    dt: number,
    clips?: Record<"Attack" | "Hit", { duration: number }>,
  ) {
    if (!dt) return;
    const distance = previous ? Math.hypot(previous.x - shown.x, previous.z - shown.z) : 0;
    const cycle = gait[type];
    this.idle += dt;
    if (distance > 0 && distance <= Math.min(3.1, 0.35 + dt * 9)) {
      this.gaitTime += distance / cycle.speed;
      this.moving = 0.12;
    } else this.moving = distance ? 0 : Math.max(0, this.moving - dt);
    if (this.action === "Stunned") {
      this.seconds += dt;
      return;
    }
    if (this.action === "Attack" && this.behavior === "attack") {
      const ticks = Math.ceil(enemies[type].attack.windup * config.targetHz);
      const elapsed = Math.max(
        (this.tick - this.attackTick) / ticks,
        this.seconds / cycle.strike + (dt * config.targetHz) / ticks,
      );
      this.seconds = cycle.strike * Math.min(1, elapsed);
      return;
    }
    if (this.action === "Attack" || this.action === "Hit") {
      this.seconds += dt;
      if (clips && this.seconds < clips[this.action].duration) return;
    }
    this.action = this.moving ? cycle.action : "Idle";
    this.seconds = this.moving ? this.gaitTime : this.idle;
  }
}
