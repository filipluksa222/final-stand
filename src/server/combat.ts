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
import { enemies } from "../shared/enemies.ts";
import { bonus, tuning, types } from "../shared/equipment.ts";
import { displaced, kick, recover, retention, spread, steady } from "../shared/handling.ts";
import { movement, type PlayerState } from "../shared/movement.ts";
import type { Difficulty, Intent, Shot } from "../shared/protocol.ts";
import { move, world } from "../shared/world.ts";
import { Wallet } from "./economy.ts";
import { distance, visible } from "./navigation.ts";
import type { Walker } from "./walkers.ts";

function valid(value: unknown, offset: number): value is Intent {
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
    c.pitch >= pitchLimits.min - offset &&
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
export const reactions = { stagger: 7, push: 0.38, near: 5 };
export function instantChance(level = 0) {
  return Math.min(48, 33 + 3 * level) / 100;
}
export function variation(roll: number) {
  return 0.9 + 0.2 * roll;
}
function react(target: Walker, p: PlayerState, close: boolean) {
  if (!target.health || target.type === "boss" || target.immunity || target.stun) return;
  target.stun = reactions.stagger;
  target.windup = 0;
  const d = distance(target, p);
  if (close && d) {
    move(
      target,
      ((target.x - p.x) * reactions.push) / d,
      ((target.z - p.z) * reactions.push) / d,
      enemies[target.type].radius,
      world,
    );
    target.route = [];
    target.repath = 0;
  }
}
export class Combat {
  recoil = steady();
  ack = 0;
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
  incapacitate() {
    this.stop();
    this.ack = 0;
    this.recoil = steady();
  }
  clear() {
    this.latest = 0;
    this.incapacitate();
    this.wallet.resetRound();
  }
  accept(value: unknown, sessionId: string, round: number, tick: number, now: number) {
    if (
      !valid(value, this.recoil.pitch + this.recoil.returnPitch) ||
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
    onKill?: (enemy: Walker, head?: boolean, sniper?: boolean) => void,
  ) {
    if (target.health <= 0 || amount <= 0) return 0;
    const effects = this.state.health ? this.state.effects : undefined;
    const scaled = Math.round(amount * (effects?.damageBoost ? 1.5 : 1) * 100);
    if (!scaled) return 0;
    const remaining = Math.round(target.health * 100);
    const points =
      effects?.instantKill && target.type !== "boss" ? remaining : Math.min(scaled, remaining);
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
      if (this.state.health) heal(this.state, bonus(this.state.levels, "bloodlust"));
      if (source === "head") this.score.headshots++;
      onKill?.(
        target,
        source === "head",
        (source === "head" || source === "body") && this.state.weapon === "sniper",
      );
    }
    return points / 100;
  }
  step(
    shooter: string,
    p: PlayerState,
    targets: Walker[],
    now: number,
    random = Math.random,
    onKill?: (enemy: Walker, head?: boolean, sniper?: boolean) => void,
    launch?: (intent: Intent) => void,
    difficulty: Difficulty = "normal",
  ): Shot | undefined {
    const state = this.state;
    advanceWeapon(state, p.mode, difficulty);
    recover(this.recoil);
    let shot: Shot | undefined;
    const shoot = (intent: Intent) => {
      if (p.mode === "dodge" || !fire(state)) return;
      const w = effective(state.weapon, state.levels);
      this.score.shots += w.pellets;
      const cone = spread(state.weapon, p, this.recoil, state.levels);
      const aim = displaced(intent.yaw, intent.pitch, this.recoil);
      const impacts: NonNullable<Shot["additional"]> = [];
      let reactionsPending: Map<Walker, boolean> | undefined;
      for (let i = 0; i < w.pellets; i++) {
        // Uniform disc around the displaced camera axis. The client never supplies spread.
        const radius = Math.tan(cone) * Math.sqrt(Math.abs(random() * 2 - 1)),
          angle = random() * 2 * Math.PI;
        const {
          origin,
          point,
          hit,
          distance: meters,
        } = castShot(
          p,
          aim.yaw,
          aim.pitch,
          p.zoom,
          targets,
          w.range,
          radius * Math.cos(angle),
          radius * Math.sin(angle),
          p.crouched ? movement.crouchDrop : 0,
        );
        shot ??= {
          shooter,
          weapon: state.weapon,
          ...(!state.effects?.unlimitedAmmo && state.magazine <= w.capacity * 0.15
            ? { low: true }
            : {}),
          origin: compact(origin),
          point: compact(point),
        };
        if (!hit) continue;
        const target = targets.find((e) => e.id === hit.id);
        if (!target?.health) continue;
        const head = hit.zone === "head";
        this.score.hits++;
        // Preserve the pellet RNG order (variation, then body crit).
        const roll = variation(random());
        const critical =
          !head && !!state.levels.overkill && random() < bonus(state.levels, "overkill") / 100;
        const amount =
          w.damage *
          retention(state.weapon, meters) *
          roll *
          (head
            ? (1 + (w.headMultiplier - 1) * (target.type === "boss" ? tuning.bossHeadBonus : 1)) *
              (1 + bonus(state.levels, "critical") / 100)
            : critical
              ? tuning.bodyCrit
              : 1);
        const instant =
          state.weapon === "sniper" &&
          head &&
          target.type !== "boss" &&
          random() < instantChance(state.levels.deadeye);
        const damage = this.damage(
          shooter,
          target,
          instant ? target.health : amount,
          hit.zone,
          onKill,
        );
        const previous = impacts.find((e) => e.hit.id === hit.id);
        if (previous) {
          if (critical) previous.hit.critical = true;
          previous.hit.damage = Math.round((previous.hit.damage + damage) * 100) / 100;
          if (previous.hit.zone !== hit.zone) previous.hit.mixed = true;
        } else
          impacts.push({
            ...(w.pellets > 1 ? { origin: compact(origin) } : {}),
            point: compact(point),
            hit: {
              ...hit,
              damage,
              ...(critical ? { critical: true } : {}),
              ...(instant || (state.effects?.instantKill && target.type !== "boss")
                ? { instant: true }
                : {}),
            },
          });
        if (state.weapon === "shotgun" || state.weapon === "sniper") {
          reactionsPending ??= new Map();
          reactionsPending.set(
            target,
            !!reactionsPending.get(target) ||
              (state.weapon === "shotgun" && meters <= reactions.near),
          );
        }
      }
      // Displacing between pellets would make subsequent rays miss the same target.
      if (reactionsPending) for (const [target, close] of reactionsPending) react(target, p, close);
      if (shot && impacts[0]) {
        Object.assign(shot, impacts[0]);
        if (impacts.length > 1) shot.additional = impacts.slice(1);
      }
      kick(this.recoil, state.weapon, p, intent.pitch, 2 * random() - 1, state.levels);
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
          this.ack = intent.seq;
          if (state.switching) break;
          if (weapons[state.weapon].trigger === "auto") this.held = sample;
          shoot(intent);
          break;
        case "cycle":
          state.selected = types[(types.indexOf(state.selected) + 1) % types.length] ?? "frag";
          break;
        case "throw":
          if (p.mode !== "dodge")
            launch?.({ ...intent, ...displaced(intent.yaw, intent.pitch, this.recoil) });
          break;
        case "reload":
          reload(state);
          break;
        case "primary":
        case "pistol":
          if (
            !state.switching &&
            state.stowed &&
            (state.stowed.weapon === "pistol") === (intent.type === "pistol")
          ) {
            this.held = undefined;
            select(state, state.stowed);
          }
          break;
        case "melee": {
          if (state.switching || state.cooldown || p.mode === "dodge") break;
          state.cooldown = melee.cooldown;
          state.credit = 0;
          this.held = undefined;
          const { yaw } = displaced(intent.yaw, intent.pitch, this.recoil);
          const dx = Math.sin(yaw),
            dz = -Math.cos(yaw);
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
