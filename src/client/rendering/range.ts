import * as T from "three";
import { trace, zones } from "../../shared/aim.ts";
import { type Targets, training, vitals } from "../../shared/combat.ts";
import type { Frame, Shot } from "../../shared/protocol.ts";
import { element } from "../ui/element.ts";
import { translate } from "../ui/language.ts";
import type { Preferences } from "../ui/settings.ts";
import { batch } from "./batch.ts";

function stationModel() {
  const { shape, cube, bake } = batch();
  const steel = 0x293d49,
    paint = 0xf6c776,
    stripe = 0xe55022;
  const { head, body } = zones;
  shape(cube, steel, 0, 0.06, 0, 0.83, 0.12, 0.59);
  for (const side of [-1, 1]) {
    shape(cube, steel, side * 0.16, 0.46, 0, 0.2, 0.68, 0.28);
    shape(cube, paint, side * 0.16, 0.59, 0, 0.21, 0.12, 0.29);
    shape(cube, stripe, side * 0.295, 1.22, 0, 0.13, 0.4, 0.29);
    shape(cube, steel, side * 0.295, 0.94, 0, 0.11, 0.17, 0.22);
    shape(cube, steel, 0, 1.7, side * 0.186, 0.31, 0.12, 0.02);
    for (let i = 0; i < 3; i++) {
      const size = 0.28 - i * 0.093;
      shape(
        cube,
        i % 2 ? paint : stripe,
        0,
        1.15,
        side * (0.187 + i * 0.012),
        size,
        size,
        0.014,
        0,
        Math.PI / 4,
      );
    }
  }
  shape(cube, steel, 0, 0.83, 0, 0.43, 0.17, 0.31);
  shape(cube, paint, 0, 1.16, 0, body.width - 0.15, 0.64, body.depth);
  shape(cube, stripe, 0, 1.68, 0, head.width, head.top - head.bottom, head.depth);
  const model = bake();
  model.castShadow = false;
  return model;
}

