import { io, type Socket } from "socket.io-client";
import { config } from "../../shared/config.ts";
import { compatible, type ServerEvents } from "../../shared/protocol.ts";

export type Status = "connecting" | "online" | "offline" | "incompatible";
export function connect(update: (status: Status) => void) {
  const socket: Socket<ServerEvents> = io({ auth: { protocol: config.protocol }, timeout: 5000 });
  const offline = () => update("offline");
  socket.on("disconnect", offline);
  socket.on("connect_error", (error) =>
    update(error.message === "Incompatible protocol" ? "incompatible" : "offline"),
  );
  socket.on("welcome", (hello) => {
    if (compatible(hello)) update("online");
    else {
      socket.disconnect();
      update("incompatible");
    }
  });
  return () => socket.disconnect();
}
