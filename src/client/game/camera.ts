import { MathUtils, type PerspectiveCamera } from "three";
import { cabin, type Position, type Solid, world } from "../../shared/world.ts";

const pivot = 1.55;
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

export function followCamera(camera: PerspectiveCamera) {
  let zoom = 0,
    fraction = 1;
  return (origin: Position, yaw: number, pitch: number, aim: boolean, fov: number, dt: number) => {
    zoom = MathUtils.damp(zoom, aim ? 1 : 0, 14, dt);
    const distance = MathUtils.lerp(3.35, 1.52, zoom);
    const shoulder = MathUtils.lerp(0.75, 0.52, zoom);
    const back = distance * Math.cos(pitch);
    const x = shoulder * Math.cos(yaw) - back * Math.sin(yaw);
    const z = shoulder * Math.sin(yaw) + back * Math.cos(yaw);
    const y = 0.22 - distance * Math.sin(pitch);
    const safe = clearance(origin, x, y, z);
    fraction = Math.min(safe, MathUtils.damp(fraction, 1, 9, dt));
    camera.position.set(origin.x + x * fraction, pivot + y * fraction, origin.z + z * fraction);
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    camera.fov = fov * (1 - 0.24 * zoom);
    camera.updateProjectionMatrix();
    return distance * fraction;
  };
}
