import { type PerspectiveCamera, Vector3 } from "three";
import { config } from "../../shared/config.ts";
import type { PlayerInput } from "../../shared/movement.ts";
import type { Frame } from "../../shared/protocol.ts";
import type { Prediction } from "../game/sync.ts";
import type { character } from "../rendering/character.ts";
import { csvCell, fmt } from "./export.ts";
import { statistics } from "./statistics.ts";

type Model = ReturnType<typeof character>;
export type MovementObserver = (
  now: number,
  dt: number,
  model: Model,
  camera: PerspectiveCamera,
  prediction: Prediction,
  input: PlayerInput,
  frame: Frame,
  local: string,
) => void;

// Flat, allowlisted values only. Never retain a Frame, scene, settings or input object.
export function movementReader() {
  let last: number | undefined,
    poses = 0,
    tick = -1,
    x = 0,
    z = 0,
    speed = 0;
  const point = new Vector3();
  return (...args: Parameters<MovementObserver>) => {
    const [now, dt, model, camera, prediction, input, frame, local] = args;
    const state = prediction.state,
      source = frame.players[local];
    if (!source) return;
    const motion = model.motion,
      root = model.root;
    const ms = last === undefined ? 0 : now - last;
    last = now;
    if (state.tick !== tick) {
      speed =
        tick >= 0 && state.tick > tick
          ? (Math.hypot(state.x - x, state.z - z) * config.targetHz) / (state.tick - tick)
          : 0;
      tick = state.tick;
      x = state.x;
      z = state.z;
    }
    const calls = poses ? motion.poses - poses : 1;
    poses = motion.poses;
    const moving = state.mode === "walk" || state.mode === "sprint";
    const mode = state.crouched ? (moving ? "crouchWalk" : "crouchIdle") : state.mode;
    const stopped =
      ms > 0 && moving && motion.advance === 0 && source.life === "alive" && !source.stun;
    const rejected = motion.travelReason === "jump" || (stopped && motion.travelReason === "still");
    const sample = {
      timeMs: now,
      ms,
      animationMs: dt * 1000,
      poses: calls,
      discontinuity: calls !== 1 || (Math.abs(ms - dt * 1000) > 1 && ms > 0),
      tick,
      serverTick: frame.tick,
      ack: source.ack,
      gamePhase: frame.run.phase,
      mode,
      forward: input.forward,
      right: input.right,
      sprint: input.sprint,
      crouch: input.crouch,
      aim: input.aim,
      shot: !!frame.shots?.some((s) => s.shooter === local),
      reload: source.combat.reload,
      predictedX: state.x,
      predictedZ: state.z,
      serverX: source.state.x,
      serverZ: source.state.z,
      x: root.position.x,
      z: root.position.z,
      yaw: -root.rotation.y,
      visible: root.visible,
      distance: motion.displacement,
      correction: prediction.offset,
      predictedSpeed: speed,
      displayedSpeed: ms > 0 ? (1000 * motion.displacement) / ms : 0,
      phase: model.phase,
      delta: motion.advance,
      travel: motion.travelReason,
      rejected,
      stopped,
      forwardWeight: motion.forward,
      rightWeight: motion.right,
      runWeight: motion.run,
      crouchWeight: motion.crouch,
      hipY: model.hips.position.y,
      cameraX: camera.position.x,
      cameraY: camera.position.y,
      cameraZ: camera.position.z,
      pitch: camera.rotation.x,
      cameraYaw: -camera.rotation.y,
      fov: camera.fov,
      aspect: camera.aspect,
      leftX: 0,
      leftY: 0,
      leftZ: 0,
      leftU: 0,
      leftV: 0,
      leftKneeX: 0,
      leftKneeY: 0,
      leftKneeZ: 0,
      leftContact: false,
      rightX: 0,
      rightY: 0,
      rightZ: 0,
      rightU: 0,
      rightV: 0,
      rightKneeX: 0,
      rightKneeY: 0,
      rightKneeZ: 0,
      rightContact: false,
    };
    // Called after render. Read the submitted world matrices without recomputing the rig.
    for (const leg of model.limbs) {
      const side = leg.side < 0 ? "left" : "right";
      point.set(0, 0, -0.035).applyMatrix4(leg.ankle.matrixWorld);
      sample[`${side}X`] = point.x;
      sample[`${side}Y`] = point.y;
      sample[`${side}Z`] = point.z;
      point.project(camera);
      sample[`${side}U`] = point.x;
      sample[`${side}V`] = point.y;
      point.setFromMatrixPosition(leg.knee.matrixWorld);
      sample[`${side}KneeX`] = point.x;
      sample[`${side}KneeY`] = point.y;
      sample[`${side}KneeZ`] = point.z;
      sample[`${side}Contact`] =
        leg.lift === 0 && state.mode !== "dodge" && source.life === "alive";
    }
    return sample;
  };
}
export type MotionSample = NonNullable<ReturnType<ReturnType<typeof movementReader>>>;
export const sampleLimit = 16384;
export class MovementRecording {
  private start?: number;
  private seconds = 30;
  samples: MotionSample[] = [];
  status: "ready" | "armed" | "recording" | "complete" | "capacity" | "stopped" = "ready";
  get active() {
    return this.status === "armed" || this.status === "recording";
  }
  clear() {
    this.start = undefined;
    this.samples = [];
    this.status = "ready";
  }
  arm(seconds: 10 | 30) {
    this.clear();
    this.seconds = seconds;
    this.status = "armed";
  }
  stop() {
    if (this.active) this.status = this.samples.length ? "stopped" : "ready";
  }
  push(row: MotionSample) {
    if (!this.active) return;
    this.start ??= row.timeMs;
    this.status = "recording";
    row.timeMs -= this.start;
    this.samples.push(row);
    if (row.timeMs >= 1000 * this.seconds) this.status = "complete";
    else if (this.samples.length >= sampleLimit) this.status = "capacity";
  }
}

