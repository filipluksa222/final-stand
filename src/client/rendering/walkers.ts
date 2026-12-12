import * as T from "three";
import { trace } from "../../shared/aim.ts";
import {
  activeCaps,
  difficultyFactors,
  type Enemy,
  enemies,
  unpack,
} from "../../shared/enemies.ts";
import type { Frame } from "../../shared/protocol.ts";
import { RemoteBuffer } from "../game/sync.ts";
import { translate } from "../ui/language.ts";
import type { Preferences } from "../ui/settings.ts";
import { batch } from "./batch.ts";
import { groundEffects } from "./groundEffects.ts";

const skin = 0x9ead70,
  torn = 0x842f32,
  blood = 0x571724,
  denim = 0x273342;
const styles = {
  walker: { coat: torn, tempo: 7, lean: 0.035, swing: 0.2 },
  runner: { coat: 0xe75d1c, tempo: 14, lean: 0.17, swing: 0.82 },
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
  for (const s of [-1, 1]) {
    if (type === "runner") {
      shape(cube, coat, s * 0.055, 1.9, -0.05, 0.055, 0.13, 0.27, 0, s * 0.12);
      shape(cube, 0x251d1a, s * 0.1, 1.71, -0.1, 0.2, 0.08, 0.36);
    } else if (type === "brute") {
      shape(cube, 0x394659, s * 0.27, 1.34, 0, 0.28, 0.32, 0.48, 0, -s * 0.3);
      shape(cube, 0xc0ccd6, s * 0.27, 1.4, -0.25, 0.21, 0.05, 0.04);
    } else if (type === "toxic") {
      shape(rock, 0xa9ec2a, s * 0.21, 1.28, 0.15, 0.24, 0.34, 0.25);
      shape(rock, 0xd4ff66, s * 0.21, 1.25, -0.19, 0.12, 0.15, 0.13);
      shape(rock, 0x445712, s * 0.12, 1.58, -0.24, 0.09, 0.1, 0.08);
    } else if (type === "boss") {
      shape(rock, coat, s * 0.26, 1.34, 0, 0.19, 0.24, 0.26);
      shape(pine, 0xffbb60, s * 0.33, 1.59, 0, 0.09, 0.47, 0.1, 0, -s * 0.5);
      shape(pine, 0xffbb60, s * 0.17, 1.81, -0.06, 0.075, 0.28, 0.09, 0, -s * 0.48);
      shape(cube, 0xff9035, s * 0.12, 1.22, -0.22, 0.065, 0.41, 0.035, 0, -s * 0.65);
    }
    shape(cube, 0x242121, s * 0.086, 1.72 + s * 0.014, -0.257, 0.13, 0.09, 0.035, 0, 0.14);
    shape(cube, 0xffbd3c, s * 0.086, 1.72 + s * 0.014, -0.28, 0.067, 0.049, 0.018);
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
    for (const i of [-1, 0, 1]) shape(cube, skin, i * 0.048, -0.73, 0.03, 0.032, 0.12, 0.06);
  } else {
    shape(cube, denim, 0, -0.31, 0, 0.18, 0.64, 0.22);
    shape(cube, 0x201e20, 0, -0.635, -0.045, 0.19, 0.15, 0.31);
  }
  return bake();
}

