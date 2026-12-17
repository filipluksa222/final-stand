import { describe, expect, it, vi } from "vitest";
import { soundtrack } from "../src/client/audio/events.ts";
import { defaults, levels, Mixer, voiceLimit } from "../src/client/audio/mixer.ts";
import { patches, synth } from "../src/client/audio/synthesis.ts";
import { monitor } from "../src/client/game/performance.ts";
import { preferences, save } from "../src/client/ui/settings.ts";
import { Simulation } from "../src/server/simulation.ts";
import type { Frame } from "../src/shared/protocol.ts";

function graph() {
  const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
  const node = () => ({ connect: (other: unknown) => other, disconnect: vi.fn() });
  const gain = () => ({ ...node(), gain: param() });
  const source = () => ({
    ...node(),
    playbackRate: param(),
    start: vi.fn(),
    stop: vi.fn(),
    onended: null as null | (() => void),
  });
  const sources: ReturnType<typeof source>[] = [];
  const gains: ReturnType<typeof gain>[] = [];
  const pans: ReturnType<typeof param>[] = [];
  const context = {
    state: "running",
    currentTime: 0,
    onstatechange: () => {},
    resume: vi.fn(async () => {
      context.state = "running";
    }),
    createBuffer: vi.fn((_: number, size: number) => {
      const samples = new Float32Array(size);
      return { getChannelData: () => samples };
    }),
    createGain: () => {
      const n = gain();
      gains.push(n);
      return n;
    },
    createStereoPanner: () => {
      const pan = param();
      pans.push(pan);
      return { ...node(), pan };
    },
    createBufferSource: () => {
      const n = source();
      sources.push(n);
      return n;
    },
    createWaveShaper: node,
  };
  const factory = vi.fn(() => context as unknown as AudioContext);
  const mixer = new Mixer(factory);
  mixer.unlock();
  return {
    context,
    mixer,
    sources,
    gains,
    pans,
    factory,
    live: () => sources.filter((s) => !s.disconnect.mock.calls.length).length,
  };
}

