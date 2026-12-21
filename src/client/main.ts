import { Mixer } from "./audio/mixer.ts";
import { adminMenu } from "./ui/admin.ts";
import { audioPanel } from "./ui/audio.ts";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/900.css";
import "./ui/style.css";
import { config } from "../shared/config.ts";
import { movement } from "../shared/movement.ts";
import {
  type Action,
  type Difficulty,
  difficulties,
  type Failure,
  type Mode,
  type ProfileView,
  type SaveStatus,
  type SessionView,
  type SoloChoice,
} from "../shared/protocol.ts";
import { fpsLimit, fpsLimits } from "./game/pacing.ts";
import { connect, remember, type Status, savedTicket } from "./network/status.ts";
import { preset, quality } from "./rendering/quality.ts";
import { element } from "./ui/element.ts";
import { translate } from "./ui/language.ts";
import { lobby } from "./ui/lobby.ts";
import { date, records } from "./ui/records.ts";
import { historyList } from "./ui/releases.ts";
import { languageContext, preferences, save } from "./ui/settings.ts";

const paths = [
  "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a8 5 0 0 1 16 0v2Z",
  "M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 20v-1a6.5 5 0 0 1 13 0v1Zm14-15a3.5 3.5 0 0 1 0 7m2 2q4 1 4 6h-3",
  "M1 12Q12 -4 23 12 12 28 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  "M4 20v-7h3v7Zm7 0V4h3v16Zm7 0V9h3v11Z",
  "M10 2h4l1 3 3 1 3 0 2 4-3 2 1 3 1 2-3 3-3-1-2 3h-4l-2-3-3 1-3-3 2-4-3-3 2-4h3l3-1ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  "M4 3h16v18H4zM8 8h8M8 12h8M8 16h5",
];
function icon(path: string) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
}
const options = paths.map((path) => {
  const button = document.createElement("button");
  button.disabled = true;
  button.innerHTML = `${icon(path)}<span></span>${icon("M8 4l8 8-8 8")}`;
  element("menu").append(button);
  return button;
});