export function movementSummary(rows: readonly MotionSample[]) {
  const modesMs: Record<string, number> = {},
    reasons: Record<string, number> = {};
  let distance = 0,
    phase = 0,
    rejected = 0,
    stops = 0,
    gap = 0,
    longest = 0,
    correction = 0;
  let previous: MotionSample | undefined, step: number | undefined;
  let slowestPair: { timeMs: number; pxPerSec: number } | null = null;
  let peakBootSpeed = 0,
    peakScreenSpeed = 0,
    plantDistance = 0,
    plantSeconds = 0;
  const intervals: number[] = [],
    steps: number[] = [],
    anomalies: { timeMs: number; reason: string }[] = [];
  for (const row of rows) {
    correction = Math.max(correction, row.correction);
    const dt = row.ms / 1000;
    modesMs[row.mode] = (modesMs[row.mode] ?? 0) + row.ms;
    if (row.ms > 0 && row.mode === "walk" && row.travel === "travel") distance += row.distance;
    if (row.ms > 0) intervals.push(row.ms);
    if (row.rejected) {
      rejected++;
      reasons[row.travel] = (reasons[row.travel] ?? 0) + 1;
    }
    if (row.stopped) {
      stops++;
      gap += row.ms;
      longest = Math.max(gap, longest);
    } else gap = 0;
    if (row.ms > 0) phase += row.delta;
    if (!row.delta || row.discontinuity || previous?.mode !== row.mode) step = undefined;
    if (
      row.delta &&
      Math.floor(row.phase / Math.PI) > Math.floor((row.phase - row.delta) / Math.PI)
    ) {
      if (step !== undefined) steps.push(row.timeMs - step);
      step = row.timeMs;
    }
    if (previous && dt > 0 && row.visible && previous.visible) {
      let fastest = 0;
      for (const side of ["left", "right"] as const) {
        const dx = row[`${side}X`] - previous[`${side}X`],
          dz = row[`${side}Z`] - previous[`${side}Z`];
        peakBootSpeed = Math.max(
          peakBootSpeed,
          Math.hypot(dx, dz, row[`${side}Y`] - previous[`${side}Y`]) / dt,
        );
        const du = row[`${side}U`] - previous[`${side}U`],
          dv = row[`${side}V`] - previous[`${side}V`];
        peakScreenSpeed = Math.max(peakScreenSpeed, Math.hypot(du, dv) / dt);
        // Express both boot speeds on the same 1440 px tall reference as the walk probe.
        fastest = Math.max(fastest, (720 * Math.hypot(du * row.aspect, dv)) / dt);
        if (row[`${side}Contact`] && previous[`${side}Contact`] && row.mode === "walk") {
          plantSeconds += dt;
          plantDistance += Math.hypot(dx, dz);
        }
      }
      if (
        row.mode === "walk" &&
        previous.mode === "walk" &&
        row.travel === "travel" &&
        !row.discontinuity &&
        (!slowestPair || fastest < slowestPair.pxPerSec)
      )
        slowestPair = { timeMs: row.timeMs, pxPerSec: fastest };
    }
    const reason = row.stopped
      ? "phase stop"
      : row.rejected
        ? row.travel
        : row.discontinuity
          ? "redraw or clock gap"
          : row.delta >= Math.PI
            ? "skipped step"
            : row.ms > 50
              ? "long frame"
              : null;
    if (reason && (reason !== "phase stop" || !previous?.stopped)) {
      // Keep space for later phase faults even in a very slow software capture.
      if (anomalies.length < (reason === "long frame" ? 6 : 12))
        anomalies.push({ timeMs: row.timeMs, reason });
    }
    previous = row;
  }
  const timing = statistics(steps);
  return {
    samples: rows.length,
    durationMs: rows.at(-1)?.timeMs ?? 0,
    frames: statistics(intervals),
    modesMs,
    walkingM: distance,
    walkingMps: modesMs.walk ? (distance * 1000) / modesMs.walk : null,
    cycles: phase / (2 * Math.PI),
    steps: {
      count: steps.length,
      medianMs: timing.medianMs,
      p95Ms: timing.p95Ms,
      maxMs: timing.maxMs,
    },
    rejected,
    reasons,
    stops,
    longestStopMs: longest,
    peakCorrectionM: correction,
    slowestPair,
    peakBootMps: peakBootSpeed,
    peakScreenNdcPerSec: peakScreenSpeed,
    plantedMps: plantSeconds ? plantDistance / plantSeconds : null,
    anomalies,
  };
}

