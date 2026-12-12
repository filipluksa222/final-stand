import { type CombatState, resolveDamage } from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import { type Enemy, enemies } from "../shared/enemies.ts";
import { move, type Position, world } from "../shared/world.ts";
import { distance, navigation } from "./navigation.ts";

const walker = enemies.walker;
const { attack } = walker;
export interface Survivor {
  state: Position;
  combat: { state: CombatState };
}
export interface Walker extends Enemy {
  target: string;
  rethink: number;
  windup: number;
  cooldown: number;
  delay: number;
  route: Position[];
  repath: number;
}
export function createWalker(id: number, p: Position, delay = 0): Walker {
  return {
    id,
    x: p.x,
    z: p.z,
    type: "walker",
    health: walker.health,
    yaw: 0,
    behavior: "spawn",
    target: "",
    rethink: 0,
    windup: 0,
    cooldown: 0,
    delay,
    route: [],
    repath: 0,
  };
}

type Players = ReadonlyMap<string, Survivor>;

export function selectTarget(e: Walker, players: Players) {
  let best = "",
    score = Infinity;
  for (const [id, p] of players) {
    if (!p.combat.state.health) continue;
    const d = distance(e, p.state) - (e.target === id ? 0.8 : 0);
    if (d < score && navigation.reachable(e, p.state)) {
      best = id;
      score = d;
    }
  }
  return best;
}

function steer(e: Walker, goal: Position, horde: Walker[], speed: number) {
  const length = distance(e, goal);
  let dx = (goal.x - e.x) / Math.max(speed, length),
    dz = (goal.z - e.z) / Math.max(speed, length);
  const gap = 2 * walker.radius;
  for (const other of horde) {
    if (other === e) continue;
    const x = e.x - other.x,
      z = e.z - other.z;
    if (Math.abs(x) >= gap || Math.abs(z) >= gap) continue;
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
  move(e, dx * scale, dz * scale, walker.radius, world);
}

export function advanceWalkers(horde: Walker[], players: Players, tick: number, scale: number) {
  let budget = 2;
  for (const e of horde) {
    if (!e.health) continue;
    if (e.delay > 0) {
      e.delay--;
      continue;
    }
    if (e.cooldown) e.cooldown--;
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
    const direct = navigation.clear(e, p.state);
    if (direct && distance(e, p.state) <= attack.reach) {
      e.yaw = Math.atan2(p.state.x - e.x, e.z - p.state.z);
      if (e.cooldown) {
        e.behavior = "recover";
        continue;
      }
      e.behavior = "attack";
      if (!e.windup) e.windup = Math.ceil(attack.windup * config.targetHz);
      else if (!--e.windup) {
        Object.assign(p.combat.state, resolveDamage(p.combat.state, attack.damage));
        e.cooldown = Math.ceil(attack.cooldown * config.targetHz);
        e.behavior = "recover";
      }
      continue;
    }
    e.windup = 0;
    let goal: Position = p.state;
    if (direct) {
      e.route = [];
      e.repath = 0;
    } else {
      if (e.route[0] && !navigation.clear(e, e.route[0])) {
        e.route = [];
        e.repath = 0;
      }
      if (tick >= e.repath && budget > 0) {
        budget--;
        e.route = navigation.path(e, p.state);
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
    steer(e, goal, horde, (walker.speed * scale) / config.targetHz);
  }
}
