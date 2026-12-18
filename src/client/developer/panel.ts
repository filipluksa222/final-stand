import type { Socket } from "socket.io-client";
import type { Operation } from "../../shared/developer.ts";
import type { ClientEvents, ServerEvents, SessionView } from "../../shared/protocol.ts";

export function developerPanel(socket: Socket<ServerEvents, ClientEvents>) {
  const panel = document.createElement("dialog");
  panel.id = "developer";
  panel.innerHTML = `<h2>Developer Tools</h2>
  <p id="devStatus" role="status"></p>
  <fieldset><legend>World Controls</legend>
  <div class="actions"><button id="day">Set Day</button><button id="night">Set Night</button></div>
  </fieldset><button id="playerTesting">Player Testing · Admin Area</button>`;
  const button = document.createElement("button");
  button.textContent = "Developer Tools";
  button.id = "developerEntry";
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    panel.querySelector<T>("#" + id) as T;
  const field = panel.querySelector("fieldset") as HTMLFieldSetElement;
  const status = get("devStatus");
  const indicator = document.createElement("div");
  indicator.id = "devIndicator";
  indicator.textContent = "Development session";
  let view: SessionView | undefined;
  const warning =
    "Development Session — progress, saves, statistics and leaderboard results from this test session will not be recorded.";
  function send(operation: Operation) {
    if (!socket.connected || field.disabled || view?.phase !== "paused") return;
    if (!view.development && !confirm(warning)) return;
    field.disabled = true;
    status.textContent = "Waiting for server…";
    const { sessionId, round } = view.snapshot;
    socket.emit("develop", { sessionId, round, operation });
  }
  socket.on("developmentResult", (result) => {
    field.disabled = false;
    status.textContent = result.message;
  });
  socket.on("session", (next) => {
    view = next;
    if (next.cheated && next.phase !== "ended") document.body.append(indicator);
    else indicator.remove();
    if (next.phase !== "paused") panel.close();
  });
  button.onclick = () => {
    document.body.append(panel);
    panel.showModal();
  };
  get("playerTesting").onclick = () => panel.close();
  for (const value of ["day", "night"] as const)
    get(value).onclick = () => send({ type: "time", value });
  function reset() {
    panel.close();
    panel.remove();
    indicator.remove();
    field.disabled = false;
    status.textContent = "";
    view = undefined;
  }
  return { button, reset };
}
