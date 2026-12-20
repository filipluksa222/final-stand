import { PerspectiveCamera, Scene } from "three";
import { expect, test } from "vitest";
import {
  MovementRecording,
  movementCsv,
  movementReader,
  movementReport,
  movementText,
  sampleLimit,
} from "../src/client/developer/movement.ts";
import { followCamera } from "../src/client/game/camera.ts";
import { controls } from "../src/client/game/input.ts";
import { Prediction } from "../src/client/game/sync.ts";
import { character } from "../src/client/rendering/character.ts";
import { Simulation } from "../src/server/simulation.ts";
import { config } from "../src/shared/config.ts";
import { presentation, trace } from "./walk-probe.ts";

test.each([30, 60, 90, 120, 144, 165, 240, 0])(
  "projected walk and ground contact · %i Hz",
  (hz) => {
    const { frames } = trace("open", false, !hz, "fresh", hz, "walk", 3000);
    const p = presentation(frames);
    expect(p.stops).toBe(0);
    expect(p.steps).toBe(8);
    expect(p.hipRange).toBeLessThan(0.06);
    expect(p.peaks.pelvis).toBeLessThan(6000);
    expect(p.peaks.joint).toBeLessThan(16000);
    expect(p.peaks.toe).toBeLessThan(15000);
    expect(p.peaks.heel).toBeLessThan(21000);
    expect(p.minSeparation).toBeGreaterThan(50);
    expect(p.flex).toBeGreaterThan(0.4);
    expect(p.angular).toBeLessThan(240);
    expect(p.reversals).toBeLessThanOrEqual(16);
    const soles = frames.flatMap((f) => f.feet.map((b) => b.sole));
    expect(Math.min(...soles)).toBeGreaterThan(-1e-6);
    expect(Math.max(...soles)).toBeGreaterThan(0.05);
  },
);
test.each(["diagonal", "leftDiagonal", "A", "D", "S", "sprint"])(
  "both visible soles clear the floor during %s",
  (action) => {
    const { frames } = trace("open", false, false, "fresh", 144, action, 1700);
    const p = presentation(frames);
    expect(p.stops).toBe(0);
    expect(p.minSeparation).toBeGreaterThan(45);
    expect(p.flex).toBeGreaterThan(0.35);
    for (const side of [0, 1]) {
      const heights = frames.map((f) => Number(f.feet[side]?.sole));
      expect(Math.min(...heights)).toBeGreaterThan(-1e-6);
      expect(Math.max(...heights)).toBeGreaterThan(0.04);
    }
  },
);
test.each(["fresh", "break"])("stop, reverse and resume in both wave states · %s", (start) => {
  const { frames } = trace("open", false, false, start, 144, "changes");
  expect(frames.every((f) => f.gamePhase === (start === "break" ? "intermission" : "active"))).toBe(
    true,
  );
  const idle = frames.filter((f) => f.ms >= 630 && f.ms < 790);
  expect(idle.length).toBeGreaterThan(20);
  expect(idle.every((f) => f.phase === idle[0]?.phase && f.mode === "idle")).toBe(true);
  for (const [ms, sign] of [
    [980, -1],
    [1210, 1],
    [1420, -1],
  ] as const) {
    const i = frames.findIndex((f) => f.ms >= ms);
    expect(Math.sign(Number(frames[i]?.x) - Number(frames[i - 1]?.x))).toBe(sign);
  }
  expect(
    frames.every(
      (f, i) => f.phase >= (frames[i - 1]?.phase ?? 0) && f.feet.every((b) => b.sole >= -1e-6),
    ),
  ).toBe(true);
});
function fixture() {
  const sim = new Simulation();
  sim.start(["private-name"], 0);
  const snapshot = sim.snapshot("private-session");
  const camera = new PerspectiveCamera(65, 16 / 9, 0.04, 100),
    follow = followCamera(camera);
  const model = character(new Scene()),
    input = controls().input,
    prediction = new Prediction(),
    read = movementReader();
  prediction.state.mode = "walk";
  input.forward = 1;
  function sample(ms: number, z: number, dt = 0.01) {
    model.root.position.z = z;
    model.pose(prediction.state, dt, -0.14, 0);
    model.root.updateMatrixWorld();
    follow(model.root.position, 0, -0.14, false, 65, dt);
    camera.updateMatrixWorld();
    const row = read(ms, dt, model, camera, prediction, input, snapshot, "private-name");
    if (!row) throw Error();
    return row;
  }
  return { sample, model, prediction };
}
test("record actual guards, duplicate draw, stalls and export without identities", () => {
  const { sample, model, prediction } = fixture();
  const r = new MovementRecording();
  const start = sample(100, 11, 0);
  r.push(start);
  expect(r.samples).toHaveLength(0);
  r.arm(30);
  r.push(start);
  r.push(sample(110, 11));
  r.push(sample(120, 10.96));
  r.push(sample(130, 10.96));
  r.push(sample(140, 8));
  prediction.state.mode = "idle";
  model.pose(prediction.state, 0, 0, 0);
  r.push(sample(150, 8));
  prediction.state.mode = "dodge";
  r.push(sample(160, 7.92));
  r.stop();
  r.push(sample(170, 7.9));
  const report = movementReport(
    {
      gameVersion: config.version,
      build: null,
      browser: null,
      renderer: null,
      webgl: "WebGL 2",
      graphics: "high",
      fpsLimit: 144,
      viewport: "2560×1440",
    },
    r,
  );
  expect(report.summary).toMatchObject({
    durationMs: 60,
    samples: 7,
    reasons: { still: 2, jump: 1 },
    stops: 3,
    longestStopMs: 20,
  });
  expect(report.samples[5]).toMatchObject({ poses: 2, discontinuity: true, stopped: false });
  expect(report.samples[6]?.travel).toBe("dodge");
  expect(JSON.parse(JSON.stringify(report)).samples[2]).toMatchObject({
    timeMs: 20,
    travel: "travel",
    leftU: expect.any(Number),
  });
  expect(movementText(report)).toContain("longest 20 ms");
  expect(movementCsv(r.samples).split("\r\n")).toHaveLength(8);
  expect(JSON.stringify(report) + movementText(report) + movementCsv(r.samples)).not.toContain(
    "private-",
  );
  r.clear();
  expect(r.samples).toHaveLength(0);
  model.dispose();
});
test.each([10, 30] as const)("bounded capture, cancellation and timed finish · %i s", (seconds) => {
  const { sample, model } = fixture(),
    row = sample(50, 11);
  const r = new MovementRecording();
  r.arm(seconds);
  r.push({ ...row });
  r.clear();
  expect(r.active).toBe(false);
  r.arm(seconds);
  for (let i = 0; i < seconds * 240 + 5; i++) r.push({ ...row, timeMs: 1000 + (i * 1000) / 240 });
  expect(r.status).toBe("complete");
  expect(r.samples).toHaveLength(seconds * 240 + 1);
  r.arm(seconds);
  for (let i = 0; i < sampleLimit + 10; i++) r.push({ ...row, timeMs: i / 10 });
  expect(r.status).toBe("capacity");
  expect(r.samples).toHaveLength(sampleLimit);
  model.dispose();
});