const solo = element<HTMLDialogElement>("solo");
const stats = element<HTMLDialogElement>("records");
const nextGame = element<HTMLButtonElement>("continueGame");
const newGame = element<HTMLButtonElement>("newGame");
let profile: ProfileView = { recent: [], records: [] };
let saveStatus: SaveStatus | undefined;
let observer: { sessionId: string; playerId: string } | undefined;
let localOptions = false;
let status: Status = "connecting";
const context = languageContext(preferences());
const { settings } = context;
const changes = element<HTMLDialogElement>("changes");
const changeButton = options[5] as HTMLButtonElement;
changeButton.disabled = false;
changeButton.onclick = () => {
  element("releases").replaceChildren(...historyList(settings.language));
  changes.showModal();
  element("releases").scrollTop = 0;
};
element("changeBack").onclick = () => changes.close();
const shake = element<HTMLInputElement>("shakeLevel");
shake.oninput = () => {
  settings.shake = shake.valueAsNumber;
  change();
};
const mixer = new Mixer();
const showAudio = audioPanel(settings, mixer);
function unlock(event: Event) {
  if (event.isTrusted) mixer.unlock();
}
// One delegated listener includes dynamically created lobby, shop and admin controls.
document.addEventListener(
  "click",
  (event) => {
    if (
      !event.isTrusted ||
      !(event.target instanceof Element) ||
      !event.target.closest("button:enabled")
    )
      return;
    mixer.play("click", "interface", undefined, 1);
    if (!context.active) mixer.mix(1, false, false, true);
  },
  true,
);
window.addEventListener("pointerdown", unlock, true);
window.addEventListener("keydown", unlock, true);
const results = element<HTMLDialogElement>("results");
results.oncancel = (event) => event.preventDefault();
const paused = element<HTMLDialogElement>("paused");
const preferencesDialog = element<HTMLDialogElement>("preferences");
const soloLevel = element<HTMLSelectElement>("soloLevel");
const locale = element<HTMLSelectElement>("locale");
const fpsSelect = element<HTMLSelectElement>("fpsLimit");
const qualitySelect = element<HTMLSelectElement>("quality");
let loaded = 0;
let errorLabel: "fallback" | "loadError" | "previewError" = "fallback";
const display = element<HTMLInputElement>("performanceToggle");
display.checked = settings.performance;
display.onchange = () => {
  settings.performance = display.checked;
  change();
};
let pingMs: number | undefined;
const speed = element<HTMLInputElement>("speed");
const field = element<HTMLInputElement>("field");
const fullscreen = element<HTMLButtonElement>("fullscreen");
const play = options[0] as HTMLButtonElement;
const coop = options[1] as HTMLButtonElement;
const energy = element<HTMLMeterElement>("energy");
energy.max = movement.maxStamina;
const game = element("game");
function change() {
  save(settings);
  render();
}
const languages = config.languages.map((code) => {
  const button = document.createElement("button");
  button.textContent = code;
  button.lang = code;
  button.title = code === "en" ? "English" : "Hrvatski";
  button.onclick = () => {
    settings.language = code;
    change();
  };
  element("languages").append(button);
  return button;
});
function render() {
  const { language } = settings;
  showAudio();
  document.documentElement.lang = language;
  const labels = translate(language);
  for (const key of [
    "continueGame",
    "newGame",
    "build",
    "notice",
    "difficulty",
    "soloDifficulty",
    "leave",
    "displayName",
    "map",
    "graphics",
    "fpsLabel",
    "performanceLabel",
    "bindings",
    "prototype",
    "drag",
    "hp",
    "empty",
    "reloading",
    "armor",
    "stamina",
    "pause",
    "resume",
    "returnMenu",
    "settings",
    "sensitivity",
    "fov",
    "language",
    "back",
  ] as const)
    element(key).textContent = labels[key];
  element("fallback").textContent = labels[errorLabel];
  element("loading").textContent = loaded < 2 && !failed ? `${labels.loading} · ${loaded} / 2` : "";
  qualitySelect.replaceChildren(
    ...Object.keys(quality).map((key) => new Option(labels[preset(key)], key)),
  );
  qualitySelect.value = settings.graphics;
  fpsSelect.replaceChildren(
    ...fpsLimits.map(
      (limit) =>
        new Option(limit === "unlimited" ? labels.unlimitedFps : `${limit} FPS`, String(limit)),
    ),
  );
  fpsSelect.value = String(settings.fpsLimit);
  const selected = soloLevel.value || "normal";
  soloLevel.replaceChildren(...difficulties.map((d) => new Option(labels[d], d)));
  soloLevel.value = selected;
  element("controls").replaceChildren(
    ...labels.controls.map((label) => {
      const hint = document.createElement("span");
      hint.textContent = label;
      return hint;
    }),
  );
  labels.options.forEach((text, i) => {
    const label = options[i];
    const span = label?.querySelector("span");
    if (span) span.textContent = text;
  });
  for (const button of languages)
    button.setAttribute("aria-pressed", String(language === button.lang));
  element("openSettings").textContent = labels.settings;
  locale.parentElement?.toggleAttribute("hidden", context.active);
  shake.value = String(settings.shake);
  element("shake").textContent = labels.shake;
  element("shakeValue").textContent = `${settings.shake}%`;
  element("changeTitle").textContent = labels.changelog;
  element("changeBack").textContent = labels.back;
  locale.value = language;
  speed.value = String(settings.sensitivity);
  field.value = String(settings.fov);
  element("factor").textContent = `${settings.sensitivity.toFixed(1)}×`;
  element("degrees").textContent = `${settings.fov}°`;
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.textContent = document.fullscreenElement ? labels.exitScreen : labels.fullscreen;
  element("status").dataset.state = status;
  element("status").textContent = labels[status];
  renderSession();
}
element("version").textContent = `v${config.version}`;
locale.onchange = () => {
  settings.language = locale.value === "hr" ? "hr" : "en";
  change();
};
fpsSelect.onchange = () => {
  settings.fpsLimit = fpsLimit(Number(fpsSelect.value));
  change();
};
qualitySelect.onchange = () => {
  settings.graphics = preset(qualitySelect.value);
  change();
  if (session) session.configure();
  else if (disposeMenu) {
    disposeMenu();
    disposeMenu = undefined;
    menu();
  }
};
speed.oninput = () => {
  settings.sensitivity = speed.valueAsNumber;
  change();
};
field.oninput = () => {
  settings.fov = field.valueAsNumber;
  change();
};
document.addEventListener("fullscreenchange", render);
fullscreen.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    fullscreen.textContent = translate(settings.language).screenError;
  }
};
element("openSettings").onclick = () => preferencesDialog.showModal();
options[4]?.addEventListener("click", () => preferencesDialog.showModal());
element("back").onclick = () => preferencesDialog.close();
paused.oncancel = (event) => event.preventDefault();

