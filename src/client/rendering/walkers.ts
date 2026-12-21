import * as T from "three";
import { trace } from "../../shared/aim.ts";
import { type TestState, testCapacity } from "../../shared/developer.ts";
import { activeCaps, type Enemy, enemies, enemyHealth, unpack } from "../../shared/enemies.ts";
import type { Frame } from "../../shared/protocol.ts";
import { finalEnemy } from "../game/feedback.ts";
import { RemoteBuffer } from "../game/sync.ts";
import { translate } from "../ui/language.ts";
import type { Preferences } from "../ui/settings.ts";
import { batch } from "./batch.ts";
import { ordinary } from "./enemyAssets.ts";
import { corpseLimit, crowd, grow } from "./enemyCrowd.ts";
import { EnemyMotion } from "./enemyMotion.ts";
import { groundEffects } from "./groundEffects.ts";
import { silhouette } from "./outline.ts";

const skin = 0x9ead70,
  torn = 0x842f32,
  blood = 0x571724,
  denim = 0x273342;
const styles = {
  walker: { coat: torn, tempo: 7, lean: 0.035, swing: 0.2 },
  runner: { coat: 0xe75d1c, tempo: 14, lean: 0.09, swing: 0.82 },
  brute: { coat: 0x516883, tempo: 4, lean: 0.06, swing: 0.32 },
  toxic: { coat: 0x8ebe21, tempo: 8, lean: 0.1, swing: 0.46 },
  boss: { coat: 0x94236b, tempo: 5, lean: 0.025, swing: 0.5 },
};
function torso(type: Enemy["type"]) {
  const { cube, rock, pine, shape, bake } = batch();
  const coat = styles[type].coat;
  shape(cube, denim, 0, 0.78, 0, 0.44, 0.25, 0.33);
  shape(cube, coat, 0, 1.14, -0.01, 0.48, 0.57, 0.36, 0, -0.07);
  shape(cube, 0x52262a, 0, 1.39, -0.02, 0.56, 0.14, 0.38, 0, -0.07);
  shape(cube, skin, 0, 1.49, -0.05, 0.19, 0.19, 0.22);
  shape(cube, skin, 0, 1.7, -0.09, 0.36, 0.36, 0.34, 0, 0.15);
  shape(cube, 0x3c4530, 0.03, 1.87, -0.05, 0.35, 0.06, 0.29, 0, 0.15);
  shape(cube, blood, 0, 1.59, -0.261, 0.2, 0.105, 0.035, 0, -0.16);
  shape(cube, 0x687d50, 0, 1.52, -0.21, 0.23, 0.07, 0.14, 0, -0.18);
  if (type === "brute") shape(cube, 0x384353, 0, 1.79, 0, 0.41, 0.16, 0.38);
  for (const s of [-1, 1]) {
    if (type === "walker") {
      shape(cube, 0x56372e, s * 0.14, 1.15, -0.202, 0.061, 0.52, 0.046, 0, s * 0.15);
      shape(cube, 0x341e25, s * 0.12, 1.58, -0.26, 0.048, 0.094, 0.05, 0, s * 0.13);
    }
    if (type === "runner") {
      shape(pine, 0xc63421, s * 0.15, 1.39, 0.2, 0.075, 0.42, 0.13, 0, -s * 0.28);
      shape(cube, 0xf0cd75, s * 0.11, 1.1, -0.202, 0.055, 0.4, 0.02, 0, s * 0.42);
      shape(cube, coat, s * 0.055, 1.9, -0.05, 0.055, 0.13, 0.27, 0, s * 0.12);
      shape(cube, 0x251d1a, s * 0.1, 1.71, -0.1, 0.2, 0.08, 0.36);
    } else if (type === "brute") {
      for (let i = 0; i < 3; i++)
        shape(cube, 0x293340, s * 0.102, 1.05 + i * 0.11, -0.23, 0.194, 0.085, 0.08);
      shape(cube, 0x394659, s * 0.27, 1.34, 0, 0.28, 0.32, 0.48, 0, -s * 0.3);
      shape(cube, 0xc0ccd6, s * 0.27, 1.4, -0.25, 0.21, 0.05, 0.04);
    } else if (type === "toxic") {
      shape(pine, 0xacc92c, s * 0.24, 1.56, 0.14, 0.078, 0.28, 0.087, 0, -s * 0.36);
      shape(rock, 0xa9ec2a, s * 0.21, 1.28, 0.15, 0.24, 0.34, 0.25);
      shape(rock, 0xd4ff66, s * 0.21, 1.25, -0.19, 0.12, 0.15, 0.13, 0, 0, 2.4);
      shape(rock, 0x445712, s * 0.12, 1.58, -0.24, 0.09, 0.1, 0.08);
    } else if (type === "boss") {
      for (let i = 0; i < 3; i++) {
        shape(cube, 0x51132c, s * 0.119, 1.01 + i * 0.093, -0.21, 0.22, 0.05, 0.04, 0, s * 0.25);
        shape(
          pine,
          0xd18d67,
          s * (0.26 + i * 0.043),
          1.44 - i * 0.064,
          0.05,
          0.073,
          0.36,
          0.091,
          0,
          -s * 1.03,
        );
      }
      shape(cube, 0xff9d42, s * 0.118, 1.54, -0.24, 0.045, 0.24, 0.053, 0, s * 0.3);
      shape(rock, coat, s * 0.26, 1.34, 0, 0.19, 0.24, 0.26);
      shape(pine, 0xffbb60, s * 0.33, 1.59, 0, 0.09, 0.47, 0.1, 0, -s * 0.5);
      shape(pine, 0xffbb60, s * 0.17, 1.81, -0.06, 0.075, 0.28, 0.09, 0, -s * 0.48);
      shape(cube, 0xff9035, s * 0.12, 1.22, -0.22, 0.065, 0.41, 0.035, 0, -s * 0.65, 3);
    }
    shape(cube, 0x242121, s * 0.086, 1.72 + s * 0.014, -0.257, 0.13, 0.09, 0.035, 0, 0.14);
    shape(cube, 0xffbd3c, s * 0.086, 1.72 + s * 0.014, -0.28, 0.067, 0.049, 0.018, 0, 0, 7);
    shape(cube, 0xddd4a6, s * 0.065, 1.61, -0.285, 0.036, 0.05, 0.015);
    shape(cube, blood, s * 0.12, 1.18, -0.198, 0.09, 0.36, 0.025, 0, s * 0.32);
    shape(cube, coat, s * 0.16, 0.85, 0, 0.16, 0.19, 0.37, 0, s * 0.18);
  }
  return bake();
}
function limb(arm: boolean) {
  const { cube, shape, bake } = batch();
  if (arm) {
    shape(cube, torn, 0, -0.13, 0, 0.18, 0.32, 0.22);
    shape(cube, skin, 0, -0.45, 0, 0.135, 0.42, 0.14);
    shape(cube, blood, 0, -0.62, 0, 0.15, 0.15, 0.17);
    shape(cube, skin, 0, -0.73, 0.03, 0.13, 0.12, 0.06);
  } else {
    shape(cube, denim, 0, -0.31, 0, 0.18, 0.64, 0.22);
    shape(cube, 0x201e20, 0, -0.635, -0.045, 0.19, 0.15, 0.31);
  }
  return bake();
}

