import { once } from "node:events";
import { readFileSync } from "node:fs";
import { io } from "socket.io-client";
import { expect, test } from "vitest";
import { translate } from "../src/client/ui/language.ts";
import { createApp } from "../src/server/server.ts";
import { config } from "../src/shared/config.ts";
import {
  compatible,
  type ServerEvents,
  type SessionView,
  type Snapshot,
} from "../src/shared/protocol.ts";

test("public defaults match the release", () => {
  expect(config.version).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
  expect(config.targetHz).toBe(30);
  expect(config.languages).toEqual(["en", "hr"]);
  expect(config.protocol).toBe(3);
});
test("V1 limits active and participating users", () => {
  expect(config.capacity).toEqual({ singleplayer: 1, cooperative: 2, participants: 2 });
});
test("only the current numeric protocol is compatible", () => {
  expect(compatible({ protocol: config.protocol })).toBe(true);
  for (const value of [null, undefined, 1, {}, { protocol: "3" }, { protocol: 2 }, { protocol: 1 }])
    expect(compatible(value)).toBe(false);
});
test("unsupported languages fall back to English", () => {
  expect(translate("hr").online).toBe("Poslužitelj je dostupan");
  expect(translate("unknown").options).toEqual(translate("en").options);
});

async function setup(clock?: () => number) {
  const app = createApp((_, res) => res.writeHead(404).end(), clock);
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const address = app.http.address();
  if (!address || typeof address === "string") throw new Error("Missing port");
  return { ...app, url: `http://127.0.0.1:${address.port}` };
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
test("compatible socket receives welcome and disconnects on shutdown", async ({
  onTestFinished,
}) => {
  const app = await setup();
  const socket = io(app.url, { auth: { protocol: config.protocol }, reconnection: false });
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
  const { client, receive } = clients(app.url);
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
  const duplicate = receive(other, "rejected");
  other.emit("restore", ticket);
  expect(await duplicate).toEqual(["occupied"]);
  replacement.emit("action", { type: "leave" });
  const next = receive(replacement, "admitted");
  replacement.emit("join", "cooperative", "Ana");
  expect((await next)[0].sessionId).not.toBe(ticket.sessionId);
});

function clients(url: string) {
  const client = () =>
    io(url, { auth: { protocol: config.protocol }, reconnection: false, autoConnect: false });
  function receive<K extends keyof ServerEvents>(socket: ReturnType<typeof client>, event: K) {
    return new Promise<Parameters<ServerEvents[K]>>((resolve) =>
      socket.once(String(event), (...args: Parameters<ServerEvents[K]>) => resolve(args)),
    );
  }
  return { client, receive };
}
test("two sockets receive one authoritative shot from a flood and restore the same frozen combat state", async ({
  onTestFinished,
}) => {
  let now = 0;
  const app = await setup(() => now);
  const { client, receive } = clients(app.url);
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
  function phase(s: typeof owner, expected: SessionView["phase"]) {
    return new Promise<Snapshot>((resolve) => {
      function check(view: SessionView) {
        if (view.phase !== expected) return;
        s.off("session", check);
        resolve(view.snapshot);
      }
      s.on("session", check);
    });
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
    expect.objectContaining({ shooter: a.playerId, hit: { id: "A", zone: "body", damage: 20 } }),
  ]);
  expect(first.targets.A?.health).toBe(80);
  expect(first.players[a.playerId]?.combat).toMatchObject({
    health: 100,
    armor: 50,
    magazine: 11,
    reserve: 96,
    cooldown: 5,
    reload: 44,
  });
  expect(first.players[b.playerId]?.combat.magazine).toBe(12);
  const frozen = phase(guest, "reconnecting");
  owner.close();
  const saved = await frozen;
  expect(saved).not.toHaveProperty("shots");
  expect(saved.players).toEqual(first.players);
  expect(saved.targets).toEqual(first.targets);
  now += 1200;
  const restored = phase(replacement, "paused");
  replacement.emit("restore", a);
  expect(await restored).toEqual(saved);
  const ended = phase(guest, "ended");
  replacement.emit("action", { type: "leave" });
  await ended;
  const fresh = phase(guest, "running");
  guest.emit("join", "singleplayer", "Ivan");
  guest.emit("action", { type: "loaded" });
  const next = await fresh;
  expect(next.sessionId).not.toBe(a.sessionId);
  expect(next.targets.A?.health).toBe(100);
  expect(Object.values(next.players)[0]?.combat.magazine).toBe(12);
});
