import { balance } from "../src/server/waves.ts";

// A single live spawn on the clear approach for reproducible shoulder-camera shots.
export const encounter = {
  ...balance,
  locations: [{ x: 0.68, z: 6.9 }],
  safeDistance: 3,
  counts: [1],
  spawnDelay: 150,
};

// A single Brute starts in melee reach of the second seat.
export const rescueEncounter: typeof encounter = {
  ...encounter,
  locations: [{ x: 0.8, z: 10 }],
  safeDistance: 0,
  pattern: ["brute"],
  introduction: { ...balance.introduction, brute: 1 },
  spawnDelay: 0,
};
