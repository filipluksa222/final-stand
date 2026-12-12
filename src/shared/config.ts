export const config = {
  version: "0.2.0",
  protocol: 1,
  capacity: { singleplayer: 1, cooperative: 2, participants: 2 },
  languages: ["en", "hr"],
  targetHz: 30,
} as const;
export type Language = (typeof config.languages)[number];
