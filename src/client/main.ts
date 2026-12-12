import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/900.css";
import "./ui/style.css";
import { config } from "../shared/config.ts";
import { movement } from "../shared/movement.ts";
import { connect, type Status } from "./network/status.ts";
import { translate } from "./ui/language.ts";
import { preferences, save } from "./ui/settings.ts";

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing ${id}`);
  return node as T;
}

const paths = [
  "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a8 5 0 0 1 16 0v2Z",
  "M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 20v-1a6.5 5 0 0 1 13 0v1Zm14-15a3.5 3.5 0 0 1 0 7m2 2q4 1 4 6h-3",
  "M1 12Q12 -4 23 12 12 28 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  "M4 20v-7h3v7Zm7 0V4h3v16Zm7 0V9h3v11Z",
  "M10 2h4l1 3 3 1 3 0 2 4-3 2 1 3 1 2-3 3-3-1-2 3h-4l-2-3-3 1-3-3 2-4-3-3 2-4h3l3-1ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
];
function icon(path: string) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
}
const options = paths.map((path, i) => {
  const button = document.createElement("button");
  button.disabled = i !== 4;
  button.innerHTML = `${icon(path)}<span></span>${icon(i === 0 || i === 4 ? "M8 4l8 8-8 8" : "M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3M12 15v2")}`;
  element("menu").append(button);
  return button;
});

let status: Status = "connecting";
const settings = preferences();
const paused = element<HTMLDialogElement>("paused");
const preferencesDialog = element<HTMLDialogElement>("preferences");
const locale = element<HTMLSelectElement>("locale");
const speed = element<HTMLInputElement>("speed");
const field = element<HTMLInputElement>("field");
const fullscreen = element<HTMLButtonElement>("fullscreen");
const play = options[0] as HTMLButtonElement;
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
  document.documentElement.lang = language;
  const labels = translate(language);
  for (const key of [
    "build",
    "notice",
    "map",
    "fallback",
    "prototype",
    "drag",
    "controls",
    "hp",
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
  labels.options.forEach((text, i) => {
    const label = options[i];
    const span = label?.querySelector("span");
    if (span) span.textContent = text;
  });
  for (const button of languages)
    button.setAttribute("aria-pressed", String(language === button.lang));
  element("openSettings").textContent = labels.settings;
  locale.value = language;
  speed.value = String(settings.sensitivity);
  field.value = String(settings.fov);
  element("factor").textContent = `${settings.sensitivity.toFixed(1)}×`;
  element("degrees").textContent = `${settings.fov}°`;
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.textContent = document.fullscreenElement ? labels.exitScreen : labels.fullscreen;
  element("status").dataset.state = status;
  element("status").textContent = labels[status];
}
element("version").textContent = `v${config.version}`;
render();
const disconnect = connect((state) => {
  status = state;
  render();
});
locale.onchange = () => {
  settings.language = locale.value === "hr" ? "hr" : "en";
  change();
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
function fallback() {
  play.disabled = true;
  element("fallback").hidden = false;
  element("location").hidden = true;
}
function leave() {
  paused.close();
  preferencesDialog.close();
  session?.dispose();
  session = undefined;
  game.hidden = true;
  document.body.classList.remove("playing");
}
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) {
    disconnect();
    disposeMenu?.();
    session?.dispose();
  }
});

Promise.all([import("./rendering/forest.ts"), import("./game/session.ts")])
  .then(([{ forest }, { startGame }]) => {
    function menu() {
      try {
        disposeMenu = forest(element("scene"), fallback);
        play.disabled = false;
      } catch (error) {
        console.warn(error);
        fallback();
      }
    }
    play.onclick = () => {
      disposeMenu?.();
      disposeMenu = undefined;
      document.body.classList.add("playing");
      game.hidden = false;
      try {
        session = startGame(game, settings, {
          pause: () => paused.showModal(),
          dragHint: (show) => {
            element("drag").hidden = !show;
          },
          stamina: (value) => {
            energy.value = value;
            element("amount").textContent = `${value} / ${energy.max}`;
          },
          lost: () => {
            leave();
            fallback();
          },
        });
      } catch (error) {
        console.warn(error);
        leave();
        fallback();
      }
    };
    element("resume").onclick = () => {
      paused.close();
      session?.resume();
    };
    element("returnMenu").onclick = () => {
      leave();
      menu();
    };
    menu();
  })
  .catch((error) => {
    console.warn(error);
    fallback();
  });
