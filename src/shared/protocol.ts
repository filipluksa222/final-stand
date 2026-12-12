import type { Hit, Point } from "./aim.ts";
import type { CombatState } from "./combat.ts";
import { config } from "./config.ts";
import type { EnemySample } from "./enemies.ts";
import type { PlayerInput, PlayerState } from "./movement.ts";

export function compatible(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "protocol" in value &&
    value.protocol === config.protocol
  );
}

export const difficulties = ["easy", "normal", "hard", "nightmare"] as const;
export type Difficulty = (typeof difficulties)[number];
export type Mode = "singleplayer" | "cooperative";
export type Phase = "lobby" | "countdown" | "running" | "paused" | "reconnecting" | "ended";

export interface Command extends PlayerInput {
  seq: number;
  round: number;
}

export interface Intent {
  sessionId: string;
  round: number;
  seq: number;
  tick: number;
  type: "fire" | "reload";
  yaw: number;
  pitch: number;
}

export interface Shot {
  shooter: string;
  origin: Point;
  point: Point;
  hit?: Hit & { damage: number };
}

// Only transient frames can carry shots. Session and recovery views never do.
export interface Frame extends Snapshot {
  shots?: Shot[];
}

export interface Score {
  kills: number;
  headshots: number;
  damage: number;
}
export interface Run {
  phase: "preparing" | "active" | "intermission" | "over";
  wave: number;
  completed: number;
  total: number;
  pending: number;
  killed: number;
  intermission: number;
  ready: string[];
  ticks: number;
}
export interface Snapshot {
  sessionId: string;
  round: number;
  tick: number;
  players: Record<
    string,
    { ack: number; state: PlayerState; combat: CombatState; score: Score; alive: boolean }
  >;
  enemies: EnemySample[];
  run: Run;
}
export interface Member {
  id: string;
  name: string;
  connected: boolean;
  loaded: boolean;
  ready: boolean;
}
export interface SessionView {
  mode: Mode;
  phase: Phase;
  difficulty: Difficulty;
  host: string;
  seconds: number;
  members: Member[];
  snapshot: Snapshot;
}
export interface Ticket {
  sessionId: string;
  playerId: string;
  token: string;
}
export type Action =
  | { type: "nextWave"; sessionId: string; round: number; wave: number }
  | { type: "loaded" | "pause" | "resume" | "leave" }
  | { type: "ready"; value: boolean }
  | { type: "rename"; value: string }
  | { type: "difficulty"; value: Difficulty };

export interface ClientEvents {
  join: (mode: Mode, name: string) => void;
  restore: (ticket: Ticket) => void;
  action: (action: Action) => void;
  combat: (intent: Intent) => void;
  input: (command: Command) => void;
  latency: (reply: () => void) => void;
}
export type Failure = "full" | "invalidName" | "expired" | "occupied" | "ended";
export interface ServerEvents {
  welcome: (hello: { protocol: number }) => void;
  admitted: (ticket: Ticket) => void;
  session: (view: SessionView) => void;
  snapshot: (frame: Frame) => void;
  rejected: (reason: Failure) => void;
}

export function displayName(raw: unknown) {
  if (typeof raw !== "string" || raw.length > config.nameLimit || /[\p{Cc}\p{Cf}]/u.test(raw))
    return "";
  return raw.trim();
}
