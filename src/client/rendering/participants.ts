import { type PerspectiveCamera, type Scene, Vector3 } from "three";
import { config } from "../../shared/config.ts";
import { type PlayerState, spawn } from "../../shared/movement.ts";
import type { Frame, Member, Snapshot } from "../../shared/protocol.ts";
import { RemoteBuffer } from "../game/sync.ts";
import { translate } from "../ui/language.ts";
import type { Preferences } from "../ui/settings.ts";
import { character } from "./character.ts";

export function reloadLabel(label: string, elapsedTicks: number) {
  return label.toUpperCase() + ".".repeat(Math.floor(elapsedTicks / (0.3 * config.targetHz)) % 4);
}
interface Actor {
  accent: number;
  model: ReturnType<typeof character>;
  marker?: HTMLElement;
  reload: HTMLElement;
  loading?: boolean;
  reloadStart?: number;
  remote: boolean;
  pose?: PlayerState;
  downed?: boolean;
  dead?: boolean;
  buffer: RemoteBuffer;
}

export function participants(
  scene: Scene,
  container: HTMLElement,
  settings: Preferences,
  watching: boolean,
) {
  const actors = new Map<string, Actor>();
  const point = new Vector3();

  function remove(id: string, actor: Actor) {
    actor.marker?.remove();
    actor.reload.remove();
    actor.model.dispose();
    actors.delete(id);
  }
  function sync(members: Member[], local: string, frame: Snapshot) {
    for (const [id, actor] of actors) if (!members.some((m) => m.id === id)) remove(id, actor);
    members.forEach(({ id, name }, index) => {
      let actor = actors.get(id);
      if (actor && actor.accent !== index) {
        remove(id, actor);
        actor = undefined;
      }
      if (!actor) {
        const reload = document.createElement("span");
        reload.hidden = true;
        reload.className = "reloadLabel";
        container.append(reload);
        actor = {
          reload,
          remote: watching || id !== local,
          accent: index,
          model: character(scene, index),
          buffer: new RemoteBuffer(),
        };
        if (id !== local) {
          actor.marker = document.createElement("span");
          actor.marker.className = "marker";
          container.append(actor.marker);
        }
        actors.set(id, actor);
      }
      if (actor.marker) actor.marker.textContent = name;
      actor.buffer = new RemoteBuffer();
      const p = frame.players[id]?.state ?? spawn();
      actor.model.root.position.set(p.x, 0, p.z);
      actor.model.root.rotation.y = -p.yaw;
      actor.model.facing.reset(p.yaw);
      actor.model.pose(p, 0, 0, 1);
    });
    push(frame, performance.now());
    return actors.get(local)?.model;
  }
  function push(frame: Frame, now: number) {
    for (const [id, { state, combat, life }] of Object.entries(frame.players)) {
      const actor = actors.get(id);
      actor?.model.updateWeapon(
        combat,
        frame.shots?.findLast((s) => s.shooter === id),
        !!frame.players[id]?.canRevive && Object.values(frame.players).some((p) => p.revive > 0),
        life === "dead",
      );
      if (!actor) continue;
      actor.loading = frame.players[id]?.alive && combat.reload > 0 && !combat.switching;
      if (actor.loading) {
        actor.reloadStart ??= frame.tick;
        const label = reloadLabel(
          translate(settings.language).reloading,
          frame.tick - actor.reloadStart,
        );
        if (actor.reload.textContent !== label) actor.reload.textContent = label;
      } else {
        actor.reloadStart = undefined;
        if (!actor.reload.hidden) actor.reload.hidden = true;
      }
      if (actor.remote) {
        if (actor.dead !== (life === "dead") || actor.downed !== (life === "downed"))
          actor.buffer = new RemoteBuffer();
        actor.dead = life === "dead";
        actor.downed = life === "downed";
        actor.marker?.classList.toggle("downed", actor.downed);
        actor.model.root.visible = true;
        actor.buffer.push({ ...state, tick: frame.tick }, now);
      }
    }
  }
  function animate(now: number, dt: number) {
    for (const actor of actors.values()) {
      if (!actor.remote) continue;
      const p = actor.buffer.sample(now);
      actor.pose = p;
      if (!p) continue;
      const { model } = actor;
      model.root.position.set(p.x, 0, p.z);
      model.root.rotation.y = -p.yaw;
      model.pose(p, dt, 0, 1, actor.downed);
    }
  }
  function place(node: HTMLElement, visible: boolean, above = 0) {
    if (node.hidden === visible) node.hidden = !visible;
    if (!visible) return;
    const left = `${Math.round(((1 + point.x) * innerWidth) / 2)}px`;
    const top = `${Math.round(((1 - point.y) * innerHeight) / 2 - above)}px`;
    if (node.style.left !== left) node.style.left = left;
    if (node.style.top !== top) node.style.top = top;
  }
  function draw(camera: PerspectiveCamera, paused: boolean) {
    camera.updateMatrixWorld();
    for (const { model, marker, dead, reload, loading } of actors.values()) {
      if (!marker && !loading && reload.hidden) continue;
      model.head.getWorldPosition(point);
      point.y += 0.54;
      point.project(camera);
      const visible =
        model.root.visible &&
        !dead &&
        Math.abs(point.z) <= 1 &&
        Math.abs(point.x) <= 1 &&
        Math.abs(point.y) <= 1;
      if (marker) place(marker, visible);
      const show = !!loading && visible && !paused;
      place(reload, show, marker ? 30 : 0);
    }
  }
  function positions() {
    return Array.from(actors, ([id, { model }]) => ({
      id,
      x: model.root.position.x,
      z: model.root.position.z,
    }));
  }
  return {
    sync,
    push,
    draw,
    positions,
    animate,
    pose: (id: string) => actors.get(id)?.pose,
    hideLabels() {
      for (const { reload } of actors.values()) if (!reload.hidden) reload.hidden = true;
    },
    dispose() {
      for (const [id, actor] of actors) remove(id, actor);
    },
  };
}
