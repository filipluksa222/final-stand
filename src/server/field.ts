import { type CombatState, heal, reload } from "../shared/combat.ts";
import { config } from "../shared/config.ts";
import { quote } from "../shared/economy.ts";
import {
  drops,
  grenades,
  type Loot,
  type Projectile,
  type Timed,
  throwing,
} from "../shared/equipment.ts";
import type { Intent } from "../shared/protocol.ts";
import { arena, type Position } from "../shared/world.ts";
import type { Combat } from "./combat.ts";
import { distance, grid, visible } from "./navigation.ts";
import { hurt, type Walker } from "./walkers.ts";

// The existing Brute grid clears the player footprint, including both doors.
const walkable = grid("brute");
const spawn = { x: arena.spawnX, z: arena.spawnZ };
type Players = ReadonlyMap<
  string,
  {
    state: Position;
    combat: Combat;
    god?: boolean;
    protection?: number;
    stun?: number;
    immunity?: number;
    burn?: number;
  }
>;
type Kill = (enemy: Walker, owner: string) => void;
type Owned<T> = T & { owner: string };
type Flight = Owned<Projectile> & { dx: number; dz: number };

export function rollDrop(roll: number): Loot["type"] | undefined {
  const { ammo, health, money } = drops.chances;
  if (roll < ammo) return "ammo";
  if (roll < ammo + health) return "health";
  if (roll < ammo + health + money) return "money";
}

function collect(type: Loot["type"], combat: Combat) {
  const state = combat.state;
  if (type === "health") return heal(state, drops.health);
  if (type === "money") return combat.wallet.earn(drops.money);
  const offer = quote(state, `ammo-${state.weapon}`);
  if (offer?.kind !== "ammo" || !offer.quantity) return 0;
  state.reserve += offer.quantity;
  if (!state.magazine) reload(state);
  return offer.quantity;
}

export class Field {
  private next = 1;
  private projectiles: Flight[] = [];
  private fires: Owned<Timed>[] = [];
  private loot: Loot[] = [];

  drop(enemy: Position, roll: number) {
    const type = rollDrop(roll);
    if (!type || this.loot.length >= drops.limit) return;
    // Small enemies can die closer to a wall than a player can stand.
    const point = walkable.clear(enemy, enemy) ? enemy : walkable.nearby(enemy, drops.reach);
    if (!point || !walkable.reachable(point, spawn)) return;
    this.loot.push({ id: this.next++, type, x: point.x, z: point.z, remaining: drops.lifetime });
  }
  launch(owner: string, origin: Position, state: CombatState, intent: Intent) {
    const type = state.selected;
    if (
      state.throwCooldown ||
      !state.grenades[type] ||
      this.projectiles.length >= throwing.projectiles
    )
      return;
    state.grenades[type]--;
    state.throwCooldown = throwing.cooldown;
    const step = (throwing.range * (0.6 + 0.4 * Math.sin(intent.pitch))) / throwing.flight;
    this.projectiles.push({
      id: this.next++,
      owner,
      type,
      x: origin.x,
      z: origin.z,
      y: 1.35,
      dx: step * Math.sin(intent.yaw),
      dz: -step * Math.cos(intent.yaw),
      remaining: throwing.fuse,
    });
  }
  private advance(p: Flight) {
    const age = throwing.fuse - --p.remaining;
    if (age > throwing.flight || p.y === 0) return;
    const next = { x: p.x + p.dx, z: p.z + p.dz };
    // A conservative ground sweep blocks even low cover. The arc stays below lintels.
    if (Math.max(Math.abs(next.x), Math.abs(next.z)) >= arena.halfSize || !visible(p, next)) {
      p.y = 0;
      return;
    }
    const t = age / throwing.flight;
    p.x = next.x;
    p.z = next.z;
    p.y = (1 - t) * (1.35 + 4.4 * t);
  }
  step(players: Players, targets: Walker[], kill: Kill, friendly = false) {
    const teammateDamage = (zone: Owned<Timed>, type: Projectile["type"]) => {
      if (!friendly) return;
      const def = grenades[type];
      for (const [id, p] of players) {
        if (id === zone.owner || p.god || p.protection || !p.combat.state.health) continue;
        const d = distance(zone, p.state);
        if (d > def.radius || !visible(zone, p.state)) continue;
        if (type === "incendiary") {
          if (p.burn) continue;
          p.burn = config.targetHz;
        }
        hurt(p, def.damage * (type === "frag" ? 1 - d / def.radius : 1));
        if (type === "shock" && p.combat.state.health && !p.stun && !p.immunity)
          p.stun = grenades.shock.stun;
      }
    };
    for (const p of players.values()) if (p.burn) p.burn--;
    for (const { combat } of players.values())
      if (combat.state.throwCooldown) combat.state.throwCooldown--;
    this.loot = this.loot.filter((item) => {
      if (!--item.remaining) return false;
      for (const { state, combat } of players.values())
        if (
          combat.state.health &&
          distance(state, item) <= drops.reach &&
          visible(state, item) &&
          collect(item.type, combat)
        )
          return false;
      return true;
    });
    const damage = (zone: Owned<Timed>, enemy: Walker, amount: number) => {
      players
        .get(zone.owner)
        ?.combat.damage(zone.owner, enemy, amount, "area", (e) => kill(e, zone.owner));
    };
    for (const e of targets) if (e.burn) e.burn--;
    this.fires = this.fires.filter((zone) => {
      if (--zone.remaining % config.targetHz === 0) {
        teammateDamage(zone, "incendiary");
        for (const e of targets)
          if (
            e.health &&
            !e.burn &&
            distance(zone, e) <= grenades.incendiary.radius &&
            visible(zone, e)
          ) {
            damage(zone, e, grenades.incendiary.damage);
            e.burn = config.targetHz;
          }
      }
      return zone.remaining > 0;
    });
    this.projectiles = this.projectiles.filter((p) => {
      this.advance(p);
      if (p.remaining) return true;
      if (p.type === "incendiary") {
        if (this.fires.length === throwing.fires) this.fires.shift();
        this.fires.push({
          id: p.id,
          owner: p.owner,
          x: p.x,
          z: p.z,
          remaining: grenades.incendiary.duration,
        });
        return false;
      }
      teammateDamage(p, p.type);
      const def = grenades[p.type];
      for (const enemy of targets) {
        const d = distance(p, enemy);
        if (!enemy.health || d > def.radius || !visible(p, enemy)) continue;
        damage(p, enemy, def.damage * (p.type === "frag" ? 1 - d / def.radius : 1));
        if (p.type === "shock" && enemy.type !== "boss" && !enemy.stun && !enemy.immunity) {
          enemy.stun = grenades.shock.stun;
          enemy.windup = 0;
        }
      }
      return false;
    });
  }
  clearCombat() {
    this.projectiles = [];
    this.fires = [];
  }
  clearLoot() {
    this.loot = [];
  }
  snapshot() {
    const cm = (n: number) => Math.round(n * 100) / 100;
    const timed = ({ id, x, z, remaining }: Timed) => ({ id, x: cm(x), z: cm(z), remaining });
    return {
      projectiles: this.projectiles.map((p) => ({ ...timed(p), type: p.type, y: cm(p.y) })),
      fires: this.fires.map(timed),
      loot: this.loot.map((item) => ({ ...timed(item), type: item.type })),
    };
  }
}
