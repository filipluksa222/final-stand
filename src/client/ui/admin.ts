import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, SessionView } from "../../shared/protocol.ts";
import { developerPanel } from "../developer/panel.ts";
import { money } from "./language.ts";
import type { Preferences } from "./settings.ts";

export function adminMenu(
  socket: Socket<ServerEvents, ClientEvents>,
  paused: HTMLDialogElement,
  settings: Preferences,
  game: () => ReturnType<typeof import("../game/session.ts").startGame> | undefined,
) {
  const button = document.createElement("button");
  button.id = "adminEntry";
  const dialog = document.createElement("dialog");
  dialog.id = "adminPanel";
  const title = document.createElement("h2");
  const target = document.createElement("select");
  const controls = document.createElement("div");
  const info = document.createElement("p");
  info.setAttribute("aria-live", "polite");
  const back = document.createElement("button");
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    info.textContent = "";
  };
  const developer = developerPanel(socket, settings, game);
  dialog.append(title, controls, info, developer.button, back);
  button.onclick = () => dialog.showModal();
  let view: SessionView | undefined;
  const hr = () => settings.language === "hr";
  function reset() {
    developer.reset();
    view = undefined;
    dialog.close();

    button.remove();
    dialog.remove();
    controls.replaceChildren();
  }
  socket.on("disconnect", reset);
  socket.on("session", (next) => {
    if (next.phase !== "paused" || next.development?.stage !== undefined) {
      dialog.close();
      button.remove();
      dialog.remove();
      view = undefined;
      return;
    }
    view = next;
  });
  socket.on("adminAccess", (state) => {
    if (!view || !paused.open) return;
    const croatian = hr();
    const label = (en: string, hr: string) => (croatian ? hr : en);
    button.textContent = title.textContent = label("Admin Area", "Administracija");
    back.textContent = label("Back", "Natrag");
    if (!button.isConnected) {
      paused.append(button);
      document.body.append(dialog);
    }
    if (state === "denied" || state === "invalid" || state === "applied") {
      info.textContent =
        state === "applied"
          ? label("Applied", "Primijenjeno")
          : label("Request denied", "Zahtjev odbijen");
      return;
    }
    if (state !== "authorized") return;
    const selected = target.value;
    target.setAttribute("aria-label", label("Player", "Igrač"));
    target.replaceChildren(
      ...view.members.map(
        (m) => new Option(m.name + (view?.snapshot.players[m.id]?.god ? " · GOD" : ""), m.id),
      ),
    );
    if (selected) target.value = selected;
    controls.replaceChildren(target);
    for (const [type, name, max] of [
      ["money", label("Add money (€)", "Dodaj novac (€)"), 100000],
      ["health", label("Restore HP", "Obnovi zdravlje"), 0],
      ["armor", label("Restore armor", "Obnovi oklop"), 0],
      ["ammo", label("Refill ammunition", "Dopuni streljivo"), 0],
      ["god", label("Toggle God Mode", "Uključi / isključi besmrtnost"), 0],
      ["skip", label("Skip wave", "Preskoči val"), 0],
      ["wave", label("Set wave", "Postavi val"), 100],
    ] as const) {
      const row = document.createElement("div");
      row.className = "actions";
      const field = document.createElement("input");
      if (max) {
        field.type = "number";
        field.min = "1";
        field.max = String(max);
        field.required = true;
        field.placeholder = type === "money" ? `1–${money(settings.language, max)}` : `1–${max}`;
        field.setAttribute("aria-label", name);
        row.append(field);
      }
      const apply = document.createElement("button");
      apply.textContent = name;
      apply.onclick = () => {
        if (socket.connected && (!max || field.reportValidity()))
          socket.emit("admin", {
            type,
            target: target.value,
            value: max ? field.valueAsNumber : 0,
          });
      };
      row.append(apply);
      controls.append(row);
    }
  });
  return reset;
}
