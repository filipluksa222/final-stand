import { expect, test } from "vitest";
import { Simulation } from "../src/server/simulation.ts";
import { economy } from "../src/shared/economy.ts";
import { encounter } from "./scenario.ts";

const bodies = "bodies";
function scene(ids: string[]) {
  const sim = new Simulation(encounter, () => 0.5);
  sim.start(ids, 0);
  let tick = 0;
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) sim.update((++tick * 1000) / 30);
  };
  for (const e of sim.waves.active) e.health = 0;
  step();
  const run = sim.waves.run;
  expect(run.intermission).toBe(1800);
  expect(sim.shop("a", 1, 1, true)).toBe(false);
  for (const body of sim[bodies].values()) Object.assign(body.state, economy.station);
  const shop = (id: string, open = true) => sim.shop(id, 1, 1, open);
  return { sim, step, run, shop };
}
test.each([["a"], ["a", "b"], ["b", "a"]])(
  "shopper %s can hold through zero, reopen and restart once",
  (who: string, other?: string) => {
    const { sim, step, run, shop } = scene(other ? [who, other] : [who]);
    expect(shop(who)).toBe(true);
    if (other) shop(other);
    step(1801);
    expect(run.intermission).toBe(0);
    expect(sim.waves.active).toHaveLength(0);
    if (other) {
      shop(other, false);
      step(100);
      expect(run.intermission).toBe(0);
    }
    shop(who, false);
    expect(run.intermission).toBe(90);
    step(89);
    shop(who);
    step(5);
    expect(run.intermission).toBe(0);
    shop(who, false);
    step(90);
    expect(run).toMatchObject({ phase: "active", wave: 2 });
    expect(sim.waves.active).toHaveLength(1);
    expect(sim.ready(who, 1, 1)).toBe(false);
  },
);
test("manual Ready closes only its own shop and reopening withdraws the vote", () => {
  const { sim, step, run, shop } = scene(["a", "b"]);
  shop("a");
  shop("b");
  expect(sim.ready("a", 1, 1)).toBe(true);
  step();
  expect(run.shopping).toEqual(["b"]);
  shop("a");
  expect(run.ready).toEqual([]);
  sim.ready("b", 1, 1);
  step();
  expect(run.phase).toBe("intermission");
  sim.ready("a", 1, 1);
  step();
  expect(run.wave).toBe(2);
});
test("malformed, stale, spectator, invalid position and suspended shops cannot hold a wave", () => {
  const { sim, step, run, shop } = scene(["a"]);
  expect(shop("observer")).toBe(false);
  expect(sim.shop("a", 2, 1, true)).toBe(false);
  expect(sim.shop("a", 1, 2, true)).toBe(false);
  expect(sim.shop("a", 1, 1, 1)).toBe(false);
  shop("a");
  const body = sim[bodies].get("a");
  if (!body) throw Error();
  body.state.z = 11;
  step();
  expect(run.shopping).toBeUndefined();
  body.state.z = 0;
  shop("a");
  run.intermission = 1;
  step();
  sim.clearInput();
  expect(run.shopping).toBeUndefined();
  expect(run.intermission).toBe(90);
});
