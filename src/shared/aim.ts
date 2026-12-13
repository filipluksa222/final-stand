import { type Enemy, enemies } from "./enemies.ts";
import { cabin, type Position, type Solid, world } from "./world.ts";

const standingPivot = 1.55;
const padding = 0.16;

// Include low branches and the beams beneath the roof in the camera sweep.
const obstacles: Solid[] = [...world];
for (const s of world) {
  if (s.kind === "tree")
    obstacles.push({ ...s, bottom: 2.8, width: s.top * 0.4, depth: s.top * 0.4 });
}
for (const z of [-2.2, 2.2])
  obstacles.push({
    kind: "lintel",
    x: 0,
    z,
    width: cabin.halfWidth * 2,
    depth: 0.24,
    bottom: 2.875,
    top: 3.125,
  });

// Sweep the whole shoulder boom against expanded boxes, including the near plane.
export function clearance(
  origin: Position,
  dx: number,
  dy: number,
  dz: number,
  solids: readonly Solid[] = obstacles,
  pivot = standingPivot,
) {
  let limit = dy < 0 ? Math.min(1, (pivot - padding) / -dy) : 1;
  for (const s of solids) {
    const w = s.width / 2 + padding,
      d = s.depth / 2 + padding;
    const x = s.x - origin.x,
      z = s.z - origin.z;
    if (Math.abs(x) > w + Math.abs(dx) || Math.abs(z) > d + Math.abs(dz)) continue;
    // A parallel ray inside the slab has no limit on that axis.
    const ax = dx ? (x - w) / dx : -Infinity,
      bx = dx ? (x + w) / dx : Infinity;
    const az = dz ? (z - d) / dz : -Infinity,
      bz = dz ? (z + d) / dz : Infinity;
    const ay = dy ? (s.bottom - pivot - padding) / dy : -Infinity;
    const by = dy ? (s.top - pivot + padding) / dy : Infinity;
    if (!dy && (pivot < s.bottom - padding || pivot > s.top + padding)) continue;
    const enter = Math.max(0, Math.min(ax, bx), Math.min(az, bz), Math.min(ay, by));
    const exit = Math.min(limit, Math.max(ax, bx), Math.max(az, bz), Math.max(ay, by));
    if (enter <= exit) limit = enter;
  }
  return limit;
}

export const pitchLimits = { min: -1.12, max: 0.95 };
export interface Point extends Position {
  y: number;
}
export function boom(origin: Position, yaw: number, pitch: number, zoom: number, drop = 0) {
  const pivot = standingPivot - drop;
  const distance = 3.35 - 1.83 * zoom;
  // Tuck the shoulder in beside a trunk before it can pin the boom in place.
  // Continuous in both axes. The final sweep still enforces the full near-plane margin.
  let shoulder = 0.75 - 0.23 * zoom;
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  for (const tree of world) {
    if (tree.kind !== "tree" || Math.abs(tree.x - origin.x) > 6 || Math.abs(tree.z - origin.z) > 6)
      continue;
    const dx = tree.x - origin.x,
      dz = tree.z - origin.z;
    const side = dx * cos + dz * sin;
    const rear = dz * cos - dx * sin;
    const margin = tree.width / 2 + padding;
    if (side <= 0) continue;
    const edge = Math.max(0, (rear - distance - margin) / 1.4, (-rear - margin) / 1.4);
    shoulder = Math.min(shoulder, Math.max(0, side - margin - 0.05) + edge);
  }
  const back = distance * Math.cos(pitch);
  const x = shoulder * Math.cos(yaw) - back * Math.sin(yaw);
  const z = shoulder * Math.sin(yaw) + back * Math.cos(yaw);
  const y = 0.22 - distance * Math.sin(pitch);
  const safe = clearance(origin, x, y, z, obstacles, pivot);
  return { x, y, z, distance, safe, pivot };
}

type Box = Omit<Solid, "kind">;

