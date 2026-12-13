import { RemoteBuffer } from "../src/client/game/sync.ts";
import { spawn } from "../src/shared/movement.ts";

// Same authoritative 4 m/s path, sampled on a 144 Hz presentation clock.
export function spectatorProbe() {
  const buffer = new RemoteBuffer();
  const raw: number[] = [],
    smoothed: number[] = [];
  let previous = 0,
    lastX = 0,
    lastSmooth = 0,
    latest = 0,
    next = 0;
  const arrival = (n: number) => n * 50 + 12 + (n % 7 === 0 ? 35 : 0);
  for (let frame = 0; frame < 720; frame++) {
    const now = (frame * 1000) / 144;
    while (arrival(next) <= now) {
      const tick = Math.floor(next * 1.5);
      latest = (tick * 4) / 30;
      buffer.push({ ...spawn(), x: latest, tick }, arrival(next++));
    }
    const x = buffer.sample(now)?.x ?? 0;
    if (now > 500) {
      raw.push(((latest - lastX) * 1000) / (now - previous));
      smoothed.push(((x - lastSmooth) * 1000) / (now - previous));
    }
    lastX = latest;
    lastSmooth = x;
    previous = now;
  }
  function stats(series: number[]) {
    const errors = series.map((v) => Math.abs(v - 4)).sort((a, b) => a - b);
    return {
      samples: series.length,
      held: series.filter((v) => !v).length,
      mean: series.reduce((a, b) => a + b) / series.length,
      p95Error: errors[Math.ceil(series.length * 0.95) - 1],
      maxError: errors.at(-1),
    };
  }
  return { raw: stats(raw), interpolated: stats(smoothed) };
}
if (import.meta.main) console.log(spectatorProbe());