describe("audio", () => {
  it("validates channels independently, including mute and zero", () => {
    expect(
      levels({
        master: 0,
        weapons: -1,
        music: 101,
        enemies: NaN,
        interface: "2",
        muted: "true",
        environment: 1.5,
      }),
    ).toEqual({ ...defaults, master: 0 });
    expect(levels(null)).toEqual(defaults);
  });
  it("round trips the existing local preferences without losing camera or language", () => {
    let stored = JSON.stringify({ language: "hr", fov: 73 });
    vi.stubGlobal("localStorage", {
      setItem: (_: string, value: string) => {
        stored = value;
      },
      getItem: () => stored,
    });
    try {
      const settings = preferences();
      expect(settings.audio).toEqual(defaults);
      settings.audio.music = 0;
      settings.audio.muted = true;
      save(settings);
      expect(preferences()).toMatchObject({
        language: "hr",
        fov: 73,
        audio: { music: 0, muted: true },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("sets bus gains immediately and does not play muted events later", () => {
    const { mixer, gains, sources } = graph();
    mixer.configure({ ...defaults, master: 100, weapons: 0, interface: 9 });
    expect(gains.map((g) => g.gain.value)).toEqual([1, 0, 0.8, 0.48, 0.68, 0.09]);
    mixer.play("ar", "weapons");
    mixer.configure({ ...defaults, muted: true });
    expect(gains[0]?.gain.value).toBe(0);
    mixer.play("count", "interface");
    mixer.configure({ ...defaults, master: 0 });
    mixer.play("count", "interface");
    mixer.configure(defaults);
    expect(sources).toHaveLength(0);
  });
  it("produces finite, non-silent reusable patches", () => {
    const { factory } = graph();
    for (const name of Object.keys(patches) as (keyof typeof patches)[]) {
      const samples = synth(factory(), name).getChannelData(0);
      expect(samples.every(Number.isFinite) && samples.some((x) => Math.abs(x) > 0.01), name).toBe(
        true,
      );
    }
  });
  it("limits simultaneous voices per bus and globally and gives priority to warnings", () => {
    const { mixer, live, sources, context } = graph();
    for (let i = 0; i < 60; i++) mixer.play("shuffle", "enemies");
    expect(live()).toBe(5);
    expect(context.createBuffer).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 12; i++) {
      mixer.play("ar", "weapons");
      mixer.play("step", "environment");
      mixer.play("count", "interface");
    }
    expect(live()).toBe(voiceLimit);
    mixer.play("warning", "enemies", undefined, 5);
    expect(sources[0]?.stop).toHaveBeenCalledOnce();
    expect(live()).toBe(voiceLimit);
    mixer.mix(0.5, true, true);
    mixer.mix(0.5, true, true);
    expect(live()).toBe(voiceLimit + 4);
    mixer.stop();
    mixer.stop();
    expect(live()).toBe(0);
    expect(sources.every((s) => s.onended === null && s.stop.mock.calls.length === 1)).toBe(true);
  });
  it("uses camera orientation, distance and natural end cleanup", () => {
    const { mixer, pans, gains, live, sources } = graph();
    mixer.play("death", "enemies", { x: 90, z: 0 });
    mixer.play("death", "enemies", { x: 9, z: 0 });
    expect(live()).toBe(1);
    expect(pans[0]?.value).toBe(1);
    expect(gains.at(-1)?.gain.value).toBe(0.5);
    mixer.listen({ x: 0, z: 0 }, Math.PI);
    expect(pans[0]?.value).toBe(-1);
    sources[0]?.onended?.();
    expect(live()).toBe(0);
  });
  it("clears loops and drops shots during suspension, then resumes once", async () => {
    const { mixer, context, live, factory } = graph();
    mixer.mix(1, true, false);
    context.state = "suspended";
    context.onstatechange();
    mixer.play("ar", "weapons");
    expect(live()).toBe(0);
    mixer.unlock();
    await Promise.resolve();
    mixer.mix(1, true, false);
    expect(live()).toBe(2);
    expect(factory).toHaveBeenCalledOnce();
    expect(context.resume).toHaveBeenCalledOnce();
  });
  it("tolerates unavailable Web Audio and failed source creation", () => {
    const absent = new Mixer(() => {
      throw Error("unsupported");
    });
    absent.unlock();
    absent.play("ar", "weapons");
    const { mixer, context, live } = graph();
    context.createBufferSource = () => {
      throw Error("unavailable");
    };
    mixer.mix(1, true, false);
    mixer.play("ar", "weapons");
    expect(live()).toBe(0);
  });
});

function frames() {
  const sim = new Simulation();
  sim.start(["a"], 0);
  const frame: Frame = sim.frame("test");
  const mixer = { play: vi.fn(), mix: vi.fn(), stop: vi.fn() };
  const sound = soundtrack(mixer);
  sound.reset(frame);
  const origin = { x: 1, y: 1, z: 1 };
  const shot = { shooter: "a", origin, point: origin };
  return { sound, frame, mixer, shot };
}
it("accepts distinct same-tick shots once and ignores old frames across recovery", () => {
  const { sound, frame, mixer, shot } = frames();
  const next = { ...frame, tick: 2, shots: [shot, shot] };
  sound.apply(next, "a");
  for (let i = 0; i < 500; i++) sound.apply(next, "a");
  sound.apply({ ...next, tick: 1 }, "a");
  expect(mixer.play).toHaveBeenCalledTimes(2);
  sound.reset({ ...next, round: 2 });
  sound.apply({ ...next, round: 2 }, "a");
  sound.apply({ ...frame, round: 2, tick: 3 }, "a");
  expect(mixer.play).toHaveBeenCalledTimes(2);
});
it("derives effects from confirmed transitions and skips expired or cleared loot", () => {
  const { sound, frame, mixer } = frames();
  const zone = { id: 1, x: 0, z: 11, remaining: 2 };
  sound.reset({
    ...frame,
    loot: [{ ...zone, type: "ammo" }],
    projectiles: [{ ...zone, type: "frag", y: 0 }],
  });
  sound.apply({ ...frame, tick: 2, hazards: [zone], fires: [zone] }, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["frag", "incendiary", "toxic"]);
});
it("keeps a bounded performance window and resets across pauses", () => {
  const meter = monitor();
  meter.record(1);
  for (let i = 1; i <= 650; i++) meter.record(1 + i * 20);
  const report = () =>
    meter.report(undefined, "high", { width: 1920, height: 1080 } as HTMLCanvasElement);
  expect(report()).toMatchObject({ samples: 600, fps: 50, p95Ms: 20 });
  meter.reset();
  expect(report().fps).toBeNull();
});
it("plays boss windup and impact once, then reduces music across the wave boundary", () => {
  const { sound, frame, mixer } = frames();
  frame.enemies = [[1, "boss", 100, 500, 0, 100, "chase"]];
  frame.run.bossWave = true;
  sound.reset(frame);
  for (const [index, behavior] of (["area", "area", "recover"] as const).entries()) {
    sound.apply(
      { ...frame, tick: index + 1, enemies: [[1, "boss", 100, 500, 0, 100, behavior]] },
      "a",
    );
  }
  sound.apply(
    { ...frame, tick: 4, enemies: [], run: { ...frame.run, phase: "intermission" } },
    "a",
  );
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["warning", "slam", "complete", "death"]);
  expect(mixer.mix).toHaveBeenLastCalledWith(1, false, true);
});

it("drops combat backlog and stops the mix on game over", () => {
  const { sound, frame, mixer, shot } = frames();
  sound.apply({ ...frame, tick: 50, shots: [shot] }, "a");
  sound.apply({ ...frame, tick: 51, run: { ...frame.run, phase: "over" } }, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["over"]);
  expect(mixer.stop).toHaveBeenCalledOnce();
});

it("reports bounded acknowledgement, correction and tick samples without reusing stale timestamps", () => {
  const meter = monitor();
  for (let i = 1; i <= 610; i++) {
    meter.input(i, 50 * i);
    meter.snapshot(50 * i + 25, 33);
    meter.reconcile(i, i % 2 ? 0.2 : 0, 0.1, 50 * i + 25);
  }
  const report = () =>
    meter.report(undefined, "low", { width: 100, height: 100 } as HTMLCanvasElement);
  expect(report()).toMatchObject({
    ackMs: { samples: 600, mean: 25, p95: 25 },
    visualOffsetM: { max: 0.1 },
    positionErrorM: { p95: 0.2 },
    correctionFraction: 0.5,
    snapshotMs: { mean: 50 },
    serverTickMs: { mean: 33 },
  });
  meter.reset();
  expect(report().ackMs.samples).toBe(0);
});
it("a confirmed roll has one positional cue and a soft attack", () => {
  const { context } = graph();
  const data = synth(context as unknown as AudioContext, "dodge").getChannelData(0);
  expect(Math.max(...data.slice(0, 220).map(Math.abs))).toBeLessThan(0.02);
  expect(Math.max(...data.map(Math.abs))).toBeGreaterThan(0.1);
  const { sound, frame, mixer } = frames();
  const next = structuredClone(frame);
  const player = next.players.a;
  if (!player) throw Error("missing player");
  player.state.mode = "dodge";
  for (let tick = 1; tick <= 10; tick++) sound.apply({ ...next, tick }, "a");
  expect(mixer.play.mock.calls).toEqual([["dodge", "environment", player.state, 3]]);
});
it("crossfades menu, rest and wave beds without retaining menu playback", () => {
  const { mixer, live } = graph();
  mixer.mix(1, false, false, true);
  expect(live()).toBe(1);
  mixer.mix(1, true, false);
  expect(live()).toBe(2);
  mixer.mix(0.5, true, true);
  mixer.mix(0.5, false, false);
  expect(live()).toBe(5);
  mixer.configure({ ...defaults, muted: true });
  expect(live()).toBe(0);
});
it("confirmed reload stages cancel on swap, death or reset and never announce a false finish", () => {
  const { frame, sound, mixer } = frames();
  const next = structuredClone(frame);
  const p = next.players.a;
  if (!p) throw Error();
  p.combat.magazine = 1;
  p.combat.reload = 30;
  const emit = (tick: number) => sound.apply(structuredClone({ ...next, tick }), "a");
  emit(1);
  p.combat.reload = 11;
  emit(2);
  p.combat.weapon = "ar";
  p.combat.reload = 0;
  emit(3);
  p.combat.reload = 12;
  emit(4);
  p.alive = false;
  p.combat.reload = 0;
  emit(5);
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["reload", "insert", "swap", "reload"]);
  p.alive = true;
  p.combat.reload = 1;
  sound.reset(structuredClone(next));
  p.combat.magazine = 20;
  p.combat.reserve--;
  p.combat.reload = 0;
  emit(6);
  expect(mixer.play.mock.calls.at(-1)?.[0]).toBe("chamber");
});
it("a confirmed headshot kill, broken armor and wave start play once, recovery is silent", () => {
  const { frame, mixer, sound, shot } = frames();
  const next = structuredClone(frame);
  const p = next.players.a;
  if (!p) throw Error();
  frame.run.phase = "intermission";
  next.tick = 1;
  p.combat.armor = 0;
  p.combat.health = 15;
  next.shots = [{ ...shot, weapon: "sniper", hit: { id: 4, damage: 20, zone: "head" } }];
  next.eliminations = [{ owner: "a", id: 4, head: true, streak: 1 }];
  sound.apply(next, "a");
  sound.apply(next, "a");
  sound.reset(next);
  sound.apply(next, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual([
    "headKill",
    "wave",
    "sniper",
    "broken",
    "heart",
  ]);
});
it("pistol inserts below 38% of 30 ticks and chambers exactly once on transfer", () => {
  const { frame, sound, mixer } = frames();
  const next = structuredClone(frame);
  const p = next.players.a;
  if (!p) throw Error();
  p.combat.magazine = 11;
  for (const remaining of [30, 12, 11, 1, 0, 0]) {
    if (!remaining && p.combat.reload) {
      p.combat.magazine++;
      p.combat.reserve--;
    }
    p.combat.reload = remaining;
    next.tick++;
    sound.apply(structuredClone(next), "a");
    if (remaining === 12) expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["reload"]);
  }
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["reload", "insert", "chamber"]);
});

it("suppresses only the acknowledged local report and retains peer and held shots", () => {
  const { frame, sound, shot, mixer } = frames();
  sound.predict(7, "smg", "a", false);
  const next = structuredClone(frame);
  const player = next.players.a;
  if (!player) throw Error();
  player.combatAck = 7;
  next.tick++;
  next.shots = [
    { ...shot, weapon: "smg", shooter: "b" },
    { ...shot, weapon: "smg" },
    { ...shot, weapon: "smg" },
  ];
  sound.apply(next, "a");
  sound.apply(next, "a");
  expect(mixer.play.mock.calls.map((c) => c[5])).toEqual(["a", "b", "a"]);
});

it("reserves room for two automatic shooters and cancels individual reloads", () => {
  const { mixer, live } = graph();
  for (let i = 0; i < 80; i++) {
    mixer.play("smg", "weapons", undefined, 4, 1, "a");
    mixer.play("lmg", "weapons", { x: 1, z: 0 }, 3, 1, "b");
  }
  expect(live()).toBe(6);
  mixer.play("insert", "weapons", undefined, 3, 1, "b", "shotgun");
  mixer.cancelReload("a");
  expect(live()).toBe(7);
  mixer.cancelReload("b");
  expect(live()).toBe(6);
});

it("preempts lesser speech, suppresses repeats and leaves no queue on mute", () => {
  const { mixer, live, sources } = graph();
  for (const cue of [
    "double",
    "triple",
    "double",
    "multi",
    "dominating",
    "rampage",
    "unstoppable",
    "annihilation",
    "eradication",
    "finalStand",
    "rampage",
    "bossWave",
    "bossWave",
    "multi",
  ] as const) {
    mixer.play(cue, "interface");
    expect(live()).toBe(1);
  }
  expect(sources).toHaveLength(10);
  mixer.configure({ ...defaults, muted: true });
  mixer.configure(defaults);
  expect(live()).toBe(0);
});

it("warns once at the boss boundary, never on a full view or routine sync", () => {
  const { frame, sound, mixer } = frames();
  frame.run.phase = "intermission";
  const next = structuredClone(frame);
  next.tick++;
  Object.assign(next.run, { phase: "active", bossWave: true, wave: 10 });
  sound.apply(next, "a");
  sound.apply(next, "a");
  sound.reset(next);
  sound.apply({ ...next, tick: next.tick + 1 }, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["slam", "bossWave"]);
  expect(mixer.mix).toHaveBeenLastCalledWith(1, true, true);
});

it("folds continuous ambient tails over the seam without a silent gap", () => {
  const { factory } = graph();
  for (const bed of ["day", "night"] as const) {
    const data = synth(factory(), bed).getChannelData(0);
    expect(Math.abs((data[0] ?? 0) - (data.at(-1) ?? 0))).toBeLessThan(0.01);
    for (const side of [data.slice(0, 1100), data.slice(-1100)])
      expect(Math.max(...side.map(Math.abs))).toBeGreaterThan(0.005);
  }
});

it("selects the nearest pursuing enemy around a surviving teammate and reseeds on reconnect", () => {
  const { frame, sound, mixer } = frames();
  const player = frame.players.a;
  if (!player) throw Error();
  frame.players.b = structuredClone(player);
  player.alive = false;
  player.life = "dead";
  frame.players.b.state.x = 9;
  frame.players.b.state.z = 0;
  frame.enemies = [
    [2, "walker", 0, 0, 0, 40, "chase"],
    [3, "runner", 910, 0, 0, 40, "chase"],
  ];
  sound.reset(frame);
  const next = {
    ...frame,
    tick: frame.tick + 1,
    run: { ...frame.run, ticks: frame.run.ticks + 60 },
  };
  sound.apply(next, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["runner"]);
  sound.reset(next);
  sound.apply({ ...next, tick: next.tick + 1 }, "a");
  expect(mixer.play).toHaveBeenCalledOnce();
});

it("starts only on fresh admission, never on a restored checkpoint, observer or reconnect", () => {
  const { frame, mixer } = frames();
  const sound = soundtrack(mixer);
  sound.reset(frame, true);
  sound.reset(frame, true);
  soundtrack(mixer).reset(frame);
  soundtrack(mixer).reset(
    { ...frame, run: { ...frame.run, ticks: 300, phase: "intermission" } },
    true,
  );
  sound.reset({ ...frame, round: 2 }, true);
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["start"]);
});

