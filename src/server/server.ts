import { createServer, type RequestListener } from "node:http";
import type { Socket } from "node:net";
import { Server } from "socket.io";
import { config } from "../shared/config.ts";
import { type ClientEvents, compatible, type ServerEvents } from "../shared/protocol.ts";
import { adminGate } from "./admin.ts";
import { bootstrap, identify, sameOrigin } from "./identity.ts";
import { failure, Persistence } from "./persistence.ts";
import { type Profile, startRun, summary } from "./profiles.ts";
import { SessionManager } from "./sessions.ts";
import type { Storage } from "./storage.ts";
import type { Rules } from "./waves.ts";

export function createApp(
  serve: RequestListener,
  store: Storage,
  clock?: () => number,
  rules?: Rules,
  secure = false,
) {
  const http = createServer((req, res) => {
    if (req.url === "/profile") return void bootstrap(req, res, store, secure);
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ status: "ok", version: config.version, protocol: config.protocol }));
      return;
    }
    serve(req, res);
  });
  // Node's HTTP close reaps idle keep-alives, but can wait indefinitely for
  // a browser preconnection that has never sent a request.
  const connections = new Set<Socket>();
  let closing = false;
  http.on("connection", (socket) => {
    if (closing) return socket.destroy();
    connections.add(socket);
    socket.once("close", () => connections.delete(socket));
  });
  const io = new Server<ClientEvents, ServerEvents>(http, {
    serveClient: false,
    allowRequest(req, done) {
      done(null, req.headers.origin === undefined || sameOrigin(req, secure));
    },
    maxHttpBufferSize: 8192,
    connectTimeout: 5000,
  });
  // Apply origin checks to the handshake, polling requests and transport upgrade.
  io.engine.use(
    (req: import("node:http").IncomingMessage, _res: unknown, next: (error?: Error) => void) => {
      if (
        req.headers.origin === undefined ||
        sameOrigin(req, secure) ||
        !new URLSearchParams(req.url?.split("?")[1]).has("sid")
      )
        next();
      else next(new Error("Origin denied"));
    },
  );
  // Only fixed labels and counters are retained. Never copy a packet or credential.
  const eventLabels = new Set([
    "input",
    "combat",
    "transact",
    "join",
    "spectate",
    "restore",
    "latency",
    "revive",
    "pause",
    "resume",
    "ready",
    "loaded",
    "leave",
    "save",
    "admin",
    "authenticate",
    "rename",
    "difficulty",
    "nextWave",
    "shop",
    "teamChoice",
  ]);
  const diagnostics: object[] = [];
  const blocked = new Map<string, number>();
  function record(data: object) {
    if (diagnostics.length >= 32) diagnostics.shift();
    diagnostics.push(data);
    if (process.env.FINAL_STAND_DIAGNOSTICS === "1") console.info("Connection", data);
  }
  const identities = new WeakMap<object, Profile>();
  io.use((socket, next) => {
    if (!compatible(socket.handshake.auth)) return next(new Error("Incompatible protocol"));
    const id = identify(socket.request, secure);
    if (!id) return next(new Error("invalidSave"));
    if ((blocked.get(id) ?? 0) > performance.now()) return next(new Error("blocked"));
    store
      .read(id)
      .then((profile) => {
        identities.set(socket, profile);
        next();
      })
      .catch((error) => next(new Error(failure(error))));
  });
  const persistence = new Persistence(store, (id, status, p) => {
    io.to(id).emit("persistence", status);
    if (p) io.to(id).emit("profile", summary(p));
  });
  const sessions = new SessionManager(clock, rules, persistence);
  const admin = adminGate(sessions, secure);
  let timer: ReturnType<typeof setInterval> | undefined;
  function stopPump() {
    clearInterval(timer);
    timer = undefined;
  }
  function flush() {
    const change = sessions.takeChange();
    if (!change) return;
    if (
      change.view.phase === "ended" ||
      (change.view.snapshot.run.phase === "over" && change.view.phase !== "reconnecting")
    ) {
      stopPump();
    } else timer ??= setInterval(pump, 1000 / (2 * config.targetHz));
    for (const id of change.connections) {
      const socket = io.sockets.sockets.get(id);
      socket?.emit("session", change.view);
      if (socket) admin?.offer(socket);
    }
  }
  let lastPhase = "";
  function pump() {
    const snapshot = sessions.update();
    flush();
    if (!snapshot) return;
    // Keep transitions and hit feedback reliable. Other complete frames can coalesce.
    const reliable =
      !!snapshot.eliminations?.length ||
      lastPhase !== snapshot.run.phase ||
      snapshot.shots?.some((s) => s.hit);
    lastPhase = snapshot.run.phase;
    if (snapshot.run.phase === "over") stopPump();
    for (const id of sessions.connections) {
      const socket = io.sockets.sockets.get(id);
      if (socket) (reliable ? socket : socket.volatile).emit("snapshot", snapshot);
    }
  }
  io.on("connection", (socket) => {
    const id = socket.id;
    const profile = identities.get(socket);
    if (!profile) {
      socket.disconnect(true);
      return;
    }
    identities.delete(socket);
    const owner = profile.id;
    socket.join(owner);
    socket.emit("profile", summary(profile));
    let joining = false,
      loading = false;
    let windowStart = performance.now(),
      inputs = 0,
      controls = 0;
    let abusive = false;
    const counts = new Map<string, number>();
    socket.use(([event, value], next) => {
      const now = performance.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        inputs = controls = 0;
        counts.clear();
      }
      const type = event === "action" ? value?.type : event;
      const label = eventLabels.has(type) ? type : "other";
      counts.set(label, (counts.get(label) ?? 0) + 1);
      if (event === "input" || event === "combat") {
        if (++inputs <= config.inputRate) next();
      } else if (++controls <= 30) next();
      else {
        abusive = true;
        if (blocked.size >= 256) blocked.delete(blocked.keys().next().value ?? "");
        blocked.set(owner, now + config.reconnectMs);
        socket.emit("blocked");
        socket.disconnect(true);
      }
    });
    function admit(result: ReturnType<SessionManager["join"]>) {
      if (typeof result === "string") socket.emit("rejected", result);
      else socket.emit("admitted", result);
      flush();
    }
    socket.emit("welcome", { protocol: config.protocol });
    socket.on("latency", (reply) => {
      if (typeof reply === "function") reply();
    });
    socket.on("join", async (mode, name, difficulty, choice) => {
      if (joining || loading) return;
      // Check capacity both before the ordered read and at seat allocation. A
      // request made during a live run must not carry a stale save past its end.
      if (!sessions.canJoin(id, mode, owner)) return admit("full");
      joining = true;
      try {
        const p = await persistence.admission(owner);
        if (!socket.connected) return;
        const solo = mode === "singleplayer";
        if (!solo && choice != null) return admit("invalidSave");
        if (!sessions.canJoin(id, mode, owner)) return admit("full");
        const partner = mode === "cooperative" ? sessions.partner() : undefined;
        const team = partner ? await persistence.team([partner.owner, owner]) : undefined;
        if (!socket.connected) return;
        if (partner && partner.id !== sessions.partner()?.id) return admit("full");
        if (solo && choice === "continue" && (!p.checkpoint || p.checkpoint.version === 1))
          return admit("invalidSave");
        if (solo && p.checkpoint && choice !== "continue" && choice !== "replace") {
          socket.emit("profile", summary(p));
          return admit("confirmNew");
        }
        admit(
          sessions.join(
            id,
            mode,
            name,
            difficulty,
            owner,
            solo && choice === "continue" ? (p.checkpoint ?? undefined) : undefined,
            team,
          ),
        );
      } catch (error) {
        admit(failure(error));
      } finally {
        joining = false;
      }
    });
    socket.on("spectate", () => {
      if (joining || loading) return;
      const view = sessions.spectate(id);
      if (!view) return socket.emit("rejected", "noSolo");
      socket.emit("observing", view.snapshot.sessionId, view.host);
      socket.emit("session", view);
    });
    socket.on("restore", (ticket) => {
      if (!joining && !loading) {
        const outcome = sessions.restore(id, ticket, owner);
        record({
          restore: typeof outcome === "string" ? outcome : "admitted",
          ...sessions.diagnostic(id),
        });
        admit(outcome);
      }
    });
    socket.on("action", async (action) => {
      const initial = action?.type === "loaded" && sessions.initialRun(id);
      if (initial) {
        if (loading) return;
        loading = true;
        try {
          const p = await store.update(owner, (p) => startRun(p, initial.mode, initial.runId));
          io.to(owner).emit("profile", summary(p));
        } catch (error) {
          sessions.action(id, { type: "leave" });
          admit(failure(error));
          return;
        } finally {
          loading = false;
        }
        if (!socket.connected || sessions.initialRun(id)?.runId !== initial.runId) return;
      }
      const error = sessions.action(id, action);
      if (error) socket.emit("rejected", error);
      flush();
    });
    admin?.bind(socket, flush);
    socket.on("save", () => {
      const status = sessions.save(id);
      if (status === "lastWave" || status === "noSave") {
        for (const member of sessions.connections)
          if (sessions.isPlayer(member))
            io.sockets.sockets.get(member)?.emit("persistence", status);
      } else if (status) socket.emit("persistence", status);
    });
    socket.on("transact", (request) => socket.emit("receipt", sessions.transact(id, request)));
    socket.on("combat", (intent) => {
      sessions.combat(id, intent);
    });
    socket.on("input", (input) => {
      sessions.input(id, input);
    });
    socket.on("disconnect", (reason) => {
      record({ reason, abusive, events: Object.fromEntries(counts), ...sessions.diagnostic(id) });
      sessions.disconnect(id, abusive);
      flush();
    });
  });
  return {
    http,
    diagnostics,
    playerSocket: (playerId: string) => {
      const socket = sessions.playerSocket(playerId);
      if (socket) return io.sockets.sockets.get(socket);
    },
    close: async () => {
      clearInterval(timer);
      sessions.close();
      closing = true;
      for (const socket of connections) {
        if (socket.bytesRead === 0) socket.destroy();
      }
      await io.close();
      await persistence.drain();
    },
  };
}

export function listen(app: ReturnType<typeof createApp>, cleanup?: () => Promise<void>) {
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? 3000);
  if (!host.trim() || !Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid HOST or PORT");
  async function stop() {
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
    await Promise.all([app.close(), cleanup?.()]);
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  app.http.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
    void stop();
  });
  app.http.listen(port, host, () => console.info(`Listening on http://${host}:${port}`));
}
