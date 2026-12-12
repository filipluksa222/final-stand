import type { Frame } from "../../shared/protocol.ts";
import type { Graphics } from "../rendering/quality.ts";
import { daylight } from "../rendering/sky.ts";

// Keep collection cheap. Sort only on explicit inspection, never in the render loop.
export function monitor() {
  const intervals = new Float64Array(600);
  let count = 0,
    previous = 0;
  function reset() {
    previous = count = 0;
  }
  function record(time: number) {
    if (previous && time > previous) intervals[count++ % intervals.length] = time - previous;
    previous = time;
  }
  function report(frame: Frame | undefined, graphics: Graphics, canvas: HTMLCanvasElement) {
    const sample = intervals.slice(0, count).sort();
    const mean = sample.reduce((a, b) => a + b, 0) / sample.length;
    return {
      samples: sample.length,
      fps: mean ? 1000 / mean : null,
      meanMs: mean || null,
      p95Ms: sample[Math.ceil(sample.length * 0.95) - 1] ?? null,
      graphics,
      width: canvas.width,
      height: canvas.height,
      sky: daylight(frame?.run.ticks ?? 0).phase,
      wave: frame?.run.wave,
      phase: frame?.run.phase,
      players: Object.keys(frame?.players ?? {}).length,
      enemies: frame?.enemies.length,
      fires: frame?.fires.length,
      hazards: frame?.hazards.length,
      projectiles: frame?.projectiles.length,
    };
  }
  return { reset, record, report };
}