export function range(scene: T.Scene, container: HTMLElement, settings: Preferences) {
  const marker = element("hitmarker");
  const point = new T.Vector3(),
    direction = new T.Vector3();
  const stations = training.stations.map(({ x, z, id }) => {
    const model = stationModel();
    scene.add(model);
    model.position.set(x, 0, z);
    const label = document.createElement("div");
    label.className = "station";
    const title = document.createElement("span");
    const meter = document.createElement("meter");
    meter.max = training.health;
    label.append(title, meter);
    container.append(label);
    return { model, label, title, meter, id, recent: 0 };
  });
  const cube = new T.BoxGeometry();
  const glow = new T.MeshBasicMaterial({ color: 0xffdf83 });
  const shard = new T.MeshBasicMaterial({ color: 0xff7834 });
  const effects = Array.from({ length: 8 }, () => {
    const group = new T.Group();
    scene.add(group);
    const flash = new T.Mesh(cube, glow),
      line = new T.Mesh(cube, glow);
    group.add(flash, line);
    const chips = Array.from({ length: 6 }, (_, i) => {
      const mesh = new T.Mesh(cube, i % 2 ? shard : glow);
      group.add(mesh);
      return mesh;
    });
    const text = document.createElement("div");
    text.hidden = true;
    container.append(text);
    group.visible = false;
    return { group, flash, line, chips, text, age: 1, impact: new T.Vector3(), hit: false };
  });
  let targets: Targets = {},
    cursor = 0,
    markerTime = 0;
  function show(shot: Shot, local: string) {
    const fx = effects[cursor];
    cursor = (cursor + 1) % effects.length;
    if (!fx) return;
    const { origin, point: end, hit } = shot;
    fx.age = 0;
    fx.group.visible = true;
    fx.hit = !!hit;
    fx.impact.copy(end);
    fx.flash.position.copy(origin);
    fx.flash.scale.setScalar(0.135);
    fx.line.position.copy(origin).lerp(fx.impact, 0.5);
    fx.line.scale.set(0.013, 0.013, fx.flash.position.distanceTo(fx.impact));
    fx.line.lookAt(fx.impact);
    fx.text.hidden = true;
    if (!hit) return;
    const station = stations.find((s) => s.id === hit.id);
    if (station) station.recent = 1.6;
    const head = hit.zone === "head";
    fx.text.className = head ? "damage head" : "damage";
    fx.text.textContent = head
      ? `${translate(settings.language).headshot}  ${hit.damage}`
      : String(hit.damage);
    if (shot.shooter === local) {
      markerTime = 0.36;
      marker.classList.toggle("head", head);
      marker.hidden = false;
    }
  }
  function setText(el: HTMLElement, value: string) {
    if (el.textContent !== value) el.textContent = value;
  }
  function apply(frame: Frame, local: string) {
    const state = frame.players[local]?.combat;
    if (!state) return;
    for (const [key, value, max] of [
      ["hp", state.health, vitals.health],
      ["armor", state.armor, vitals.armor],
    ] as const) {
      const meter = element<HTMLMeterElement>(`${key}Meter`);
      if (meter.max !== max) meter.max = max;
      if (meter.value !== value) meter.value = value;
      setText(element(`${key}Value`), `${value} / ${max}`);
    }
    setText(element("magazine"), String(state.magazine));
    setText(element("reserve"), String(state.reserve));
    element("reloading").hidden = !state.reload;
    element("empty").hidden = !!(state.magazine || state.reserve);
    targets = frame.targets;
    for (const { model, id, meter, title } of stations) {
      const health = targets[id]?.health ?? 0;
      if (meter.value !== health) meter.value = health;
      setText(title, `${translate(settings.language).target} ${id} · ${health}`);
      model.visible = health > 0;
    }
    for (const shot of frame.shots ?? []) show(shot, local);
  }
  function project(el: HTMLElement, camera: T.PerspectiveCamera) {
    point.project(camera);
    el.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
    el.style.left = `${(1 + point.x) * 50}%`;
    el.style.top = `${(1 - point.y) * 50}%`;
  }
  function draw(camera: T.PerspectiveCamera, dt: number) {
    const eye = camera.position;
    const aimed = trace(eye, camera.getWorldDirection(direction), camera.far, targets).hit;
    for (const station of stations) {
      const { model, label, id } = station;
      model.material.emissive.setHex(station.recent > 1.46 ? 0xb34618 : 0);
      station.recent = Math.max(0, station.recent - dt);
      label.hidden = true;
      if (!model.visible || (!station.recent && aimed?.id !== id)) continue;
      point.copy(model.position);
      point.y = 1.15;
      direction.subVectors(point, eye);
      if (trace(eye, direction, 1, {}).distance < 1) continue;
      point.y = 2.04;
      project(label, camera);
    }
    for (const fx of effects) {
      if (!fx.group.visible) continue;
      const t = fx.age;
      fx.age += dt;
      fx.flash.visible = t < 0.08;
      fx.line.visible = t < 0.12;
      fx.group.visible = t < 0.72;
      fx.text.hidden = true;
      fx.chips.forEach((chip, i) => {
        chip.visible = fx.hit && t < 0.32;
        if (!chip.visible) return;
        chip.position.copy(fx.impact);
        chip.position.x += Math.cos(i * 2.4) * t * 1.6;
        chip.position.z += Math.sin(i * 2.4) * t * 1.6;
        chip.position.y += t * (1 + i * 0.35) - 5 * t * t;
        chip.scale.setScalar(0.046 * (1 - t / 0.32));
        chip.rotation.x = i + t * 10;
      });
      if (fx.hit && fx.group.visible) {
        point.copy(fx.impact);
        point.y += 0.24 + t * 0.68;
        project(fx.text, camera);
        fx.text.style.opacity = String(Math.min(1, (0.72 - t) * 4));
      }
    }
    marker.hidden = markerTime <= 0;
    markerTime = Math.max(0, markerTime - dt);
  }
  function clear() {
    markerTime = 0;
    marker.hidden = true;
    for (const fx of effects) {
      fx.text.hidden = true;
      fx.group.visible = false;
    }
    for (const s of stations) s.recent = 0;
  }
  function dispose() {
    clear();
    for (const { model, label } of stations) {
      model.removeFromParent();
      model.geometry.dispose();
      model.material.dispose();
      label.remove();
    }
    for (const { group, text } of effects) {
      group.removeFromParent();
      text.remove();
    }
    cube.dispose();
    glow.dispose();
    shard.dispose();
  }
  return { apply, draw, clear, dispose };
}
