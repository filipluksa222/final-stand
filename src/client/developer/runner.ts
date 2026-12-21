import type { Socket } from "socket.io-client";
import {
  type Plan,
  type Stage,
  scheduledMs,
  stages,
  type Transition,
} from "../../shared/benchmark.ts";
import { composition, ordinarySpecies } from "../../shared/developer.ts";
import type { ClientEvents, ServerEvents, SessionView } from "../../shared/protocol.ts";
import type { Preferences } from "../ui/settings.ts";
import { metadata } from "./export.ts";
import { StageSamples } from "./statistics.ts";

export type Game = ReturnType<typeof import("../game/session.ts").startGame>;
type Diagnostic = ReturnType<Game["inspect"]>;
type Result = ReturnType<StageSamples["finish"]> & {
  stage: Stage;
  error: string | null;
  preparationMs: number;
  graphicsMs: number;
  requested: ReturnType<typeof composition>;
  actual: ReturnType<typeof composition>;
  attacksEnabled: boolean;
  initial: { x: number; z: number; wave: number; difficulty: string; players: number };
  diagnostics: Diagnostic[];
};
export interface RunReport extends ReturnType<typeof metadata> {
  fpsLimit: Preferences["fpsLimit"];
  hardware: ReturnType<Game["hardware"]>;
  resources: ReturnType<Game["resources"]>;
  disposal: Game["disposal"];
  labels: Record<string, string>;
  timestamp: string;
  plan: Plan;
  results: Result[];
  error: string | null;
  elapsedMs: number;
}
export function runBenchmark(
  socket: Socket<ServerEvents, ClientEvents>,
  game: Game,
  settings: Preferences,
  plan: Plan,
  initial: SessionView,
  labels: Record<string, string>,
  done: (report: RunReport) => void,
) {
  const list = stages(plan),
    original = settings.graphics,
    live = game.inspection.live;
  const report: RunReport = {
    ...metadata(),
    fpsLimit: settings.fpsLimit,
    labels,
    hardware: game.hardware(),
    resources: game.resources(),
    disposal: game.disposal,
    plan,
    timestamp: new Date().toISOString(),
    results: [],
    error: null,
    elapsedMs: 0,
  };
  const start = performance.now(),
    end = start + scheduledMs(list) + 45000 * list.length;
  let deadline = start + 30000,
    transition = start,
    last = 0,
    display = 0,
    sampleAt = 0;
  let view = initial,
    index = 0,
    finished = false,
    waiting = true,
    prepared = false;
  let partial: Omit<Result, keyof ReturnType<StageSamples["finish"]>> | undefined;
  let samples = new StageSamples();
  const overlay = document.createElement("aside");
  overlay.id = "benchmarkProgress";
  const text = document.createElement("div"),
    stop = document.createElement("button");
  stop.textContent = "Stop Benchmark";
  text.textContent = "Requesting benchmark…";
  overlay.append(text, stop);
  document.body.append(overlay);
  const abort = new AbortController();
  function send(type: Transition["type"]) {
    if (!socket.connected) return;
    const { sessionId, round } = view.snapshot;
    socket.emit("benchmark", { sessionId, round, index: view.development?.stage ?? index, type });
  }
  function record(error: string | null) {
    if (!partial) return;
    report.results.push({ ...partial, ...samples.finish(), error });
    partial = undefined;
  }
  function finish(error: string | null) {
    if (finished) return;
    finished = true;
    if (error && socket.connected) {
      if (view.development?.stage !== undefined) send("stop");
      if (waiting) socket.emit("action", { type: "pause" });
    }
    record(error);
    clearInterval(watchdog);
    abort.abort();
    overlay.remove();
    game.inspection.frame = game.inspection.lost = undefined;
    game.inspection.live = live;
    report.error = error;
    report.elapsedMs = performance.now() - start;
    if (settings.graphics !== original) {
      settings.graphics = original;
      try {
        game.configure();
      } catch {
        report.error ??= "Could not restore the graphics context";
      }
    }
    done(report);
  }
  function check(now: number) {
    if (document.hidden) finish("Background tab · interrupted");
    else if (!socket.connected) finish("Disconnected");
    else if (now > deadline || now > end) finish("Benchmark watchdog timeout");
    else if (!waiting && last && now - last > 10000)
      finish("Frame callback stalled for over 10 seconds");
    return !finished;
  }
  const watchdog = window.setInterval(() => check(performance.now()), 500);
  stop.onclick = () => finish("Stopped by owner");
  document.addEventListener("visibilitychange", () => check(performance.now()), {
    signal: abort.signal,
  });
  window.addEventListener("resize", () => finish("Viewport changed during benchmark"), {
    signal: abort.signal,
  });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.code === "Escape") finish("Stopped by owner");
    },
    { signal: abort.signal },
  );
  game.inspection.live = true;
  game.inspection.lost = () => finish("WebGL context lost");
  game.inspection.frame = (now) => {
    if (waiting || !partial || finished) return;
    if (document.hidden) return finish("Background tab · interrupted");
    const stalled = last && now - last > 10000;
    if (!stalled && !check(now)) return;
    const fps = last ? 1000 / (now - last) : null;
    last = now;
    const { stage } = partial;
    const warming = samples.phase === "warm-up";
    try {
      samples.push(now, stage.warmup, stage.measure);
    } catch {
      finish("Frame sample limit");
      return;
    }
    if (stalled) return finish("Prolonged frame stall");
    const boundary = warming && samples.phase === "measurement";
    if (boundary) game.resetMetrics();
    if (
      !boundary &&
      samples.phase !== "warm-up" &&
      (now >= sampleAt || samples.phase === "complete")
    ) {
      const reading = game.inspect();
      if (reading.enemies !== stage.count) {
        finish("Active count changed");
        return;
      }
      if (partial.diagnostics.length < 160) partial.diagnostics.push(reading);
      sampleAt = now + 500;
    }
    if (now >= display) {
      display = now + 300;
      const remaining = scheduledMs(list.slice(index)) - samples.warmupMs - samples.measuredMs;
      text.textContent = `${plan.preset} · ${stage.graphics} · Stage ${index + 1}/${list.length} · ${index} done · ${samples.phase} \n${view.snapshot.enemies.length}/${stage.count} active · ${partial.actual.boss} Boss · ${fps?.toFixed(1) ?? "—"} rendered FPS · limit ${report.fpsLimit} · ${Math.floor((now - start) / 1000)} s elapsed · ~${Math.max(0, Math.ceil(remaining / 1000))} s left`;
    }
    if (samples.phase === "complete") {
      record(null);
      index++;
      waiting = true;
      prepared = false;
      transition = performance.now();
      deadline = transition + 30000;
      send("next");
    }
  };
  async function sync(next: SessionView) {
    if (finished) return;
    view = next;
    if (view.snapshot.sessionId !== initial.snapshot.sessionId || view.host !== initial.host)
      return finish("Session changed");
    if (next.development?.stage === undefined)
      return finish(
        index === list.length && next.phase === "paused"
          ? null
          : "Authorization lost or server stopped the test",
      );
    const stage = list[index];
    if (!stage || next.development.stage !== index || !next.cheated)
      return finish("Unexpected stage");
    if (next.phase === "running" && prepared && partial) {
      partial.preparationMs = performance.now() - transition;
      deadline = performance.now() + scheduledMs([stage]) + 15000;
      last = sampleAt = display = 0;
      waiting = false;
      return;
    }
    if (next.phase !== "paused" || prepared) return finish("Unexpected session state");
    const { enemies, players, run } = next.snapshot;
    const state = players[next.host]?.state;
    if (!state) return finish("Host missing");
    samples = new StageSamples();
    const requested = composition([]);
    requested.boss = stage.bosses;
    for (let i = 0; i < stage.count - stage.bosses; i++) {
      const species =
        stage.species === "mixed"
          ? (ordinarySpecies[(stage.seed + i) % ordinarySpecies.length] ?? "walker")
          : stage.species;
      requested[species]++;
    }
    partial = {
      requested,
      attacksEnabled: next.development.attacks,
      stage,
      error: null,
      actual: composition(enemies),
      preparationMs: 0,
      graphicsMs: 0,
      diagnostics: [],
      initial: {
        x: state.x,
        z: state.z,
        wave: run.wave,
        difficulty: run.difficulty,
        players: Object.keys(players).length,
      },
    };
    if (
      enemies.length !== stage.count ||
      partial.actual.boss !== stage.bosses ||
      ordinarySpecies.some((k) => requested[k] !== partial?.actual[k])
    )
      return finish("Insufficient safe spawn sites or composition mismatch");
    text.textContent = `Preparing ${stage.graphics} · ${stage.count} enemies`;
    try {
      await game.loaded;
      if (!check(performance.now())) return;
      const before = performance.now();
      if (settings.graphics !== stage.graphics) {
        settings.graphics = stage.graphics;
        game.configure();
      }
      partial.graphicsMs = performance.now() - before;
      report.resources = game.resources();
      const ready = game.inspect();
      if (
        report.resources.failed.length ||
        ready.enemies !== stage.count ||
        ready.graphics !== stage.graphics ||
        ready.submitted + ready.culled !== stage.count
      )
        return finish("Scenario or enemy assets unavailable");
      prepared = true;
      send("go");
    } catch {
      finish("Failed to prepare scene");
    }
  }
  return { sync, finish };
}
