import type { Enemy } from "../../shared/enemies.ts";
import type { Action, Ordinary } from "./enemyAssets.ts";

// Seconds of authored clip per metre of displayed travel, independent of wave speed.
const gait = {
  walker: { action: "Walk", speed: 1.8 },
  runner: { action: "Run", speed: 4.5 },
  brute: { action: "Walk", speed: 1.5 },
  toxic: { action: "Walk", speed: 2.2 },
} as const;

export class EnemyMotion {
  action: Action = "Idle";
  seconds = 0;
  private gaitTime = 0;
  private idle = 0;
  private moving = 0;

  constructor(id: number) {
    this.seconds = this.idle = this.gaitTime = ((id * 0.61803398875) % 1) * 2;
  }

  advance(type: Ordinary, previous: Enemy | undefined, shown: Enemy, dt: number) {
    if (!dt) return;
    const distance = previous ? Math.hypot(previous.x - shown.x, previous.z - shown.z) : 0;
    const cycle = gait[type];
    this.idle += dt;
    if (distance > 0 && distance <= Math.min(3.1, 0.35 + dt * 9)) {
      this.gaitTime += distance / cycle.speed;
      this.moving = 0.12;
    } else this.moving = distance ? 0 : Math.max(0, this.moving - dt);
    this.action = this.moving ? cycle.action : "Idle";
    this.seconds = this.moving ? this.gaitTime : this.idle;
  }
}
