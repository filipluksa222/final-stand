import type { IncomingMessage } from "node:http";
import type { Socket } from "socket.io";
import type { ClientEvents, ServerEvents } from "../shared/protocol.ts";
import type { SessionManager } from "./sessions.ts";

type Client = Socket<ClientEvents, ServerEvents>;
export function localOwner(req: IncomingMessage) {
  // A direct WebSocket keeps the same peer for every command. Never grant
  // on a polling session, where the handshake and later requests can differ.
  const ip = req.socket.remoteAddress?.replace(/^::ffff:/, "");
  const port = req.socket.localPort;
  if (
    (ip !== "127.0.0.1" && ip !== "::1") ||
    !port ||
    req.headers.upgrade?.toLowerCase() !== "websocket"
  )
    return false;
  if (
    Object.keys(req.headers).some((key) =>
      /forwarded|^via$|^x-real-ip$|^cf-connecting-ip$|^true-client-ip$|^x-original-/i.test(key),
    )
  )
    return false;
  const host = req.headers.host;
  return (
    req.headersDistinct.host?.length === 1 &&
    req.headersDistinct.origin?.length === 1 &&
    ["localhost", "127.0.0.1", "[::1]"].some(
      (name) => host === (port === 80 ? name : `${name}:${port}`),
    ) &&
    req.headers.origin === `http://${host}`
  );
}
export function adminGate(sessions: SessionManager, secure: boolean) {
  if (secure || process.env.NODE_ENV === "production" || process.env.HTTPS === "1") return;
  return {
    offer(socket: Client) {
      if (sessions.adminSession(socket.id) && localOwner(socket.request))
        socket.emit("adminAccess", "authorized");
    },
    bind(socket: Client, flush: () => void) {
      if (!localOwner(socket.request)) return;
      let previous = performance.now(),
        credits = 10;
      socket.on("develop", (request) => {
        if (!socket.connected || !localOwner(socket.request) || !sessions.adminSession(socket.id))
          return;
        const now = performance.now();
        credits = Math.min(10, credits + (now - previous) * 0.006);
        previous = now;
        if (credits < 1)
          return socket.emit("developmentResult", {
            ok: false,
            message: "Too many requests. Wait one second.",
          });
        credits--;
        const result = sessions.develop(socket.id, request);
        flush();
        socket.emit("developmentResult", result);
      });
      socket.on("benchmark", (request) => {
        if (!socket.connected || !localOwner(socket.request)) return;
        sessions.transition(socket.id, request);
        flush();
      });
      socket.on("admin", (command) => {
        // No grant survives a session, role, connection or pause change.
        if (!socket.connected || !sessions.adminSession(socket.id)) return;
        if (!sessions.admin(socket.id, command)) return socket.emit("adminAccess", "invalid");
        flush();
        socket.emit("adminAccess", "applied");
      });
    },
  };
}
