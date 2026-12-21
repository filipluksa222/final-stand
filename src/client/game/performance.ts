import { config } from "../../shared/config.ts";
import type { Frame } from "../../shared/protocol.ts";
import type { Graphics } from "../rendering/quality.ts";
import { daylight } from "../rendering/sky.ts";

function windowed(size = 600) {
  const values = new Float64Array(size);
  let count = 0,
    sum = 0;
  function add(value: number) {
    const i = count++ % size;
    sum += value - (values[i] ?? 0);
    values[i] = value;
  }
  function mean() {
    return count ? sum / Math.min(count, size) : null;
  }
  function report() {
    const sample = values.slice(0, count).sort();
    return {
      samples: sample.length,
      mean: mean(),
      deviation: sample.length
        ? Math.sqrt(sample.reduce((s, t) => s + (t - (mean() ?? 0)) ** 2, 0) / sample.length)
        : null,
      p99: sample[Math.ceil(sample.length * 0.99) - 1] ?? null,
      p95: sample[Math.ceil(sample.length * 0.95) - 1] ?? null,
      max: sample.at(-1) ?? null,
    };
  }
  return {
    add,
    mean,
    report,
    reset() {
      values.fill(0);
      count = sum = 0;
    },
  };
}

// Only sort on explicit inspection. The optional HUD reads a running mean.
export function monitor() {
  const frames = windowed(),
    errors = windowed(),
    offsets = windowed(),
    acks = windowed(),
    snapshots = windowed(),
    ticks = windowed(),
    corrections = windowed(),
    inputs = windowed();
  let baseline: Frame["timing"];
  const encoder = new TextEncoder();
  let bytes = 0,
    received = 0,
    firstSnapshot = 0,
    initialTick = 0,
    latestTick = 0,
    current = 0;
  const sent = new Float64Array(config.historyLimit);
  let previous = 0,
    lastSnapshot = 0,
    lastInput = 0,
    ack = 0,
    seq = 0;
  function reset() {
    baseline = undefined;
    bytes = received = firstSnapshot = initialTick = latestTick = current = 0;
    previous = lastSnapshot = lastInput = ack = seq = 0;
    for (const samples of [frames, errors, offsets, acks, snapshots, ticks, corrections, inputs])
      samples.reset();
  }
  function record(time: number) {
    if (previous && time > previous) {
      current = time - previous;
      frames.add(current);
    }
    previous = time;
  }
  function input(id: number, now: number) {
    if (lastInput) inputs.add(now - lastInput);
    lastInput = now;
    seq = id;
    sent[id % sent.length] = now;
  }
  function snapshot(now: number, interval?: number, frame?: Frame) {
    if (frame) {
      if (!received) {
        firstSnapshot = now;
        initialTick = frame.tick;
      }
      latestTick = frame.tick;
      received++;
      bytes += encoder.encode(JSON.stringify(frame)).byteLength;
    }
    if (lastSnapshot) snapshots.add(now - lastSnapshot);
    lastSnapshot = now;
    if (interval) ticks.add(interval);
  }
  function reconcile(id: number, error: number, offset: number, now: number) {
    errors.add(error);
    offsets.add(offset);
    corrections.add(Number(error > 1e-6));
    if (id > ack && id <= seq && seq - id < sent.length) {
      const start = sent[id % sent.length];
      if (start) acks.add(now - start);
    }
    ack = id;
  }
  function report(frame: Frame | undefined, graphics: Graphics, canvas: HTMLCanvasElement) {
    const { samples, mean, p95, p99, max, deviation } = frames.report();
    const span = (lastSnapshot - firstSnapshot) / 1000;
    const timing = frame?.timing;
    const steps = (timing?.steps ?? 0) - (baseline?.steps ?? 0);
    const elapsed = (timing?.elapsedMs ?? 0) - (baseline?.elapsedMs ?? 0);
    const snapshotHz = span > 0 ? (received - 1) / span : null;
    return {
      samples,
      currentFps: current ? 1000 / current : null,
      p99Ms: p99,
      deviationMs: deviation,
      snapshotHz,
      serverHz:
        elapsed > 0
          ? (1000 * steps) / elapsed
          : span > 0
            ? (latestTick - initialTick) / span
            : null,
      stepMs: timing && steps > 0 ? (timing.stepMs - (baseline?.stepMs ?? 0)) / steps : null,
      catchUpTicks: timing ? timing.catchUp - (baseline?.catchUp ?? 0) : null,
      meanJsonBytes: received ? bytes / received : null,
      estimatedJsonBytesPerSecond: snapshotHz ? (snapshotHz * bytes) / received : null,
      fps: mean ? 1000 / mean : null,
      meanMs: mean,
      p95Ms: p95,
      maxMs: max,
      correctionFraction: corrections.mean(),
      positionErrorM: errors.report(),
      visualOffsetM: offsets.report(),
      ackMs: acks.report(),
      snapshotMs: snapshots.report(),
      serverTickMs: ticks.report(),
      inputMs: inputs.report(),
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
  return {
    baseline: (timing: Frame["timing"]) => {
      baseline = timing;
    },
    reset,
    record,
    report,
    mean: frames.mean,
    input,
    snapshot,
    reconcile,
  };
}
