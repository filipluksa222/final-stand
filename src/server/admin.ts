import { createHash, timingSafeEqual } from "node:crypto";
import type { Socket } from "socket.io";
import type { ClientEvents, ServerEvents } from "../shared/protocol.ts";
import type { SessionManager } from "./sessions.ts";

type Client = Socket<ClientEvents, ServerEvents>;
function trusted(socket: Client) {
  const headers = socket.request.headers;
  if (headers.forwarded || headers["x-forwarded-for"] || headers["x-real-ip"]) return false;
  const ip = socket.handshake.address.replace(/^::ffff:/, "");
  return ip === "::1" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}
const digest = (value: string) => createHash("sha256").update(value).digest();
export function adminGate(sessions: SessionManager, secure: boolean) {
  const secret = process.env.FINAL_STAND_DEV_ADMIN_PASSWORD;
  if (
    secure ||
    process.env.NODE_ENV === "production" ||
    process.env.FINAL_STAND_DEV_ADMIN !== "1" ||
    !secret?.trim() ||
    secret.length > 256
  )
    return;
  const expected = digest(secret);
  const grants = new WeakMap<Client, string>();
  // There is one host. A server-wide window survives reconnects and lobby changes.
  const attempts: number[] = [];
  return {
    offer(socket: Client) {
      const session = sessions.adminSession(socket.id);
      if (session && trusted(socket))
        socket.emit("adminAccess", grants.get(socket) === session ? "authorized" : "locked");
    },
    bind(socket: Client, flush: () => void) {
      if (!trusted(socket)) return;
      socket.on("disconnect", () => grants.delete(socket));
      socket.on("action", (a) => {
        if (a?.type === "leave") grants.delete(socket);
      });
      socket.on("authenticate", (value) => {
        const session = sessions.adminSession(socket.id);
        if (!session) return;
        const now = performance.now();
        while (attempts.length && now - (attempts[0] ?? now) >= 60000) attempts.shift();
        if (attempts.length >= 5) return socket.emit("adminAccess", "denied");
        attempts.push(now);
        if (
          typeof value !== "string" ||
          value.length > 256 ||
          !timingSafeEqual(expected, digest(value))
        )
          return socket.emit("adminAccess", "denied");
        grants.set(socket, session);
        socket.emit("adminAccess", "authorized");
      });
      socket.on("admin", (command) => {
        const session = sessions.adminSession(socket.id);
        if (!session || grants.get(socket) !== session) return;
        if (!sessions.admin(socket.id, command)) return socket.emit("adminAccess", "invalid");
        flush();
        socket.emit("adminAccess", "applied");
      });
    },
  };
}
