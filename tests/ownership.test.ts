import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { expect, type TestContext, test, vi } from "vitest";
import { createApp } from "../src/server/server.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { config } from "../src/shared/config.ts";
import type { ServerEvents, SessionView } from "../src/shared/protocol.ts";
import { cookie, temporary } from "./profiles.ts";
import { encounter } from "./scenario.ts";

function receive<K extends keyof ServerEvents>(s: Socket, event: K) {
  return new Promise<Parameters<ServerEvents[K]>[0]>((resolve) => s.once(String(event), resolve));
}
function phase(s: Socket, phase: SessionView["phase"]) {
  return new Promise<SessionView>((resolve) => {
    function check(view: SessionView) {
      if (view.phase !== phase) return;
      s.off("session", check);
      resolve(view);
    }
    s.on("session", check);
  });
}
function barrier(s: Socket) {
  return new Promise<void>((resolve) => s.emit("latency", resolve));
}

async function setup({ onTestFinished }: TestContext, secure = false) {
  const temp = temporary();
  let now = 0;
  let url = "";
  const sockets: Socket[] = [];
  const storage = new JsonStorage(temp.directory);
  const writes = vi.spyOn(storage, "update");
  const start = (store: JsonStorage) =>
    createApp(
      (_, res) => res.writeHead(404).end(),
      store,
      () => now,
      { ...encounter, combatRandom: () => 0.5 },
      secure,
    );
  let app = start(storage);
  async function listen() {
    app.http.listen(0, "127.0.0.1");
    await once(app.http, "listening");
    const address = app.http.address();
    if (!address || typeof address === "string") throw new Error("Missing port");
    url = `http://127.0.0.1:${address.port}`;
  }
  onTestFinished(async () => {
    for (const s of sockets) s.close();
    await app.close();
    temp.dispose();
  });
  await listen();
  function client(value?: string) {
    const s = io(url, {
      extraHeaders: value ? { Cookie: value } : {},
      auth: { protocol: config.protocol, profileId: "a".repeat(64) },
      transports: ["websocket"],
      reconnection: false,
      autoConnect: false,
    });
    sockets.push(s);
    return s;
  }
  async function connect(value: string) {
    const s = client(value);
    const ready = receive(s, "welcome");
    const profile = receive(s, "profile");
    s.connect();
    await ready;
    return { s, profile: await profile };
  }
  async function tick(s: Socket, elapsed = 100) {
    await barrier(s);
    const frame = receive(s, "snapshot");
    now += elapsed;
    return frame;
  }
  async function restart() {
    await app.close();
    app = start(new JsonStorage(temp.directory));
    await listen();
  }
  return { url, writes, client, connect, restart, tick };
}

test("bootstrap enforces same-origin POST and sets a persistent host-only secure cookie behind HTTPS", async (ctx) => {
  const { url } = await setup(ctx, true);
  const origin = url.replace("http:", "https:");
  for (const [method, source] of [
    ["GET", origin],
    ["POST", url],
    ["POST", "https://other.invalid"],
  ] as const) {
    const response = await fetch(`${url}/profile`, {
      method,
      headers: { Origin: source, "X-Final-Stand": "profile" },
    });
    expect(response.status).toBe(403);
    expect(response.headers.has("set-cookie")).toBe(false);
  }
  const response = await fetch(`${url}/profile`, {
    method: "POST",
    headers: { Origin: origin, "X-Final-Stand": "profile" },
  });
  expect(response.status).toBe(204);
  expect(response.headers.get("set-cookie")).toMatch(
    /^__Host-fs-profile=[a-f0-9]{64}; Path=\/; Max-Age=31536000; HttpOnly; SameSite=Strict; Secure$/,
  );
  expect(await response.text()).toBe("");
});
test("a supplied profile ID, absent, malformed, duplicate or unissued credentials cannot open a socket", async (ctx) => {
  const { url, client } = await setup(ctx);
  const valid = await cookie(url);
  for (const claim of [
    undefined,
    "fs-profile=bad",
    `${valid}; ${valid}`,
    `fs-profile=${"a".repeat(64)}`,
  ]) {
    const s = client(claim);
    const rejected = new Promise<Error>((resolve, reject) =>
      s.once("connect_error", resolve).once("welcome", reject),
    );
    s.connect();
    expect((await rejected).message).toBe("invalidSave");
  }
});
test("one seat per profile, identical names across profiles, no co-op spectator or abandon result", async (ctx) => {
  const { url, connect } = await setup(ctx);
  const secret = await cookie(url);
  const { s: a } = await connect(secret),
    { s: duplicate } = await connect(secret),
    { s: b } = await connect(await cookie(url));
  const joined = receive(a, "admitted");
  a.emit("join", "cooperative", "Ana");
  await joined;
  const rejected = receive(duplicate, "rejected");
  duplicate.emit("join", "cooperative", "Different");
  expect(await rejected).toBe("full");
  const both = receive(b, "session");
  b.emit("join", "cooperative", "Ana");
  expect((await both).members.map((m) => m.name)).toEqual(["Ana", "Ana"]);
  const no = receive(duplicate, "rejected");
  duplicate.emit("spectate");
  expect(await no).toBe("noSolo");
  a.emit("action", { type: "leave" });
  await barrier(a);
  expect((await connect(secret)).profile.records).toEqual([]);
});