export function walkers(
  scene: T.Scene,
  container: HTMLElement,
  settings: Preferences,
  renderer?: T.WebGLRenderer,
) {
  const models = renderer ? crowd(scene, renderer, ordinary) : undefined;
  const ground = groundEffects(scene, settings);
  // One torso batch per silhouette, two shared limb batches including corpses.
  function instances(mesh: ReturnType<typeof torso>, copies: number) {
    const group = new T.InstancedMesh(
      mesh.geometry,
      mesh.material,
      (activeCaps.coop + corpseLimit) * copies,
    );
    group.frustumCulled = false;
    group.count = 0;
    scene.add(group);
    return group;
  }
  const bodies = {
      walker: instances(torso("walker"), 1),
      runner: instances(torso("runner"), 1),
      brute: instances(torso("brute"), 1),
      toxic: instances(torso("toxic"), 1),
      boss: instances(torso("boss"), 1),
    },
    legs = instances(limb(false), 2),
    arms = instances(limb(true), 2);
  const outline = silhouette(scene, [bodies.walker, legs, arms]);
  let highlighted: number | undefined;
  const shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x101425,
      transparent: true,
      opacity: 0.37,
      depthWrite: false,
    }),
    activeCaps.coop + corpseLimit,
  );
  shadows.frustumCulled = false;
  scene.add(shadows);
  const contact = new T.Matrix4();
  const parts = [...Object.values(bodies), legs, arms, shadows];
  let rendered = 0,
    submitted = 0,
    revision = 0;
  shadows.onAfterRender = () => {
    rendered = shadows.count;
  };
  const root = new T.Object3D(),
    joint = new T.Object3D();
  root.add(joint);
  const point = new T.Vector3(),
    direction = new T.Vector3();
  type Pose = Enemy & { tick: number };
  function create(id: number) {
    const label = document.createElement("div");
    label.className = "enemy";
    label.hidden = true;
    const title = document.createElement("span"),
      meter = document.createElement("meter");
    label.append(title, meter);
    container.append(label);
    return {
      label,
      title,
      meter,
      buffer: new RemoteBuffer<Pose>(),
      motion: new EnemyMotion(id),
      recent: 0,
      phase: 0,
      pose: undefined as Pose | undefined,
    };
  }
  const actors = new Map<number, ReturnType<typeof create>>();
  const fallen: { pose: Pose; age: number; speed: number }[] = [];
  let targets: Enemy[] = [];
  let wave = -1,
    tick = -1,
    session = "";

  function apply(frame: Frame, reset: boolean, development?: TestState) {
    if (development) {
      if (shadows.instanceMatrix.count < testCapacity + corpseLimit) {
        for (const part of parts)
          grow(part, (testCapacity + corpseLimit) * (part === legs || part === arms ? 2 : 1));
        models?.expand(testCapacity + corpseLimit);
      }
      if (revision !== development.revision) fallen.length = 0;
      revision = development.revision;
    }
    // Simulation.start increments round on resume while retaining the same tick.
    const same = session === frame.sessionId && wave === frame.run.wave;
    const resume = reset && same && tick === frame.tick;
    if (!same || (reset && !resume)) {
      for (const a of actors.values()) a.label.remove();
      actors.clear();
      fallen.length = 0;
    }
    wave = frame.run.wave;
    tick = frame.tick;
    session = frame.sessionId;
    ground.apply(frame, reset);
    highlighted = finalEnemy(frame)?.[0];
    if (highlighted === undefined) outline.hide();
    targets = frame.enemies.map(unpack);
    const live = new Set(targets.map((e) => e.id));
    for (const [id, a] of actors) {
      if (live.has(id)) continue;
      if ((!reset || development?.deaths) && a.pose && frame.run.phase !== "over") {
        if (fallen.length === corpseLimit) fallen.shift();
        const event = frame.eliminations?.find((e) => e.id === id);
        const shot = frame.shots?.find(
          (s) => s.hit?.id === id || s.additional?.some((i) => i.hit.id === id),
        );
        const yaw = shot
          ? Math.atan2(shot.origin.x - a.pose.x, a.pose.z - shot.origin.z)
          : a.pose.yaw;
        const heavy =
          shot?.weapon === "sniper" || shot?.weapon === "shotgun" || (shot?.hit?.damage ?? 0) > 140;
        const speed = (event?.head ? 5 : heavy ? 4 : 3) * (a.pose.type === "boss" ? 0.55 : 1);
        fallen.push({ pose: { ...a.pose, yaw: yaw + Math.sin(id) * 0.39 }, age: 0, speed });
      }
      a.label.remove();
      actors.delete(id);
    }
    for (const e of targets) {
      const current = actors.get(e.id);
      if (current?.pose && current.pose.type !== e.type) {
        current.label.remove();
        actors.delete(e.id);
      }
      const a = actors.get(e.id) ?? create(e.id);
      actors.set(e.id, a);
      if (reset) a.buffer = new RemoteBuffer<Pose>();
      const sample = { ...e, tick: frame.tick };
      a.buffer.push(sample, performance.now());
      if (
        e.type === "boss"
          ? !reset && a.pose && e.health < a.meter.value
          : a.motion.observe(e, frame.tick, reset)
      )
        a.recent = 1.6;
      a.pose ??= sample;
      if (a.meter.value !== e.health || reset) {
        a.meter.max = enemyHealth(e.type, frame.run.wave, frame.run.difficulty);
        a.meter.value = e.health;
        a.title.textContent = `${translate(settings.language)[e.type]} · ${e.health}`;
      }
    }
  }

  function pose(
    p: Pose,
    phase: number,
    flinch: number,
    death: number,
    motion?: EnemyMotion,
    age = 0,
  ) {
    const stride = p.behavior === "chase" ? Math.sin(phase) : 0;
    const { lean, swing } = styles[p.type];
    const { body, head } = enemies[p.type].zones;
    const width = body.width / enemies.walker.zones.body.width;
    root.scale.set(width, head.top / enemies.walker.zones.head.top, width);
    const attack = p.behavior === "area" ? 1.75 : p.behavior === "attack" ? 1 : 0;
    const radius = width * (0.42 + death * 0.24);
    shadows.setMatrixAt(
      shadows.count++,
      contact.makeScale(radius, 1, radius).setPosition(p.x, 0.032, p.z),
    );
    const model = p.type !== "boss" && models?.assets.get(p.type);
    if (model) {
      if (motion)
        model.add(p.x, p.z, p.yaw, motion.action, motion.seconds, flinch, p.id === highlighted);
      else model.add(p.x, p.z, p.yaw, "Death", model.clips.Death.duration * Math.min(1, age / 1.2));
      return;
    }
    root.position.set(p.x, Math.abs(stride) * 0.035 + death * 0.19, p.z);
    root.rotation.set(death * 1.52, -p.yaw, (flinch * 0.13 + stride * 0.033) * (1 - death), "YXZ");
    root.updateWorldMatrix(false, false);
    function set(part: T.InstancedMesh, x: number, y: number, angle: number) {
      joint.position.set(x, y, 0);
      joint.rotation.x = angle;
      joint.rotation.z = part === arms ? Math.sign(x) * (0.12 + attack * 0.17 + flinch * 0.4) : 0;
      joint.rotation.y = part === bodies[p.type] ? stride * 0.12 : 0;
      joint.scale.setScalar(part === arms && p.type === "brute" ? 1.17 : 1);
      joint.updateWorldMatrix(false, false);
      part.setMatrixAt(part.count++, joint.matrixWorld);
    }
    set(bodies[p.type], 0, 0, -lean + flinch * 0.13 + attack * 0.065 + 0.022 * Math.sin(phase));

    for (const sign of [-1, 1]) {
      set(legs, sign * 0.125, 0.71, sign * stride * 0.46);

      set(
        arms,
        sign * 0.31,
        1.34,
        1.14 +
          sign * (0.19 - stride * swing) +
          attack * (0.86 + 0.19 * Math.sin(phase * 2)) +
          death * 0.6 -
          (p.behavior === "recover" ? 0.62 : 0),
      );
    }
    if (motion && p.id === highlighted) outline.show([bodies[p.type], legs, arms]);
  }
  const frustum = new T.Frustum(),
    clip = new T.Matrix4(),
    bounds = new T.Sphere();
  function draw(camera: T.PerspectiveCamera, dt: number) {
    models?.begin();
    for (const part of parts) part.count = 0;
    const now = performance.now();
    rendered = 0;
    outline.hide();
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const eye = camera.position;
    const aimed = trace(eye, camera.getWorldDirection(direction), camera.far, targets).hit;
    for (const [id, a] of actors) {
      const p = a.buffer.sample(now);
      if (!p) continue;
      if (p.type !== "boss")
        a.motion.advance(p.type, a.pose, p, dt, models?.assets.get(p.type)?.clips);
      a.pose = p;
      a.phase += dt * styles[p.type].tempo;
      a.recent = Math.max(0, a.recent - dt);
      bounds.center.set(p.x, 1, p.z);
      bounds.radius = p.type === "boss" ? 3 : 2;
      if (!frustum.intersectsSphere(bounds)) {
        if (!a.label.hidden) a.label.hidden = true;
        continue;
      }
      pose(p, a.phase + id, Math.max(0, (a.recent - 1.42) / 0.18), 0, a.motion);

      let visible = !!a.recent || aimed?.id === id;
      if (visible) {
        point.set(p.x, 1.35, p.z);
        direction.subVectors(point, eye);
        visible = trace(eye, direction, 1, []).distance >= 1;
        point.y = enemies[p.type].zones.head.top + 0.14;
        point.project(camera);
        visible = visible && Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1;
      }
      if (a.label.hidden === visible) a.label.hidden = !visible;
      if (!visible) continue;
      a.label.style.left = `${(1 + point.x) * 50}%`;
      a.label.style.top = `${(1 - point.y) * 50}%`;
    }
    submitted = shadows.count;
    for (const c of fallen) {
      c.age += dt;
      bounds.center.set(c.pose.x, 1, c.pose.z);
      bounds.radius = 3;
      if (c.age <= 1.3 && frustum.intersectsSphere(bounds))
        pose(c.pose, 0, 0, Math.min(1, c.age * c.age * c.speed), undefined, c.age);
    }
    while (fallen[0] && fallen[0].age > 1.3) fallen.shift();
    models?.end();
    for (const part of parts) {
      part.visible = part.count > 0;
      if (part.visible) part.instanceMatrix.needsUpdate = true;
    }
  }
  function clear() {
    outline.hide();
    // The session stops drawing while paused. Keep this tick frozen for resume.
  }
  function dispose() {
    models?.dispose();
    outline.dispose();
    ground.dispose();
    for (const a of actors.values()) a.label.remove();
    actors.clear();
    fallen.length = 0;
    targets = [];
    for (const part of parts) {
      scene.remove(part);
      part.dispose();
      part.geometry.dispose();
      part.material.dispose();
    }
  }
  return {
    apply,
    draw,
    clear,
    dispose,
    loaded: models?.ready ?? Promise.resolve(),
    resources() {
      let geometryBytes = 0,
        paletteBytes = 0,
        instanceBytes = parts.reduce((n, p) => n + p.instanceMatrix.array.byteLength, 0);
      for (const key of ordinary) {
        const bytes = models?.assets.get(key)?.bytes();
        if (bytes) {
          geometryBytes += bytes.geometry;
          paletteBytes += bytes.poses;
          instanceBytes += bytes.instances;
        }
      }
      const transfers = ordinary.map((key) => {
        const url = new URL(`/enemies/${key}.glb`, location.origin);
        const timing = performance.getEntriesByName(url.href, "resource").at(-1) as
          | PerformanceResourceTiming
          | undefined;
        return {
          key,
          transferBytes: timing?.transferSize ?? null,
          durationMs: timing?.duration ?? null,
        };
      });
      return {
        geometryBytes,
        paletteBytes,
        instanceBytes,
        textureBytes: models?.assets.textureBytes() ?? 0,
        transfers,
        loaded: ordinary.filter((key) => models?.assets.get(key)),
        failed: [...(models?.assets.failed ?? [])],
        fallback: !!models?.assets.failed.size,
      };
    },
    workload: () => ({
      submitted,
      culled: actors.size - submitted,
      corpses: fallen.length,
      contacts: shadows.count,
      capacity: shadows.instanceMatrix.count,
      procedural: Object.values(bodies).reduce((n, b) => n + b.count, 0),
      animated: ordinary.reduce((n, key) => n + (models?.assets.get(key)?.count() ?? 0), 0),
    }),
    diagnostics: () => ({
      loaded: ordinary.filter((key) => models?.assets.get(key)),
      failed: [...(models?.assets.failed ?? [])],
      actors: Array.from(actors, ([id, a]) => [
        id,
        a.pose?.type,
        a.motion.action,
        a.motion.seconds,
      ]),
    }),
    fallenCount: () => fallen.length,
    rendered: () => rendered,
  };
}
