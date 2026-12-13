import { type PerspectiveCamera, type Scene, Vector3 } from "three";
import { spawn } from "../../shared/movement.ts";
import type { Frame, Member, Snapshot } from "../../shared/protocol.ts";
import { RemoteBuffer } from "../game/sync.ts";
import { character } from "./character.ts";

interface Actor {
  accent: number;
  model: ReturnType<typeof character>;
  marker?: HTMLElement;
  downed?: boolean;
  dead?: boolean;
  buffer: RemoteBuffer;
}

export function participants(scene: Scene, container: HTMLElement) {
  const actors = new Map<string, Actor>();
  const point = new Vector3();

  function remove(id: string, actor: Actor) {
    actor.marker?.remove();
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
        actor = { accent: index, model: character(scene, index), buffer: new RemoteBuffer() };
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
        frame.shots?.find((s) => s.shooter === id),
        !!frame.players[id]?.canRevive && Object.values(frame.players).some((p) => p.revive > 0),
        life === "dead",
      );
      if (actor?.marker) {
        if (!actor.model.root.visible || actor.downed !== (life === "downed"))
          actor.buffer = new RemoteBuffer();
        actor.dead = life === "dead";
        actor.downed = life === "downed";
        actor.marker.classList.toggle("downed", actor.downed);
        actor.model.root.visible = true;
        actor.buffer.push(state, now);
      }
    }
  }
  function draw(camera: PerspectiveCamera, dt: number, now: number) {
    camera.updateMatrixWorld();
    for (const { model, marker, buffer, downed, dead } of actors.values()) {
      if (!marker) continue;
      const p = buffer.sample(now);
      if (!p || !model.root.visible) {
        marker.hidden = true;
        continue;
      }
      model.root.position.set(p.x, 0, p.z);
      model.root.rotation.y = -p.yaw;
      model.pose(p, dt, 0, 1, downed);
      point.set(p.x, downed ? 1.4 : p.crouched ? 1.7 : 2.1, p.z).project(camera);
      const hidden =
        !!dead || Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      if (marker.hidden !== hidden) marker.hidden = hidden;
      if (hidden) continue;
      marker.style.left = `${(1 + point.x) * 50}%`;
      marker.style.top = `${(1 - point.y) * 50}%`;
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
    dispose() {
      for (const [id, actor] of actors) remove(id, actor);
    },
  };
}
