import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, SessionView } from "../../shared/protocol.ts";
import { money } from "./language.ts";
import type { Preferences } from "./settings.ts";

export function adminMenu(
  socket: Socket<ServerEvents, ClientEvents>,
  paused: HTMLDialogElement,
  settings: Preferences,
) {
  const button = document.createElement("button");
  button.id = "adminEntry";
  const dialog = document.createElement("dialog");
  dialog.id = "adminPanel";
  const title = document.createElement("h2");
  const password = document.createElement("input");
  password.type = "password";
  password.autocomplete = "off";
  password.maxLength = 256;
  const submit = document.createElement("button");
  submit.onclick = () => {
    if (socket.connected && password.value) socket.emit("authenticate", password.value);
    password.value = "";
  };
  const target = document.createElement("select");
  const controls = document.createElement("div");
  const info = document.createElement("p");
  info.setAttribute("aria-live", "polite");
  const back = document.createElement("button");
  back.onclick = () => dialog.close();
  dialog.onclose = () => {
    password.value = "";
    info.textContent = "";
  };
  dialog.append(title, password, submit, controls, info, back);
  button.onclick = () => dialog.showModal();
  let view: SessionView | undefined;
  const hr = () => settings.language === "hr";
  function reset() {
    view = undefined;
    dialog.close();
    password.value = "";
    button.remove();
    dialog.remove();
    controls.replaceChildren();
  }
  socket.on("disconnect", reset);
  socket.on("session", (next) => {
    if (next.phase !== "paused") return reset();
    view = next;
  });
  socket.on("adminAccess", (state) => {
    if (!view || !paused.open) return;
    const croatian = hr();
    const label = (en: string, hr: string) => (croatian ? hr : en);
    button.textContent = title.textContent = label("Admin Menu", "Administracija");
    back.textContent = label("Back", "Natrag");
    password.placeholder = label("Development password", "Razvojna lozinka");
    password.setAttribute("aria-label", password.placeholder);
    submit.textContent = label("Unlock", "Otključaj");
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
    password.hidden = submit.hidden = state === "authorized";
    controls.hidden = !submit.hidden;
    if (controls.hidden) return;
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
