import { effective, type Weapon } from "../../shared/combat.ts";
import { config } from "../../shared/config.ts";
import { type EnemySample, unpack } from "../../shared/enemies.ts";
import { drops } from "../../shared/equipment.ts";
import type { Frame } from "../../shared/protocol.ts";
import { announcement, bossStart, broken, criticalHealth, hitKind } from "../game/feedback.ts";
import { daylight } from "../rendering/sky.ts";
import type { Mixer } from "./mixer.ts";

// One accepted frame is the entire history. Full views seed it silently on admission and recovery.
export function soundtrack(
  mixer: Pick<Mixer, "play" | "mix" | "stop"> & Partial<Pick<Mixer, "cancelReload">>,
) {
  let predicted: { seq: number; weapon: Weapon } | undefined;
  function predict(seq: number, weapon: Weapon, owner: string, low: boolean) {
    predicted = { seq, weapon };
    mixer.play(weapon, "weapons", undefined, 4, low ? 1.09 : 1, owner);
  }
  let previous: Frame | undefined;
  const enemies = new Map<number, EnemySample>();
  let heartbeat = 0;
  let headshotCooldown = 0;
  let detail = 0,
    growl = 0;
  function reset(frame?: Frame, joining = false) {
    if (
      joining &&
      !previous?.round &&
      frame?.round === 1 &&
      !frame.tick &&
      !frame.run.ticks &&
      frame.run.phase === "active"
    )
      mixer.play("start", "interface", undefined, 5);
    predicted = undefined;
    if (previous) for (const id of Object.keys(previous.players)) mixer.cancelReload?.(id);
    if (previous?.sessionId !== frame?.sessionId) headshotCooldown = 0;
    previous = frame;
    heartbeat = 0;
    enemies.clear();
    if (frame) for (const e of frame.enemies) enemies.set(e[0], e);
    growl = (frame?.run.ticks ?? 0) + config.targetHz * 2;
    detail = (frame?.run.ticks ?? 0) + config.targetHz * 6;
  }
  function music(frame: Frame) {
    const { phase, bossWave, ticks } = frame.run;
    if (phase !== "active" && phase !== "intermission") return;
    const { day } = daylight(ticks);
    mixer.mix(day, phase === "active", bossWave);
    if (ticks >= detail) {
      mixer.play(
        day > 0.5 ? "bird" : Math.random() < 0.45 ? "howl" : "owl",
        "environment",
        undefined,
        0,
      );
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
      if (last.run.phase !== "over") {
        mixer.stop(true);
        mixer.play("over", "interface", undefined, 5);
      }
      return;
    }
    music(frame);
    // Never reconstruct a backlog after a stall.
    const delta = frame.tick - last.tick;
    if (delta > config.targetHz / 2) {
      reset(frame);
      return;
    }
    if (last.run.phase === "active") headshotCooldown = Math.max(0, headshotCooldown - delta);
    const cue = announcement(frame, local);
    if (bossStart(last, frame)) {
      mixer.play("slam", "enemies", undefined, 6);
      mixer.play("bossWave", "interface", undefined, 6);
    } else if (cue) {
      const before = last.players[local]?.score.kills;
      const kills = frame.players[local]?.score.kills;
      const fresh = before !== undefined && kills !== undefined && kills > before;
      const chain = cue === "double" || cue === "triple" || cue === "multi";
      if (!chain) mixer.play(cue, "interface", undefined, 5);
      if (fresh && run.phase === "active") {
        if (chain) mixer.play(cue, "interface");
        else if (!before) mixer.play("firstBlood", "interface");
        else if (
          !headshotCooldown &&
          frame.eliminations?.some((e) => e.owner === local && e.head)
        ) {
          if (mixer.play("headshot", "interface")) headshotCooldown = 8 * config.targetHz;
        }
      }
    }
    if (run.phase !== last.run.phase) {
      if (run.phase === "intermission") mixer.play("complete", "interface", undefined, 5);
      if (run.phase === "active" && !run.bossWave) mixer.play("wave", "interface", undefined, 5);
    }
    const crossed = (period: number, offset = 0) => (frame.tick + offset) % period < delta;
    // Only the acknowledged press was predicted. Held fire and peers use confirmed reports.
    let confirmed: Weapon | undefined;
    if (predicted && (frame.players[local]?.combatAck ?? 0) >= predicted.seq) {
      confirmed = predicted.weapon;
      predicted = undefined;
    }
    for (const shot of frame.shots ?? []) {
      const gun = shot.weapon ?? frame.players[shot.shooter]?.combat.weapon;
      if (confirmed && shot.shooter === local && !shot.melee && gun === confirmed)
        confirmed = undefined;
      else if (gun)
        mixer.play(
          shot.melee ? "melee" : gun,
          "weapons",
          shot.origin,
          shot.shooter === local ? 4 : 3,
          shot.low ? 1.09 : 1,
          shot.shooter,
        );
      if (shot.hit) {
        if (shot.melee) mixer.play("impact", "weapons", shot.point, 3);
        if (shot.shooter === local && !cue) {
          const kind = hitKind(shot.hit);
          mixer.play(
            kind === "hit" && enemies.get(shot.hit.id)?.[1] === "boss" ? "bossHit" : kind,
            "interface",
            undefined,
            3,
          );
        }
      }
    }
    for (const [id, p] of Object.entries(frame.players)) {
      const old = last.players[id];
      if (!old) continue;
      const { state, combat, life } = p;
      if (p.score.selfRevives > old.score.selfRevives) mixer.play("self", "interface", state, 5);
      else if (old.life !== life && life !== "dead")
        mixer.play(life === "downed" ? "down" : "revive", "interface", state, 5);
      if (id === local && broken(old.combat, combat))
        mixer.play("broken", "interface", undefined, 5);
      else if (id === local && combat.health + combat.armor < old.combat.health + old.combat.armor)
        mixer.play("hurt", "interface", undefined, 4);
      if (
        !p.alive ||
        combat.switching ||
        combat.weapon !== old.combat.weapon ||
        (old.combat.reload && !combat.reload)
      )
        mixer.cancelReload?.(id);
      if (!p.alive) continue;
      const danger = criticalHealth(combat);
      if (id === local && danger && frame.tick >= heartbeat) {
        mixer.play("heart", "interface", undefined, 3, 0.84 + 0.34 * danger);
        heartbeat = frame.tick + Math.round(config.targetHz * (1.34 - danger * 0.8));
      }
      if (combat.weapon !== old.combat.weapon) mixer.play("swap", "weapons", state);
      const speed = { pistol: 1.28, smg: 1.12, ar: 1, shotgun: 0.86, sniper: 0.93, lmg: 0.71 }[
        combat.weapon
      ];
      const same = combat.weapon === old.combat.weapon;
      if (
        combat.reload &&
        !combat.switching &&
        (!old.combat.reload || old.combat.switching || !same)
      )
        mixer.play("reload", "weapons", state, 3, speed, id, combat.weapon);
      if (same && old.combat.reload && !combat.switching) {
        const insert =
          effective(combat.weapon, combat.levels).reloadSeconds * config.targetHz * 0.38;
        if (combat.reload > 0 && combat.reload <= insert && old.combat.reload > insert)
          mixer.play("insert", "weapons", state, 3, speed, id, combat.weapon);
        if (
          !combat.reload &&
          combat.magazine > old.combat.magazine &&
          combat.reserve < old.combat.reserve
        )
          mixer.play("chamber", "weapons", state, 3, speed, id, combat.weapon);
      }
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
    const listener = frame.players[local]?.alive
      ? frame.players[local]
      : Object.values(frame.players).find((p) => p.alive);
    let nearby: EnemySample | undefined,
      nearest = 20;
    for (const e of frame.enemies) {
      if (listener && run.ticks >= growl && e[6] === "chase") {
        const d = Math.hypot(e[2] / 100 - listener.state.x, e[3] / 100 - listener.state.z);
        if (d < nearest) {
          nearest = d;
          nearby = e;
        }
      }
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
    if (run.ticks >= growl) {
      if (nearby)
        mixer.play(
          nearby[1] === "toxic" ? "toxicCall" : nearby[1],
          "enemies",
          unpack(nearby),
          2,
          0.89 + 0.22 * Math.random(),
        );
      growl = run.ticks + config.targetHz * (nearby ? 2.4 + Math.random() * 4 : 0.7);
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
  return { reset, music, apply, predict };
}