let disposeMenu: (() => void) | undefined;
let session: ReturnType<typeof import("./game/session.ts").startGame> | undefined;
let graphics: typeof import("./game/session.ts").startGame | undefined;
let preview: typeof import("./rendering/forest.ts").forest | undefined;
let ticket = savedTicket();
let view: SessionView | undefined;
let reason: Failure | undefined;
let goTimer: number | undefined;
let retry: number | undefined;
let retryUntil = 0;
let leaving = false;
let restoring = false;
let reportedLoaded = false;
let failed = false;
const saveButton = element<HTMLButtonElement>("saveGame");
const resume = element<HTMLButtonElement>("resume");
const count = element("count");
const room = lobby(settings, action);
const { socket, close } = connect(
  (state) => {
    status = state;
    if (state !== "online") {
      if (saveStatus === "saving") saveStatus = undefined;
      if (state === "invalidSave" || state === "saveFailed") {
        profile = { records: [], recent: [] };
        saveStatus = state;
      }
      window.clearTimeout(retry);
      restoring = false;
      if (observer) finish("ended");
      session?.suspend();
      if (state === "blocked" || state === "invalidSave" || state === "incompatible") remember();
      if (session && !view?.snapshot.round) finish("ended");
    } else restore();
    render();
  },
  (ms) => {
    const label = ms === undefined ? "" : `${ms} ms`;
    pingMs = ms;
    element("rtt").textContent = element("ping").textContent = label;
    element("connection").textContent = [translate(settings.language)[status], label]
      .filter(Boolean)
      .join(" · ");
  },
);

