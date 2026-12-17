import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { RequestListener } from "node:http";
import { connect } from "node:net";
import { io } from "socket.io-client";
import { expect, test } from "vitest";
import { translate } from "../src/client/ui/language.ts";
import { createApp } from "../src/server/server.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { config } from "../src/shared/config.ts";
import { economy } from "../src/shared/economy.ts";
import {
  compatible,
  type ServerEvents,
  type SessionView,
  type Snapshot,
} from "../src/shared/protocol.ts";
import { cookie, temporary } from "./profiles.ts";
import { encounter, rescueEncounter } from "./scenario.ts";

test("public defaults match the release", () => {
  expect(config.version).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
  expect(config.targetHz).toBe(30);
  expect(config.languages).toEqual(["en", "hr"]);
  expect(config.protocol).toBe(13);
});
test("V1 limits active and participating users", () => {
  expect(config.capacity).toEqual({ singleplayer: 1, cooperative: 2, participants: 2 });
});
test("only the current numeric protocol is compatible", () => {
  expect(compatible({ protocol: config.protocol })).toBe(true);
  for (const value of [
    null,
    undefined,
    1,
    {},
    { protocol: "4" },
    { protocol: 12 },
    { protocol: 11 },
    { protocol: 10 },
    { protocol: 8 },
    { protocol: 7 },
    { protocol: 6 },
    { protocol: 5 },
    { protocol: 4 },
    { protocol: 3 },
    { protocol: 2 },
    { protocol: 1 },
  ])
    expect(compatible(value)).toBe(false);
});
test("unsupported languages fall back to English", () => {
  expect(translate("hr").online).toBe("Poslužitelj je dostupan");
  expect(translate("unknown").options).toEqual(translate("en").options);
});

async function setup(
  clock?: () => number,
  rules?: typeof encounter,
  serve: RequestListener = (_, res) => res.writeHead(404).end(),
) {
  const temp = temporary();
  const app = createApp(
    serve,
    new JsonStorage(temp.directory),
    clock,
    rules && { ...rules, combatRandom: () => 0.5 },
  );
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const address = app.http.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return {
    ...app,
    port: address.port,
    close: async () => {
      try {
        await app.close();
      } finally {
        temp.dispose();
      }
    },
    url: `http://127.0.0.1:${address.port}`,
  };
}

