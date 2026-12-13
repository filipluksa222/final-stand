export const config = {
  version: "0.9.1-alpha.3",
  protocol: 12,
  breakTicks: 900,
  capacity: { singleplayer: 1, cooperative: 2, participants: 2 },
  languages: ["en", "hr"],
  targetHz: 30,
  snapshotHz: 20,
  interpolationMs: 100,
  staleMs: 200,
  catchUpTicks: 4,
  reconnectMs: 60_000,
  historyLimit: 90,
  bufferLimit: 12,
  inputRate: 90,
  nameLimit: 20,
} as const;
export type Language = (typeof config.languages)[number];
