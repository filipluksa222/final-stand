import { type CombatState, resolveDamage } from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import { type Enemy, enemies } from "../shared/enemies.ts";
import { grenades } from "../shared/equipment.ts";
import { move, type Position, world } from "../shared/world.ts";
import { distance, grid, visible } from "./navigation.ts";

export interface Survivor {
  state: Position;
  god?: boolean;
  protection?: number;
  combat: { state: CombatState };
}
export interface Walker extends Enemy {
  stun: number;
  immunity: number;
  burn: number;
  contributions: Map<string, number>;
  target: string;
  rethink: number;
  windup: number;
  cooldown: number;
  areaCooldown: number;
  delay: number;
  route: Position[];
  repath: number;
}
export function createWalker(
  id: number,
  p: Position,
  delay = 0,
  type: Enemy["type"] = "walker",
  healthFactor = 1,
): Walker {
  return {
    id,
    stun: 0,
    immunity: 0,
    burn: 0,
    contributions: new Map(),
    x: p.x,
    z: p.z,
    type,
    health: Math.round(enemies[type].health * healthFactor),
    yaw: 0,
    behavior: "spawn",
    target: "",
    rethink: 0,
    windup: 0,
    cooldown: 0,
    areaCooldown: 0,
    delay,
    route: [],
    repath: 0,
  };
}

type Players = ReadonlyMap<string, Survivor>;

export function selectTarget(e: Walker, players: Players) {
  const navigation = grid(e.type);
  let best = "",
    score = Infinity;
  for (const [id, p] of players) {
    if (!p.combat.state.health) continue;
    const d = distance(e, p.state) - (e.target === id ? 0.8 : 0);
    if (d >= score) continue;
    const goal = navigation.approach(p.state, enemies[e.type].attack.reach);
    if (goal && navigation.reachable(e, goal)) {
      best = id;
      score = d;
    }
  }
  return best;
}

const largestRadius = Math.max(...Object.values(enemies).map((enemy) => enemy.radius));

function steer(e: Walker, goal: Position, horde: Walker[], speed: number) {
  const length = distance(e, goal);
  let dx = (goal.x - e.x) / Math.max(speed, length),
    dz = (goal.z - e.z) / Math.max(speed, length);
  const { radius } = enemies[e.type];
  const reach = radius + largestRadius;
  for (const other of horde) {
    if (other === e) continue;
    const x = e.x - other.x,
      z = e.z - other.z;
    if (Math.abs(x) >= reach || Math.abs(z) >= reach) continue;
    const gap = radius + enemies[other.type].radius;
    const d = Math.sqrt(x * x + z * z);
    if (d >= gap) continue;
    if (!d) {
      dx += e.id < other.id ? -1 : 1;
      continue;
    }
    const force = ((1 - d / gap) * 1.5) / d;
    dx += x * force;
    dz += z * force;
  }
  const scale = speed / Math.max(1, Math.hypot(dx, dz));
  e.yaw = Math.atan2(dx, -dz);
  move(e, dx * scale, dz * scale, radius, world);
}

export function hurt(p: Survivor, damage: number) {
  if (!p.god && !p.protection && p.combat.state.health)
    Object.assign(p.combat.state, resolveDamage(p.combat.state, damage));
}

const ticks = (seconds: number) => Math.ceil(seconds * config.targetHz);

