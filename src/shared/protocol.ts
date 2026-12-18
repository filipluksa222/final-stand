import type { Hit, Point } from "./aim.ts";
import type { ChainView } from "./chains.ts";
import type { CombatState } from "./combat.ts";
import { config } from "./config.ts";
import type { DevelopmentRequest, DevelopmentResult, TestState } from "./developer.ts";
import type { Receipt, Transaction } from "./economy.ts";
import type { EnemySample, Hazard } from "./enemies.ts";
import type { Grenade, Loot, Projectile, Timed } from "./equipment.ts";
import type { Recoil } from "./handling.ts";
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
  type: "fire" | "hold" | "release" | "reload" | "primary" | "pistol" | "melee" | "throw" | "cycle";
  yaw: number;
  pitch: number;
}

export interface Shot {
  shooter: string;
  melee?: boolean;
  weapon?: CombatState["weapon"];
  low?: boolean;
  origin: Point;
  point: Point;
  hit?: Hit & { damage: number; critical?: boolean; instant?: boolean; mixed?: boolean };
  additional?: { origin?: Point; point: Point; hit: NonNullable<Shot["hit"]> }[];
}

// Only transient frames can carry shots. Session and recovery views never do.
export interface Frame extends Snapshot {
  pickups?: { owner: string; type: Loot["type"]; amount: number; grenade?: Grenade }[];
  shots?: Shot[];
  eliminations?: {
    id: number;
    owner: string;
    streak: number;
    paid?: number;
    total?: number;
    boss?: boolean;
    head?: boolean;
  }[];
}

export type Life = "alive" | "downed" | "dead";
export const rescue = {
  bleedSeconds: { easy: 60, normal: 45, hard: 30, nightmare: 15 },
  hold: 4 * config.targetHz,
  range: 2.5,
  protection: 2 * config.targetHz,
  health: 0.5,
};

export function accuracy(score: Score) {
  return score.shots ? Math.min(100, Math.round((100 * score.hits) / score.shots)) : 0;
}
export interface Score {
  selfRevives: number;
  deaths: number;
  shots: number;
  hits: number;
  assists: number;
  earnings: number;
  revives: number;
  kills: number;
  headshots: number;
  damage: number;
}
export interface Run {
  phase: "preparing" | "active" | "intermission" | "over";
  wave: number;
  bossWave: boolean;
  difficulty: Difficulty;
  completed: number;
  total: number;
  pending: number;
  killed: number;
  intermission: number;
  shopping?: string[];
  restarting?: boolean;
  ready: string[];
  ticks: number;
}
export interface Snapshot {
  tickIntervalMs?: number;
  timing?: { steps: number; elapsedMs: number; stepMs: number; catchUp: number };
  sessionId: string;
  round: number;
  tick: number;
  players: Record<
    string,
    {
      chain?: ChainView;
      ack: number;
      recoil?: Recoil;
      combatAck?: number;
      state: PlayerState;
      combat: CombatState;
      score: Score;
      summary?: Pick<Score, "earnings" | "kills" | "damage" | "assists">;
      balance: number;
      alive: boolean;
      life: Life;
      stun?: number;
      god?: boolean;
      bleed: number;
      revive: number;
      protection: number;
      canRevive: boolean;
    }
  >;
  enemies: EnemySample[];
  hazards: Hazard[];
  projectiles: Projectile[];
  fires: Timed[];
  loot: Loot[];
  bossWindup: number;
  warningBoss?: number;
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
  team?: { choiceId: string; save?: SavedGame; choice?: SoloChoice };
  development?: TestState;
  cheated?: boolean;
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
  | { type: "teamChoice"; choice: SoloChoice; choiceId: string }
  | { type: "revive"; sessionId: string; round: number; wave: number; held: boolean }
  | { type: "shop"; sessionId: string; round: number; wave: number; open: boolean }
  | { type: "nextWave"; sessionId: string; round: number; wave: number }
  | { type: "loaded" | "pause" | "resume" | "leave" }
  | { type: "ready"; value: boolean }
  | { type: "rename"; value: string }
  | { type: "difficulty"; value: Difficulty };

export type AdminCommand = {
  target: string;
  type: "money" | "health" | "armor" | "ammo" | "god" | "skip" | "wave";
  value: number;
};
export interface ClientEvents {
  authenticate: (password: string) => void;
  benchmark: (request: import("./benchmark.ts").Transition) => void;
  develop: (request: DevelopmentRequest) => void;
  admin: (command: AdminCommand) => void;
  save: () => void;
  transact: (request: Transaction) => void;
  join: (mode: Mode, name: string, difficulty?: Difficulty, choice?: SoloChoice) => void;
  spectate: () => void;
  restore: (ticket: Ticket) => void;
  action: (action: Action) => void;
  combat: (intent: Intent) => void;
  input: (command: Command) => void;
  latency: (reply: () => void) => void;
}
export type Failure =
  | "invalidSave"
  | "saveFailed"
  | "confirmNew"
  | "noSolo"
  | "readOnly"
  | "full"
  | "invalidName"
  | "expired"
  | "occupied"
  | "ended";
export interface ServerEvents {
  developmentResult: (result: DevelopmentResult) => void;
  adminAccess: (state: "locked" | "authorized" | "denied" | "invalid" | "applied") => void;
  blocked: () => void;
  observing: (sessionId: string, playerId: string) => void;
  profile: (view: ProfileView) => void;
  persistence: (status: SaveStatus) => void;
  receipt: (result: Receipt) => void;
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

export interface SavedGame {
  completed: number;
  next: number;
  difficulty: Difficulty;
  savedAt: number;
}
export interface Result {
  mode: Mode;
  difficulty: Difficulty;
  completed: number;
  attempted: number;
  ticks: number;
  score: Score;
  finishedAt: number;
}
export interface Records extends Omit<Result, "finishedAt"> {
  runs: number;
  best: Score;
  bestAccuracy: number;
  longest: number;
}
export interface ProfileView {
  save?: SavedGame;
  legacy?: boolean;
  records: Records[];
  recent: Result[];
}
export type SaveStatus =
  | "saveBusy"
  | "noSave"
  | "lastWave"
  | "development"
  | "unchanged"
  | "saving"
  | "saved"
  | "saveFailed"
  | "invalidSave";
export type SoloChoice = "continue" | "replace";
