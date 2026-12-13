import { config } from "../../shared/config.ts";
import { type EnemySample, unpack } from "../../shared/enemies.ts";
import { drops } from "../../shared/equipment.ts";
import type { Frame } from "../../shared/protocol.ts";
import { daylight } from "../rendering/sky.ts";
import type { Mixer } from "./mixer.ts";

// One accepted frame is the entire history. Full views seed it silently on admission and recovery.
export function soundtrack(mixer: Pick<Mixer, "play" | "mix" | "stop">) {
  let previous: Frame | undefined;
  const enemies = new Map<number, EnemySample>();
  let detail = 0;
  function reset(frame?: Frame) {
    previous = frame;
    enemies.clear();
    if (frame) for (const e of frame.enemies) enemies.set(e[0], e);
    detail = (frame?.run.ticks ?? 0) + config.targetHz * 6;
  }
  function music(frame: Frame) {
    const { phase, bossWave, ticks } = frame.run;
    if (phase !== "active" && phase !== "intermission") return;
    const { day } = daylight(ticks);
    mixer.mix(day, phase === "active", bossWave);
    if (ticks >= detail) {
      mixer.play(day > 0.5 ? "bird" : "owl", "environment", undefined, 0);
      detail = ticks + config.targetHz * (12 + Math.random() * 21);
    }
  }
  function apply(frame: Frame, local: string) {
    const last = previous;
    if (!last || last.sessionId !== frame.sessionId || last.round !== frame.round) {
      reset(frame);
      return;
    }
    if (frame.tick <= last.tick) return;
    previous = frame;
    const { run } = frame;
    if (run.phase === "over") {
      mixer.stop();
      if (last.run.phase !== "over") mixer.play("over", "interface", undefined, 5);
      return;
    }
    music(frame);
    if (run.phase !== last.run.phase) {
      if (run.phase === "intermission") mixer.play("complete", "interface", undefined, 5);
      if (run.phase === "active" && run.bossWave) mixer.play("warning", "enemies", undefined, 5);
    }
    // Never reconstruct a backlog after a stall.
    const delta = frame.tick - last.tick;
    if (delta > config.targetHz / 2) {
      reset(frame);
      return;
    }
    const crossed = (period: number, offset = 0) => (frame.tick + offset) % period < delta;
    for (const shot of frame.shots ?? []) {
      const gun = frame.players[shot.shooter]?.combat.weapon;
      if (gun)
        mixer.play(
          shot.melee ? "melee" : gun,
          "weapons",
          shot.origin,
          shot.shooter === local ? 4 : 3,
        );
      if (shot.hit) {
        if (shot.melee) mixer.play("impact", "weapons", shot.point, 3);
        if (shot.shooter === local) mixer.play("hit", "interface", undefined, 2);
      }
    }
    for (const [id, p] of Object.entries(frame.players)) {
      const old = last.players[id];
      if (!old) continue;
      const { state, combat, life } = p;
      if (p.score.selfRevives > old.score.selfRevives) mixer.play("self", "interface", state, 5);
      else if (old.life !== life && life !== "dead")
        mixer.play(life === "downed" ? "down" : "revive", "interface", state, 5);
      if (!p.alive) continue;
      if (combat.weapon !== old.combat.weapon) mixer.play("swap", "weapons", state);
      if (combat.reload && !old.combat.reload) mixer.play("reload", "weapons", state);
      if (!combat.magazine && old.combat.magazine) mixer.play("empty", "weapons", state);
      const mode = state.mode;
      if (mode === "dodge" && (old.state.mode !== mode || state.dodgeLeft > old.state.dodgeLeft))
        mixer.play("dodge", "environment", state, 3);
      if (
        (mode === "walk" || mode === "sprint") &&
        crossed(mode === "walk" ? 14 : 9) &&
        (state.x !== old.state.x || state.z !== old.state.z)
      )
        mixer.play(mode === "walk" ? "step" : "sprint", "environment", state, 1);
    }
    for (const e of frame.enemies) {
      const [id, type, x, z, , , behavior] = e;
      const old = enemies.get(id);
      enemies.delete(id);
      if (!old) continue;
      if (type === "boss" && behavior !== old[6] && (behavior === "area" || behavior === "attack"))
        mixer.play("warning", "enemies", unpack(e), 5);
      if (behavior === "recover" && (old[6] === "area" || old[6] === "attack"))
        mixer.play(type === "boss" ? "slam" : "claw", "enemies", unpack(e), 4);
      if (behavior === "chase" && (x !== old[2] || z !== old[3]) && crossed(47, id * 17))
        mixer.play("shuffle", "enemies", unpack(e), 0);
    }
    for (const e of enemies.values()) mixer.play("death", "enemies", unpack(e), 2);
    enemies.clear();
    for (const e of frame.enemies) enemies.set(e[0], e);
    for (const p of last.projectiles)
      if (
        p.type !== "incendiary" &&
        p.remaining <= delta &&
        !frame.projectiles.some((q) => q.id === p.id)
      )
        mixer.play(p.type, "weapons", p, 5);
    for (const fire of frame.fires) {
      if (!last.fires.some((f) => f.id === fire.id)) mixer.play("incendiary", "weapons", fire, 4);
      else if (crossed(19, fire.id)) mixer.play("burn", "environment", fire, 1);
    }
    for (const zone of frame.hazards)
      if (!last.hazards.some((h) => h.id === zone.id) || crossed(32, zone.id))
        mixer.play("toxic", "environment", zone, 2);
    for (const item of last.loot) {
      if (item.remaining <= delta || frame.loot.some((l) => l.id === item.id)) continue;
      if (
        Object.values(frame.players).some(
          ({ state }) => Math.hypot(item.x - state.x, item.z - state.z) <= drops.reach + 0.5,
        )
      )
        mixer.play("pickup", "interface", item, 3);
    }
  }
  return { reset, music, apply };
}
