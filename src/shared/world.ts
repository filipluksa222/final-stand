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

export const arena = { halfSize: 36.75, spawnX: 0, spawnZ: 11 };
export const cabin = { halfWidth: 7.2, halfDepth: 5.6, door: 2.8, partition: 3.2, height: 3.2 };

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
    // A continuous central hall with two routes around each side room partition.
    add("wall", side * cabin.partition, 0, 0.24, 5.2, height);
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
  // Keep the original inner forest seed. Clear the eaves and retain wide flank routes.
  const inner = solids.filter(
    (s) =>
      (s.kind !== "tree" && s.kind !== "rock") ||
      Math.abs(s.x) > w + 1.4 + s.width / 2 ||
      Math.abs(s.z) > d + 1.4 + s.depth / 2,
  );
  for (const side of [-1, 1]) {
    for (let i = -30; i <= 30; i += 5) {
      const large = i === side * 15 || i === -side * 25;
      const size = large ? 3.5 : 0.56;
      for (const axis of [0, 1]) {
        const edge = side * (32 + random() * 1.3);
        const along = i + random() * 1.5;
        inner.push({
          kind: large ? "rock" : "tree",
          x: axis ? edge : along,
          z: axis ? along : edge,
          width: size,
          depth: size,
          bottom: 0,
          top: large ? 3.2 : 8 + random() * 4,
        });
      }
    }
  }
  return inner;
}

export const world: readonly Solid[] = createWorld();

export interface Position {
  x: number;
  z: number;
}

// Ground sweeps move at most one radius per substep. Keep original solid order
// within each padded band so sliding and corner resolution remain identical.
const bands = Array.from({ length: Math.ceil((arena.halfSize * 2) / 4) }, (_, i) => {
  const center = i * 4 - arena.halfSize + 2;
  return world.filter((s) => !s.bottom && Math.abs(center - s.z) <= s.depth / 2 + 4);
});
function localSolids(p: Position, radius: number, solids: readonly Solid[]) {
  return solids === world && radius <= 1
    ? (bands[Math.floor((p.z + arena.halfSize) / 4)] ?? solids)
    : solids;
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
    const nearby = localSolids(position, radius, solids);
    let x = Math.max(-limit, Math.min(limit, position.x + dx / count));
    let z = Math.max(-limit, Math.min(limit, position.z + dz / count));
    for (const s of nearby) {
      if (s.bottom > 0 || Math.abs(position.z - s.z) >= s.depth / 2 + radius - 1e-9) continue;
      const extent = s.width / 2 + radius;
      if (Math.abs(x - s.x) < extent) x = s.x + Math.sign(position.x - s.x) * extent;
    }
    for (const s of nearby) {
      if (s.bottom > 0 || Math.abs(x - s.x) >= s.width / 2 + radius - 1e-9) continue;
      const extent = s.depth / 2 + radius;
      if (Math.abs(z - s.z) < extent) z = s.z + Math.sign(position.z - s.z) * extent;
    }
    position.x = x;
    position.z = z;
  }
}
