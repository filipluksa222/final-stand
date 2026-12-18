import * as T from "three";
import { maximum, weapons } from "../../shared/combat.ts";
import { types } from "../../shared/equipment.ts";
import type { Frame, Shot } from "../../shared/protocol.ts";
import { hitKind } from "../game/feedback.ts";
import { element } from "../ui/element.ts";
import { money, translate } from "../ui/language.ts";
import type { Preferences } from "../ui/settings.ts";
import { feedback } from "./feedback.ts";
import { lootHud } from "./loot.ts";
import { quality } from "./quality.ts";
import { walkers } from "./walkers.ts";
export function combatView(
  scene: T.Scene,
  container: HTMLElement,
  settings: Preferences,
  renderer?: T.WebGLRenderer,
) {
  const loot = lootHud();
  const marker = element("hitmarker");
  const point = new T.Vector3();
  const horde = walkers(scene, container, settings, renderer);
  const cube = new T.BoxGeometry();
  const glow = new T.MeshBasicMaterial({ color: 0xffdf83 });
  const alerts = feedback(scene, settings);
  const slots = 20;
  const shards = new T.InstancedMesh(
    cube,
    new T.MeshBasicMaterial(),
    slots * quality.high.particles * 4,
  );
  const chip = new T.Object3D(),
    tint = new T.Color();
  shards.count = 0;
  shards.frustumCulled = false;
  scene.add(shards);
  const flare = new T.OctahedronGeometry(1);
  const effects = Array.from({ length: slots }, () => {
    const group = new T.Group();
    scene.add(group);
    const flash = new T.Mesh(flare, glow),
      line = new T.Mesh(cube, glow);
    group.add(flash, line);
    const text = document.createElement("div");
    text.hidden = true;
    container.append(text);
    group.visible = false;
    return {
      group,
      flash,
      line,
      impactVisible: false,
      text,
      melee: false,
      age: 1,
      impact: new T.Vector3(),
      hit: false,
      intensity: 1,
      lane: 0,
    };
  });
  let cursor = 0,
    markerTime = 0;
  function show(shot: Shot, local: string, range: number, eliminated: boolean, boss: boolean) {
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
    fx.impactVisible =
      !!hit || (!fx.melee && fx.flash.position.distanceTo(fx.impact) < range - 0.01);
    fx.flash.lookAt(fx.impact);
    fx.line.position.copy(origin).lerp(fx.impact, 0.5);
    fx.line.scale.set(0.023, 0.023, fx.flash.position.distanceTo(fx.impact));
    fx.line.lookAt(fx.impact);
    fx.text.hidden = true;
    if (!hit) return;
    const kind = hitKind(hit),
      head = kind === "head";
    fx.intensity = head || eliminated ? 4 : 3;
    fx.lane = (cursor % 3) - 1;
    alerts.stains.add(end, head ? 0.43 : 0.27, settings.graphics);
    fx.text.className = `damage ${kind}`;
    fx.text.style.fontSize = `${Math.round(19 + Math.min(15, Math.sqrt(hit.damage) * 0.82) + (head ? 4 : 0))}px`;
    fx.text.textContent = hit.instant
      ? translate(settings.language).instant
      : head
        ? `${translate(settings.language).headshot}  ${hit.damage}`
        : (kind === "critical" ? "CRIT " : "") + String(hit.damage);
    if (shot.shooter === local) {
      markerTime = 0.36;
      marker.classList.toggle("head", head);
      marker.classList.toggle("critical", kind === "critical");
      marker.classList.toggle("boss", boss);
      marker.classList.toggle("lethal", eliminated);
      marker.hidden = false;
    }
  }
  function setText(el: HTMLElement, value: string) {
    if (el.textContent !== value) el.textContent = value;
  }
  function apply(
    frame: Frame,
    local: string,
    reset = false,
    development?: import("../../shared/developer.ts").TestState,
  ) {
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
    const belt = element("belt");
    const selection =
      settings.language + types.map((type) => state.grenades[type]).join(",") + state.selected;
    if (belt.dataset.selection !== selection) {
      belt.dataset.selection = selection;
      belt.replaceChildren(
        "G / H · ",
        ...types.map((type) => {
          const item = document.createElement("span");
          item.textContent = `${t[type]} ${state.grenades[type]}`;
          if (type === state.selected) item.setAttribute("aria-current", "true");
          return item;
        }),
      );
    }
    setText(
      element("insurance"),
      Object.keys(frame.players).length === 1
        ? `${t.selfRevive} · ${Number(state.selfRevive)}/1`
        : "",
    );
    setText(element("activeWeapon"), t[state.weapon]);
    setText(
      element("funds"),
      `${t.funds} · ${money(settings.language, frame.players[local]?.balance ?? 0)}`,
    );
    setText(element("magazine"), state.effects?.unlimitedAmmo ? "∞" : String(state.magazine));
    setText(element("reserve"), String(state.reserve));
    if (element("reloading").hidden === !!state.reload) element("reloading").hidden = !state.reload;
    const hasAmmo = !!(state.effects?.unlimitedAmmo || state.magazine || state.reserve);
    if (element("empty").hidden !== hasAmmo) element("empty").hidden = hasAmmo;
    loot.apply(frame, local, reset);
    alerts.apply(frame, local, reset);
    horde.apply(frame, reset, development);
    for (const shot of frame.shots ?? []) {
      const range =
        weapons[shot.weapon ?? frame.players[shot.shooter]?.combat.weapon ?? "pistol"].range;
      const display = (s: Shot) => {
        const death = frame.eliminations?.find((e) => e.id === s.hit?.id && e.owner === s.shooter);
        const boss =
          death?.boss || frame.enemies.some((e) => e[0] === s.hit?.id && e[1] === "boss");
        show(s, local, range, !!death, boss);
      };
      display(shot);
      for (const impact of shot.additional ?? []) display({ ...shot, ...impact });
    }
  }
  function project(el: HTMLElement, camera: T.PerspectiveCamera) {
    point.project(camera);
    el.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
    el.style.left = `${(1 + point.x) * 50}%`;
    el.style.top = `${(1 - point.y) * 50}%`;
  }
  function draw(camera: T.PerspectiveCamera, dt: number) {
    alerts.draw(camera, dt);
    loot.draw(camera, dt);
    horde.draw(camera, dt);
    shards.count = 0;
    for (const fx of effects) {
      if (!fx.group.visible) continue;
      const t = fx.age;
      fx.age += dt;
      fx.flash.visible = !fx.melee && t < 0.08;
      const size = Math.max(0, 1 - t / 0.08);
      fx.flash.scale.set(0.17 * size, 0.22 * size, 0.48 * size);
      fx.line.visible = !fx.melee && t < 0.145;
      fx.group.visible = t < 0.72;
      if (!fx.group.visible) fx.text.hidden = true;
      if (fx.impactVisible && t < 0.44) {
        const count = quality[settings.graphics].particles * (fx.hit ? fx.intensity : 1);
        for (let i = 0; i < count; i++) {
          const a = i * 2.4;
          chip.position.copy(fx.impact);
          chip.position.x += Math.cos(a) * t * (1 + (i % 3));
          chip.position.z += Math.sin(a) * t * 1.6;
          chip.position.y = Math.max(0.05, chip.position.y + t * (0.6 + (i % 4)) - 7 * t * t);
          const r = (fx.hit ? 0.065 : 0.032) * (1 - t / 0.44);
          chip.scale.set(r, r * 2.4, r);
          chip.rotation.set(i + t * 10, a, i);
          chip.updateMatrix();
          shards.setMatrixAt(shards.count, chip.matrix);
          shards.setColorAt(
            shards.count++,
            tint.setHex(fx.hit ? (i % 2 ? 0xd31a30 : 0x6d051b) : 0xffc767),
          );
        }
      }
      if (fx.hit && fx.group.visible) {
        point.copy(fx.impact);
        point.y += 0.24 + t * 0.95;
        fx.text.style.marginLeft = `${fx.lane * (26 + t * 32)}px`;
        project(fx.text, camera);
        fx.text.style.opacity = String(Math.min(1, (0.72 - t) * 4));
      }
    }
    shards.instanceMatrix.needsUpdate = true;
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true;
    if (marker.hidden !== markerTime <= 0) marker.hidden = markerTime <= 0;
    markerTime = Math.max(0, markerTime - dt);
  }
  function clear() {
    markerTime = 0;
    marker.hidden = true;
    for (const fx of effects) {
      fx.text.hidden = true;
      fx.group.visible = false;
    }
    shards.count = 0;
    loot.clear();
    alerts.clear();
    horde.clear();
  }
  function dispose() {
    clear();
    loot.dispose();
    alerts.dispose();
    horde.dispose();
    for (const { group, text } of effects) {
      group.removeFromParent();
      text.remove();
    }
    cube.dispose();
    glow.dispose();
    shards.removeFromParent();
    shards.material.dispose();
    shards.dispose();
    flare.dispose();
  }
  function metrics() {
    return {
      decals: alerts.stains.spots.length,
      fallen: horde.fallenCount(),
      fragments: shards.count,
      tracers: effects.filter((fx) => fx.group.visible && fx.line.visible).length,
      numbers: effects.filter((fx) => !fx.text.hidden).length,
    };
  }
  return {
    resources: horde.resources,
    workload: horde.workload,
    loaded: horde.loaded,
    diagnostics: horde.diagnostics,
    metrics,
    rendered: horde.rendered,
    apply,
    draw,
    clear,
    dispose,
  };
}
