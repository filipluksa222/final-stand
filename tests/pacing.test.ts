import { afterEach, expect, test, vi } from "vitest";
import { DamagePulse, damageFlash } from "../src/client/game/feedback.ts";
import { FramePacer, fpsLimits } from "../src/client/game/pacing.ts";
import { preferences, save } from "../src/client/ui/settings.ts";
import { advance, simulate, spawn } from "../src/shared/movement.ts";

afterEach(() => vi.unstubAllGlobals());

test.each(fpsLimits)("render deadlines and fixed simulation at limit %s", (limit) => {
  for (const hz of [30, 60, 90, 120, 144, 165, 240]) {
    const clock = new FramePacer();
    clock.update(0, limit);
    const state = spawn();
    const input = {
      forward: 1,
      right: 0,
      yaw: 0,
      sprint: true,
      aim: false,
      crouch: false,
      dodge: false,
    };
    let renders = 0,
      remainder = 0,
      elapsed = 0;
    for (let i = 1; i <= hz * 4; i++) {
      const now = Math.round((10000 * i) / hz) / 10;
      const render = clock.update(now, limit);
      remainder = advance(remainder, clock.dt, () => simulate(state, input, []));
      if (render) {
        renders++;
        elapsed += clock.renderDt;
        expect(elapsed).toBeCloseTo(now / 1000, 7);
      }
    }
    expect(renders).toBe(4 * (limit === "unlimited" ? hz : Math.min(limit, hz)));
    expect(state.tick).toBe(120);
    expect(state.stamina).toBeCloseTo(40);
    expect(state.z).toBeCloseTo(-15);
  }
});

test("jitter, missed callbacks, live changes and pause or visibility resets", () => {
  const clock = new FramePacer();
  let count = 0,
    time = 0;
  for (let i = 0; i < 1440; i++) {
    time = (i * 1000) / 144 + 0.35 * Math.sin(i * 1.6);
    if (i % 360 > 100 && i % 360 < 106) continue;
    if (clock.update(time, 60)) count++;
  }
  expect(Math.abs(count - 600)).toBeLessThanOrEqual(8);
  expect(clock.update(time + 1, 30)).toBe(true);
  expect(clock.update(time + 6, 30)).toBe(false);
  expect(clock.update(time + 8, 144)).toBe(true);
  expect(clock.renderDt).toBeCloseTo(0.007);
  expect(clock.update(time + 9, "unlimited")).toBe(true);
  expect(clock.update(time + 2000, 30)).toBe(true);
  expect(clock.renderDt).toBe(0.25);
  expect(clock.update(time + 2002, 30)).toBe(false);
  clock.reset(time + 60000);
  expect(clock.update(time + 60007, 30)).toBe(true);
  expect(clock.dt).toBeCloseTo(0.007);
  expect(clock.renderDt).toBeCloseTo(0.007);
});

test("preferences round trip supported limits and ignore invalid or absent legacy values", () => {
  let data = "";
  vi.stubGlobal("localStorage", {
    getItem: () => data,
    setItem: (_: string, value: string) => {
      data = value;
    },
  });
  for (const limit of [undefined, null, 0, 50, "60", {}, true]) {
    data = JSON.stringify({ graphics: "high", fpsLimit: limit });
    expect(preferences()).toMatchObject({ graphics: "high", fpsLimit: "unlimited" });
  }
  for (const fpsLimit of fpsLimits) {
    save({ ...preferences(), fpsLimit });
    expect(preferences().fpsLimit).toBe(fpsLimit);
  }
});

test("damage pulse refreshes without stacking, ignores invalid hits and clears on recovery", () => {
  const pulse = new DamagePulse();
  pulse.hit(500, 100);
  expect(pulse.opacity(100)).toBe(0.86);
  expect(pulse.opacity(350)).toBeCloseTo(0.43);
  pulse.hit(1, 350);
  expect(pulse.opacity(350)).toBeCloseTo(0.43);
  for (const loss of [0, -5, NaN, Infinity]) pulse.hit(loss, 550);
  expect(pulse.opacity(600)).toBeCloseTo(0.215);
  expect(pulse.opacity(850)).toBe(0);
  pulse.hit(10, 900);
  expect(pulse.opacity(900)).toBe(damageFlash(10));
  pulse.clear();
  expect(pulse.opacity(901)).toBe(0);
});
test.each(fpsLimits)("500 ms damage duration at limit %s", (limit) => {
  const pulse = new DamagePulse(),
    clock = new FramePacer();
  pulse.hit(10, 0);
  let last = 0;
  for (let i = 0; i <= 240; i++) {
    const now = (1000 * i) / 240;
    if (!clock.update(now, limit)) continue;
    if (now < 500) {
      expect(pulse.opacity(now)).toBeGreaterThan(0);
      last = now;
    } else expect(pulse.opacity(now)).toBe(0);
  }
  expect(last).toBeGreaterThanOrEqual(500 - 1000 / 30 - 0.01);
});
