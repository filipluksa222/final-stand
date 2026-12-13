import { randomBytes, randomUUID } from "node:crypto";
import { config } from "../shared/config.ts";
import {
  type Action,
  type Difficulty,
  difficulties,
  displayName,
  type Failure,
  type Mode,
  type Phase,
  type Result,
  type SessionView,
  type Ticket,
} from "../shared/protocol.ts";
import type { Checkpoint } from "./checkpoint.ts";
import { Simulation } from "./simulation.ts";
import type { Rules } from "./waves.ts";

export interface RunEvents {
  checkpoint: (data: Checkpoint) => void;
  complete: (profileId: string, runId: string, result: Result) => void;
}

interface Participant {
  profileId?: string;
  id: string;
  name: string;
  socket?: string;
  token: string;
  expires: number;
  loaded: boolean;
  ready: boolean;
}

class Session {
  id = randomUUID();
  runId: string = randomUUID();
  saved?: Checkpoint;
  spectator?: string;
  phase: Phase = "lobby";
  difficulty: Difficulty = "normal";
  players = new Map<string, Participant>();
  simulation: Simulation;
  deadline = 0;
  seconds = 0;
  mode: Mode;
  capacity: number;
  constructor(mode: Mode, rules?: Rules) {
    this.simulation = new Simulation(rules);
    this.mode = mode;
    this.capacity = Math.min(config.capacity[mode], config.capacity.participants);
  }
  member(socket: string) {
    return [...this.players.values()].find((p) => p.socket === socket);
  }
  get host() {
    return this.players.keys().next().value ?? "";
  }
  reset(phase: Phase) {
    if (this.phase === "running") this.simulation.clearInput();
    for (const p of this.players.values()) p.ready = false;
    this.phase = phase;
    this.seconds = 0;
  }
  checkStart(now: number) {
    if (
      this.players.size === this.capacity &&
      [...this.players.values()].every((p) => p.socket && p.loaded && p.ready) &&
      difficulties.includes(this.difficulty)
    ) {
      if (this.phase === "lobby" && this.mode === "cooperative") {
        this.phase = "countdown";
        this.deadline = now + 3000;
        this.seconds = 3;
      } else {
        this.reset("running");
        this.simulation.start([...this.players.keys()], now, this.difficulty, this.saved);
        this.saved = undefined;
      }
    } else if (this.phase === "countdown") {
      this.phase = "lobby";
      this.seconds = 0;
    }
  }
  view(): SessionView {
    return {
      mode: this.mode,
      phase: this.phase,
      difficulty: this.difficulty,
      host: this.host,
      seconds: this.seconds,
      members: [...this.players.values()].map(({ id, name, socket, loaded, ready }) => ({
        id,
        name,
        connected: !!socket,
        loaded,
        ready,
      })),
      snapshot: this.simulation.snapshot(this.id),
    };
  }
}

type Admission = Ticket | Failure;

