// Fixed clocks for replaying the owner's sequence without GPU or network noise.
import { PerspectiveCamera, Scene, Vector3 } from "three";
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
export function trace(
  path: keyof typeof paths,
  coop: boolean,
  jitter: boolean,
  start: string,
  hz = 60,
  action = "shift",
  duration = 2200,
) {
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
  const hips = model.root.children[0];
  if (!hips) throw Error();
  const legs = hips.children.filter((part) => Math.abs(part.position.x) === 0.119);
  const feet = () =>
    legs.map((thigh) => {
      const knee = thigh.children[0];
      if (!knee) throw Error();
      const ankle = knee.getObjectByName("ankle");
      const point = (ankle ?? knee).localToWorld(new Vector3(0, ankle ? 0 : -0.34, -0.035));
      return { point, thigh: thigh.rotation.x, side: thigh.rotation.z, knee: knee.rotation.x };
    });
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
  for (let t = 1; t <= idle + duration; t++) {
    const ms = t - idle,
      now = t + offset;
    if (ms === 1) {
      keys.key(["A", "S", "D"].includes(action) ? `Key${action}` : "KeyW", true);
      if (action === "diagonal") keys.key("KeyD", true);
      if (action === "leftDiagonal") keys.key("KeyA", true);
      if (action === "sprint" || action === "exhaust") keys.key("ShiftLeft", true);
      if (action === "toggle") keys.key("KeyC", true);
      if (action === "hold") keys.key("ControlLeft", true);
      if (action === "combat") keys.input.aim = true;
    }
    // Turn the camera at the ends of the clear corridor while keeping W held.
    if (action === "corridor" || action === "exhaust")
      keys.input.yaw = Math.floor(ms / 4600) % 2 ? Math.PI : 0;
    if ((ms === 1000 || ms === 1130) && (action === "shift" || action === "ctrl"))
      keys.key(action === "shift" ? "ShiftLeft" : "ControlLeft", ms === 1000);
    if (action === "combat" && (ms === 400 || ms === 600))
      sim.combat(
        "a",
        {
          type: ms === 400 ? "fire" : "reload",
          tick: sim.tick,
          seq: ms,
          sessionId: "s",
          round: sim.round,
          yaw: 0,
          pitch: keys.pitch,
        },
        "s",
        now,
      );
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
    model.root.rotation.y = -visual.yaw;
    if (action === "combat" && t % 50 < dt * 1000) {
      const frame = sim.frame("s");
      model.updateWeapon(body.combat.state, frame.shots?.[0]);
    }
    const before = performance.now();
    model.pose(prediction.state, dt, keys.pitch, remainder);
    const poseUs = (performance.now() - before) * 1000;
    follow(visual, keys.input.yaw, keys.pitch, false, 65, dt);
    frames.push({
      ms,
      dt,
      poseUs,
      feet: feet(),
      x: visual.x,
      hip: hips.position.y,
      rotation: hips.rotation.x,
      crouched: prediction.state.crouched,
      reload: body.combat.state.reload,
      shots: body.combat.score.shots,
      predicted: prediction.state.z,
      rendered: model.root.position.z,
      camera: camera.position.z,
      phase: model.phase,
      mode: prediction.state.mode,
      correction: prediction.offset,
    });
    next = jitter
      ? t + (frames.length % 27 === 0 ? 86 : frames.length % 3 === 0 ? 21 : 15)
      : Math.round((frames.length * 1000) / hz);
  }
  model.dispose();
  return { ticks, frames };
}
export function gaitReport(frames: ReturnType<typeof trace>["frames"]) {
  const valid = frames.filter((f) => f.ms >= 180);
  let slow = 0,
    dwell = 0,
    longest = 0,
    contacts = 0,
    drift = 0;
  let joint = 0,
    transition = 0,
    phase = 0,
    speed = 0,
    hip = 0;
  for (const [i, f] of valid.entries()) {
    const last = valid[i - 1];
    if (!last) continue;
    speed += Math.hypot(f.x - last.x, f.rendered - last.rendered) / f.dt;
    phase = Math.max(phase, Math.abs(f.phase - last.phase));
    hip = Math.max(hip, Math.abs(f.hip - last.hip), Math.abs(f.rotation - last.rotation));
    let fastest = 0;
    f.feet.forEach((foot, index) => {
      const old = last.feet[index];
      if (!old) throw Error();
      // Compare both boots in the moving body frame. Either boot may
      // reverse or plant, but they shouldn't both stall at once.
      const dx = foot.point.x - old.point.x,
        dz = foot.point.z - old.point.z;
      fastest = Math.max(
        fastest,
        Math.hypot(
          dx - (f.x - last.x),
          foot.point.y - old.point.y,
          dz - (f.rendered - last.rendered),
        ) / f.dt,
      );
      if (last.ms >= 500 && Math.max(foot.point.y, old.point.y) <= 0.10000001) {
        contacts++;
        drift += Math.hypot(dx, dz) / f.dt;
      }
      const delta = Math.max(
        Math.abs(foot.thigh - old.thigh),
        Math.abs(foot.knee - old.knee),
        Math.abs(foot.side - old.side),
      );
      joint = Math.max(joint, delta);
      if (f.ms >= 1000 && f.ms < 1400) transition = Math.max(transition, delta);
    });
    if (last.ms >= 500 && fastest < 0.5) {
      slow++;
      dwell += f.dt;
      longest = Math.max(longest, dwell);
    } else dwell = 0;
  }
  const costs = valid.map((f) => f.poseUs).sort((a, b) => a - b);
  return {
    samples: valid.length,
    slow,
    longest,
    contacts,
    plantedSpeed: drift / contacts,
    speed: speed / (valid.length - 1),
    phase,
    hip,
    joint,
    transition,
    floating: valid.filter((f) => f.feet.every((l) => l.point.y > 0.14)).length,
    low: Math.min(...valid.flatMap((f) => f.feet.map((l) => l.point.y))),
    correction: Math.max(...valid.map((f) => f.correction)),
    medianUs: costs[Math.floor(costs.length / 2)],
  };
}
if (import.meta.main && process.argv.includes("--gait")) {
  for (const hz of [30, 60, 144, 240, 0])
    for (const action of [
      "walk",
      "sprint",
      "shift",
      "ctrl",
      "A",
      "D",
      "S",
      "toggle",
      "hold",
      "diagonal",
      "combat",
    ]) {
      const run = trace("open", false, !hz, "fresh", hz, action, action === "walk" ? 10000 : 2200);
      console.log(
        hz,
        action,
        JSON.stringify(gaitReport(run.frames), (_, v) =>
          typeof v === "number" ? +v.toFixed(5) : v,
        ),
      );
    }
} else if (import.meta.main) {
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
