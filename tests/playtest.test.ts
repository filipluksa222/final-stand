import { Scene } from "three";
import { expect, test, vi } from "vitest";
import { RemoteBuffer, ShotFacing } from "../src/client/game/sync.ts";
import { character } from "../src/client/rendering/character.ts";
import { Combat } from "../src/server/combat.ts";
import { transact } from "../src/server/economy.ts";
import { Simulation } from "../src/server/simulation.ts";
import { equip, loaded, resolveDamage, weapons } from "../src/shared/combat.ts";
import { economy } from "../src/shared/economy.ts";
import { type Grenade, types } from "../src/shared/equipment.ts";
import { kick, steady } from "../src/shared/handling.ts";
import { angleDelta, simulate, spawn } from "../src/shared/movement.ts";
import { type Difficulty, difficulties } from "../src/shared/protocol.ts";
import { encounter } from "./scenario.ts";
import { spectatorProbe } from "./spectator-probe.ts";

function simulation(difficulty: Difficulty) {
  const sim = new Simulation(
    { ...encounter, locations: [{ x: 0, z: -10 }], spawnDelay: 3000 },
    () => 0,
  );
  sim.start(["a", "b"], 0, difficulty);
  function step(n: number) {
    for (let i = 0; i < n; i++) sim.update(((sim.tick + 1) * 1000) / 30);
    return sim.snapshot("s").players;
  }
  function launch(type: Grenade, x = 0.8, owner = "a", z = 2.6) {
    const state = equip();
    state.selected = type;
    state.grenades[type] = 1;
    sim.field.launch(owner, { x, z }, state, {
      sessionId: "s",
      type: "throw",
      tick: 0,
      round: 1,
      seq: 1,
      pitch: 0,
      yaw: Math.PI,
    });
  }
  return { sim, step, launch };
}
test.each(difficulties)("%s upgrades add only the allowed delta", (difficulty) => {
  const c = new Combat();
  c.wallet.balance = { easy: 1169, normal: 1375, hard: 1719, nightmare: 2063 }[difficulty];
  Object.assign(c.state, { health: 40, armor: 20 });
  for (const [seq, item] of ["upgrade-maxHealth", "upgrade-maxArmor"].entries()) {
    const request = { type: "buy", seq: seq + 1, item, round: 1, sessionId: "s" };
    const buy = () =>
      transact(c, economy.station, request, "s", 1, () => undefined, false, difficulty);
    expect(buy()).toBe("bought");
    expect(buy()).toBe("invalid");
  }
  expect(c.wallet.balance).toBe(0);
  expect(c.state).toMatchObject(
    ["easy", "normal"].includes(difficulty) ? { health: 60, armor: 35 } : { health: 40, armor: 20 },
  );
});
test.each(difficulties)("%s grenade matrix preserves thrower and scoring", (difficulty) => {
  for (const type of types) {
    const { step, launch } = simulation(difficulty);
    launch(type);
    const enabled = difficulty === "hard" || difficulty === "nightmare";
    const players = step(type === "incendiary" ? 90 : 60);
    const amount = type === "frag" ? 332.5 : type === "incendiary" ? 40 : 60;
    expect(players.b?.combat).toMatchObject(resolveDamage(equip(), enabled ? amount : 0));
    expect(players.a?.combat).toMatchObject({ health: 100, armor: 50 });
    expect(players.a?.score).toMatchObject({
      damage: 0,
      kills: 0,
      assists: 0,
      earnings: 0,
      hits: 0,
      shots: 0,
    });
    expect(players.a?.balance).toBe(500);
    expect(players.b?.stun ?? 0).toBe(enabled && type === "shock" ? 89 : 0);
    if (type === "incendiary") expect(step(150).b?.life).toBe(enabled ? "downed" : "alive");
  }
});
test("shock blocks actions for three seconds then grants temporary immunity", () => {
  const { step, launch, sim } = simulation("hard");
  launch("shock");
  step(60);
  expect(sim.revive("b", 1, 1, true)).toBe(false);
  const fire = () =>
    sim.combat(
      "b",
      { sessionId: "s", type: "fire", tick: sim.tick, round: 1, seq: 1, pitch: 0, yaw: 0 },
      "s",
      (sim.tick * 1000) / 30,
    );
  expect(fire()).toBe(false);
  step(40);
  launch("shock");
  expect(step(48).b?.stun).toBe(1);
  expect(step(1).b?.stun).toBeUndefined();
  expect(fire()).toBe(true);
  expect(step(11).b?.stun).toBeUndefined();
});
test("friendly blast respects falloff, revive protection and full wipe", () => {
  const { step, launch, sim } = simulation("nightmare");
  launch("frag", 0.8, "a", 6.35);
  expect(step(60).b?.combat).toMatchObject(resolveDamage(equip(), 332.5 * 0.375));
  launch("frag");
  expect(step(60).b?.life).toBe("downed");
  expect(sim.revive("a", 1, 1, true)).toBe(true);
  step(61);
  launch("frag");
  expect(step(60).b?.combat.health).toBe(50);
  launch("frag");
  launch("frag", -0.8, "b");
  step(60);
  expect(sim.over).toBe(true);
});
test.each([
  ["easy", 60],
  ["normal", 45],
  ["hard", 30],
  ["nightmare", 15],
] as const)("%s bleeds for %i active seconds", (difficulty, seconds) => {
  const { sim, step } = simulation(difficulty);
  for (let i = 0; i < 32; i++) sim.waves.hazards.push({ x: 1.9, z: 11, remaining: 1, id: i });
  expect(step(1).b?.bleed).toBe(seconds * 30);
  expect(step(seconds * 30 - 1).b?.bleed).toBe(1);
  expect(step(1).b?.life).toBe("dead");
});
test.each([
  ["smg", 0.011, 0.007, 0.8],
  ["ar", 0.018, 0.008, 0.67],
  ["lmg", 0.022, 0.012, 0.67],
] as const)("%s scales both angular axes and return once", (id, up, side, multiplier) => {
  const r = steady();
  kick(r, id, spawn(), 0, 1);
  expect(r.pitch).toBeCloseTo(up * multiplier, 10);
  expect(r.yaw).toBeCloseTo(side * multiplier, 10);
  kick(r, id, spawn(), 0, 1);
  expect(r.returnPitch).toBeCloseTo(0.62 * r.pitch, 10);
  expect(r.returnYaw).toBeCloseTo(0.62 * r.yaw, 10);
  expect(weapons.shotgun.damage * weapons.shotgun.pellets).toBe(128);
});
test.each([Math.PI, Math.PI / 2, -Math.PI / 2, 0])(
  "confirmed firing yaw from body angle %f at different frame rates",
  (base) => {
    for (const hz of [30, 60, 144]) {
      const f = new ShotFacing();
      f.reset(base);
      f.fire(0, 0);
      expect(f.sample(base, 0)).toBe(base);
      for (let ms = 1000 / hz; ms < 100; ms += 1000 / hz)
        expect(Math.abs(f.sample(base, ms))).toBeLessThanOrEqual(Math.abs(base));
      expect(f.sample(base, 100)).toBeCloseTo(0);
      f.fire(0.02, 120);
      expect(f.sample(base, 120)).toBeCloseTo(0);
      expect(f.sample(base, 220)).toBeCloseTo(0.02);
    }
    const f = new ShotFacing();
    f.reset(Math.PI - 0.01);
    f.fire(-Math.PI + 0.01, 0);
    expect(angleDelta(Math.PI, f.sample(0, 50))).toBeCloseTo(0);
  },
);
test("spectator path smooths jitter, holds on starvation and rebases teleports", () => {
  const stats = spectatorProbe();
  expect(stats.raw.held).toBeGreaterThan(500);
  expect(stats.interpolated.held).toBe(0);
  expect(stats.interpolated.p95Error).toBeLessThan(0.25);
  const b = new RemoteBuffer();
  b.push(spawn(), 0);
  b.push({ ...spawn(), x: 10, tick: 2 }, 60);
  expect(b.sample(61)?.x).toBe(10);
});