const corpseLimit = 12;
export function walkers(scene: T.Scene, container: HTMLElement, settings: Preferences) {
  const ground = groundEffects(scene);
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
  const parts = [...Object.values(bodies), legs, arms];
  let rendered = 0;
  legs.onAfterRender = () => {
    rendered = legs.count / 2;
  };
  const root = new T.Object3D(),
    joint = new T.Object3D();
  root.add(joint);
  const point = new T.Vector3(),
    direction = new T.Vector3();
  type Pose = Enemy & { tick: number };
  function create() {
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
      recent: 0,
      phase: 0,
      pose: undefined as Pose | undefined,
    };
  }
  const actors = new Map<number, ReturnType<typeof create>>();
  const fallen: { pose: Pose; age: number }[] = [];
  let targets: Enemy[] = [];
  function apply(frame: Frame, reset: boolean) {
    ground.apply(frame, reset);
    targets = frame.enemies.map(unpack);
    const live = new Set(targets.map((e) => e.id));
    for (const [id, a] of actors) {
      if (live.has(id)) continue;
      if (!reset && a.pose && frame.run.phase !== "over") {
        if (fallen.length === corpseLimit) fallen.shift();
        fallen.push({ pose: a.pose, age: 0 });
      }
      a.label.remove();
      actors.delete(id);
    }
    for (const e of targets) {
      const a = actors.get(e.id) ?? create();
      actors.set(e.id, a);
      if (reset) a.buffer = new RemoteBuffer<Pose>();
      a.buffer.push({ ...e, tick: frame.tick }, performance.now());
      if (a.pose && e.health < a.meter.value) a.recent = 1.6;
      if (a.meter.value !== e.health || reset) {
        a.meter.max = Math.round(
          enemies[e.type].health * difficultyFactors[frame.run.difficulty].health,
        );
        a.meter.value = e.health;
        a.title.textContent = `${translate(settings.language)[e.type]} · ${e.health}`;
      }
    }
  }
  function pose(p: Pose, phase: number, flinch: number, death: number) {
    const stride = p.behavior === "chase" ? Math.sin(phase) : 0;
    const { lean, swing } = styles[p.type];
    const { body, head } = enemies[p.type].zones;
    const width = body.width / enemies.walker.zones.body.width;
    root.scale.set(width, head.top / enemies.walker.zones.head.top, width);
    const attack = p.behavior === "area" ? 1.75 : p.behavior === "attack" ? 1 : 0;
    root.position.set(p.x, Math.abs(stride) * 0.035 + death * 0.19, p.z);
    root.rotation.set(death * 1.52, -p.yaw, 0, "YXZ");
    function set(part: T.InstancedMesh, x: number, y: number, angle: number) {
      joint.position.set(x, y, 0);
      joint.rotation.x = angle;
      joint.updateWorldMatrix(true, false);
      part.setMatrixAt(part.count++, joint.matrixWorld);
    }
    set(bodies[p.type], 0, 0, -lean + flinch * 0.16 + attack * 0.08);
    for (const sign of [-1, 1]) {
      set(legs, sign * 0.125, 0.71, sign * stride * 0.46);
      set(
        arms,
        sign * 0.31,
        1.34,
        1.14 +
          sign * (0.19 - stride * swing) +
          attack * 0.94 -
          (p.behavior === "recover" ? 0.62 : 0),
      );
    }
  }
  function draw(camera: T.PerspectiveCamera, dt: number) {
    for (const part of parts) part.count = 0;
    const eye = camera.position;
    const aimed = trace(eye, camera.getWorldDirection(direction), camera.far, targets).hit;
    for (const [id, a] of actors) {
      const p = a.buffer.sample(performance.now());
      if (!p) continue;
      a.pose = p;
      a.phase += dt * styles[p.type].tempo;
      pose(p, a.phase + id, Math.max(0, (a.recent - 1.42) / 0.18), 0);
      a.recent = Math.max(0, a.recent - dt);
      a.label.hidden = true;
      if (!a.recent && aimed?.id !== id) continue;
      point.set(p.x, 1.35, p.z);
      direction.subVectors(point, eye);
      if (trace(eye, direction, 1, []).distance < 1) continue;
      point.y = enemies[p.type].zones.head.top + 0.14;
      point.project(camera);
      if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 1) continue;
      a.label.hidden = false;
      a.label.style.left = `${(1 + point.x) * 50}%`;
      a.label.style.top = `${(1 - point.y) * 50}%`;
    }
    for (const c of fallen) {
      c.age += dt;
      pose(c.pose, 0, 0, Math.min(1, c.age * c.age * 3));
    }
    while (fallen[0] && fallen[0].age > 1.3) fallen.shift();
    for (const part of parts) part.instanceMatrix.needsUpdate = true;
  }
  function clear() {
    fallen.length = 0;
    for (const a of actors.values()) a.recent = 0;
  }
  function dispose() {
    ground.dispose();
    for (const a of actors.values()) a.label.remove();
    actors.clear();
    targets = [];
    for (const part of parts) {
      scene.remove(part);
      part.dispose();
      part.geometry.dispose();
      part.material.dispose();
    }
  }
  return { apply, draw, clear, dispose, rendered: () => rendered };
}
