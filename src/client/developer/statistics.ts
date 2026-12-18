export const thresholds = [16.67, 33.33, 50, 100, 250];
export function statistics(samples: readonly number[]) {
  const data = samples.filter((t) => Number.isFinite(t) && t > 0).sort((a, b) => a - b);
  const n = data.length;
  const durationMs = data.reduce((a, b) => a + b, 0);
  const mean = durationMs / n;
  const rank = (q: number) => data[Math.ceil(n * q) - 1] ?? null;
  const low = (fraction: number) => {
    const tail = data.slice(-Math.ceil(n * fraction));
    return n ? (1000 * tail.length) / tail.reduce((a, b) => a + b, 0) : null;
  };
  return {
    samples: n,
    invalid: samples.length - n,
    durationMs,
    limited: n < 100,
    averageFps: n ? 1000 / mean : null,
    minFps: n ? 1000 / Number(data.at(-1)) : null,
    maxFps: n ? 1000 / Number(data[0]) : null,
    low1Fps: low(0.01),
    low01Fps: n >= 1000 ? low(0.001) : null,
    meanMs: n ? mean : null,
    medianMs: n
      ? (Number(data[Math.floor((n - 1) / 2)]) + Number(data[Math.floor(n / 2)])) / 2
      : null,
    p95Ms: rank(0.95),
    p99Ms: rank(0.99),
    maxMs: rank(1),
    deviationMs: n ? Math.sqrt(data.reduce((s, t) => s + (t - mean) ** 2, 0) / n) : null,
    stalls: thresholds.map((ms) => {
      const count = data.filter((t) => t > ms).length;
      return { aboveMs: ms, count, percent: n ? (100 * count) / n : null };
    }),
  };
}
export class StageSamples {
  private buffer = new Float64Array(65536);
  private length = 0;
  private invalid = 0;
  private previous?: number;
  private start?: number;
  phase: "warm-up" | "measurement" | "complete" = "warm-up";
  warmupMs = 0;
  measuredMs = 0;
  push(now: number, warmup: number, measure: number) {
    this.start ??= now;
    if (this.phase === "warm-up") {
      this.warmupMs = now - this.start;
      if (this.warmupMs >= warmup * 1000) {
        this.phase = "measurement";
        this.previous = now;
      }
      return;
    }
    if (this.previous === undefined || this.phase === "complete") return;
    const dt = now - this.previous;
    if (!Number.isFinite(dt) || dt <= 0) {
      this.invalid++;
      return;
    }
    if (this.length >= this.buffer.length) throw Error("Frame sample limit reached");
    this.previous = now;
    this.buffer[this.length++] = dt;
    this.measuredMs += dt;
    if (this.measuredMs >= measure * 1000) this.phase = "complete";
  }
  finish() {
    const intervalsMs = Array.from(this.buffer.subarray(0, this.length));
    const summary = statistics(intervalsMs);
    summary.invalid += this.invalid;
    return { intervalsMs, summary, warmupMs: this.warmupMs };
  }
}
