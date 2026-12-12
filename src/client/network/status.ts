import { io, type Socket } from "socket.io-client";
import { config } from "../../shared/config.ts";
import {
  type ClientEvents,
  compatible,
  type ServerEvents,
  type Ticket,
} from "../../shared/protocol.ts";

export type Status = "connecting" | "online" | "offline" | "incompatible";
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
    timeout: 5000,
  });
  function measure() {
    if (!socket.connected) return;
    const start = performance.now();
    socket
      .timeout(2500)
      .emit("latency", (error) => ping(error ? undefined : Math.round(performance.now() - start)));
  }
  const timer = setInterval(measure, 3000);
  socket.on("disconnect", () => {
    ping();
    update("offline");
  });
  socket.on("connect_error", (error) =>
    update(error.message === "Incompatible protocol" ? "incompatible" : "offline"),
  );
  socket.on("welcome", (hello) => {
    if (compatible(hello)) {
      update("online");
      measure();
    } else {
      socket.disconnect();
      update("incompatible");
    }
  });
  return {
    socket,
    close() {
      clearInterval(timer);
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