export interface MovementInfo {
  gameVersion: string;
  build: string | null;
  browser: string | null;
  renderer: string | null;
  webgl: string;
  graphics: string;
  fpsLimit: string | number;
  viewport: string;
}
export function movementReport(info: MovementInfo, recording: MovementRecording) {
  return {
    schema: 1,
    ...info,
    status: recording.status,
    summary: movementSummary(recording.samples),
    samples: recording.samples,
  };
}
export function movementText(report: ReturnType<typeof movementReport>) {
  const { summary: s } = report,
    f = s.frames,
    n = fmt;
  const list = (values: Record<string, number>) =>
    Object.entries(values)
      .map(([k, v]) => `${k} ${n(v)}`)
      .join(", ") || "—";
  return [
    `FINAL STAND ${report.gameVersion} · ${report.build ?? "—"} · ${report.status}`,
    `${report.browser ?? "—"} · ${report.webgl} · ${report.renderer ?? "—"}`,
    `${report.graphics} · ${report.viewport} · limit ${report.fpsLimit} · ${s.samples} samples / ${n(s.durationMs / 1000)} s`,
    `FPS avg / min / max  ${n(f.averageFps)} / ${n(f.minFps)} / ${n(f.maxFps)}`,
    `Frame median / P95 / max (ms)  ${n(f.medianMs)} / ${n(f.p95Ms)} / ${n(f.maxMs)}`,
    `Modes (ms)  ${list(s.modesMs)} · Walk ${n(s.walkingM)} m at ${n(s.walkingMps)} m/s`,
    `${n(s.cycles)} cycles · ${s.steps.count} steps median / P95 / max (ms)  ${n(s.steps.medianMs)} / ${n(s.steps.p95Ms)} / ${n(s.steps.maxMs)}`,
    `Rejected ${s.rejected} (${list(s.reasons)}) · phase stops ${s.stops} frames, longest ${n(s.longestStopMs)} ms · peak correction ${n(s.peakCorrectionM * 100)} cm`,
    `Boot peak ${n(s.peakBootMps)} m/s · screen peak ${n(s.peakScreenNdcPerSec)} NDC/s · walk plant ${n(s.plantedMps)} m/s`,
    `Slowest pair at 1440p · faster boot ${n(s.slowestPair?.pxPerSec)} px/s at ${n(s.slowestPair?.timeMs)} ms`,
    `Inspect (ms)  ${s.anomalies.map((a) => `${n(a.timeMs)} ${a.reason}`).join(", ") || "—"}`,
  ].join("\n");
}
export function movementCsv(rows: MotionSample[]) {
  const keys = Object.keys(rows[0] ?? {}) as (keyof MotionSample)[];
  return [keys.join(","), ...rows.map((row) => keys.map((k) => csvCell(row[k])).join(","))].join(
    "\r\n",
  );
}