export class SessionManager {
  private current?: Session;
  private clock: () => number;
  private nextSnapshot = 0;
  private sentTick = 0;
  // The transport flushes reliable changes after each operation, independently of frames.
  private changed = false;
  private rules?: Rules;
  private events?: RunEvents;
  constructor(clock: () => number = () => performance.now(), rules?: Rules, events?: RunEvents) {
    this.events = events;
    this.rules = rules;
    this.clock = clock;
  }
  private bind(s: Session, p: Participant, socket: string): Ticket {
    p.socket = socket;
    p.expires = Infinity;
    this.changed = true;
    return { sessionId: s.id, playerId: p.id, token: p.token };
  }
  canJoin(socket: string, mode: Mode, profileId?: string) {
    const s = this.current;
    return (
      !s ||
      (s.mode === mode &&
        s.phase === "lobby" &&
        s.players.size < s.capacity &&
        !s.member(socket) &&
        (!profileId || ![...s.players.values()].some((p) => p.profileId === profileId)))
    );
  }
  join(
    socket: string,
    mode: Mode,
    raw: string,
    difficulty: Difficulty = "normal",
    profileId?: string,
    saved?: Checkpoint,
  ): Admission {
    if (mode !== "singleplayer" && mode !== "cooperative") return "full";
    const name = displayName(raw);
    if (!name) return "invalidName";
    if (saved && (saved.version !== 2 || mode !== "singleplayer" || saved.profileId !== profileId))
      return "invalidSave";
    if (!this.canJoin(socket, mode, profileId)) return "full";
    this.current ??= new Session(mode, this.rules);
    const s = this.current;
    if (mode === "singleplayer") {
      if (difficulties.includes(difficulty)) s.difficulty = difficulty;
      if (saved) {
        s.difficulty = saved.difficulty;
        s.runId = saved.runId;
        s.saved = saved;
      }
      if (profileId && this.events)
        s.simulation.onBoundary = (boundary) =>
          this.events?.checkpoint({
            ...boundary,
            version: 2,
            profileId,
            runId: s.runId,
            difficulty: s.difficulty,
            next: boundary.completed + 1,
            savedAt: Date.now(),
          });
    }
    const p = {
      id: randomUUID(),
      profileId,
      token: randomBytes(32).toString("base64url"),
      name,
      loaded: false,
      ready: mode === "singleplayer",
      expires: Infinity,
    };
    s.players.set(p.id, p);
    return this.bind(s, p, socket);
  }
  initialRun(socket: string) {
    const s = this.current;
    const p = s?.member(socket);
    if (s && p && !p.loaded && !s.simulation.round && !s.saved)
      return { mode: s.mode, runId: s.runId };
  }
  spectate(socket: string) {
    const s = this.current;
    if (
      s?.mode !== "singleplayer" ||
      !s.simulation.round ||
      s.simulation.over ||
      s.phase === "ended" ||
      s.member(socket) ||
      s.spectator ||
      s.players.size >= config.capacity.participants
    )
      return;
    s.spectator = socket;
    return s.view();
  }
  restore(socket: string, ticket: Ticket, profileId?: string): Admission {
    const s = this.current;
    if (!s || !ticket || ticket.sessionId !== s.id || s.spectator === socket || s.member(socket))
      return "expired";
    const p = s.players.get(ticket.playerId);
    if (!p || p.token !== ticket.token) return "expired";
    if (p.profileId !== profileId) return "expired";
    if (p.socket) return "occupied";
    if (s.phase !== "reconnecting" || this.clock() >= p.expires) return "expired";
    const result = this.bind(s, p, socket);
    if ([...s.players.values()].every((member) => member.socket)) s.reset("paused");
    return result;
  }
  action(socket: string, a: Action): Failure | undefined {
    const s = this.current;
    const p = s?.member(socket);
    if (s?.spectator === socket) {
      if (a?.type !== "leave") return "readOnly";
      s.spectator = undefined;
      return;
    }
    if (!s || !p || !a || s.phase === "ended") return;
    const lobby = s.phase === "lobby" || s.phase === "countdown";
    switch (a.type) {
      case "leave":
        s.players.delete(p.id);
        // Map insertion order transfers the host role to the oldest remaining member.
        s.reset(lobby && s.players.size ? "lobby" : "ended");
        break;
      case "loaded":
        if (p.loaded) return;
        p.loaded = true;
        if (lobby) s.checkStart(this.clock());
        break;
      case "rename": {
        if (!lobby || s.mode !== "cooperative") return;
        const name = displayName(a.value);
        if (!name) return "invalidName";
        if (name === p.name) return;
        p.name = name;
        p.ready = false;
        s.checkStart(this.clock());
        break;
      }
      case "difficulty":
        if (
          !lobby ||
          s.mode !== "cooperative" ||
          p.id !== s.host ||
          !difficulties.includes(a.value) ||
          s.difficulty === a.value
        )
          return;
        s.difficulty = a.value;
        s.reset("lobby");
        break;
      case "ready":
        if (
          !lobby ||
          s.mode !== "cooperative" ||
          typeof a.value !== "boolean" ||
          p.ready === a.value
        )
          return;
        p.ready = a.value;
        s.checkStart(this.clock());
        break;
      case "revive":
        if (s.phase === "running" && a.sessionId === s.id && Object.keys(a).length === 5)
          s.simulation.revive(p.id, a.round, a.wave, a.held);
        return;
      case "nextWave":
        if (s.phase === "running" && a.sessionId === s.id && Object.keys(a).length === 4)
          s.simulation.ready(p.id, a.round, a.wave);
        return;
      case "pause":
        if (s.phase !== "running" || s.simulation.over) return;
        s.reset("paused");
        break;
      case "resume":
        if (s.phase !== "paused" || !p.loaded || p.ready) return;
        p.ready = true;
        s.checkStart(this.clock());
        break;
      default:
        return;
    }
    this.changed = true;
  }
  disconnect(socket: string) {
    const s = this.current;
    const p = s?.member(socket);
    if (s?.spectator === socket) {
      s.spectator = undefined;
      return;
    }
    if (!s || !p || s.phase === "ended") return;
    if (!s.simulation.round) return this.action(socket, { type: "leave" });
    p.socket = undefined;
    p.loaded = false;
    p.expires = this.clock() + config.reconnectMs;
    s.reset("reconnecting");
    this.changed = true;
  }
  input(socket: string, value: unknown) {
    const s = this.current;
    if (s?.phase !== "running") return false;
    const p = s.member(socket);
    return !!p && s.simulation.input(p.id, value, this.clock());
  }
  transact(socket: string, value: unknown) {
    const s = this.current;
    const player = s?.member(socket);
    if (s?.phase !== "running" || !player) return "unavailable";
    return s.simulation.transact(player.id, value, s.id);
  }
  combat(socket: string, value: unknown) {
    const s = this.current;
    if (s?.phase !== "running") return false;
    const player = s.member(socket);
    return !!player && s.simulation.combat(player.id, value, s.id, this.clock());
  }
  update() {
    const s = this.current;
    if (!s) return;
    const now = this.clock();
    if (s.phase === "reconnecting" && [...s.players.values()].some((p) => now >= p.expires)) {
      s.reset("ended");
      this.changed = true;
    }
    if (s.phase === "countdown") {
      const seconds = Math.max(0, Math.ceil((s.deadline - now) / 1000));
      if (seconds !== s.seconds) {
        s.seconds = seconds;
        this.changed = true;
        if (!seconds) s.checkStart(now);
      }
    }
    if (s.phase !== "running") return;
    if (s.simulation.over) return;
    const before = s.simulation.waves.run.phase;
    s.simulation.update(now);
    if (before !== s.simulation.waves.run.phase) {
      this.sentTick = s.simulation.tick;
      const frame = s.simulation.frame(s.id);
      if (s.simulation.over && this.events) {
        const { completed, wave, ticks, difficulty } = frame.run;
        const finishedAt = Date.now();
        for (const p of s.players.values()) {
          const player = frame.players[p.id];
          if (player && p.profileId)
            this.events.complete(p.profileId, s.runId, {
              mode: s.mode,
              difficulty,
              completed,
              attempted: wave,
              ticks,
              score: { ...player.score },
              finishedAt,
            });
        }
      }
      return frame;
    }
    if (now >= this.nextSnapshot && this.sentTick !== s.simulation.tick) {
      this.sentTick = s.simulation.tick;
      const interval = 1000 / config.snapshotHz;
      this.nextSnapshot += interval;
      if (this.nextSnapshot <= now) this.nextSnapshot = now + interval;
      return s.simulation.frame(s.id);
    }
  }
  get connections() {
    const sockets: string[] = [];
    if (this.current)
      for (const p of this.current.players.values()) if (p.socket) sockets.push(p.socket);
    if (this.current?.spectator) sockets.push(this.current.spectator);
    return sockets;
  }
  takeChange() {
    if (!this.changed || !this.current) return;
    this.changed = false;
    const view = this.current.view();
    const connections = this.connections;
    if (view.phase !== "running") {
      this.nextSnapshot = 0;
      this.sentTick = view.snapshot.tick;
    }
    if (view.phase === "ended") this.close();
    return { view, connections };
  }
  close() {
    this.current = undefined;
    this.changed = false;
    this.nextSnapshot = this.sentTick = 0;
  }
}