export function advanceWalkers(
  horde: Walker[],
  players: Players,
  tick: number,
  scale: number,
  damageFactor = 1,
  bossDamageFactor = damageFactor,
  attacks = true,
) {
  let budget = 2;
  // Survivors do not move during the horde step. Share even failed wall approaches.
  const approaches = new Map<Survivor, Partial<Record<Enemy["type"], Position | null>>>();
  for (let i = 0; i < horde.length; i++) {
    const e = horde[(i + 2 * tick) % horde.length];
    if (!e) continue;
    if (!e.health) continue;
    if (e.stun) {
      e.behavior = "stunned";
      if (!--e.stun) e.immunity = grenades.shock.immunity;
      continue;
    }
    if (e.immunity) e.immunity--;
    if (e.delay > 0) {
      e.delay--;
      continue;
    }
    const { attack, speed } = enemies[e.type];
    const navigation = grid(e.type);
    if (e.cooldown) e.cooldown--;
    if (e.areaCooldown) e.areaCooldown--;
    if (!attacks && (e.behavior === "area" || e.behavior === "attack")) {
      e.behavior = "idle";
      e.windup = 0;
    }
    // A ground slam commits at the boss's feet. Recheck each survivor only at impact.
    const { area } = enemies.boss;
    if (e.behavior === "area") {
      if (!--e.windup) {
        for (const player of players.values())
          if (distance(e, player.state) <= area.reach && visible(e, player.state))
            hurt(player, area.damage * bossDamageFactor);
        e.areaCooldown = ticks(area.cooldown);
        e.cooldown = ticks(area.recovery);
        e.behavior = "recover";
      }
      continue;
    }
    if (tick >= e.rethink || !players.get(e.target)?.combat.state.health) {
      const target = selectTarget(e, players);
      if (target !== e.target) {
        e.route = [];
        e.repath = 0;
        e.windup = 0;
        e.target = target;
      }
      e.rethink = tick + 15 + (e.id % 5);
    }
    const p = players.get(e.target);
    if (!p) {
      e.behavior = "idle";
      continue;
    }
    const range = distance(e, p.state);
    if (
      attacks &&
      e.type === "boss" &&
      !e.cooldown &&
      !e.areaCooldown &&
      range <= area.reach &&
      visible(e, p.state)
    ) {
      e.behavior = "area";
      e.windup = ticks(area.windup);
      continue;
    }
    if (range <= attack.reach && visible(e, p.state)) {
      e.yaw = Math.atan2(p.state.x - e.x, e.z - p.state.z);
      if (!attacks) {
        e.behavior = "idle";
        continue;
      }
      if (e.cooldown) {
        e.behavior = "recover";
        continue;
      }
      e.behavior = "attack";
      if (!e.windup) e.windup = ticks(attack.windup);
      else if (!--e.windup) {
        hurt(p, attack.damage * (e.type === "boss" ? bossDamageFactor : damageFactor));
        e.cooldown = ticks(attack.cooldown);
        e.behavior = "recover";
      }
      continue;
    }
    e.windup = 0;
    let goals = approaches.get(p);
    if (!goals) {
      goals = {};
      approaches.set(p, goals);
    }
    if (goals[e.type] === undefined)
      goals[e.type] = navigation.approach(p.state, attack.reach) ?? null;
    let goal = goals[e.type];
    if (!goal) {
      e.behavior = "idle";
      e.rethink = 0;
      continue;
    }
    if (navigation.clear(e, goal)) {
      e.route = [];
      e.repath = 0;
    } else {
      if (e.route[0] && !navigation.clear(e, e.route[0])) {
        e.route = [];
        e.repath = 0;
      }
      // Reuse a still valid route to a nearly stationary target. A rotating
      // eligibility slot protects distant walkers from starvation in a full crowd.
      const end = e.route.at(-1);
      const due = tick >= e.repath && (!end || distance(end, goal) > 0.6 || e.route.length < 3);
      if (due && budget > 0) {
        budget--;
        e.route = navigation.path(e, goal);
        e.repath = tick + 23 + (e.id % 13);
      }
      // Skip redundant grid corners only with full footprint clearance.
      while (e.route[1] && navigation.clear(e, e.route[1])) e.route.shift();
      if (!e.route[0] || distance(e, e.route[0]) < 0.03) {
        e.behavior = "idle";
        if (e.route.length) e.repath = 0;
        continue;
      }
      goal = e.route[0];
    }
    e.behavior = "chase";
    steer(e, goal, horde, (speed * scale) / config.targetHz);
  }
}
