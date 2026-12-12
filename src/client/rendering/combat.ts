import * as T from "three";
import { maximum } from "../../shared/combat.ts";
import { types } from "../../shared/equipment.ts";
import type { Frame, Shot } from "../../shared/protocol.ts";
import { element } from "../ui/element.ts";
import { translate } from "../ui/language.ts";
import type { Preferences } from "../ui/settings.ts";
import { walkers } from "./walkers.ts";
export function combatView(scene: T.Scene, container: HTMLElement, settings: Preferences) {
  const marker = element("hitmarker");
  const point = new T.Vector3();
  const horde = walkers(scene, container, settings);
  const cube = new T.BoxGeometry();
  const glow = new T.MeshBasicMaterial({ color: 0xffdf83 });
  const shard = new T.MeshBasicMaterial({ color: 0xa10f21 });
  const effects = Array.from({ length: 8 }, () => {
    const group = new T.Group();
    scene.add(group);
    const flash = new T.Mesh(cube, glow),
      line = new T.Mesh(cube, glow);
    group.add(flash, line);
    const chips = Array.from({ length: 6 }, () => {
      const mesh = new T.Mesh(cube, shard);
      group.add(mesh);
      return mesh;
    });
    const text = document.createElement("div");
    text.hidden = true;
    container.append(text);
    group.visible = false;
    return {
      group,
      flash,
      line,
      chips,
      text,
      melee: false,
      age: 1,
      impact: new T.Vector3(),
      hit: false,
    };
  });
  let cursor = 0,
    markerTime = 0;
  function show(shot: Shot, local: string) {
    const fx = effects[cursor];
    cursor = (cursor + 1) % effects.length;
    if (!fx) return;
    const { origin, point: end, hit } = shot;
    fx.age = 0;
    fx.melee = !!shot.melee;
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
  function apply(frame: Frame, local: string, reset = false) {
    const state = frame.players[local]?.combat;
    if (!state) return;
    const vitals = maximum(state.levels);
    for (const [key, value, max] of [
      ["hp", state.health, vitals.health],
      ["armor", state.armor, vitals.armor],
    ] as const) {
      const meter = element<HTMLMeterElement>(`${key}Meter`);
      if (meter.max !== max) meter.max = max;
      if (meter.value !== value) meter.value = value;
      setText(element(`${key}Value`), `${value} / ${max}`);
    }
    const t = translate(settings.language);
    setText(
      element("belt"),
      "G / H · " +
        types
          .map((type) => `${type === state.selected ? "▸" : ""}${t[type]} ${state.grenades[type]}`)
          .join(" · "),
    );
    setText(
      element("insurance"),
      Object.keys(frame.players).length === 1
        ? `${t.selfRevive} · ${Number(state.selfRevive)}/1`
        : "",
    );
    setText(element("activeWeapon"), t[state.weapon]);
    setText(element("funds"), `${t.funds} · ${frame.players[local]?.balance}`);
    setText(element("magazine"), String(state.magazine));
    setText(element("reserve"), String(state.reserve));
    element("reloading").hidden = !state.reload;
    element("empty").hidden = !!(state.magazine || state.reserve);
    horde.apply(frame, reset);
    for (const shot of frame.shots ?? []) show(shot, local);
  }
  function project(el: HTMLElement, camera: T.PerspectiveCamera) {
    point.project(camera);
    el.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
    el.style.left = `${(1 + point.x) * 50}%`;
    el.style.top = `${(1 - point.y) * 50}%`;
  }
  function draw(camera: T.PerspectiveCamera, dt: number) {
    horde.draw(camera, dt);
    for (const fx of effects) {
      if (!fx.group.visible) continue;
      const t = fx.age;
      fx.age += dt;
      fx.flash.visible = !fx.melee && t < 0.08;
      fx.line.visible = !fx.melee && t < 0.12;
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
    horde.clear();
  }
  function dispose() {
    clear();
    horde.dispose();
    for (const { group, text } of effects) {
      group.removeFromParent();
      text.remove();
    }
    cube.dispose();
    glow.dispose();
    shard.dispose();
  }
  return { rendered: horde.rendered, apply, draw, clear, dispose };
}
