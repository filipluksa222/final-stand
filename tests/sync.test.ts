import { expect, test } from "vitest";
import { Prediction, RemoteBuffer } from "../src/client/game/sync.ts";
import { config } from "../src/shared/config.ts";
import { simulate, spawn } from "../src/shared/movement.ts";

const input = {
  forward: 1,
  right: 0,
  sprint: true,
  crouch: false,
  dodge: false,
  aim: false,
  yaw: 0,
};

test("prediction replaces full state and replays only unacknowledged commands", () => {
  const prediction = new Prediction();
  prediction.predict(input, 1);
  prediction.predict(input, 1);
  const authoritative = {
    ...spawn(),
    tick: 5,
    stamina: 9,
    exhausted: true,
    regenDelay: 20,
    dodgeLeft: 2,
    dodgeX: 1,
  };
  const reference = { ...authoritative };
  simulate(reference, input);
  prediction.reconcile({ state: authoritative, ack: 1 });
  expect(prediction.state).toEqual(reference);
  expect(authoritative.dodgeLeft).toBe(2);
  prediction.reconcile({ state: reference, ack: 2 });
  expect(prediction.state).toEqual(reference);
});
test("small corrections ease visually, large errors snap and lost history recovers without sequence reuse", () => {
  const p = new Prediction();
  p.reconcile({ state: { ...spawn(), x: 0.2 }, ack: 0 });
  expect(p.visual(1, 0).x).toBeCloseTo(0);
  expect(p.visual(1, 1).x).toBeCloseTo(0.2);
  p.reconcile({ state: { ...spawn(), x: 2 }, ack: 0 });
  expect(p.visual(0, 0).x).toBe(2);
  for (let i = 0; i <= config.historyLimit; i++) p.predict(input, 1);
  p.reconcile({ state: spawn(), ack: 1 });
  expect(p.state).toEqual(spawn());
  expect(p.predict(input, 1).seq).toBe(config.historyLimit + 2);
});
test("irregular arrivals interpolate shortest rotation, reject old frames and hold at newest", () => {
  const b = new RemoteBuffer();
  const first = { ...spawn(), yaw: Math.PI - 0.1 };
  b.push(first, 0);
  b.push({ ...first, x: 3, tick: 3, yaw: -Math.PI + 0.1 }, 120);
  b.push({ ...first, x: -20, tick: 2 }, 126);
  const mid = b.sample(150);
  if (!mid) throw new Error("Missing sample");
  expect(mid.x).toBeCloseTo(1.5, 0);
  expect(mid.yaw).toBeCloseTo(Math.PI, 2);
  mid.x = 100;
  expect(first.x).toBe(0);
  expect(b.sample(900)?.x).toBe(3);
  b.push({ ...first, x: 7, tick: 30 }, 1000);
  expect(b.sample(1000)?.x).toBe(7);
});