test("authoritative solo save, spectator restrictions, discarded progress and ownership through restart", async (ctx) => {
  const { url, connect, restart, tick, writes } = await setup(ctx);
  const owner = await cookie(url),
    spectator = await cookie(url);
  const { s: a } = await connect(owner),
    { s: b } = await connect(spectator),
    { s: c } = await connect(await cookie(url));
  const admitted = receive(a, "admitted");
  a.emit("join", "singleplayer", "Ana", "easy");
  const ticket = await admitted;
  const running = phase(a, "running");
  a.emit("action", { type: "loaded" });
  const view = await running;
  const watching = receive(b, "session");
  b.emit("spectate");
  expect(await watching).toEqual(view);
  expect(view.members).toHaveLength(1);
  expect(view.snapshot.run.total).toBe(1);
  const full = receive(c, "rejected");
  c.emit("spectate");
  expect(await full).toBe("noSolo");
  const sid = { round: 1, sessionId: ticket.sessionId };
  const move = {
    round: 1,
    seq: 1,
    yaw: 0,
    forward: 1,
    right: 0,
    aim: true,
    sprint: false,
    crouch: false,
    dodge: false,
  };
  const shot = { ...sid, tick: 0, type: "fire", yaw: 0, pitch: -0.14, seq: 1 };
  b.emit("input", move);
  b.emit("combat", shot);
  const receipt = receive(b, "receipt");
  b.emit("transact", { ...sid, type: "buy", seq: 1, item: "frag" });
  expect(await receipt).toBe("unavailable");
  for (const type of [
    "pause",
    "resume",
    "ready",
    "difficulty",
    "revive",
    "nextWave",
    "loaded",
    "rename",
  ]) {
    const denial = receive(b, "rejected");
    b.emit("action", { type, ...sid, wave: 1, value: "hard" });
    expect(await denial).toBe("readOnly");
  }
  const first = await tick(a);
  expect(first.players[ticket.playerId]).toMatchObject({
    ack: 0,
    state: { z: 11 },
    combat: { magazine: 12 },
  });
  expect(first.run.difficulty).toBe("easy");
  expect(first.enemies[0]?.[5]).toBe(75);
  const saved = receive(a, "profile");
  let frame = first;
  for (let seq = 1; seq <= 6; seq++) {
    a.emit("combat", {
      ...shot,
      pitch: -0.14 - (frame.players[ticket.playerId]?.recoil?.pitch ?? 0),
      tick: frame.tick,
      seq,
    });
    frame = await tick(a);
    if (seq < 6) {
      frame = await tick(a);
      frame = await tick(a);
    }
  }
  expect(writes).toHaveBeenCalledTimes(2);
  expect((await saved).save).toMatchObject({ completed: 1, next: 2, difficulty: "easy" });
  const invalid = receive(b, "rejected");
  b.emit("action", { type: "nextWave", ...sid, wave: 1 });
  expect(await invalid).toBe("readOnly");
  expect((await tick(a)).run.ready).toEqual([]);
  b.disconnect();
  a.emit("action", { type: "nextWave", ...sid, wave: 1 });
  expect((await tick(a)).run.wave).toBe(2);
  a.emit("combat", { ...shot, tick: frame.tick + 6, seq: 7 });
  expect((await tick(a)).players[ticket.playerId]?.combat.magazine).toBe(5);
  expect(writes).toHaveBeenCalledTimes(2);
  await restart();
  const visitor = await connect(spectator);
  expect(visitor.profile).toEqual({ recent: [], records: [] });
  const denied = receive(visitor.s, "rejected");
  visitor.s.emit("join", "singleplayer", "Ana", "easy", "continue");
  expect(await denied).toBe("invalidSave");
  const returning = await connect(owner);
  expect(returning.profile.records).toEqual([]);
  const confirm = receive(returning.s, "rejected");
  returning.s.emit("join", "singleplayer", "Ana");
  expect(await confirm).toBe("confirmNew");
  const reserved = receive(visitor.s, "admitted");
  visitor.s.emit("join", "cooperative", "Ana");
  await reserved;
  const blocked = receive(returning.s, "rejected");
  returning.s.emit("join", "singleplayer", "Ana", "normal", "replace");
  expect(await blocked).toBe("full");
  visitor.s.emit("action", { type: "leave" });
  await barrier(visitor.s);
  const seat = receive(returning.s, "admitted");
  returning.s.emit("join", "singleplayer", "Ana", "nightmare", "continue");
  const fresh = await seat;
  expect(fresh.playerId).not.toBe(ticket.playerId);
  expect(fresh.token).not.toBe(ticket.token);
  expect(fresh.sessionId).not.toBe(ticket.sessionId);
  const resuming = phase(returning.s, "running");
  returning.s.emit("action", { type: "loaded" });
  const restored = (await resuming).snapshot;
  expect(restored.run).toMatchObject({
    wave: 1,
    completed: 1,
    phase: "intermission",
    difficulty: "easy",
    intermission: 600,
  });
  expect(restored.players[fresh.playerId]).toMatchObject({
    ack: 0,
    balance: 775,
    combat: { magazine: 6 },
    score: { shots: 6, earnings: 275 },
  });
  const watchAgain = receive(visitor.s, "session");
  visitor.s.emit("spectate");
  await watchAgain;
  const disconnected = phase(visitor.s, "reconnecting");
  returning.s.disconnect();
  await disconnected;
  const ended = phase(visitor.s, "ended");
  const recovery = await connect(owner);
  const paused = phase(recovery.s, "paused");
  recovery.s.emit("restore", fresh);
  await paused;
  recovery.s.emit("action", { type: "leave" });
  expect((await ended).phase).toBe("ended");
});