test("HTTP health reports the running release", async ({ onTestFinished }) => {
  const app = await setup();
  onTestFinished(app.close);
  const response = await fetch(`${app.url}/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    version: config.version,
    protocol: config.protocol,
  });
});
test("shutdown releases a preconnection without aborting an active HTTP response", async ({
  onTestFinished,
}) => {
  const app = await setup(undefined, undefined, async (_, res) => {
    res.writeHead(200, { Connection: "close" });
    res.write("first");
    await disconnected;
    res.end(" last");
  });
  const accepted = once(app.http, "connection");
  const idle = connect(app.port, "127.0.0.1");
  onTestFinished(async () => {
    idle.destroy();
    if (app.http.listening) await app.close();
  });
  await accepted;
  const disconnected = once(idle, "close");
  const response = await fetch(app.url);
  const closing = app.close();
  await disconnected;
  expect(await response.text()).toBe("first last");
  await closing;
  expect(app.http.listening).toBe(false);
});

test("compatible socket receives welcome and disconnects on shutdown", async ({
  onTestFinished,
}) => {
  const app = await setup();
  const socket = io(app.url, {
    extraHeaders: { Cookie: await cookie(app.url) },
    auth: { protocol: config.protocol },
    reconnection: false,
  });
  onTestFinished(async () => {
    socket.close();
    if (app.http.listening) await app.close();
  });
  const hello = await new Promise((resolve, reject) =>
    socket.on("welcome", resolve).on("connect_error", reject),
  );
  expect(socket.connected).toBe(true);
  expect(hello).toEqual({ protocol: config.protocol });
  const disconnected = new Promise((resolve) => socket.once("disconnect", resolve));
  await app.close();
  await disconnected;
  expect(socket.connected).toBe(false);
  expect(app.http.listening).toBe(false);
});
test("incompatible client is rejected before welcome", async ({ onTestFinished }) => {
  const app = await setup();
  const socket = io(app.url, { auth: { protocol: config.protocol + 1 }, reconnection: false });
  onTestFinished(async () => {
    socket.close();
    await app.close();
  });
  const error = await new Promise<Error>((resolve, reject) =>
    socket.once("connect_error", resolve).once("welcome", reject),
  );
  expect(error.message).toBe("Incompatible protocol");
  expect(socket.connected).toBe(false);
});

test("foreign origins cannot open a polling transport", async ({ onTestFinished }) => {
  const app = await setup();
  onTestFinished(app.close);
  const response = await fetch(`${app.url}/socket.io/?EIO=4&transport=polling`, {
    headers: { Origin: "https://other.invalid" },
  });
  expect(response.status).toBe(403);
});

test("real sockets enforce admission and return a frozen solo state only to the ticket holder", async ({
  onTestFinished,
}) => {
  const app = await setup();
  const { client, receive } = await clients(app.url);
  const owner = client(),
    other = client(),
    replacement = client();
  onTestFinished(async () => {
    for (const socket of [owner, other, replacement]) socket.close();
    await app.close();
  });
  for (const socket of [owner, other, replacement]) {
    const hello = receive(socket, "welcome");
    socket.connect();
    await hello;
  }
  const admitted = receive(owner, "admitted");
  const lobby = receive(owner, "session");
  owner.emit("join", "singleplayer", "Ana");
  const [ticket] = await admitted;
  expect(JSON.stringify(await lobby)).not.toContain(ticket.token);
  const full = receive(other, "rejected");
  other.emit("join", "cooperative", "Ivan");
  expect(await full).toEqual(["full"]);
  const running = receive(owner, "session");
  owner.emit("action", { type: "loaded" });
  const [view] = await running;
  expect(view.phase).toBe("running");
  const input = {
    seq: 1,
    round: view.snapshot.round,
    yaw: 0,
    forward: 1,
    right: 0,
    sprint: false,
    aim: true,
    crouch: false,
    dodge: false,
  };
  other.emit("input", { ...input, seq: 100 });
  owner.emit("input", input);
  let [frame] = await receive(owner, "snapshot");
  while (frame.players[ticket.playerId]?.ack === 0) [frame] = await receive(owner, "snapshot");
  expect(frame.players[ticket.playerId]).toMatchObject({
    ack: 1,
    state: { mode: "walk", aiming: true },
  });
  const paused = receive(owner, "session");
  owner.emit("action", { type: "pause" });
  const [frozen] = await paused;
  owner.close();
  const denial = receive(other, "rejected");
  other.emit("restore", { ...ticket, token: "invalid" });
  expect(await denial).toEqual(["expired"]);
  const rebound = receive(replacement, "admitted");
  const resync = receive(replacement, "session");
  replacement.emit("restore", ticket);
  expect((await rebound)[0].playerId).toBe(ticket.playerId);
  expect((await resync)[0]).toMatchObject({ phase: "paused", snapshot: frozen.snapshot });
  const again = client();
  const welcome = receive(again, "welcome");
  again.connect();
  await welcome;
  const occupied = receive(again, "rejected");
  again.emit("restore", ticket);
  expect(await occupied).toEqual(["occupied"]);
  again.close();
  const duplicate = receive(other, "rejected");
  other.emit("restore", ticket);
  expect(await duplicate).toEqual(["expired"]);
  replacement.emit("action", { type: "leave" });
  const next = receive(replacement, "admitted");
  replacement.emit("join", "cooperative", "Ana");
  expect((await next)[0].sessionId).not.toBe(ticket.sessionId);
});

async function clients(url: string) {
  const [owner, other] = await Promise.all([cookie(url), cookie(url)]);
  const cookies = [owner, other, owner];
  const client = () =>
    io(url, {
      extraHeaders: { Cookie: cookies.shift() ?? owner },
      auth: { protocol: config.protocol },
      reconnection: false,
      autoConnect: false,
    });
  function receive<K extends keyof ServerEvents>(socket: ReturnType<typeof client>, event: K) {
    return new Promise<Parameters<ServerEvents[K]>>((resolve) =>
      socket.once(String(event), (...args: Parameters<ServerEvents[K]>) => resolve(args)),
    );
  }
  function phase(s: ReturnType<typeof client>, expected: SessionView["phase"]) {
    return new Promise<Snapshot>((resolve) => {
      function check(view: SessionView) {
        if (view.phase !== expected) return;
        s.off("session", check);
        resolve(view.snapshot);
      }
      s.on("session", check);
    });
  }
  return { client, receive, phase };
}
test("two sockets receive one authoritative shot from a flood and restore the same frozen combat state", async ({
  onTestFinished,
}) => {
  let now = 0;
  const app = await setup(() => now, encounter);
  const { client, receive, phase } = await clients(app.url);
  const owner = client(),
    guest = client(),
    replacement = client();
  onTestFinished(async () => {
    for (const s of [owner, guest, replacement]) s.close();
    await app.close();
  });
  await Promise.all(
    [owner, guest, replacement].map((s) => {
      const hello = receive(s, "welcome");
      s.connect();
      return hello;
    }),
  );
  async function join(s: typeof owner, name: string) {
    const reply = receive(s, "admitted");
    s.emit("join", "cooperative", name);
    const [ticket] = await reply;
    s.emit("action", { type: "loaded" });
    s.emit("action", { type: "ready", value: true });
    return ticket;
  }
  const countdown = phase(owner, "countdown");
  const a = await join(owner, "Ana");
  const b = await join(guest, "Ivan");
  await countdown;
  const ready = Promise.all([phase(owner, "running"), phase(guest, "running")]);
  now += 3000;
  await ready;
  const intent = {
    sessionId: a.sessionId,
    round: 1,
    tick: 0,
    type: "fire",
    yaw: 0.17,
    pitch: -0.14,
  };
  const frames = Promise.all([receive(owner, "snapshot"), receive(guest, "snapshot")]);
  // Socket acknowledgements form a barrier before advancing the controlled clock.
  const barrier = (s: typeof owner) => new Promise<void>((resolve) => s.emit("latency", resolve));
  replacement.emit("combat", { ...intent, seq: 1 });
  for (let seq = 1; seq <= 70; seq++) owner.emit("combat", { ...intent, seq });
  owner.emit("combat", { ...intent, type: "reload", seq: 71 });
  await Promise.all([barrier(owner), barrier(replacement)]);
  now += 67;
  const [[first], [second]] = await frames;
  expect(first).toEqual(second);
  expect(first.shots).toEqual([
    expect.objectContaining({ shooter: a.playerId, hit: { id: 1, zone: "body", damage: 14 } }),
  ]);
  expect(first.enemies[0]?.[5]).toBe(66);
  expect(first.players[a.playerId]?.combat).toMatchObject({
    health: 100,
    armor: 50,
    magazine: 11,
    reserve: 96,
    cooldown: 6,
    reload: 29,
  });
  expect(first.players[b.playerId]?.combat.magazine).toBe(12);
  const frozen = phase(guest, "reconnecting");
  owner.close();
  const saved = await frozen;
  expect(saved).not.toHaveProperty("shots");
  expect(first.players[a.playerId]?.recoil?.pitch).toBe(0.031);
  expect(saved.players).toEqual({
    ...first.players,
    [a.playerId]: { ...first.players[a.playerId], recoil: undefined, combatAck: 0 },
  });
  expect(saved.enemies).toEqual(first.enemies);
  now += 1200;
  const restored = phase(replacement, "paused");
  replacement.emit("restore", a);
  expect(await restored).toEqual(saved);
  // No wall time elapses between socket barriers. Advance only after both peers are ready.
  async function resume() {
    const running = phase(guest, "running");
    replacement.emit("action", { type: "loaded" });
    for (const s of [replacement, guest]) s.emit("action", { type: "resume" });
    return running;
  }
  async function advanceBoth(ms: number) {
    await Promise.all([barrier(guest), barrier(replacement)]);
    const pair = Promise.all([receive(guest, "snapshot"), receive(replacement, "snapshot")]);
    now += ms;
    const [[left], [right]] = await pair;
    expect(left).toEqual(right);
    return left;
  }
  const resumed = await resume();
  const shot = {
    ...intent,
    round: resumed.round,
    tick: resumed.tick,
    yaw: -0.214,
    pitch: -0.02,
    seq: 1,
  };
  guest.emit("combat", { ...shot, damage: 100, health: 0, kills: 99 });
  guest.emit("action", { type: "nextWave", sessionId: a.sessionId, round: resumed.round, wave: 1 });
  const unchanged = await advanceBoth(67);
  expect(unchanged.enemies).toEqual(saved.enemies);
  expect(unchanged.run.killed).toBe(0);
  guest.emit("combat", shot);
  const head = await advanceBoth(100);
  expect(head.enemies[0]?.[5]).toBe(41.5);
  let cleared = head;
  for (let seq = 2; seq <= 3; seq++) {
    for (let i = 0; i < 4; i++) cleared = await advanceBoth(100);
    guest.emit("combat", {
      ...shot,
      seq,
      tick: cleared.tick,
      pitch: shot.pitch - (seq - 1) * 0.031 * 0.38,
    });
    cleared = await advanceBoth(100);
  }
  expect(cleared.enemies).toEqual([]);
  expect(cleared.run).toMatchObject({ phase: "intermission", killed: 1, completed: 1, ready: [] });
  expect(cleared.players[b.playerId]?.score).toEqual({
    hits: 3,
    shots: 3,
    deaths: 0,
    selfRevives: 0,
    assists: 0,
    earnings: 199,
    revives: 0,
    kills: 1,
    headshots: 1,
    damage: 66,
  });
  expect(cleared.players[a.playerId]?.score).toEqual({
    hits: 1,
    shots: 1,
    deaths: 0,
    selfRevives: 0,
    assists: 1,
    earnings: 178,
    revives: 0,
    kills: 0,
    headshots: 0,
    damage: 14,
  });
  const vote = { type: "nextWave", sessionId: a.sessionId, round: resumed.round, wave: 1 };
  guest.emit("action", vote);
  const waiting = await advanceBoth(67);
  expect(waiting.run.ready).toEqual([b.playerId]);
  const paused = phase(guest, "paused");
  guest.emit("action", { type: "pause" });
  expect((await paused).run).toEqual(waiting.run);

  now += 25000;
  const away = phase(guest, "reconnecting");
  replacement.disconnect();
  const intermission = await away;
  expect(intermission.run).toEqual(waiting.run);
  now += 10000;
  const hello = receive(replacement, "welcome");
  replacement.connect();
  await hello;
  const recovery = phase(replacement, "paused");
  replacement.emit("restore", a);
  expect(await recovery).toEqual(intermission);
  const back = await resume();
  expect(back.run).toEqual(intermission.run);

  replacement.emit("action", vote);
  expect((await advanceBoth(67)).run.phase).toBe("intermission");
  replacement.emit("action", { ...vote, round: back.round });
  const secondWave = await advanceBoth(67);
  expect(secondWave.run).toMatchObject({ wave: 2, completed: 1, killed: 0, phase: "active" });
  expect(secondWave.enemies[0]?.[0]).toBe(2);
  const ended = phase(guest, "ended");
  replacement.emit("action", { type: "leave" });
  await ended;
  const fresh = phase(guest, "running");
  const admission = receive(guest, "admitted");
  guest.emit("join", "singleplayer", "Ivan");
  await admission;
  guest.emit("action", { type: "loaded" });
  const next = await fresh;
  expect(next.sessionId).not.toBe(a.sessionId);
  expect(Object.values(next.players)[0]).toMatchObject({
    balance: 500,
    combat: { weapon: "pistol", reserve: 96 },
  });
  expect(next.enemies[0]?.[5]).toBe(80);
  expect(next.run).toMatchObject({ wave: 1, completed: 0, killed: 0, ticks: 0 });
  expect(Object.values(next.players)[0]?.score).toEqual({
    hits: 0,
    shots: 0,
    deaths: 0,
    selfRevives: 0,
    assists: 0,
    earnings: 0,
    revives: 0,
    kills: 0,
    headshots: 0,
    damage: 0,
  });
  expect(Object.values(next.players)[0]?.combat.magazine).toBe(12);
});

test("two sockets agree on Brute damage and one revive across pause and seat recovery", async ({
  onTestFinished,
}) => {
  let now = 0;
  const app = await setup(() => now, rescueEncounter);
  const { client, receive, phase } = await clients(app.url);
  const a = client(),
    b = client(),
    replacement = client();
  const sockets = [a, b, replacement];
  onTestFinished(async () => {
    for (const s of sockets) s.close();
    await app.close();
  });
  await Promise.all(
    sockets.map((s) => {
      const hello = receive(s, "welcome");
      s.connect();
      return hello;
    }),
  );
  async function join(s: typeof a, name: string) {
    const admitted = receive(s, "admitted");
    s.emit("join", "cooperative", name);
    return (await admitted)[0];
  }
  const owner = await join(a, "Ana");
  const guest = await join(b, "Ivan");
  const countdown = phase(b, "countdown");
  a.emit("action", { type: "difficulty", value: "hard" });
  const barrier = (s: typeof a) => new Promise<void>((resolve) => s.emit("latency", resolve));
  await barrier(a);
  for (const s of [a, b]) {
    s.emit("action", { type: "loaded" });
    s.emit("action", { type: "ready", value: true });
  }
  await countdown;
  const start = phase(a, "running");
  now += 3000;
  let frame = await start;
  expect(frame.enemies[0]?.[1]).toBe("brute");
  expect(frame.enemies[0]?.[5]).toBe(385);
  let helper = a;
  async function hold() {
    helper.emit("action", {
      type: "revive",
      sessionId: owner.sessionId,
      round: frame.round,
      wave: frame.run.wave,
      held: true,
    });
    await barrier(helper);
  }
  async function advance() {
    const pair = Promise.all([receive(helper, "snapshot"), receive(b, "snapshot")]);
    now += 134;
    const [[left], [right]] = await pair;
    expect(left).toEqual(right);
    frame = left;
  }
  while (frame.players[guest.playerId]?.alive && frame.tick < 300) await advance();
  expect(frame.players[guest.playerId]?.life).toBe("downed");
  expect(frame.players[owner.playerId]?.canRevive).toBe(true);
  await hold();
  for (let i = 0; i < 15; i++) await advance();
  expect(frame.players[guest.playerId]?.revive).toBe(60);
  const paused = phase(b, "paused");
  b.emit("action", { type: "pause" });
  const saved = await paused;
  now += 35000;
  const away = phase(b, "reconnecting");
  a.close();
  expect(await away).toEqual(saved);
  now += 30000;
  const restored = phase(replacement, "paused");
  replacement.emit("restore", owner);
  expect(await restored).toEqual(saved);
  const resume = phase(b, "running");
  replacement.emit("action", { type: "loaded" });
  for (const s of [replacement, b]) s.emit("action", { type: "resume" });
  frame = await resume;
  expect(frame.players).toEqual(saved.players);
  helper = replacement;
  await hold();
  for (let i = 0; i < 15; i++) await advance();
  expect(frame.players[guest.playerId]).toMatchObject({
    life: "alive",
    combat: { health: 50 },
    protection: 60,
    revive: 0,
  });
  await hold();
  await advance();
  expect(frame.players[owner.playerId]?.score.revives).toBe(1);
  expect(frame.players[guest.playerId]?.protection).toBe(56);
});

test("real sockets transfer once, buy in the cabin and restore authoritative inventory", async ({
  onTestFinished,
}) => {
  const start = economy.start;
  economy.start = 2250;
  onTestFinished(() => {
    economy.start = start;
  });
  let now = 0;
  const app = await setup(() => now, { ...encounter, firstWave: 2, counts: [1, 1] });
  const { client, receive, phase } = await clients(app.url);
  const owner = client(),
    guest = client(),
    replacement = client();
  onTestFinished(async () => {
    for (const s of [owner, guest, replacement]) s.close();
    await app.close();
  });
  await Promise.all(
    [owner, guest, replacement].map((s) => {
      const hello = receive(s, "welcome");
      s.connect();
      return hello;
    }),
  );
  async function join(s: typeof owner, name: string) {
    const reply = receive(s, "admitted");
    s.emit("join", "cooperative", name);
    const [ticket] = await reply;
    s.emit("action", { type: "loaded" });
    s.emit("action", { type: "ready", value: true });
    return ticket;
  }
  const countdown = phase(owner, "countdown");
  const a = await join(owner, "Ana");
  const b = await join(guest, "Ivan");
  await countdown;
  const ready = Promise.all([phase(owner, "running"), phase(guest, "running")]);
  now += 3000;
  const barrier = (s: typeof owner) => new Promise<void>((resolve) => s.emit("latency", resolve));
  async function advanceBoth(ms: number, pending = true) {
    if (pending) await Promise.all([barrier(guest), barrier(owner)]);
    const pair = Promise.all([receive(guest, "snapshot"), receive(owner, "snapshot")]);
    now += ms;
    const [[left], [right]] = await pair;
    expect(left).toEqual(right);
    return left;
  }
  // Walk to the actual cabin using controlled clock barriers on both transports.
  let cabin = (await ready)[0];
  for (let seq = 1; seq <= 14 && (cabin.players[a.playerId]?.state.z ?? 0) > 1.5; seq++) {
    owner.emit("input", {
      round: 1,
      seq,
      forward: 1,
      right: 0,
      yaw: 0,
      sprint: true,
      aim: false,
      crouch: false,
      dodge: seq === 1,
    });
    cabin = await advanceBoth(133);
  }
  const transfer = {
    sessionId: a.sessionId,
    round: 1,
    seq: 1,
    type: "send",
    recipient: a.playerId,
    amount: 300,
  };
  const buy = { sessionId: a.sessionId, round: 1, seq: 1, type: "buy", item: "smg" };
  async function order(socket: typeof guest, request: object) {
    const reply = receive(socket, "receipt");
    socket.emit("transact", request);
    return (await reply)[0];
  }
  expect(await order(guest, transfer)).toBe("sent");
  expect(await order(guest, transfer)).toBe("invalid");
  expect(await order(owner, buy)).toBe("bought");
  expect(await order(owner, buy)).toBe("invalid");
  const purchased = await advanceBoth(67);
  expect(purchased.players[a.playerId]).toMatchObject({
    balance: 1300,
    combat: { weapon: "smg", magazine: 35, stowed: { weapon: "pistol", reserve: 96 } },
  });
  expect(purchased.players[b.playerId]?.balance).toBe(1950);
  expect(await order(owner, { ...buy, seq: 2, item: "selfRevive" })).toBe("invalid");
  const upgrade = { ...buy, seq: 3, item: "upgrade-maxHealth" };
  expect(await order(owner, upgrade)).toBe("bought");
  expect(await order(owner, upgrade)).toBe("invalid");
  expect(await order(owner, { ...buy, seq: 4, item: "incendiary" })).toBe("bought");
  expect(await order(owner, { ...buy, seq: 5, item: "incendiary" })).toBe("bought");
  const action = { sessionId: a.sessionId, round: 1, tick: purchased.tick, yaw: 0, pitch: 0 };
  owner.emit("combat", { ...action, type: "cycle", seq: 1 });
  for (let i = 0; i < 2; i++) owner.emit("combat", { ...action, type: "throw", seq: 2 });
  const thrown = await advanceBoth(67);
  expect(thrown.projectiles).toHaveLength(1);
  expect(thrown.players[a.playerId]).toMatchObject({
    balance: 50,
    combat: {
      health: 120,
      levels: { maxHealth: 1 },
      selected: "incendiary",
      grenades: { incendiary: 1 },
    },
  });
  let live = thrown;
  for (let i = 0; i < 16; i++) live = await advanceBoth(134, false);
  expect(live.fires).toHaveLength(1);
  owner.emit("combat", { ...action, type: "throw", seq: 3, tick: live.tick });
  const before = await advanceBoth(67);
  expect(before.projectiles).toHaveLength(1);
  expect(before.fires).toHaveLength(1);

  const away = phase(guest, "reconnecting");
  owner.close();
  const saved = await away;
  expect(saved).toEqual(before);
  now += 20000;
  expect(await order(guest, { ...transfer, seq: 2 })).toBe("unavailable");
  const restored = phase(replacement, "paused");
  replacement.emit("restore", a);
  expect(await restored).toEqual(saved);
  const running = phase(guest, "running");
  replacement.emit("action", { type: "loaded" });
  for (const s of [replacement, guest]) s.emit("action", { type: "resume" });
  const back = await running;
  expect(back.players).toEqual(before.players);
  expect(back.projectiles).toEqual(before.projectiles);
  expect(back.fires).toEqual(before.fires);
  expect(await order(guest, transfer)).toBe("invalid");
});
