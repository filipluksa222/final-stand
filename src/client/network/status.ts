import { io, type Socket } from "socket.io-client";
import { config } from "../../shared/config.ts";
import {
  type ClientEvents,
  compatible,
  type ServerEvents,
  type Ticket,
} from "../../shared/protocol.ts";

export type Status =
  | "connecting"
  | "online"
  | "offline"
  | "blocked"
  | "exhausted"
  | "incompatible"
  | "invalidSave"
  | "saveFailed";
const key = "final-stand:seat";
export function savedTicket(): Ticket | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      typeof value?.token === "string" &&
      typeof value.playerId === "string" &&
      typeof value.sessionId === "string"
    )
      return value;
  } catch {
    /* Reconnection still works in memory when storage is disabled. */
  }
}
export function remember(ticket?: Ticket) {
  try {
    if (ticket) sessionStorage.setItem(key, JSON.stringify(ticket));
    else sessionStorage.removeItem(key);
  } catch {
    /* Storage is optional. */
  }
}
export function connect(update: (status: Status) => void, ping: (ms?: number) => void) {
  const socket: Socket<ServerEvents, ClientEvents> = io({
    auth: { protocol: config.protocol },
    ...(["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
      ? { transports: ["websocket", "polling"], tryAllTransports: true }
      : {}),
    timeout: 5000,
    autoConnect: false,
    reconnection: false,
  });
  function measure() {
    if (!socket.connected) return;
    const start = performance.now();
    socket
      .timeout(2500)
      .emit("latency", (error) => ping(error ? undefined : Math.round(performance.now() - start)));
  }
  const timer = setInterval(measure, 3000);
  let closed = false,
    blocked = false,
    retry: number | undefined;
  let attempts = 0,
    onlineAt = Infinity;
  const history: string[] = [];
  function trace(entry: string) {
    if (history.length === 24) history.shift();
    history.push(entry);
  }
  if (new URLSearchParams(location.search).get("perf") === "1")
    Object.defineProperty(window, "connectionHistory", { get: () => history.slice() });
  function reconnect() {
    if (closed || blocked || retry !== undefined) return;
    const now = performance.now();
    if (now - onlineAt > config.reconnectMs) attempts = 0;
    onlineAt = Infinity;
    if (attempts >= 10) {
      trace("exhausted");
      update("exhausted");
      return;
    }
    update("offline");
    const delay = Math.min(4000, 500 * 2 ** attempts);
    attempts++;
    retry = window.setTimeout(() => {
      retry = undefined;
      trace("retry");
      socket.connect();
    }, delay);
  }
  socket.on("blocked", () => {
    blocked = true;
    update("blocked");
  });
  socket.on("disconnect", (reason) => {
    trace(reason);
    ping();
    if (reason !== "io client disconnect") reconnect();
  });
  socket.on("connect_error", (error) => {
    switch (error.message) {
      case "Incompatible protocol":
        return update("incompatible");
      case "blocked":
      case "invalidSave":
      case "saveFailed":
        return update(error.message);
      default:
        trace("transport failed");
        reconnect();
    }
  });
  socket.on("admitted", () => trace("admitted"));
  socket.on("rejected", (reason) => trace(reason));
  socket.on("welcome", (hello) => {
    if (compatible(hello)) {
      onlineAt = performance.now();
      trace("online");
      update("online");
      measure();
    } else {
      socket.disconnect();
      update("incompatible");
    }
  });

  async function bootstrap() {
    try {
      const response = await fetch("/profile", {
        method: "POST",
        headers: { "X-Final-Stand": "profile" },
      });
      if (closed) return;
      if (response.ok) socket.connect();
      else update(response.status === 400 ? "invalidSave" : "saveFailed");
    } catch {
      if (!closed) update("offline");
    }
  }
  // Serialize first visits across tabs before Socket.IO sends the HttpOnly cookie.
  if (navigator.locks) void navigator.locks.request("final-stand-profile", bootstrap);
  else void bootstrap();
  return {
    socket,
    close() {
      closed = true;
      clearInterval(timer);
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
