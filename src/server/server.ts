import { createServer, type RequestListener } from "node:http";
import { Server } from "socket.io";
import { config } from "../shared/config.ts";
import { compatible, type ServerEvents } from "../shared/protocol.ts";

export function createApp(serve: RequestListener) {
  const http = createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ status: "ok", version: config.version, protocol: config.protocol }));
      return;
    }
    serve(req, res);
  });
  const io = new Server<Record<string, never>, ServerEvents>(http, {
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
  io.on("connection", (socket) => {
    console.info("Client connected");
    socket.emit("welcome", { protocol: config.protocol });
    socket.on("disconnect", (reason) => console.info("Client disconnected", reason));
  });
  return {
    http,
    close: async () => {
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
