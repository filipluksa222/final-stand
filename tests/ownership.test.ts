import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { expect, type TestContext, test, vi } from "vitest";
import { localOwner } from "../src/server/admin.ts";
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
  function client(value?: string, headers: Record<string, string> = {}) {
    const s = io(url, {
      extraHeaders: { ...headers, ...(value ? { Cookie: value } : {}) },
      auth: { protocol: config.protocol, profileId: "a".repeat(64) },
      transports: ["websocket"],
      reconnection: false,
      autoConnect: false,
    });
    sockets.push(s);
    return s;
  }
  async function connect(value: string, headers: Record<string, string> = {}) {
    const s = client(value, headers);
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
  return {
    url,
    writes,
    client,
    connect,
    restart,
    tick,
    advance: (ms: number) => {
      now += ms;
    },
    storage,
    diagnostics: app.diagnostics,
  };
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
  expect(first.enemies[0]?.[5]).toBe(72);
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
    intermission: 1800,
  });
  expect(restored.players[fresh.playerId]).toMatchObject({
    ack: 0,
    balance: 699,
    combat: { magazine: 6 },
    score: { shots: 6, earnings: 199 },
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

async function joinCoop(s: Socket) {
  const admission = receive(s, "admitted");
  s.emit("join", "cooperative", "Ana");
  const ticket = await admission;
  const loaded = receive(s, "session");
  s.emit("action", { type: "loaded" });
  await loaded;
  await barrier(s);
  return ticket;
}
async function begin(a: Socket, b: Socket, advance: (ms: number) => void) {
  const countdown = phase(a, "countdown");
  for (const s of [a, b]) s.emit("action", { type: "ready", value: true });
  await countdown;
  const started = phase(a, "running");
  advance(3000);
  return (await started).snapshot;
}
function saved(s: Socket) {
  return new Promise<void>((resolve, reject) => {
    const watch = (value: string) => {
      if (value === "saving") return;
      s.off("persistence", watch);
      if (value === "saved") resolve();
      else reject(Error(value));
    };
    s.on("persistence", watch);
  });
}
test("a real pair saves both wallets, resumes reversed after restart and never reapplies rewards", async (ctx) => {
  const { url, connect, restart, tick, advance, storage } = await setup(ctx);
  const owners = await Promise.all([cookie(url), cookie(url), cookie(url)] as const);
  const a = (await connect(owners[0])).s,
    b = (await connect(owners[1])).s;
  const host = await joinCoop(a),
    peer = await joinCoop(b);
  a.emit("action", { type: "difficulty", value: "easy" });
  await barrier(a);
  let frame = await begin(a, b, advance);
  const pause = phase(a, "paused");
  a.emit("action", { type: "pause" });
  await pause;
  const none = receive(b, "persistence");
  b.emit("save");
  expect(await none).toBe("noSave");
  const back = phase(a, "running");
  for (const s of [a, b]) s.emit("action", { type: "resume" });
  frame = (await back).snapshot;
  const stored = saved(b);
  for (let seq = 1; seq <= 6; seq++) {
    a.emit("combat", {
      sessionId: host.sessionId,
      round: frame.round,
      type: "fire",
      tick: frame.tick,
      seq,
      yaw: 0.17,
      pitch: -0.14 - (frame.players[host.playerId]?.recoil?.pitch ?? 0),
    });
    frame = await tick(a);
    if (seq < 6) {
      frame = await tick(a);
      frame = await tick(a);
    }
  }
  expect(frame.run.phase).toBe("intermission");
  await stored;
  const send = receive(a, "receipt");
  a.emit("transact", {
    type: "send",
    round: frame.round,
    sessionId: host.sessionId,
    recipient: peer.playerId,
    amount: 50,
    seq: 1,
  });
  expect(await send).toBe("sent");
  a.emit("combat", {
    sessionId: host.sessionId,
    round: frame.round,
    type: "reload",
    tick: frame.tick,
    seq: 7,
    yaw: 0,
    pitch: 0,
  });
  await tick(a);
  const frozen = phase(a, "paused");
  a.emit("action", { type: "pause" });
  let before = (await frozen).snapshot;
  expect(before.players[host.playerId]).toMatchObject({ balance: 649, combat: { magazine: 6 } });
  expect(before.players[host.playerId]?.combat.reload).toBeGreaterThan(0);
  expect(before.players[peer.playerId]?.balance).toBe(719);
  const manual = saved(a);
  b.emit("save");
  await manual;
  const duplicate = receive(a, "persistence");
  a.emit("save");
  expect(await duplicate).toBe("unchanged");
  // Resume and transfer before any simulation step. Both wallets must replace
  // the manual boundary even though the tick and remaining time are identical.
  advance(1000);
  const resumed = phase(a, "running");
  for (const seat of [a, b]) seat.emit("action", { type: "resume" });
  const again = (await resumed).snapshot;
  const receipt = receive(b, "receipt");
  b.emit("transact", {
    type: "send",
    sessionId: host.sessionId,
    round: again.round,
    recipient: host.playerId,
    amount: 19,
    seq: 1,
  });
  expect(await receipt).toBe("sent");
  const frozenAgain = phase(a, "paused");
  b.emit("action", { type: "pause" });
  const revision = (await frozenAgain).snapshot;
  expect(revision.tick).toBe(before.tick);
  expect(revision.players[host.playerId]?.balance).toBe(668);
  expect(revision.players[peer.playerId]?.balance).toBe(700);
  before = revision;
  const committed = saved(a);
  a.emit("save");
  await committed;
  const spy = vi.spyOn(storage, "team");
  const visitor = (await connect(owners[2])).s;
  visitor.emit("save");
  await barrier(visitor);
  expect(spy).not.toHaveBeenCalled();
  await restart();
  const other = (await connect(owners[2])).s;
  const denied = receive(other, "rejected");
  other.emit("join", "cooperative", "Ana", "easy", "continue");
  expect(await denied).toBe("invalidSave");
  const hostAgain = (await connect(owners[1])).s;
  const first = await joinCoop(hostAgain);
  await joinCoop(other);
  const unrelated = receive(other, "session");
  other.emit("action", { type: "rename", value: "Other" });
  expect((await unrelated).team?.save).toBeUndefined();
  other.emit("action", { type: "leave" });
  await barrier(other);
  const returning = (await connect(owners[0])).s;
  const offer = receive(hostAgain, "session");
  const second = await joinCoop(returning);
  const team = (await offer).team;
  expect(team?.save).toMatchObject({ completed: 1, next: 2, difficulty: "easy" });
  expect(JSON.stringify(team)).not.toMatch(/[0-9a-f]{64}/);
  returning.emit("action", { type: "teamChoice", choice: "continue", choiceId: team?.choiceId });
  await barrier(returning);
  const chosen = receive(hostAgain, "session");
  hostAgain.emit("action", { type: "teamChoice", choice: "continue", choiceId: team?.choiceId });
  expect((await chosen).team?.choice).toBe("continue");
  const restored = await begin(hostAgain, returning, advance);
  expect(restored.run).toEqual(before.run);
  for (const [prior, current] of [
    [host, second],
    [peer, first],
  ] as const) {
    const old = before.players[prior.playerId];
    expect(restored.players[current.playerId]).toMatchObject({
      combat: old?.combat,
      balance: old?.balance,
      score: old?.score,
    });
  }
  for (const s of [hostAgain, returning])
    s.emit("action", {
      type: "nextWave",
      round: restored.round,
      sessionId: first.sessionId,
      wave: 1,
    });
  await barrier(returning);
  const next = await tick(hostAgain);
  expect(next.run.wave).toBe(2);
  expect(next.players[first.playerId]?.balance).toBe(700);
  const paused = phase(hostAgain, "paused");
  hostAgain.emit("action", { type: "pause" });
  await paused;
  const kept = receive(hostAgain, "persistence");
  hostAgain.emit("save");
  expect(await kept).toBe("lastWave");
});
test("control flooding revokes recovery and reports fixed diagnostics only", async (ctx) => {
  const { url, connect, client, diagnostics } = await setup(ctx);
  const key = await cookie(url);
  const { s } = await connect(key);
  const closed = new Promise((resolve) => s.once("disconnect", resolve));
  for (let i = 0; i < 31; i++) s.emit("action", { type: "revive", held: true });
  await closed;
  expect(diagnostics).toMatchObject([{ abusive: true, events: { revive: 31 }, phase: "menu" }]);
  const retry = client(key);
  const error = new Promise<Error>((resolve) => retry.once("connect_error", resolve));
  retry.connect();
  expect((await error).message).toBe("blocked");
});
test("automatic local CO-OP controls require paused host ownership", async (ctx) => {
  const { url, connect, advance, storage } = await setup(ctx);
  const profile = await cookie(url);
  const a = (await connect(profile, { Origin: url })).s,
    b = (await connect(await cookie(url), { Origin: url })).s;
  const host = await joinCoop(a),
    peer = await joinCoop(b);
  await begin(a, b, advance);
  const access: string[] = [],
    guest: string[] = [];
  a.on("adminAccess", (v) => access.push(v));
  b.on("adminAccess", (v) => guest.push(v));
  const paused = phase(a, "paused");
  b.emit("action", { type: "pause" });
  await paused;
  const money = { target: peer.playerId, type: "money", value: 500 };
  b.emit("admin", money);
  await Promise.all([barrier(a), barrier(b)]);
  expect(guest).toEqual([]);
  expect(access).toEqual(["authorized"]);
  for (const command of [
    { ...money, value: -1 },
    { ...money, value: 1.5 },
    { ...money, target: "invalid" },
    { ...money, type: "wave", value: 101 },
  ]) {
    const invalid = receive(a, "adminAccess");
    a.emit("admin", command);
    expect(await invalid).toBe("invalid");
  }
  const writes = vi.spyOn(storage, "team");
  for (const [type, value] of [
    ["money", 500],
    ["health", 0],
    ["armor", 0],
    ["ammo", 0],
    ["god", 0],
    ["skip", 0],
    ["wave", 10],
  ] as const) {
    const changed = receive(b, "session");
    a.emit("admin", { ...money, type, value });
    const view = await changed;
    expect(view.cheated).toBe(true);
    expect(view.snapshot.players[peer.playerId]?.balance).toBe(1000);
    expect(view.snapshot.players[host.playerId]?.score.earnings).toBe(0);
    if (type === "wave") {
      expect(view.snapshot.run).toMatchObject({ wave: 10, bossWave: true });
      expect(view.snapshot.players[peer.playerId]?.god).toBe(true);
      expect(view.snapshot.enemies.length).toBeLessThanOrEqual(60);
    }
  }
  const status = receive(a, "persistence");
  a.emit("save");
  expect(await status).toBe("development");
  expect(writes).not.toHaveBeenCalled();
  const lost = phase(b, "reconnecting");
  a.close();
  await lost;
  const reconnect = (await connect(profile)).s;
  const restored = phase(reconnect, "paused");
  reconnect.emit("restore", host);
  await restored;
  const accessAfter = vi.fn();
  reconnect.on("adminAccess", accessAfter);
  reconnect.emit("admin", money);
  await barrier(reconnect);
  expect(accessAfter).not.toHaveBeenCalled();
});
test.for([
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-for",
  "x-real-ip",
  "via",
  "x-forwarded-proto",
  "missing origin",
  "direct",
])("solo owner access %s", async (header, ctx) => {
  const { url, connect } = await setup(ctx);
  const { s } = await connect(
    await cookie(url),
    header === "missing origin"
      ? {}
      : { Origin: url, ...(header === "direct" ? {} : { [header]: "localhost" }) },
  );
  const access: string[] = [];
  s.on("adminAccess", (v) => access.push(v));
  const admission = receive(s, "admitted");
  s.emit("join", "singleplayer", "Ana");
  const seat = await admission;
  const running = phase(s, "running");
  s.emit("action", { type: "loaded" });
  await running;
  const paused = phase(s, "paused");
  s.emit("action", { type: "pause" });
  expect((await paused).cheated).toBeUndefined();
  s.emit("admin", { type: "money", target: seat.playerId, value: 500 });
  await barrier(s);
  expect(access).toEqual(header === "direct" ? ["authorized", "authorized", "applied"] : []);
  const result = vi.fn();
  s.on("developmentResult", result);
  s.emit("develop", { sessionId: seat.sessionId, round: 1, operation: { type: "reset" } });
  await barrier(s);
  expect(result).toHaveBeenCalledTimes(header === "direct" ? 1 : 0);
  const resumed = phase(s, "running");
  s.emit("action", { type: "resume" });
  expect((await resumed).snapshot.players[seat.playerId]?.balance).toBe(
    header === "direct" ? 1000 : 500,
  );
});
test("the production gate stays closed with both development settings present", async (ctx) => {
  const secret = randomUUID();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("FINAL_STAND_DEV_ADMIN", "1");
  vi.stubEnv("FINAL_STAND_DEV_ADMIN_PASSWORD", secret);
  ctx.onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const { url, connect } = await setup(ctx);
  const { s } = await connect(await cookie(url), { Origin: url });
  const access = vi.fn();
  s.on("adminAccess", access);
  const admission = receive(s, "admitted");
  s.emit("join", "singleplayer", "Ana");
  const seat = await admission;
  const running = phase(s, "running");
  s.emit("action", { type: "loaded" });
  await running;
  const paused = phase(s, "paused");
  s.emit("action", { type: "pause" });
  await paused;
  s.emit("authenticate", secret);
  s.emit("develop", { sessionId: seat.sessionId, round: 1, operation: { type: "reset" } });
  s.emit("admin", { type: "money", target: seat.playerId, value: 500 });
  await barrier(s);
  expect(access).not.toHaveBeenCalled();
  const resumed = phase(s, "running");
  s.emit("action", { type: "resume" });
  const view = await resumed;
  expect(view.cheated).toBeUndefined();
  expect(view.snapshot.players[seat.playerId]?.balance).toBe(500);
});
test("local owner requires loopback peer, direct origin and the actual server port", () => {
  const request = (remoteAddress: string, host: string, origin: string) =>
    localOwner({
      socket: { remoteAddress, localPort: 3000 },
      headers: { host, origin, upgrade: "websocket" },
      headersDistinct: { host: [host], origin: [origin] },
    } as unknown as import("node:http").IncomingMessage);
  for (const ip of ["192.168.1.1", "10.0.0.1", "172.16.0.1", "::ffff:192.168.1.1", "203.0.113.1"])
    expect(request(ip, "localhost:3000", "http://localhost:3000")).toBe(false);
  for (const host of [
    "localhost:3001",
    "public.example:3000",
    "localhost.example:3000",
    "127.0.0.1:3000@public.example",
  ])
    expect(request("127.0.0.1", host, `http://${host}`)).toBe(false);
  expect(request("::1", "localhost:3000", "http://other.example")).toBe(false);
  expect(request("::1", "[::1]:3000", "http://[::1]:3000")).toBe(true);
  expect(request("::ffff:127.0.0.1", "localhost:3000", "http://localhost:3000")).toBe(true);
});

test("the paused local host can stage a CO-OP test, guests cannot create or advance it", async (ctx) => {
  const { url, connect, advance, storage } = await setup(ctx);
  const a = (await connect(await cookie(url), { Origin: url })).s;
  const b = (await connect(await cookie(url), { Origin: url })).s;
  const host = await joinCoop(a);
  await joinCoop(b);
  await begin(a, b, advance);
  const paused = phase(a, "paused");
  a.emit("action", { type: "pause" });
  const { snapshot } = await paused;
  const command = {
    sessionId: host.sessionId,
    round: snapshot.round,
    operation: { type: "benchmark", plan: { preset: "Standard" } },
  };
  const received = vi.fn();
  b.on("developmentResult", received);
  b.emit("develop", command);
  await barrier(b);
  expect(received).not.toHaveBeenCalled();
  const changes = vi.spyOn(storage, "team");
  const prepared = phase(b, "paused");
  a.emit("develop", command);
  expect((await prepared).development?.stage).toBe(0);
  const go = { sessionId: host.sessionId, round: snapshot.round, index: 0, type: "go" };
  const updates = vi.fn();
  b.on("session", updates);
  b.emit("benchmark", go);
  await barrier(b);
  expect(updates).not.toHaveBeenCalled();
  const running = phase(b, "running");
  a.emit("benchmark", go);
  const view = await running;
  expect(view.snapshot.enemies).toHaveLength(0);
  expect(view.cheated).toBe(true);
  const stop = { ...go, type: "stop", round: view.snapshot.round };
  b.emit("benchmark", stop);
  a.emit("develop", command);
  await Promise.all([barrier(a), barrier(b)]);
  expect(updates).toHaveBeenCalledTimes(1);
  const ended = phase(b, "paused");
  a.emit("benchmark", stop);
  expect((await ended).development?.stage).toBeUndefined();
  const status = receive(b, "persistence");
  b.emit("save");
  expect(await status).toBe("development");
  expect(changes).not.toHaveBeenCalled();
});
