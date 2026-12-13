import { config } from "../../shared/config.ts";
import {
  type Action,
  type Difficulty,
  difficulties,
  displayName,
  type SessionView,
} from "../../shared/protocol.ts";
import { element } from "./element.ts";
import { translate } from "./language.ts";
import { type Preferences, save } from "./settings.ts";

export function lobby(settings: Preferences, send: (action: Action) => void) {
  const dialog = element<HTMLDialogElement>("lobby");
  const level = element<HTMLSelectElement>("level");
  const name = element<HTMLInputElement>("nickname");
  const ready = element<HTMLButtonElement>("ready");
  const slots = element<HTMLElement>("slots");
  const waiting = element<HTMLElement>("waiting");
  name.maxLength = config.nameLimit;
  level.onchange = () => send({ type: "difficulty", value: level.value as Difficulty });
  name.onchange = () => {
    const value = displayName(name.value);
    if (!value) {
      waiting.textContent = translate(settings.language).invalidName;
      return;
    }
    settings.name = name.value = value;
    save(settings);
    send({ type: "rename", value });
  };

  dialog.oncancel = (event) => event.preventDefault();
  function show(view: SessionView, local: string) {
    const labels = translate(settings.language);
    const me = view.members.find((p) => p.id === local);
    if (!me) return;
    if (!dialog.open) {
      element("coop").textContent = labels.options[1] ?? "";
      element("lobbyMap").textContent = labels.map;
      level.replaceChildren(...difficulties.map((d) => new Option(labels[d], d)));
      name.value = me.name;
      dialog.showModal();
    }
    level.value = view.difficulty;
    const team = view.team;
    const c = team?.save;
    const choosing = !!c && !team?.choice;
    level.disabled = view.host !== local || team?.choice === "continue";
    element("teamChoice").hidden =
      !team || !!team.choice || view.phase !== "lobby" || view.host !== local;
    element("teamInfo").textContent = c
      ? `${labels.completed} ${c.completed} · ${labels.next} ${c.next} · ${labels[c.difficulty]}`
      : labels.noSave;
    const fresh = element<HTMLButtonElement>("teamNew");
    const resume = element<HTMLButtonElement>("teamContinue");
    fresh.textContent = labels.newGame;
    resume.textContent = labels.continueGame;
    resume.disabled = !c;
    fresh.onclick = () => {
      if (!team || (c && !window.confirm(labels.confirmNew))) return;
      if (c) send({ type: "teamChoice", choice: "replace", choiceId: team.choiceId });
      else if (!me.ready) send({ type: "ready", value: true });
    };
    resume.onclick = () => {
      if (team && c) send({ type: "teamChoice", choice: "continue", choiceId: team.choiceId });
    };
    const starting = view.phase === "countdown";
    dialog.classList.toggle("starting", starting);
    ready.textContent = me.ready ? labels.cancel : labels.ready;
    const validate = () => {
      ready.disabled = choosing || (!me.ready && (!me.loaded || !displayName(name.value)));
    };
    name.oninput = validate;
    validate();
    ready.onclick = () => send({ type: "ready", value: !me.ready });
    slots.replaceChildren();
    for (let i = 0; i < config.capacity.cooperative; i++) {
      const member = view.members[i];
      const row = document.createElement("div");
      row.className = "slot";
      const title = document.createElement("b");
      const state = document.createElement("span");
      title.textContent = member?.name ?? labels.open;
      if (member) {
        state.textContent = [
          member.id === local ? labels.you : "",
          member.id === view.host ? labels.host : "",
          member.ready ? labels.ready : labels.unready,
        ]
          .filter(Boolean)
          .join(" · ");
        if (member.ready) state.className = "confirmed";
      }
      row.append(title, state);
      slots.append(row);
    }
    waiting.textContent = choosing
      ? labels.chooseTeam
      : starting
        ? `${labels.countdown} ${view.seconds}`
        : view.members.length < config.capacity.cooperative
          ? labels.waiting
          : view.members.some((m) => !m.loaded)
            ? labels.loading
            : me.ready
              ? labels.waitingReady
              : labels.confirm;
  }
  return { show, close: () => dialog.close() };
}
