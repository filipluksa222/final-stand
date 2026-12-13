// Fixed clocks for replaying the owner's sequence without GPU or network noise.
import { PerspectiveCamera, Scene } from "three";
import { followCamera } from "../src/client/game/camera.ts";
import { controls } from "../src/client/game/input.ts";
import { Prediction } from "../src/client/game/sync.ts";
import { character } from "../src/client/rendering/character.ts";
import { Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { advance } from "../src/shared/movement.ts";
import type { Command } from "../src/shared/protocol.ts";

const paths = {
  open: [0, 11],
  tree: [9, 10],
  rock: [2, 25],
  wall: [7.75, 5],
  blocked: [2, 11],
} as const;
export function trace(path: keyof typeof paths, coop: boolean, jitter: boolean, start: string) {
  const sim = new Simulation({ ...balance, spawnDelay: 999 }, () => 0.5);
  const ids = coop ? ["a", "b"] : ["a"];
  sim.start(ids, 0);
  // Test-only access to the private input timestamps, without sending diagnostics over the wire.
  const bodyKey = "bodies";
  const body = sim[bodyKey].get("a");
  if (!body) throw Error();
  if (start === "pause" || start === "reconnect") {
    sim.update(100);
    sim.clearInput();
    sim.start(ids, 500);
  }
  const [x, z] = paths[path];
  Object.assign(body.state, { x, z });
  const keys = controls(),
    prediction = new Prediction(),
    camera = new PerspectiveCamera(),
    follow = followCamera(camera),
    model = character(new Scene());
  prediction.reset({ state: body.state, ack: body.ack });
  const queue: { at: number; cmd: Command }[] = [];
  const ticks = [],
    frames = [];
  let last = 0,
    next = 0,
    remainder = 0,
    previous = Number(z),
    received = 0;
  const offset = sim.round === 2 ? 500 : 0;
  const idle = start === "idle" ? 1000 : start === "spawn" ? 33 : 0;
  for (let t = 1; t <= idle + 2200; t++) {
    const ms = t - idle,
      now = t + offset;
    if (ms === 1) keys.key("KeyW", true);
    if (ms === 1000) keys.key("ShiftLeft", true);
    if (ms === 1130) keys.key("ShiftLeft", false);
    while (queue[0] && queue[0].at <= t) {
      const sample = queue.shift();
      if (sample && sim.input("a", sample.cmd, now)) received++;
    }
    const prior = sim.tick;
    sim.update(now);
    if (prior !== sim.tick) {
      ticks.push({
        ms,
        z: body.state.z,
        dz: previous - body.state.z,
        ack: body.ack,
        received,
        stale: body.received === -Infinity,
        forward: body.held.forward,
        mode: body.state.mode,
      });
      previous = body.state.z;
    }
    if (t % 50 === 0)
      prediction.reconcile({ state: body.state, ack: body.ack, combat: body.combat.state });
    if (t < next) continue;
    const dt = (t - last) / 1000;
    last = t;
    remainder = advance(remainder, dt, () => {
      const cmd = prediction.predict(keys.input, sim.round);
      queue.push({ at: t + (jitter && cmd.seq % 7 === 0 ? 67 : 12), cmd });
      if (coop) sim.input("b", cmd, now);
    });
    const visual = prediction.visual(remainder, dt);
    model.root.position.set(visual.x, 0, visual.z);
    model.pose(prediction.state, dt, keys.pitch, remainder);
    follow(visual, 0, keys.pitch, false, 65, dt);
    frames.push({
      ms,
      dt,
      predicted: prediction.state.z,
      rendered: model.root.position.z,
      camera: camera.position.z,
      phase: model.phase,
      mode: prediction.state.mode,
      correction: prediction.offset,
    });
    next = jitter
      ? t + (frames.length % 27 === 0 ? 86 : frames.length % 3 === 0 ? 21 : 15)
      : Math.round((frames.length * 1000) / 60);
  }
  model.dispose();
  return { ticks, frames };
}
if (import.meta.main) {
  for (const path of Object.keys(paths) as (keyof typeof paths)[]) {
    for (const jitter of [false, true]) {
      const runs = [false, true].flatMap((coop) =>
        ["fresh", "idle", "pause", "spawn", "reconnect"].map((start) =>
          trace(path, coop, jitter, start),
        ),
      );
      const ticks = runs.flatMap((r) => r.ticks.filter((t) => t.ms > 180));
      const frames = runs.flatMap((r) =>
        r.frames
          .slice(1)
          .map((f, i) => {
            const old = r.frames[i];
            if (!old) throw Error();
            return {
              ...f,
              speed: (old.rendered - f.rendered) / f.dt,
              cameraSpeed: (old.camera - f.camera) / f.dt,
              phaseDelta: f.phase - old.phase,
            };
          })
          .filter((f) => f.ms > 180),
      );
      console.log(
        path,
        jitter,
        JSON.stringify({
          ticks: ticks.length,
          stale: ticks.filter((t) => t.stale).length,
          blocked: ticks.filter((t) => !t.dz).length,
          renderStops: frames.filter((f) => f.speed <= 0).length,
          cameraStops: frames.filter((f) => f.cameraSpeed <= 0).length,
          phaseStops: frames.filter((f) => !f.phaseDelta).length,
          maxCorrection: Math.max(...frames.map((f) => f.correction)),
          minWalk: [frames.filter((f) => f.ms < 1000), frames.filter((f) => f.ms > 1360)].map(
            (list) => Math.min(...list.map((f) => f.speed)),
          ),
        }),
      );
    }
  }
}
