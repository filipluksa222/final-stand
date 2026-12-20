export const fpsLimits = [30, 60, 90, 120, 144, 165, 240, "unlimited"] as const;
export type FpsLimit = (typeof fpsLimits)[number];

export function fpsLimit(value: unknown): FpsLimit {
  return fpsLimits.find((option) => option === value) ?? "unlimited";
}

// Keep the deadline on its original timeline across refresh mismatches.
// Late callbacks consume missed slots in one go, never queue catch-up draws.
export class FramePacer {
  private limit?: FpsLimit;
  private next = 0;
  private pending = 0;
  private last = 0;
  dt = 0;
  renderDt = 0;

  reset(now: number) {
    this.limit = undefined;
    this.last = now;
    this.pending = 0;
  }

  update(now: number, limit: FpsLimit) {
    this.dt = Math.min(0.25, Math.max(0, now - this.last) / 1000);
    this.last = Math.max(now, this.last);
    this.pending = Math.min(0.25, this.pending + this.dt);
    if (limit !== this.limit) {
      this.limit = limit;
      this.next = now;
    }
    if (limit !== "unlimited") {
      // Allow sub-millisecond browser timestamp rounding at matching rates.
      const late = now + 0.5 - this.next;
      if (late < 0) return false;
      const interval = 1000 / limit;
      this.next += (1 + Math.floor(late / interval)) * interval;
    }
    this.renderDt = this.pending;
    this.pending = 0;
    return true;
  }
}
