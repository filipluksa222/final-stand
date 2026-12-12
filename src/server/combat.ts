import { castShot, type Point, pitchLimits } from "../shared/aim.ts";
import {
  advanceWeapon,
  effective,
  equip,
  fire,
  heal,
  melee,
  reload,
  select,
  weapons,
} from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import { bonus, types } from "../shared/equipment.ts";
import type { PlayerState } from "../shared/movement.ts";
import type { Intent, Shot } from "../shared/protocol.ts";
import { Wallet } from "./economy.ts";
import { distance, visible } from "./navigation.ts";
import type { Walker } from "./walkers.ts";

function valid(value: unknown): value is Intent {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 7) return false;
  const c = value as Intent;
  return (
    ["fire", "hold", "release", "reload", "primary", "pistol", "melee", "throw", "cycle"].includes(
      c.type,
    ) &&
    Number.isInteger(c.seq) &&
    c.seq > 0 &&
    c.seq <= 0x7fffffff &&
    Number.isInteger(c.tick) &&
    c.tick >= 0 &&
    Number.isFinite(c.yaw) &&
    Math.abs(c.yaw) <= Math.PI &&
    Number.isFinite(c.pitch) &&
    c.pitch >= pitchLimits.min &&
    c.pitch <= pitchLimits.max
  );
}

function compact(p: Point) {
  return {
    x: Math.round(p.x * 100) / 100,
    y: Math.round(p.y * 100) / 100,
    z: Math.round(p.z * 100) / 100,
  };
}

// The last observed tick includes up to one snapshot interval of sampling delay.
const maxObservationAge = Math.ceil(
  config.targetHz * (config.staleMs / 1000 + 1 / config.snapshotHz),
);
export class Combat {
  state = equip();
  wallet = new Wallet();
  score = this.wallet.score;
  private held?: { intent: Intent; received: number };
  private latest = 0;
  private pending: { intent: Intent; received: number }[] = [];

