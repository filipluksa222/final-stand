// Fixed event schedule with coalesced commands, jitter, dropped samples and render stalls.
import { Prediction } from "../src/client/game/sync.ts";
import { Simulation } from "../src/server/simulation.ts";
import { balance } from "../src/server/waves.ts";
import { advance } from "../src/shared/movement.ts";
import type { Command, Snapshot } from "../src/shared/protocol.ts";

export function motionProbe() {
  const sim = new Simulation({ ...balance, spawnDelay: 900 }, () => 0.5);
  sim.start(["a"], 0);
  const client = new Prediction();
  const commands: { at: number; command: Command }[] = [],
    frames: { at: number; frame: Snapshot }[] = [];
  const errors: number[] = [],
    offsets: number[] = [],
    speedErrors: number[] = [],
    intervals: number[] = [],
    snapshots: number[] = [],
    ack: number[] = [],
    ticks: number[] = [];
  const sent = [0];
  let frameAt = 0,
    last = 0,
    remainder = 0,
    z = client.state.z,
    lastSnapshot = 0,
    lastTick = 0;
  for (let t = 1; t <= 5000; t++) {
    while (commands[0] && commands[0].at <= t) {
      const next = commands.shift();
      if (next) sim.input("a", next.command, t);
    }
    if (t % 16 === 0) {
      const tick = sim.tick;
      sim.update(t);
      if (tick !== sim.tick) {
        ticks.push(t - lastTick);
        lastTick = t;
      }
    }
    if (t % 50 === 0) frames.push({ at: t + (t % 350 === 0 ? 47 : 12), frame: sim.snapshot("s") });
    while (frames[0] && frames[0].at <= t) {
      const player = frames.shift()?.frame.players.a;
      if (!player) throw Error("Missing sample");
      const old = client.state.z;
      client.reconcile(player);
      offsets.push(client.offset);
      errors.push(Math.abs(client.state.z - old));
      snapshots.push(t - lastSnapshot);
      lastSnapshot = t;
      if (player.ack) ack.push(t - (sent[player.ack] ?? 0));
    }
    if (t < frameAt) continue;
    const dt = (t - last) / 1000;
    intervals.push(t - last);
    last = t;
    remainder = advance(remainder, dt, () => {
      const command = client.predict(
        { forward: 1, right: 0, yaw: 0, sprint: false, aim: false, crouch: false, dodge: false },
        1,
      );
      sent.push(t);
      if (command.seq % 31) commands.push({ at: t + (command.seq % 7 === 0 ? 67 : 12), command });
    });
    const visual = client.visual(remainder, dt);
    if (t > 400) speedErrors.push(Math.abs((z - visual.z) / dt - 4));
    z = visual.z;
    frameAt = t + (intervals.length % 47 === 0 ? 86 : intervals.length % 3 === 0 ? 21 : 15);
  }
  function stats(values: number[]) {
    const sorted = values.slice().sort((a, b) => a - b);
    return {
      mean: values.reduce((a, b) => a + b, 0) / values.length,
      p95: sorted[Math.ceil(0.95 * values.length) - 1],
      max: sorted.at(-1),
    };
  }
  return {
    corrections: errors.filter((e) => e > 1e-6).length,
    samples: errors.length,
    errorM: stats(errors),
    offsetM: stats(offsets),
    visualSpeedError: stats(speedErrors),
    frameMs: stats(intervals),
    ackMs: stats(ack),
    snapshotMs: stats(snapshots),
    tickMs: stats(ticks),
  };
}
if (import.meta.main) console.log(motionProbe());