it("uses cumulative local kills across recovery and eight active seconds between headshots", () => {
  const { frame, mixer, sound } = frames();
  mixer.play.mockReturnValue(true);
  let kills = 0;
  let tick = 0;
  function kill(head: boolean, streak = 1, owner = "a") {
    const next = structuredClone(frame);
    next.tick = ++tick;
    const player = next.players.a;
    if (!player) throw Error();
    if (owner === "a") kills++;
    player.score.kills = kills;
    next.eliminations = [{ id: tick, owner, head, streak }];
    sound.apply(next, "a");
    sound.apply(next, "a");
    return next;
  }
  kill(true, 1, "b");
  kill(true);
  kill(false);
  const saved = kill(true);
  sound.reset(saved);
  const last = kill(true);
  const rest = {
    ...last,
    eliminations: undefined,
    run: { ...saved.run, phase: "intermission" as const },
  };
  for (let i = 0; i < 300; i++) sound.apply({ ...rest, tick: ++tick }, "a");
  kill(true);
  const resumed = kill(true);
  for (let i = 0; i < 236; i++)
    sound.apply({ ...resumed, tick: ++tick, eliminations: undefined }, "a");
  expect(mixer.play.mock.calls.filter((c) => c[0] === "headshot")).toHaveLength(1);
  kill(true);
  expect(mixer.play.mock.calls.filter((c) => c[0] === "headshot")).toHaveLength(2);
  kill(true);
  kill(true, 2);
  kill(true, 3);
  kill(true, 4);
  const calls = mixer.play.mock.calls.map((c) => c[0]);
  expect(
    calls.filter((c) =>
      ["firstBlood", "complete", "headshot", "double", "triple", "multi"].includes(c),
    ),
  ).toEqual(["firstBlood", "headshot", "complete", "headshot", "double", "triple", "multi"]);
  const restored = soundtrack(mixer);
  restored.reset(saved);
  restored.apply({ ...saved, tick: saved.tick + 1 }, "a");
  expect(mixer.play.mock.calls.filter((c) => c[0] === "firstBlood")).toHaveLength(1);
});