const resetAdmin = adminMenu(socket, paused, settings, () => session);
function renderProfile() {
  const language = settings.language,
    t = translate(language),
    c = profile.save;
  element("saveInfo").textContent = profile.legacy
    ? t.oldSave
    : c
      ? `${t.completed} ${c.completed} · ${t.next} ${c.next} · ${t[c.difficulty]} · ${date(c.savedAt, language)}`
      : t.noSave;
  element("soloHeading").textContent = t.options[0] ?? "";
  element("soloBack").textContent = t.back;
  newGame.disabled = play.disabled;
  nextGame.disabled = play.disabled || !c || !!profile.legacy;
  for (const key of ["resultStatus", "pauseStatus", "saveStatus"])
    element(key).textContent = saveStatus && !observer ? t[saveStatus] : "";
  if (stats.open) records(language, profile);
}
function action(value: Action) {
  if (socket.connected && (ticket || (observer && value.type === "leave")))
    socket.emit("action", value);
}
function restore() {
  if (!graphics || !ticket || status !== "online" || restoring) return;
  if (!retryUntil) retryUntil = performance.now() + config.reconnectMs;
  restoring = true;
  socket.emit("restore", ticket);
}
function renderSession() {
  const labels = translate(settings.language);
  saveButton.textContent = labels.saveGame;
  saveButton.hidden =
    !!observer || !ticket || view?.phase !== "paused" || restoring || status !== "online";
  saveButton.disabled = saveStatus === "saving" || !!view?.cheated;
  if (view?.cheated) saveStatus = "development";
  play.disabled = coop.disabled =
    failed || !graphics || !!ticket || !!observer || !!session || status !== "online";
  const [, , watch, statistics, settingsButton] = options;
  if (watch) watch.disabled = play.disabled;
  if (statistics) statistics.disabled = status !== "online";
  if (settingsButton) settingsButton.disabled = false;
  renderProfile();
  const message = element("message");
  const alert =
    reason ??
    (saveStatus === "saveFailed" || saveStatus === "invalidSave" ? saveStatus : undefined);
  message.hidden = !alert;
  message.textContent = alert ? labels[alert] : "";
  element("connection").textContent = [labels[status], element("rtt").textContent]
    .filter(Boolean)
    .join(" · ");
  if (!view || !session || results.open) return;
  if (observer) {
    document.body.dataset.phase = view.phase;
    element("prototype").textContent = `${labels.readOnly} · ${view.members[0]?.name}`;
    element("drag").textContent = labels.observeHelp;
    element("resume").textContent = labels.back;
    element("pause").textContent = labels.readOnly;
    element("pauseInfo").textContent = view.phase === "running" ? "" : labels.ownerPaused;
    if (localOptions || view.phase !== "running") {
      resume.disabled = !localOptions || view.phase !== "running";
      if (!paused.open) paused.showModal();
    } else paused.close();
    return;
  }
  if (!ticket) return;
  const { phase, members, mode } = view;
  const me = members.find((p) => p.id === ticket?.playerId);
  if (!me) return;
  document.body.dataset.phase = phase;
  if (mode === "cooperative" && (phase === "lobby" || phase === "countdown")) {
    room.show(view, me.id);
    count.hidden = phase !== "countdown";
    count.textContent = String(view.seconds);
    return;
  }
  room.close();
  if (view.development?.stage !== undefined) {
    paused.close();
    return;
  }
  if (status !== "online" || restoring || phase === "paused" || phase === "reconnecting") {
    count.hidden = true;
    const offline = status !== "online" || restoring;
    resume.disabled = offline || phase !== "paused" || !me.loaded || me.ready;
    element("pauseInfo").textContent = offline
      ? status === "offline" || restoring
        ? labels.reconnecting
        : labels[status]
      : phase === "reconnecting"
        ? labels.reserved
        : mode === "singleplayer"
          ? ""
          : me.ready
            ? labels.waitingReady
            : labels.both;
    if (!paused.open) paused.showModal();
  } else paused.close();
}
function fallback(label: typeof errorLabel = "fallback") {
  if (failed && label === "previewError") return;
  errorLabel = label;
  failed = label !== "previewError";
  element("loading").textContent = "";
  element("fallback").textContent = translate(settings.language)[label];
  element("fallback").hidden = false;
  element("location").hidden = true;
  renderSession();
}
function menu() {
  mixer.mix(1, false, false, true);
  if (!preview || disposeMenu || failed) return;
  try {
    disposeMenu = preview(element("scene"), () => fallback("previewError"), settings);
  } catch (error) {
    console.warn(error);
    fallback();
  }
}
function finish(error?: Failure) {
  context.gameplay(false);
  resetAdmin();
  window.clearTimeout(goTimer);
  window.clearTimeout(retry);
  count.hidden = true;
  paused.close();
  room.close();
  preferencesDialog.close();
  session?.dispose();
  session = undefined;
  ticket = undefined;
  observer = undefined;
  localOptions = false;
  document.body.classList.remove("observing");
  view = undefined;
  reason = error;
  retryUntil = 0;
  leaving = restoring = false;
  remember();
  game.hidden = true;
  delete document.body.dataset.phase;
  document.body.classList.remove("playing");
  menu();
  render();
}
function leave() {
  if (!socket.connected && status !== "offline") return finish();
  if (ticket && (!socket.connected || restoring)) {
    leaving = true;
    remember();
    session?.dispose();
    session = undefined;
    paused.close();
    preferencesDialog.close();
    game.hidden = true;
    delete document.body.dataset.phase;
    document.body.classList.remove("playing");
    context.gameplay(false);
    menu();
    render();
    return;
  }
  action({ type: "leave" });
  finish();
}
function scene(mode: Mode, watching = false, joining = false) {
  if (!graphics) return;
  mixer.fadeTitle();
  disposeMenu?.();
  disposeMenu = undefined;
  document.body.classList.add("playing");
  game.hidden = false;
  session = graphics(game, settings, mode === "singleplayer" && !watching, {
    watching,
    joining,
    mixer,
    ping: () => pingMs,
    send: (command) => {
      if (socket.connected) socket.volatile.emit("input", command);
    },
    transact: (order) => {
      if (socket.connected) socket.emit("transact", order);
    },
    combat: (intent) => {
      if (socket.connected) socket.emit("combat", intent);
    },
    revive: (sessionId, round, wave, held) =>
      action({ type: "revive", sessionId, round, wave, held }),
    shop: (sessionId, round, wave, open) => action({ type: "shop", sessionId, round, wave, open }),
    ready: (sessionId, round, wave) => action({ type: "nextWave", sessionId, round, wave }),
    pause: () => {
      if (watching) {
        localOptions = true;
        renderSession();
      } else action({ type: "pause" });
    },
    dragHint: (show) => {
      element("drag").hidden = !show;
    },
    stamina: (value, max) => {
      energy.max = max;
      energy.value = value;
      element("amount").textContent = `${value} / ${energy.max}`;
    },
    lost: sceneError,
  });
}
function sceneError() {
  action({ type: "leave" });
  fallback();
  finish();
}
function join(mode: Mode, choice?: SoloChoice) {
  solo.close();
  saveStatus = undefined;
  reason = undefined;
  try {
    scene(mode, false, choice !== "continue");
    if (mode === "singleplayer") session?.lock();
    renderSession();
    socket.emit(
      "join",
      mode,
      settings.name || translate(settings.language).player,
      mode === "singleplayer" ? (soloLevel.value as Difficulty) : "normal",
      choice,
    );
  } catch {
    sceneError();
  }
}
socket.on("profile", (p) => {
  profile = p;
  renderProfile();
});
socket.on("persistence", (status) => {
  saveStatus = status;
  renderSession();
});
socket.on("observing", (sessionId, playerId) => {
  observer = { sessionId, playerId };
  document.body.classList.add("observing");
});
socket.on("admitted", (seat) => {
  ticket = seat;
  reportedLoaded = false;
  retryUntil = 0;
  restoring = false;
  reason = undefined;
  if (leaving) leave();
});
socket.on("rejected", (failure) => {
  if (failure === "readOnly" && observer) return;
  if (failure === "occupied" && restoring && performance.now() < retryUntil) {
    reason = failure;
    renderSession();
    retry = window.setTimeout(() => {
      restoring = false;
      restore();
    }, 1000);
  } else if (failure === "invalidName" && view) {
    element("waiting").textContent = translate(settings.language).invalidName;
  } else finish(leaving ? undefined : failure === "occupied" ? "full" : failure);
});
socket.on("session", (next) => {
  const seat = ticket ?? observer;
  if (!seat || next.snapshot.sessionId !== seat.sessionId) return;
  if (next.phase === "ended") return finish(results.open ? undefined : "ended");
  if (next.phase === "countdown" && (view?.phase !== "countdown" || view.seconds !== next.seconds))
    mixer.play("count", "interface");
  const started = view?.phase === "countdown" && next.phase === "running";
  // Lobby text changes need no GPU work. Draw once when membership changes.
  const redraw =
    next.snapshot.round > 0 ||
    !view ||
    view.members.length !== next.members.length ||
    next.members.some((m, index) => view?.members[index]?.id !== m.id);
  view = next;
  if (!context.active && (next.snapshot.round > 0 || observer)) {
    context.gameplay(true);
    render();
  }
  if (view.snapshot.round && ticket) remember(ticket);
  try {
    if (!session) scene(view.mode, !!observer);
    if (redraw) session?.sync(view, seat.playerId);
  } catch {
    return sceneError();
  }
  if (ticket && !reportedLoaded && !view.members.find((m) => m.id === ticket?.playerId)?.loaded) {
    reportedLoaded = true;
    const active = session;
    const admitted = ticket;
    void active?.loaded.then(() => {
      if (active === session && admitted === ticket) action({ type: "loaded" });
    });
  }
  renderSession();
  if (started) {
    count.textContent = translate(settings.language).go;
    count.hidden = false;
    goTimer = window.setTimeout(() => {
      count.hidden = true;
    }, 800);
  }
});
socket.on("receipt", (result) => session?.receipt(result));
socket.on("snapshot", (frame) => session?.snapshot(frame));
play.onclick = () => solo.showModal();
element("soloBack").onclick = () => solo.close();
element("recordsBack").onclick = () => stats.close();
nextGame.onclick = () => join("singleplayer", "continue");
newGame.onclick = () => {
  if (profile.save && !window.confirm(translate(settings.language).confirmNew)) return;
  join("singleplayer", profile.save ? "replace" : undefined);
};
options[2]?.addEventListener("click", () => {
  reason = undefined;
  try {
    scene("singleplayer", true);
    renderSession();
    socket.emit("spectate");
  } catch {
    sceneError();
  }
});
options[3]?.addEventListener("click", () => {
  records(settings.language, profile);
  stats.showModal();
});
coop.onclick = () => join("cooperative");
saveButton.onclick = () => {
  if (ticket && socket.connected && view?.phase === "paused" && !observer) {
    saveStatus = undefined;
    renderProfile();
    socket.emit("save");
  }
};
resume.onclick = () => {
  if (observer) {
    localOptions = false;
    renderSession();
    return;
  }
  if (view?.mode === "singleplayer") session?.lock();
  action({ type: "resume" });
};
element("skip").onclick = () => session?.ready();
element("dismiss").onclick = () => {
  results.close();
  leave();
};
element("returnMenu").onclick = element("leave").onclick = leave;
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) {
    close();
    disposeMenu?.();
    session?.dispose();
  }
});
render();
function progress() {
  loaded++;
  render();
}
// The menu illustration is optional and may finish after a game has started.
import("./rendering/forest.ts")
  .then(({ forest }) => {
    preview = forest;
    if (!ticket && !session) menu();
  })
  .catch(() => fallback("previewError"))
  .finally(progress);
import("./game/session.ts")
  .then(({ startGame }) => {
    graphics = startGame;
    if (ticket) restore();
  })
  .catch(() => fallback("loadError"))
  .finally(progress);