test.each([
  ["backpedal", -1, 0, false],
  ["strafe", 0, 1, false],
  ["ADS", 0, -1, true],
] as const)(
  "model turns to the confirmed ray during %s without changing simulation or delaying automatic fire",
  (_, forward, right, aim) => {
    const state = spawn();
    for (let i = 0; i < 30; i++)
      simulate(state, { forward, right, aim, yaw: 0, dodge: false, crouch: false, sprint: false });
    const body = state.yaw;
    const combat = new Combat();
    Object.assign(combat.state, loaded("ar"));
    const model = character(new Scene());
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      model.facing.reset(body);
      expect(
        combat.accept(
          { type: "fire", tick: 0, round: 1, sessionId: "s", seq: 1, pitch: -0.14, yaw: 0 },
          "s",
          1,
          0,
          0,
        ),
      ).toBe(true);
      const shot = combat.step("a", state, [], 0, () => 0.5);
      if (!shot) throw Error("missing automatic shot");
      model.updateWeapon(combat.state, shot);
      const yaw = Math.atan2(shot.point.x - shot.origin.x, shot.origin.z - shot.point.z);
      for (const ms of [0, 50, 100]) {
        clock.mockReturnValue(ms);
        model.root.rotation.y = -body;
        model.pose(state, 0.025, 0, 1);
        expect(angleDelta(body, -model.root.rotation.y)).toBeCloseTo(
          (angleDelta(body, yaw) * ms) / 100,
          5,
        );
      }
      expect(state.yaw).toBe(body);
      for (let i = 1; i <= 3; i++) combat.step("a", state, [], i * 33, () => 0.5);
      expect(combat.score.shots).toBe(2);
    } finally {
      clock.mockRestore();
      model.dispose();
    }
  },
);
