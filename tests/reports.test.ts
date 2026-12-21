import { afterEach, expect, test, vi } from "vitest";
import { csv, csvCell, metadata, summaryText } from "../src/client/developer/export.ts";
import { gpuTimer } from "../src/client/developer/hardware.ts";
import { type Game, type RunReport, runBenchmark } from "../src/client/developer/runner.ts";
import { preferences } from "../src/client/ui/settings.ts";
import { SessionManager } from "../src/server/sessions.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
test("CSV escapes spreadsheet operators, quotes and line breaks", () => {
  for (const value of ["=1", "+4", "-x", "@x", "   =1", "\tformula", "\n@cmd"])
    expect(csvCell(value)).toBe(`"'${value}"`);
  expect(csvCell('A "B",\nC')).toBe('"A ""B"",\nC"');
  expect(csvCell(null)).toBe('""');
  expect(csvCell(-12)).toBe('"-12"');
  expect(metadata().schema).toBe(1);
});
test("GPU queue is bounded, reads only available queries and discards disjoint results", () => {
  const gl = {
    getExtension: () => ({}),
    createQuery: vi.fn(() => ({})),
    deleteQuery: vi.fn(),
    beginQuery: vi.fn(),
    endQuery: vi.fn(),
    getParameter: vi.fn(() => false),
    getQueryParameter: vi.fn(() => 0),
    isContextLost: () => false,
  };
  const q = gpuTimer(gl as unknown as WebGL2RenderingContext);
  for (let i = 0; i < 6; i++) {
    q.begin();
    q.end();
  }
  expect(gl.createQuery).toHaveBeenCalledTimes(4);
  expect(q.read()).toBeNull();
  gl.getQueryParameter.mockReturnValueOnce(1).mockReturnValueOnce(2000000);
  q.begin();
  q.end();
  expect(q.read()).toBe(2);
  gl.getParameter.mockReturnValueOnce(true);
  q.begin();
  q.end();
  expect(q.read()).toBeNull();
  expect(gl.deleteQuery).toHaveBeenCalledTimes(5);
  q.begin();
  q.end();
  q.reset();
  expect(gl.deleteQuery).toHaveBeenCalledTimes(6);
});
test.each(["hidden", "context", "timeout", "disconnect", "authorization", "assets"])(
  "partial local report survives %s",
  async (cause) => {
    vi.useFakeTimers();
    const doc = Object.assign(new EventTarget(), {
      hidden: false,
      body: { append() {} },
      createElement: () => ({ append() {}, remove() {} }),
    });
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", Object.assign(new EventTarget(), { setInterval }));
    const socket = { connected: true, emit: vi.fn() };
    const settings = preferences();
    settings.fpsLimit = 60;
    const manager = new SessionManager(() => 0);
    const seat = manager.join("a", "singleplayer", "Ana");
    if (typeof seat === "string") throw Error();
    manager.action("a", { type: "loaded" });
    manager.action("a", { type: "pause" });
    const initial = manager.takeChange()?.view;
    if (!initial) throw Error();
    const plan = { preset: "Quick" } as const;
    const { sessionId, round } = initial.snapshot;
    manager.develop("a", { sessionId, round, operation: { type: "benchmark", plan } });
    const prepared = manager.takeChange()?.view;
    if (!prepared) throw Error();
    const game = {
      inspection: { live: false },
      hardware: () => ({}),
      resources: () => ({ failed: cause === "assets" ? ["walker"] : [] }),
      configure: vi.fn(),
      resetMetrics: vi.fn(),
      loaded: Promise.resolve(),
      inspect: () => ({ graphics: settings.graphics, enemies: 40, submitted: 40, culled: 0 }),
    } as unknown as Game;
    const done = vi.fn<(report: RunReport) => void>();
    const run = runBenchmark(
      socket as never,
      game,
      settings,
      plan,
      initial,
      { Machine: "=x" },
      done,
    );
    await run.sync(prepared);
    if (cause !== "assets") {
      expect(settings.graphics).toBe("low");
      manager.transition("a", { sessionId, round, index: 0, type: "go" });
      const running = manager.takeChange()?.view;
      if (!running) throw Error();
      await run.sync(running);
      const now = performance.now();
      for (const ms of [0, 5000, 5020]) game.inspection.frame?.(now + ms);
      if (cause === "hidden") {
        doc.hidden = true;
        doc.dispatchEvent(new Event("visibilitychange"));
      }
      if (cause === "timeout") vi.advanceTimersByTime(31000);
      if (cause === "context") game.inspection.lost?.();
      if (cause === "disconnect") {
        socket.connected = false;
        vi.advanceTimersByTime(500);
      }
      if (cause === "authorization") await run.sync(initial);
    }
    expect(done).toHaveBeenCalledTimes(1);
    expect(game.inspection.live).toBe(false);
    expect(game.inspection.frame).toBeUndefined();
    expect(settings.graphics).toBe("medium");
    const report = done.mock.calls[0]?.[0];
    if (!report) throw Error();
    expect(report.error).toBeTruthy();
    expect(settings.fpsLimit).toBe(60);
    expect(report.fpsLimit).toBe(60);
    expect(report.results[0]?.intervalsMs).toEqual(cause === "assets" ? [] : [20]);
    expect(JSON.stringify(report)).not.toContain(sessionId);
    // An unavailable snapshot is valid in a partial stage.
    if (report.results[0]) report.results[0].diagnostics = [];
    expect(csv(report)).toContain('"\'=x"');
    expect(summaryText(report)).toContain("FPS limit · 60");
    expect(summaryText(report)).toContain(report.error);
    expect(vi.getTimerCount()).toBe(0);
  },
);
