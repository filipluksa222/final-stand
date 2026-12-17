import { config } from "./config.ts";

export const chainCalls = {
  double: "DOUBLE KILL",
  triple: "TRIPLE KILL",
  multi: "ELIMINATION",
  dominating: "DOMINATING",
  rampage: "RAMPAGE",
  unstoppable: "UNSTOPPABLE",
  annihilation: "ANNIHILATION",
  eradication: "ERADICATION",
  finalStand: "FINAL STAND",
} as const;
export const thresholds = Object.keys(chainCalls) as (keyof typeof chainCalls)[];
export function chainCall(count: number) {
  return thresholds[Math.min(count, 10) - 2];
}
export const chainWindow = (sniper: boolean) => (sniper ? 6 : 4) * config.targetHz;
const bonuses = [0, 0, 5, 10, 15, 20, 25, 30, 40, 50, 60];
export function chainBonus(count: number) {
  return bonuses[count] ?? 60 + 2 * (count - 10);
}
export interface ChainView {
  count: number;
  remaining: number;
  window: number;
  total: number;
  paid: number;
}
