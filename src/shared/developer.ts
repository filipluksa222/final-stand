import { type Plan, stages } from "./benchmark.ts";
import type { Enemy, EnemySample } from "./enemies.ts";
export const testCapacity = 240,
  bossLimit = 8;
export const ordinarySpecies = [
  "walker",
  "runner",
  "brute",
  "toxic",
] as const satisfies readonly Enemy["type"][];
export type Species = Enemy["type"] | "mixed";
export const placements = ["front", "around", "normal"] as const;
export type Placement = (typeof placements)[number];
export type WorldTime = "day" | "night";
export interface TestState {
  time?: WorldTime;
  frozen: boolean;
  attacks: boolean;
  automatic: boolean;
  revision: number;
  deaths?: boolean;
  stage?: number;
}
export function testDefaults(): TestState {
  return { frozen: false, attacks: true, automatic: false, revision: 0 };
}
export type Spawn = {
  type: "spawn";
  species: Species;
  count: number;
  placement: Placement;
  seed: number;
};
export type Operation =
  | { type: "time"; value: WorldTime }
  | Spawn
  | { type: "clear" | "kill" | "reset" }
  | { type: "frozen" | "attacks" | "automatic"; value: boolean };
export interface DevelopmentRequest {
  sessionId: string;
  round: number;
  operation: Operation | { type: "benchmark"; plan: Plan };
}
export interface DevelopmentResult {
  ok: boolean;
  message: string;
  spawned?: number;
  requested?: number;
}
export function composition(enemies: EnemySample[]) {
  const counts = { walker: 0, runner: 0, brute: 0, toxic: 0, boss: 0 };
  for (const [, type] of enemies) counts[type]++;
  return counts;
}
export function bounded(n: number, min: number, max: number) {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}
export function validRequest(request: DevelopmentRequest, session: string, round: number) {
  if (
    !request ||
    Object.keys(request).length !== 3 ||
    request.sessionId !== session ||
    request.round !== round
  )
    return false;
  const op = request.operation;
  if (!op) return false;
  const length = Object.keys(op).length;
  switch (op.type) {
    case "benchmark":
      return length === 2 && stages(op.plan).length > 0;
    case "clear":
    case "kill":
    case "reset":
      return length === 1;
    case "time":
      return length === 2 && (op.value === "day" || op.value === "night");
    case "frozen":
    case "attacks":
    case "automatic":
      return length === 2 && typeof op.value === "boolean";
    case "spawn":
      return (
        length === 5 &&
        [...ordinarySpecies, "mixed", "boss"].includes(op.species) &&
        placements.includes(op.placement) &&
        bounded(op.count, 1, testCapacity) &&
        bounded(op.seed, 1, 2147483646)
      );
    default:
      return false;
  }
}
