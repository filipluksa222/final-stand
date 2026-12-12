// Axis-aligned solids in meters. The floor is y=0. Only overhead pieces have a raised base.
export interface Solid {
  kind: "wall" | "lintel" | "roof" | "tree" | "rock";
  x: number;
  z: number;
  width: number;
  depth: number;
  bottom: number;
  top: number;
}

export const arena = { halfSize: 30, spawnX: 0, spawnZ: 11 };
export const cabin = { halfWidth: 5, halfDepth: 4, door: 2.4, height: 3.2 };

function createWorld() {
  const solids: Solid[] = [];
  function add(
    kind: Solid["kind"],
    x: number,
    z: number,
    width: number,
    depth: number,
    top: number,
    bottom = 0,
  ) {
    solids.push({ kind, x, z, width, depth, top, bottom });
  }
  const { halfWidth: w, halfDepth: d, door, height } = cabin;
  const panel = w - door / 2;
  for (const side of [-1, 1]) {
    add("wall", side * w, 0, 0.24, d * 2, height);
    for (const edge of [-1, 1]) add("wall", edge * (w - panel / 2), side * d, panel, 0.24, height);
    add("lintel", 0, side * d, door, 0.24, height, 2.4);
  }
  add("roof", 0, 0, 2 * w + 1.2, 2 * d + 1.2, 5.6, height - 0.1);
  // One seeded obstacle per cell, with a clearing and a clear path through both doors.
  let seed = 301;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = -27; i <= 27; i += 6) {
    for (let j = -27; j <= 27; j += 6) {
      const x = i + random() * 3.6 - 1.8;
      const z = j + random() * 3.6 - 1.8;
      if ((Math.abs(x) < 7 && Math.abs(z) < 9) || (Math.abs(x) < 3 && Math.abs(z) < 16)) continue;
      if (random() < 0.28) {
        const size = 1.2 + random() * 1.25;
        add("rock", x, z, size, size * 0.85, size * 0.64);
      } else {
        const h = 7 + random() * 6;
        add("tree", x, z, h * 0.055, h * 0.055, h);
      }
    }
  }
  return solids;
}

export const world: readonly Solid[] = createWorld();

export interface Position {
  x: number;
  z: number;
}

// Substeps shorter than the footprint prevent crossing even zero-thickness barriers.
// Resolve axes independently so a blocked component does not cancel tangential motion.
export function move(
  position: Position,
  dx: number,
  dz: number,
  radius: number,
  solids: readonly Solid[],
) {
  const limit = arena.halfSize - radius;
  const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / radius);
  for (let i = 0; i < count; i++) {
    let x = Math.max(-limit, Math.min(limit, position.x + dx / count));
    let z = Math.max(-limit, Math.min(limit, position.z + dz / count));
    for (const s of solids) {
      if (s.bottom > 0 || Math.abs(position.z - s.z) >= s.depth / 2 + radius - 1e-9) continue;
      const extent = s.width / 2 + radius;
      if (Math.abs(x - s.x) < extent) x = s.x + Math.sign(position.x - s.x) * extent;
    }
    for (const s of solids) {
      if (s.bottom > 0 || Math.abs(x - s.x) >= s.width / 2 + radius - 1e-9) continue;
      const extent = s.depth / 2 + radius;
      if (Math.abs(z - s.z) < extent) z = s.z + Math.sign(position.z - s.z) * extent;
    }
    position.x = x;
    position.z = z;
  }
}