  stop() {
    this.held = undefined;
    this.pending.length = 0;
  }
  clear() {
    this.latest = 0;
    this.stop();
    this.wallet.resetRound();
  }
  accept(value: unknown, sessionId: string, round: number, tick: number, now: number) {
    if (
      !valid(value) ||
      value.sessionId !== sessionId ||
      value.round !== round ||
      value.seq <= this.latest ||
      value.tick > tick ||
      (value.type !== "release" && tick - value.tick > maxObservationAge)
    )
      return false;
    this.latest = value.seq;
    // At most one press of each kind per tick, consumed once in arrival order.
    const previous = this.pending.findIndex(({ intent }) => intent.type === value.type);
    if (previous !== -1) {
      // Keep the last release in order, even for release → fire → release within one tick.
      if (value.type !== "release") return false;
      this.pending.splice(previous, 1);
    }
    this.pending.push({ intent: value, received: now });
    return true;
  }
  // Hundredths of damage and ten-thousandths of healing. Never bank healing at full HP.
  damage(
    shooter: string,
    target: Walker,
    amount: number,
    source: "head" | "body" | "melee" | "area",
    onKill?: (enemy: Walker) => void,
  ) {
    if (target.health <= 0 || amount <= 0) return 0;
    const points = Math.min(Math.round(amount * 100), Math.round(target.health * 100));
    this.score.damage = (Math.round(this.score.damage * 100) + points) / 100;
    const previous = target.contributions.get(shooter) ?? 0;
    target.contributions.set(shooter, (Math.round(previous * 100) + points) / 100);
    target.health = (Math.round(target.health * 100) - points) / 100;
    if (source !== "area" && this.state.health) {
      const credit = this.state.healingCredit + points * bonus(this.state.levels, "steal");
      this.state.healingCredit = credit % 10000;
      heal(this.state, Math.floor(credit / 10000));
    }
    if (!target.health) {
      this.score.kills++;
      if (source === "head") this.score.headshots++;
      onKill?.(target);
    }
    return points / 100;
  }
  step(
    shooter: string,
    p: PlayerState,
    targets: Walker[],
    now: number,
    random = Math.random,
    onKill?: (enemy: Walker) => void,
    launch?: (intent: Intent) => void,
  ): Shot | undefined {
    const state = this.state;
    advanceWeapon(state);
    let shot: Shot | undefined;
    const shoot = (intent: Intent) => {
      if (p.mode === "dodge" || !fire(state)) return;
      const w = effective(state.weapon, state.levels);
      this.score.shots += w.pellets;
      const spread = p.mode === "sprint" ? w.spread.sprint : p.aiming ? w.spread.aim : w.spread.hip;
      const deviation = () => spread * (2 * random() - 1);
      for (let i = 0; i < w.pellets; i++) {
        const { origin, point, hit } = castShot(
          p,
          intent.yaw,
          intent.pitch,
          p.aiming,
          targets,
          w.range,
          deviation(),
          deviation(),
        );
        shot ??= { shooter, origin: compact(origin), point: compact(point) };
        if (!hit) continue;
        const target = targets.find((e) => e.id === hit.id);
        if (!target?.health) continue;
        const head = hit.zone === "head";
        this.score.hits++;
        const amount = this.damage(
          shooter,
          target,
          w.damage * (head ? w.headMultiplier : 1),
          hit.zone,
          onKill,
        );
        // One impact and one total per trigger, even across multiple targets.
        if (!shot.hit) {
          shot.point = compact(point);
          shot.hit = { ...hit, damage: amount };
        } else shot.hit.damage = Math.round((shot.hit.damage + amount) * 100) / 100;
      }
    };
    for (const sample of this.pending) {
      const { intent, received } = sample;
      if (intent.type === "release") {
        this.held = undefined;
        continue;
      }
      if (now - received >= config.staleMs) continue;
      switch (intent.type) {
        case "hold":
          if (this.held) this.held = sample;
          break;
        case "fire":
          if (weapons[state.weapon].trigger === "auto") this.held = sample;
          shoot(intent);
          break;
        case "cycle":
          state.selected = types[(types.indexOf(state.selected) + 1) % types.length] ?? "frag";
          break;
        case "throw":
          if (p.mode !== "dodge") launch?.(intent);
          break;
        case "reload":
          reload(state);
          break;
        case "primary":
        case "pistol":
          if (state.stowed && (state.stowed.weapon === "pistol") === (intent.type === "pistol")) {
            this.held = undefined;
            select(state, state.stowed);
          }
          break;
        case "melee": {
          if (state.cooldown || p.mode === "dodge") break;
          state.cooldown = melee.cooldown;
          state.credit = 0;
          this.held = undefined;
          const dx = Math.sin(intent.yaw),
            dz = -Math.cos(intent.yaw);
          let nearest: Walker | undefined,
            reach = melee.reach;
          for (const e of targets) {
            const d = distance(p, e);
            if (
              e.health &&
              d <= reach &&
              (e.x - p.x) * dx + (e.z - p.z) * dz >= melee.minCos * d &&
              visible(p, e)
            ) {
              nearest = e;
              reach = d;
            }
          }
          const end = nearest ?? { x: p.x + dx * reach, z: p.z + dz * reach };
          shot = {
            shooter,
            melee: true,
            origin: compact({ x: p.x, y: 1, z: p.z }),
            point: compact({ x: end.x, y: 1, z: end.z }),
          };
          if (nearest)
            shot.hit = {
              id: nearest.id,
              zone: "body",
              damage: this.damage(
                shooter,
                nearest,
                (melee.damage * (100 + bonus(state.levels, "damage"))) / 100,
                "melee",
                onKill,
              ),
            };
          break;
        }
      }
    }
    this.pending.length = 0;
    // A stale sample stops firing. A fresh hold can resume the same unreleased press.
    if (this.held && !shot && now - this.held.received < config.staleMs) shoot(this.held.intent);
    return shot;
  }
}