it("keeps defeat exclusive to the first confirmed game over after rescue", () => {
  const { frame, mixer, sound } = frames();
  const down = structuredClone(frame);
  const player = down.players.a;
  if (!player) throw Error();
  player.life = "downed";
  player.alive = false;
  down.tick = 1;
  sound.apply(down, "a");
  const revived = structuredClone(frame);
  if (!revived.players.a) throw Error();
  revived.players.a.score.selfRevives++;
  revived.tick = 2;
  sound.apply(revived, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["down", "self"]);
  const over = { ...revived, tick: 3, run: { ...frame.run, phase: "over" as const } };
  sound.apply(over, "a");
  sound.apply({ ...over, tick: 4 }, "a");
  sound.reset(over);
  sound.apply({ ...over, tick: 5 }, "a");
  expect(mixer.play.mock.calls.map((c) => c[0])).toEqual(["down", "self", "over"]);
});

it("keeps the highest burst threshold, suppresses speech beyond ten and groups local pickups", () => {
  const { frame, mixer, sound } = frames();
  function batch(tick: number, streaks: number[]) {
    const next = structuredClone(frame);
    const player = next.players.a;
    if (!player) throw Error();
    next.tick = tick;
    player.score.kills = streaks.at(-1) ?? 0;
    next.eliminations = streaks.map((streak) => ({ id: streak, owner: "a", streak }));
    next.pickups = [
      { owner: "a", type: "health", amount: 2 },
      { owner: "a", type: "damageBoost", amount: 1 },
    ];
    sound.apply(next, "a");
    sound.apply(next, "a");
  }
  batch(1, [2, 3, 4, 5]);
  batch(2, [6, 7, 8, 9, 10, 11]);
  batch(3, [12, 13, 14, 15]);
  expect(mixer.play.mock.calls.map(([cue]) => cue)).toEqual([
    "dominating",
    "pickup",
    "finalStand",
    "pickup",
    "pickup",
  ]);
});