function intersection(o: Point, d: Point, box: Box) {
  let near = 0,
    far = Infinity;
  for (const axis of ["x", "z", "y"] as const) {
    const half = axis === "x" ? box.width / 2 : box.depth / 2;
    const min = (axis === "y" ? box.bottom : box[axis] - half) - o[axis];
    const max = (axis === "y" ? box.top : box[axis] + half) - o[axis];
    const v = d[axis];
    if (!v) {
      if (min > 0 || max < 0) return Infinity;
      continue;
    }
    near = Math.max(near, (v > 0 ? min : max) / v);
    far = Math.min(far, (v > 0 ? max : min) / v);
    if (near > far) return Infinity;
  }
  return near;
}

export function along(o: Point, d: Point, t: number) {
  return { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
}

export interface Hit {
  id: number;
  zone: keyof typeof enemies.walker.zones;
}

// Player bodies never enter this query.
export function trace(
  o: Point,
  d: Point,
  limit: number,
  targets: readonly Enemy[],
  solids: readonly Solid[] = world,
) {
  let distance = d.y < 0 ? Math.min(limit, -o.y / d.y) : limit;
  let hit: Hit | undefined;
  for (const box of solids) distance = Math.min(distance, intersection(o, d, box));
  for (const enemy of targets) {
    if (enemy.health <= 0) continue;
    for (const zone of ["head", "body"] as const) {
      const t = intersection(o, d, { x: enemy.x, z: enemy.z, ...enemies[enemy.type].zones[zone] });
      if (t < distance) {
        distance = t;
        hit = { id: enemy.id, zone };
      }
    }
  }
  return { point: along(o, d, distance), hit, distance };
}

export function castShot(
  p: Position,
  yaw: number,
  pitch: number,
  aim: boolean | number,
  targets: readonly Enemy[],
  range: number,
  spreadX = 0,
  spreadY = 0,
  drop = 0,
) {
  const b = boom(p, yaw, pitch, Number(aim), drop);
  const camera = along({ ...p, y: b.pivot }, b, b.safe);
  // Sample the same circular cone projected by the HUD, even at steep camera angles.
  const forwardScale = Math.cos(pitch) - spreadY * Math.sin(pitch);
  const norm = Math.hypot(1, spreadX, spreadY);
  const direction = {
    x: (Math.sin(yaw) * forwardScale + Math.cos(yaw) * spreadX) / norm,
    y: (Math.sin(pitch) + Math.cos(pitch) * spreadY) / norm,
    z: (-Math.cos(yaw) * forwardScale + Math.sin(yaw) * spreadX) / norm,
  };
  const sight = trace(camera, direction, range + b.distance, targets);
  const intended = sight.point;
  const chest = { x: p.x, y: 1.36 - drop, z: p.z };
  const offset = {
    x: 0.28 * Math.cos(yaw) + 0.68 * Math.sin(yaw),
    y: 0.04 + 0.68 * Math.sin(pitch),
    z: 0.28 * Math.sin(yaw) - 0.68 * Math.cos(yaw),
  };
  // Check the whole reach, including thin walls between the torso and model.
  const reach = trace(chest, offset, 1, targets);
  if (reach.distance < 1)
    return {
      origin: chest,
      ...reach,
      distance: reach.distance * Math.hypot(offset.x, offset.y, offset.z),
    };
  // At contact range a shoulder sightline may meet a Walker before muzzle depth.
  // Shorten the boom of the firing ray to the chest, still testing every obstruction.
  const forward = (q: Point) =>
    (intended.x - q.x) * direction.x +
    (intended.y - q.y) * direction.y +
    (intended.z - q.z) * direction.z;
  const origin = sight.hit && forward(reach.point) <= 0 ? chest : reach.point;
  const dx = intended.x - origin.x,
    dy = intended.y - origin.y,
    dz = intended.z - origin.z;
  const length = Math.hypot(dx, dy, dz);
  // A retracted camera can see a surface behind the muzzle. Never reverse the ray.
  if (!length || forward(origin) <= 0)
    return { origin, point: origin, hit: undefined, distance: 0 };
  const ray = { x: dx / length, y: dy / length, z: dz / length };
  return { origin, ...trace(origin, ray, Math.min(range, length + 0.001), targets) };
}
