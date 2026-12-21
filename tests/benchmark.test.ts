import { expect, test } from "vitest";
import { StageSamples, statistics } from "../src/client/developer/statistics.ts";
import { SessionManager } from "../src/server/sessions.ts";
import { type Plan, scheduledMs, stages } from "../src/shared/benchmark.ts";
import { composition } from "../src/shared/developer.ts";

test("bounded presets and Boss-inclusive composition", () => {
  for (const [preset, length, duration] of [
    ["Quick", 9, 135],
    ["Standard", 15, 225],
    ["Extended", 21, 525],
  ] as const) {
    const list = stages({ preset });
    expect(list.length).toBe(length);
    expect(scheduledMs(list)).toBe(duration * 1000);
    expect(list[0]?.graphics).toBe("low");
    expect(list[length / 3]?.graphics).toBe("medium");
    expect(list.at(-1)?.graphics).toBe("high");
  }
  expect(
    stages({ preset: "Extended" })
      .slice(0, 7)
      .map((s) => s.bosses),
  ).toEqual([0, 0, 1, 2, 3, 3, 4]);
  const custom = {
    graphics: ["low", "medium", "high"],
    counts: [0, 1, 2, 3, 4, 5, 6],
    seed: 301,
    species: "mixed",
    bosses: 0,
    time: "day",
    ai: "moving",
    placement: "front",
    warmup: 5,
    measure: 10,
  };
  for (const override of [
    { counts: [241] },
    { bosses: 9 },
    { seed: 0 },
    { ai: "x" },
    { measure: 60 },
    { counts: [1], bosses: 2 },
    { graphics: ["high", "high"] },
    { extra: true },
  ]) {
    expect(stages({ preset: "Custom", custom: { ...custom, ...override } } as Plan)).toEqual([]);
  }
});
test("full-stage samples exclude warm-up and retain real stalls, partial intervals and unavailable metrics", () => {
  const sample = new StageSamples();
  for (const t of [0, 995, 1000, 1010, 1030, 1330]) sample.push(t, 1, 1);
  expect(sample.phase).toBe("measurement");
  const stats = sample.finish().summary;
  expect(stats).toMatchObject({
    samples: 3,
    durationMs: 330,
    meanMs: 110,
    medianMs: 20,
    maxMs: 300,
    p95Ms: 300,
    p99Ms: 300,
    averageFps: 1000 / 110,
    minFps: 1000 / 300,
    maxFps: 100,
    low1Fps: 1000 / 300,
    low01Fps: null,
    limited: true,
  });
  expect(stats.stalls.map((s) => s.count)).toEqual([2, 1, 1, 1, 1]);
  sample.push(2100, 1, 1);
  expect(sample.phase).toBe("complete");
  expect(statistics([NaN, Infinity, -20, 0])).toMatchObject({
    invalid: 4,
    samples: 0,
    averageFps: null,
    low1Fps: null,
  });
  const data = Array(990).fill(10).concat(Array(9).fill(20), 40);
  expect(statistics(data)).toMatchObject({
    low01Fps: 25,
    low1Fps: 1000 / 22,
    p95Ms: 10,
    p99Ms: 10,
  });
  expect(statistics(data.slice(1)).low01Fps).toBeNull();
});
test.each(["pause", "stop", "disconnect", "timeout", "complete"])(
  "restricted plan lifecycle · %s",
  (reason) => {
    let now = 0;
    const manager = new SessionManager(() => now);
    const seat = manager.join("a", "singleplayer", "Owner");
    if (typeof seat === "string") throw Error();
    const { sessionId } = seat;
    manager.action("a", { type: "loaded" });
    manager.action("a", { type: "pause" });
    const plan = { preset: "Quick" } as const;
    expect(
      manager.develop("a", { sessionId, round: 1, operation: { type: "benchmark", plan } }).ok,
    ).toBe(true);
    const first = manager.takeChange()?.view;
    expect(first?.development?.stage).toBe(0);
    expect(manager.adminSession("a")).toBeUndefined();
    expect(manager.save("a")).toBe("development");
    const go = { sessionId, round: 1, index: 0, type: "go" } as const;
    manager.transition("b", go);
    manager.transition("a", { ...go, index: 1 });
    expect(manager.takeChange()).toBeUndefined();
    manager.transition("a", go);
    expect(manager.takeChange()?.view.phase).toBe("running");
    manager.transition("a", { ...go, type: "next" });
    expect(manager.takeChange()).toBeUndefined();
    if (reason === "pause") manager.action("a", { type: "pause" });
    if (reason === "stop") manager.transition("a", { ...go, round: 2, type: "stop" });
    if (reason === "disconnect") manager.disconnect("a");
    if (reason === "timeout") {
      now += 31000;
      manager.update();
    }
    if (reason === "complete") {
      for (let i = 0; i < 9; i++) {
        now += 15001;
        manager.transition("a", { ...go, index: i, round: i + 2, type: "next" });
        if (i === 8) break;
        const next = manager.takeChange()?.view;
        expect(next?.phase).toBe("paused");
        expect(composition(next?.snapshot.enemies ?? []).boss).toBe((i + 1) % 3);
        if (i === 2)
          expect(next?.snapshot.enemies.map((e) => e.slice(1, 4))).toEqual(
            first?.snapshot.enemies.map((e) => e.slice(1, 4)),
          );
        manager.transition("a", { ...go, index: i + 1, round: i + 2 });
        expect(manager.takeChange()?.view.phase).toBe("running");
      }
    }
    const end = manager.takeChange()?.view;
    expect(end?.cheated).toBe(true);
    expect(end?.development?.stage).toBeUndefined();
    expect(end?.snapshot.enemies).toHaveLength(0);
    expect(end?.snapshot.players[seat.playerId]?.god).toBeUndefined();
  },
);
