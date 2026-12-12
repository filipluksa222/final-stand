import { createServer, type RequestListener } from "node:http";
import { Server } from "socket.io";
import { config } from "../shared/config.ts";
import { type ClientEvents, compatible, type ServerEvents } from "../shared/protocol.ts";
import { SessionManager } from "./sessions.ts";
import type { Rules } from "./waves.ts";

export function createApp(serve: RequestListener, clock?: () => number, rules?: Rules) {
  const http = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ status: "ok", version: config.version, protocol: config.protocol }));
      return;
    }
    serve(req, res);
  });
  const io = new Server<ClientEvents, ServerEvents>(http, {
    serveClient: false,
    maxHttpBufferSize: 8192,
    connectTimeout: 5000,
    allowRequest(req, done) {
      const origin = req.headers.origin;
      done(
        null,
        origin === undefined ||
          origin === `http://${req.headers.host}` ||
          origin === `https://${req.headers.host}`,
      );
    },
  });
  io.use((socket, next) => {
    if (compatible(socket.handshake.auth)) next();
    else next(new Error("Incompatible protocol"));
  });
  const sessions = new SessionManager(clock, rules);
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
    for (const id of change.connections) io.sockets.sockets.get(id)?.emit("session", change.view);
  }
  let lastPhase = "";
  function pump() {
    const snapshot = sessions.update();
    flush();
    if (!snapshot) return;
    // Keep transitions and hit feedback reliable. Other complete frames can coalesce.
    const reliable = lastPhase !== snapshot.run.phase || snapshot.shots?.some((s) => s.hit);
    lastPhase = snapshot.run.phase;
    if (snapshot.run.phase === "over") stopPump();
    for (const id of sessions.connections) {
      const socket = io.sockets.sockets.get(id);
      if (socket) (reliable ? socket : socket.volatile).emit("snapshot", snapshot);
    }
  }
  io.on("connection", (socket) => {
    const id = socket.id;
    let windowStart = performance.now(),
      inputs = 0,
      controls = 0;
    socket.use(([event], next) => {
      const now = performance.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        inputs = controls = 0;
      }
      if (event === "input" || event === "combat") {
        if (++inputs <= config.inputRate) next();
      } else if (++controls <= 30) next();
      else socket.disconnect(true);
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
    socket.on("join", (mode, name, difficulty) => admit(sessions.join(id, mode, name, difficulty)));
    socket.on("restore", (ticket) => admit(sessions.restore(id, ticket)));
    socket.on("action", (action) => {
      const error = sessions.action(id, action);
      if (error) socket.emit("rejected", error);
      flush();
    });
    socket.on("transact", (request) => socket.emit("receipt", sessions.transact(id, request)));
    socket.on("combat", (intent) => {
      sessions.combat(id, intent);
    });
    socket.on("input", (input) => {
      sessions.input(id, input);
    });
    socket.on("disconnect", () => {
      sessions.disconnect(id);
      flush();
    });
  });
  return {
    http,
    close: async () => {
      clearInterval(timer);
      sessions.close();
      await io.close();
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
