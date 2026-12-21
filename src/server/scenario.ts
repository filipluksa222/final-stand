import {
  bossLimit,
  type DevelopmentResult,
  ordinarySpecies,
  type Spawn,
  testCapacity,
} from "../shared/developer.ts";
import type { Enemy } from "../shared/enemies.ts";
import { cabin, type Position } from "../shared/world.ts";
import type { Survivor } from "./walkers.ts";
import { type Rules, spawnPoint, type Waves } from "./waves.ts";

// Staggered arcs. Consume each site at most once, even on a failed search.
function sites(op: Spawn, origin: Position & { yaw: number }, rules: Rules) {
  if (op.placement === "normal") {
    const offset = op.seed % rules.locations.length;
    return [...rules.locations.slice(offset), ...rules.locations.slice(0, offset)];
  }
  const points: Position[] = [];
  const arc = op.placement === "front" ? 1.5 : Math.PI * 2;
  for (let r = rules.safeDistance + 0.1; r < 54; r += 1.3) {
    const n = Math.floor((r * arc) / 1.35);
    for (let i = 0; i < n; i++) {
      const a = origin.yaw + arc * ((i + (op.seed % 997) / 997) / n - 0.5);
      const x = Math.round(100 * (origin.x + r * Math.sin(a))) / 100;
      const z = Math.round(100 * (origin.z - r * Math.cos(a))) / 100;
      if (Math.abs(x) > cabin.halfWidth + 1 || Math.abs(z) > cabin.halfDepth + 1)
        points.push({ x, z });
    }
  }
  return points;
}
export function spawnTest(
  waves: Waves,
  players: Survivor[],
  origin: Position & { yaw: number },
  rules: Rules,
  op: Spawn,
): DevelopmentResult {
  const available = testCapacity - waves.active.length;
  const bosses = bossLimit - waves.active.filter((e) => e.type === "boss").length;
  const limit = Math.min(available, op.species === "boss" ? bosses : available, op.count);
  const local = { ...rules, locations: sites(op, origin, rules) };
  let spawned = 0;
  let index = 0;
  while (spawned < limit && index < local.locations.length) {
    const type: Enemy["type"] =
      op.species === "mixed"
        ? (ordinarySpecies[(op.seed + spawned) % ordinarySpecies.length] ?? "walker")
        : op.species;
    const p = spawnPoint(index, players, waves.active, local, type, false);
    if (!p) break;
    index = local.locations.indexOf(p, index) + 1;
    waves.add(type, p, 0);
    spawned++;
  }
  const reason =
    spawned < limit
      ? "No more safe sites."
      : limit < op.count
        ? op.species === "boss" && bosses <= available
          ? "Boss limit reached."
          : "Capacity reached."
        : "";
  return {
    ok: spawned === op.count,
    spawned,
    requested: op.count,
    message: `Spawned ${spawned} of ${op.count}. ${reason}`,
  };
}
