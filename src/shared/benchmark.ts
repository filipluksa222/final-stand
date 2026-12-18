import {
  bossLimit,
  bounded,
  ordinarySpecies,
  type Placement,
  placements,
  type Species,
  testCapacity,
  type WorldTime,
} from "./developer.ts";

export const qualities = ["low", "medium", "high"] as const;
export type Preset = "Quick" | "Standard" | "Extended" | "Custom";
export interface Custom {
  graphics: (typeof qualities)[number][];
  counts: number[];
  bosses: number;
  species: Exclude<Species, "boss">;
  placement: Placement;
  seed: number;
  ai: "moving" | "frozen" | "attacking";
  time: WorldTime;
  warmup: number;
  measure: number;
}
export type Plan = { preset: Exclude<Preset, "Custom"> } | { preset: "Custom"; custom: Custom };
export type Stage = Omit<Custom, "graphics" | "counts"> & {
  graphics: Custom["graphics"][number];
  count: number;
};
export interface Transition {
  sessionId: string;
  round: number;
  index: number;
  type: "go" | "next" | "stop";
}
const totals = {
  Quick: [40, 80, 120],
  Standard: [0, 40, 80, 120, 240],
  Extended: [0, 40, 80, 120, 160, 200, 240],
};
const bosses: Record<number, number> = { 0: 0, 40: 0, 80: 1, 120: 2, 160: 3, 200: 3, 240: 4 };
function valid(c: Custom) {
  return (
    c &&
    Object.keys(c).length === 10 &&
    Array.isArray(c.graphics) &&
    bounded(c.graphics.length, 1, 3) &&
    new Set(c.graphics).size === c.graphics.length &&
    c.graphics.every((g) => qualities.includes(g)) &&
    Array.isArray(c.counts) &&
    bounded(c.counts.length, 1, 7) &&
    bounded(c.bosses, 0, bossLimit) &&
    c.counts.every((n) => bounded(n, c.bosses, testCapacity)) &&
    [...ordinarySpecies, "mixed"].includes(c.species) &&
    placements.includes(c.placement) &&
    bounded(c.seed, 1, 2147483646) &&
    ["moving", "frozen", "attacking"].includes(c.ai) &&
    ["day", "night"].includes(c.time) &&
    bounded(c.warmup, 1, 15) &&
    bounded(c.measure, 1, 60) &&
    c.graphics.length * c.counts.length * (c.warmup + c.measure) <= 600
  );
}
export function stages(plan: Plan): Stage[] {
  if (!plan) return [];
  if (plan.preset === "Custom") {
    if (Object.keys(plan).length !== 2 || !valid(plan.custom)) return [];
    const { counts, graphics, ...settings } = plan.custom;
    return graphics.flatMap((g) => counts.map((count) => ({ ...settings, graphics: g, count })));
  }
  if (
    Object.keys(plan).length !== 1 ||
    typeof plan.preset !== "string" ||
    !Object.hasOwn(totals, plan.preset)
  )
    return [];
  const counts = totals[plan.preset];
  return qualities.flatMap((graphics) =>
    counts.map(
      (count): Stage => ({
        count,
        graphics,
        bosses: bosses[count] ?? 0,
        species: "mixed",
        seed: 301,
        time: "day",
        placement: "front",
        ai: "moving",
        warmup: 5,
        measure: plan.preset === "Extended" ? 20 : 10,
      }),
    ),
  );
}
export function scheduledMs(list: Stage[]) {
  return list.reduce((s, t) => s + 1000 * (t.warmup + t.measure), 0);
}
