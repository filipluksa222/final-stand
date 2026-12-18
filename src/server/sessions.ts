import { randomBytes, randomUUID } from "node:crypto";
import { stages, type Transition } from "../shared/benchmark.ts";
import { config } from "../shared/config.ts";
import type { DevelopmentRequest, DevelopmentResult } from "../shared/developer.ts";
import type { SaveStatus } from "../shared/protocol.ts";
import {
  type Action,
  type AdminCommand,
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
import { Benchmark } from "./benchmark.ts";
import type { Boundary, Checkpoint } from "./checkpoint.ts";
import { validRequest } from "./development.ts";
import { Simulation } from "./simulation.ts";
import type { TeamRun } from "./team.ts";
import type { Rules } from "./waves.ts";

export interface RunEvents {
  checkpoint: (data: Checkpoint, manual?: boolean, done?: (saved: boolean) => void) => void;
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
  team?: TeamRun;
  cheated = false;
  benchmark?: Benchmark;
  soloPending = 0;
  durableWave = 0;
  lastManual = -1;
  lastRequest = -Infinity;
  saveSolo?: (boundary: Boundary, manual?: boolean) => void;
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
  stopBenchmark() {
    if (!this.benchmark) return;
    this.simulation.endStages(this.benchmark.host);
    this.benchmark = undefined;
    this.reset("paused");
  }
  reset(phase: Phase) {
    if (this.phase === "running") this.simulation.clearInput();
    for (const p of this.players.values()) p.ready = false;
    this.phase = phase;
    this.seconds = 0;
  }
  checkStart(now: number) {
    if (
      !this.team?.waiting &&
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
        const restored = this.team?.restored;
        const ids = this.orderedPlayers().map((p) => p.id);
        this.simulation.start(
          ids,
          now,
          this.difficulty,
          this.saved,
          restored?.players,
          restored?.remaining,
        );
        this.saved = undefined;
      }
    } else if (this.phase === "countdown") {
      this.phase = "lobby";
      this.seconds = 0;
    }
  }
  orderedPlayers() {
    const players = [...this.players.values()];
    if (this.team?.restored && players[0]?.profileId !== this.team.owners[0]) players.reverse();
    return players;
  }
  view(): SessionView {
    const save = this.team?.previous?.save;
    return {
      ...(this.team && !this.simulation.round
        ? {
            team: {
              choiceId: this.team.choiceId,
              choice: this.team.choice,
              save: save
                ? {
                    difficulty: save.difficulty,
                    savedAt: save.savedAt,
                    completed: save.completed,
                    next: save.next,
                  }
                : undefined,
            },
          }
        : {}),
      ...(this.simulation.waves.development
        ? { development: { ...this.simulation.waves.development, stage: this.benchmark?.index } }
        : {}),
      ...(this.cheated ? { cheated: true } : {}),
      mode: this.mode,
      phase: this.phase,
      difficulty: this.difficulty,
      host: this.host,
      seconds: this.seconds,
      members: this.orderedPlayers().map(({ id, name, socket, loaded, ready }) => ({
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
  partner() {
    const s = this.current;
    const host = s?.players.get(s.host);
    if (s?.mode === "cooperative" && s.phase === "lobby" && host?.profileId && s.players.size === 1)
      return { id: host.id, owner: host.profileId };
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
    team?: TeamRun,
  ): Admission {
    if (mode !== "singleplayer" && mode !== "cooperative") return "full";
    const name = displayName(raw);
    if (!name) return "invalidName";
    if (
      saved &&
      ((saved.version !== 2 && saved.version !== 3) ||
        mode !== "singleplayer" ||
        saved.profileId !== profileId)
    )
      return "invalidSave";
    if (!this.canJoin(socket, mode, profileId)) return "full";
    if (
      mode === "cooperative" &&
      this.current &&
      this.events &&
      profileId &&
      team &&
      (team.owners[0] !== this.partner()?.owner || team.owners[1] !== profileId)
    )
      return "full";
    this.current ??= new Session(mode, this.rules);
    const s = this.current;
    if (team) {
      s.team = team;
      if (team.waiting) s.reset("lobby");
      s.simulation.onTeamBoundary = (players, remaining) => {
        if (!s.cheated) team.checkpoint(s.runId, s.difficulty, players, remaining);
      };
    }
    if (mode === "singleplayer") {
      if (difficulties.includes(difficulty)) s.difficulty = difficulty;
      if (saved) {
        s.difficulty = saved.difficulty;
        s.runId = saved.runId;
        s.saved = saved;
        s.durableWave = saved.completed;
        s.lastManual = saved.ticks;
      }
      if (profileId && this.events)
        s.simulation.onBoundary = s.saveSolo = (boundary: Boundary, manual = false) => {
          if (s.cheated) return;
          s.soloPending++;
          // Register the capture now. A later order can dirty this tick while I/O is pending.
          s.lastManual = boundary.ticks;
          this.events?.checkpoint(
            {
              ...boundary,
              version: 3,
              remaining: s.simulation.waves.run.intermission,
              profileId,
              runId: s.runId,
              difficulty: s.difficulty,
              next: boundary.completed + 1,
              savedAt: Date.now(),
            },
            manual,
            (saved) => {
              s.soloPending--;
              if (saved) s.durableWave = boundary.completed;
              else s.lastManual = -1;
            },
          );
        };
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
    if (s?.mode === "singleplayer" && p && !p.loaded && !s.simulation.round && !s.saved)
      return { mode: s.mode, runId: s.runId };
  }
  playerSocket(playerId: string) {
    return this.current?.players.get(playerId)?.socket;
  }
  isPlayer(socket: string) {
    return !!this.current?.member(socket);
  }
  adminSession(socket: string) {
    const s = this.current;
    if (
      s?.phase === "paused" &&
      !s.benchmark &&
      !s.simulation.over &&
      s.member(socket)?.id === s.host
    )
      return s.id;
  }
  admin(socket: string, command: AdminCommand) {
    const s = this.current;
    if (!s || !this.adminSession(socket) || !s.simulation.modify(command)) return false;
    s.cheated = true;
    s.reset("paused");
    this.changed = true;
    return true;
  }
  develop(socket: string, request: DevelopmentRequest): DevelopmentResult {
    const s = this.current;
    if (!s || !this.adminSession(socket) || !validRequest(request, s.id, s.simulation.round))
      return { ok: false, message: "Invalid request or access expired." };
    if (s.soloPending || s.team?.pending)
      return { ok: false, message: "Save in progress. Try again when it finishes." };
    s.cheated = true;
    s.reset("paused");
    this.changed = true;
    if (request.operation.type === "benchmark") {
      s.benchmark = new Benchmark(
        socket,
        s.host,
        stages(request.operation.plan),
        s.simulation,
        this.clock(),
      );
      return { ok: true, message: "Plan approved." };
    }
    return s.simulation.develop(s.host, request.operation);
  }
  transition(socket: string, request: Transition) {
    const s = this.current,
      b = s?.benchmark;
    if (
      !s ||
      !b ||
      b.owner !== socket ||
      s.member(socket)?.id !== s.host ||
      request?.sessionId !== s.id
    )
      return;
    const now = this.clock();
    const phase = b.expired(now) ? "end" : b.advance(request, now);
    if (!phase) return;
    if (phase === "end") s.stopBenchmark();
    else s.reset(phase);
    this.changed = true;
  }
  save(socket: string): SaveStatus | undefined {
    const s = this.current;
    if (!s?.member(socket) || s.phase !== "paused" || s.simulation.over) return;
    if (s.cheated) return "development";
    const run = s.simulation.waves.run;
    if (!run.completed) return "noSave";
    const state = s.team ?? s;
    if (s.soloPending || s.team?.pending) return "saving";
    if (run.phase !== "intermission")
      return !state.durableWave
        ? "noSave"
        : state.durableWave === run.completed
          ? "lastWave"
          : "saveFailed";
    if (state.lastManual === run.ticks) return "unchanged";
    if (this.clock() - s.lastRequest < 1000) return "saveBusy";
    s.lastRequest = this.clock();
    state.lastManual = run.ticks;
    const players = s.simulation.boundaries();
    if (s.team) s.team.checkpoint(s.runId, s.difficulty, players, run.intermission);
    else if (players[0]) s.saveSolo?.(players[0], true);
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
    if (s.benchmark) {
      if (a.type !== "leave" && a.type !== "pause") return;
      s.stopBenchmark();
      this.changed = true;
    }
    const lobby = s.phase === "lobby" || s.phase === "countdown";
    switch (a.type) {
      case "leave":
        s.players.delete(p.id);
        s.team = undefined;
        s.runId = randomUUID();
        s.simulation.onTeamBoundary = undefined;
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
      case "teamChoice": {
        const team = s.team;
        if (
          !lobby ||
          p.id !== s.host ||
          !team ||
          a.choiceId !== team.choiceId ||
          !team.select(a.choice)
        )
          return;
        if (team.restored && team.previous) {
          s.runId = team.previous.runId;
          s.difficulty = team.restored.difficulty;
        }
        s.reset("lobby");
        break;
      }
      case "difficulty":
        if (s.team?.restored) return;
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
        if (s.team?.waiting) return;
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
      case "shop":
        if (s.phase === "running" && a.sessionId === s.id && Object.keys(a).length === 5)
          s.simulation.shop(p.id, a.round, a.wave, a.open);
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
  diagnostic(socket: string) {
    const s = this.current,
      p = s?.member(socket);
    if (!s || !p) return { phase: "menu" };
    return { phase: s.phase, ...s.simulation.rescueState(p.id) };
  }
  disconnect(socket: string, blocked = false) {
    const s = this.current;
    const p = s?.member(socket);
    if (s?.spectator === socket) {
      s.spectator = undefined;
      return;
    }
    if (!s || !p || s.phase === "ended") return;
    if (!s.simulation.round) return this.action(socket, { type: "leave" });
    s.stopBenchmark();
    if (blocked) p.token = randomBytes(32).toString("base64url");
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
    if (s?.phase !== "running" || s.benchmark || !player) return "unavailable";
    const receipt = s.simulation.transact(player.id, value, s.id);
    // Orders settle between ticks, including immediately after Continue or Resume.
    if (receipt === "bought" || receipt === "sent") (s.team ?? s).lastManual = -1;
    return receipt;
  }
  combat(socket: string, value: unknown) {
    const s = this.current;
    if (s?.benchmark) return false;
    if (s?.phase !== "running") return false;
    const player = s.member(socket);
    return !!player && s.simulation.combat(player.id, value, s.id, this.clock());
  }
  update() {
    const s = this.current;
    if (!s) return;
    const now = this.clock();
    if (
      s.benchmark &&
      (s.benchmark.expired(now) ||
        s.member(s.benchmark.owner)?.id !== s.host ||
        !s.cheated ||
        s.phase !== (s.benchmark.running ? "running" : "paused"))
    ) {
      s.stopBenchmark();
      this.changed = true;
    }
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
      if (s.simulation.over && this.events && !s.cheated) {
        const results = new Map<string, Result>();
        const { completed, wave, ticks, difficulty } = frame.run;
        const finishedAt = Date.now();
        for (const p of s.players.values()) {
          const player = frame.players[p.id];
          if (player && p.profileId)
            results.set(p.profileId, {
              mode: s.mode,
              difficulty,
              completed,
              attempted: wave,
              ticks,
              score: { ...player.score },
              finishedAt,
            });
        }
        if (s.team) s.team.write(s.team.file(s.runId, null), results);
        else for (const [owner, result] of results) this.events.complete(owner, s.runId, result);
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
    this.current?.stopBenchmark();
    this.current = undefined;
    this.changed = false;
    this.nextSnapshot = this.sentTick = 0;
  }
}
