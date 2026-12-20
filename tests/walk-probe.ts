// Fixed clocks for replaying the owner's sequence without GPU or network noise.
import { Mesh, PerspectiveCamera, Scene, Vector3 } from "three";
import { followCamera } from "../src/client/game/camera.ts";
import { controls } from "../src/client/game/input.ts";
import { Prediction } from "../src/client/game/sync.ts";
import { character } from "../src/client/rendering/character.ts";
import { Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { advance, movement } from "../src/shared/movement.ts";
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
  if (start === "break") sim.waves.restore(1, 0, "normal");
  const [x, z] = paths[path];
  Object.assign(body.state, { x, z });
  const keys = controls(),
    prediction = new Prediction(),
    camera = new PerspectiveCamera(65, 16 / 9, 0.04, 100),
    follow = followCamera(camera),
    model = character(new Scene());
  const hips = model.root.children[0];
  if (!hips) throw Error();
  const legs = hips.children.filter((part) => Math.abs(part.position.x) === 0.119);
  function project(p: Vector3) {
    const v = p.clone().project(camera);
    return v.set((v.x + 1) * 1280, (1 - v.y) * 720, 0);
  }
  const feet = () =>
    legs.map((thigh) => {
      const knee = thigh.children[0];
      if (!knee) throw Error();
      const ankle = knee.getObjectByName("ankle");
      const mesh = ankle?.children[0];
      if (!(mesh instanceof Mesh)) throw Error("Missing boot mesh");
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox;
      const center = bounds.getCenter(new Vector3()) as Vector3;
      const point = mesh.localToWorld(center.clone());
      const edge = (z: number) => mesh.localToWorld(new Vector3(center.x, bounds.min.y, z));
      const toe = edge(bounds.min.z),
        heel = edge(bounds.max.z);
      const joint = knee.getWorldPosition(new Vector3());
      return {
        point,
        screen: project(point),
        toe: project(toe),
        heel: project(heel),
        sole: Math.min(toe.y, heel.y),
        joint: project(joint),
        thigh: thigh.rotation.x,
        side: thigh.rotation.z,
        knee: knee.rotation.x,
      };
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
    if (action === "changes") {
      if (ms === 500) keys.key("KeyW", false);
      if (ms === 800) keys.key("KeyA", true);
      if (ms === 1100 || ms === 1280) {
        keys.key("KeyA", ms === 1280);
        keys.key("KeyD", ms === 1100);
      }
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
    follow(
      visual,
      keys.input.yaw,
      keys.pitch,
      prediction.state.zoom,
      65,
      dt,
      prediction.state.crouched ? movement.crouchDrop : 0,
    );
    camera.updateMatrixWorld();
    frames.push({
      ms,
      dt,
      poseUs,
      gamePhase: sim.waves.run.phase,
      feet: feet(),
      x: visual.x,
      hip: hips.position.y,
      pelvis: project(hips.getWorldPosition(new Vector3())),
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
} else if (import.meta.main && !process.argv.includes("--screen")) {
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

// Compare successive velocities at their interval midpoints. Keep the camera
// in the clear lane so a boom collision cannot masquerade as joint motion.
export function presentation(frames: ReturnType<typeof trace>["frames"]) {
  const valid = frames.filter((f) => f.ms >= 500 && f.ms <= 3000);
  let minSeparation = Infinity,
    low = Infinity,
    high = -Infinity,
    flex = Infinity,
    stops = 0,
    rejected = 0;
  let minSpeed = Infinity,
    maxSpeed = 0;
  const peaks = { pelvis: 0, screen: 0, heel: 0, toe: 0, joint: 0 };
  let angular = 0,
    steps = 0,
    reversals = 0,
    slowMs = 0;
  for (const [i, f] of valid.entries()) {
    const prev = valid[i - 1],
      before = valid[i - 2];
    const [left, right] = f.feet;
    if (!left || !right) throw Error();
    minSeparation = Math.min(minSeparation, left.screen.distanceTo(right.screen));
    low = Math.min(low, f.hip);
    high = Math.max(high, f.hip);
    if (!prev) continue;
    const distance = Math.hypot(f.rendered - prev.rendered, f.x - prev.x);
    minSpeed = Math.min(minSpeed, distance / f.dt);
    maxSpeed = Math.max(maxSpeed, distance / f.dt);
    if (f.phase === prev.phase) {
      stops++;
      if (distance > 0.00001) rejected++;
    }
    steps += Math.floor(f.phase / Math.PI) - Math.floor(prev.phase / Math.PI);
    if (!before) continue;
    const scale = 2 / (f.dt + prev.dt);
    for (const [index, foot] of f.feet.entries()) {
      const a = before.feet[index],
        b = prev.feet[index];
      if (!a || !b) throw Error();
      flex = Math.min(flex, -foot.knee);
      angular = Math.max(
        angular,
        Math.abs((foot.knee - b.knee) / f.dt - (b.knee - a.knee) / prev.dt) * scale,
      );
      for (const key of ["pelvis", "screen", "joint", "toe", "heel"] as const) {
        const [p, q, r] =
          key === "pelvis" ? [before.pelvis, prev.pelvis, f.pelvis] : [a[key], b[key], foot[key]];
        const v = q.clone().sub(p).divideScalar(prev.dt),
          w = r.clone().sub(q).divideScalar(f.dt);
        peaks[key] = Math.max(peaks[key], v.distanceTo(w) * scale);
        if (key === "screen" && Math.sign(v.y) !== Math.sign(w.y)) reversals++;
      }
    }
    // One pixel per 144 Hz interval on the reference display. Report only,
    // since the camera compresses depth and each boot must reverse direction.
    if (
      f.feet.every(
        (foot, i) => foot.screen.distanceTo(prev.feet[i]?.screen ?? foot.screen) < 144 * f.dt,
      )
    )
      slowMs += 1000 * f.dt;
  }
  return {
    peaks,
    angular,
    hipRange: high - low,
    minSeparation,
    flex,
    stops,
    rejected,
    minSpeed,
    maxSpeed,
    steps,
    reversals,
    slowMs,
  };
}
if (import.meta.main && process.argv.includes("--screen")) {
  for (const hz of [144, 30, 0]) {
    const { frames } = trace("open", false, !hz, "fresh", hz, "walk", 10000);
    console.log(
      hz,
      JSON.stringify({ gait: gaitReport(frames), screen: presentation(frames) }, (_, v) =>
        typeof v === "number" ? +v.toFixed(5) : v,
      ),
    );
  }
}
