import { trace } from "../shared/aim.ts";
import { type Enemy, enemies } from "../shared/enemies.ts";
import { arena, type Position, type Solid, world } from "../shared/world.ts";

interface Cell extends Position {
  edges: Cell[];
  component: number;
  // Search-local state, valid only for the current generation. Paths copy positions.
  generation: number;
  cost: number;
  parent?: Cell;
}
const spacing = 0.5;
const half = Math.ceil(arena.halfSize / spacing);
const key = (x: number, z: number) => (z + half) * (2 * half + 1) + x + half;
export const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.z - b.z);
const heuristic = (a: Position, b: Position) =>
  (Math.abs(a.x - b.x) + Math.abs(a.z - b.z)) / spacing;

export class Navigation {
  private cells = new Map<number, Cell>();
  private boxes;
  private limit;
  private bands;
  // Unit cardinal edges with a Manhattan heuristic only enqueue at f or f + 2.
  // Search is synchronous and routes never retain the frontier arrays.
  private current: Cell[] = [];
  private later: Cell[] = [];
  searches = 0;
  expanded = 0;
  constructor(solids: readonly Solid[], radius: number) {
    this.limit = arena.halfSize - radius;
    this.boxes = solids
      .filter((s) => s.bottom === 0)
      .map((s) => ({
        x: s.x,
        z: s.z,
        w: s.width / 2 + radius - 1e-8,
        d: s.depth / 2 + radius - 1e-8,
      }));
    this.bands = Array.from({ length: Math.ceil((arena.halfSize * 2) / 4) }, (_, i) =>
      this.boxes.filter((box) => Math.abs(box.z - (i * 4 - arena.halfSize + 2)) <= box.d + 4),
    );
    for (let z = 1 - half; z < half; z++)
      for (let x = 1 - half; x < half; x++) {
        const cell: Cell = {
          x: x * spacing,
          z: z * spacing,
          edges: [],
          component: 0,
          generation: 0,
          cost: 0,
        };
        if (!this.clear(cell, cell)) continue;
        this.cells.set(key(x, z), cell);
        for (const id of [key(x - 1, z), key(x, z - 1)]) {
          const prev = this.cells.get(id);
          if (prev && this.clear(prev, cell)) {
            cell.edges.push(prev);
            prev.edges.push(cell);
          }
        }
      }
    // Static connected components make reachability independent of the search budget.
    let component = 0;
    for (const cell of this.cells.values()) {
      if (cell.component) continue;
      cell.component = ++component;
      const queue = [cell];
      for (const c of queue)
        for (const edge of c.edges)
          if (!edge.component) {
            edge.component = component;
            queue.push(edge);
          }
    }
  }
  // Segment against radius-expanded ground slabs. Tangencies are legal, just as in move().
  clear(a: Position, b: Position) {
    if (Math.max(Math.abs(a.x), Math.abs(a.z), Math.abs(b.x), Math.abs(b.z)) > this.limit + 1e-8)
      return false;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const candidates =
      Math.abs(dz) <= 2 ? this.bands[Math.floor((a.z + arena.halfSize) / 4)] : undefined;
    for (const box of candidates ?? this.boxes) {
      const x = box.x - a.x,
        z = box.z - a.z;
      if (Math.abs(x) > box.w + Math.abs(dx) || Math.abs(z) > box.d + Math.abs(dz)) continue;
      const tx = dx ? x / dx : 0,
        tz = dz ? z / dz : 0;
      const wx = dx ? box.w / Math.abs(dx) : Infinity,
        wz = dz ? box.d / Math.abs(dz) : Infinity;
      if (Math.max(0, tx - wx, tz - wz) <= Math.min(1, tx + wx, tz + wz)) return false;
    }
    return true;
  }
  private nearest(p: Position) {
    const x = Math.round(p.x / spacing),
      z = Math.round(p.z / spacing);
    const center = this.cells.get(key(x, z));
    if (center && this.clear(p, center)) return center;
    let best: Cell | undefined;
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        const c = this.cells.get(key(i, j));
        if (c && (!best || distance(p, c) < distance(p, best)) && this.clear(p, c)) best = c;
      }
    return best;
  }
  // Large enemies cannot occupy a player's exact position against a wall.
  // Route to a legal melee position with a clear strike instead.
  approach(p: Position, reach: number): Position | undefined {
    if (this.clear(p, p)) return p;
    if (!navigation.clear(p, p)) return;
    return this.nearby(p, reach);
  }
  nearby(p: Position, reach: number): Position | undefined {
    let best: Cell | undefined;
    let limit = reach;
    for (let x = Math.ceil((p.x - reach) / spacing); x <= (p.x + reach) / spacing; x++)
      for (let z = Math.ceil((p.z - reach) / spacing); z <= (p.z + reach) / spacing; z++) {
        const c = this.cells.get(key(x, z));
        if (!c) continue;
        const d = distance(c, p);
        if (d <= limit && visible(c, p)) {
          best = c;
          limit = d;
        }
      }
    return best;
  }
  reachable(a: Position, b: Position) {
    if (this.clear(a, b)) return true;
    const start = this.nearest(a);
    return !!start && start.component === this.nearest(b)?.component;
  }
  path(a: Position, b: Position): Position[] {
    if (this.clear(a, b)) return [{ x: b.x, z: b.z }];
    const start = this.nearest(a),
      end = this.nearest(b);
    if (!start || !end || start.component !== end.component) return [];
    this.searches++;
    // A* with integer f-score buckets. Consistency means the minimum never decreases.
    let open = this.current,
      later = this.later;
    open.length = later.length = 0;
    let f = heuristic(start, end);
    open.push(start);
    start.generation = this.searches;
    start.cost = 0;
    start.parent = undefined;
    for (let work = 0; work < this.cells.size; ) {
      if (!open.length) {
        if (!later.length) break;
        [open, later] = [later, open];
        f += 2;
      }
      const c = open.pop();
      if (!c) break;
      const g = c.cost;
      if (g + heuristic(c, end) !== f) continue;
      this.expanded++;
      work++;
      if (c === end) {
        const result: Position[] = [{ x: b.x, z: b.z }];
        for (let node: Cell | undefined = c; node; node = node.parent)
          result.push({ x: node.x, z: node.z });
        return result.reverse();
      }
      for (const edge of c.edges) {
        if (edge.generation === this.searches && g + 1 >= edge.cost) continue;
        edge.generation = this.searches;
        edge.cost = g + 1;
        edge.parent = c;
        const priority = g + 1 + heuristic(edge, end);
        (priority === f ? open : later).push(edge);
      }
    }
    return [];
  }
}
export const navigation = new Navigation(world, enemies.walker.radius);

export function visible(a: Position, b: Position) {
  return (
    trace({ x: a.x, y: 0.5, z: a.z }, { x: b.x - a.x, y: 0, z: b.z - a.z }, 1, []).distance === 1
  );
}

const grids = new Map([[enemies.walker.radius, navigation]]);
export function grid(type: Enemy["type"]) {
  const { radius } = enemies[type];
  let nav = grids.get(radius);
  if (!nav) {
    nav = new Navigation(world, radius);
    grids.set(radius, nav);
  }
  return nav;
}
// Pay for distinct grids at startup rather than on a special's first spawn tick.
for (const type of Object.keys(enemies) as Enemy["type"][]) grid(type);

export function searchStats() {
  let searches = 0,
    expanded = 0;
  for (const nav of grids.values()) {
    searches += nav.searches;
    expanded += nav.expanded;
  }
  return { searches, expanded };
}
