import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/900.css";
import "./ui/style.css";
import { config } from "../shared/config.ts";
import { connect, type Status } from "./network/status.ts";
import { translate } from "./ui/language.ts";

function element(id: string) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing ${id}`);
  return node;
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
const options = paths.map((path) => {
  const button = document.createElement("button");
  button.disabled = true;
  button.innerHTML = `${icon(path)}<span></span>${icon("M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3M12 15v2")}`;
  element("menu").append(button);
  return button.querySelector("span") as HTMLElement;
});

let status: Status = "connecting";
let language = "en";
const languages = config.languages.map((code) => {
  const button = document.createElement("button");
  button.textContent = code;
  button.lang = code;
  button.title = code === "en" ? "English" : "Hrvatski";
  button.onclick = () => {
    language = code;
    render();
  };
  element("languages").append(button);
  return button;
});
function render() {
  document.documentElement.lang = language;
  const labels = translate(language);
  for (const key of ["build", "notice", "map", "fallback"] as const)
    element(key).textContent = labels[key];
  labels.options.forEach((text, i) => {
    const label = options[i];
    if (label) label.textContent = text;
  });
  for (const button of languages)
    button.setAttribute("aria-pressed", String(language === button.lang));
  element("status").dataset.state = status;
  element("status").textContent = labels[status];
}
element("version").textContent = `v${config.version}`;
render();
const disconnect = connect((state) => {
  status = state;
  render();
});
const fallback = () => {
  element("fallback").hidden = false;
  element("location").hidden = true;
};
let dispose: (() => void) | undefined;
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) {
    disconnect();
    dispose?.();
  }
});
import("./rendering/forest.ts")
  .then(({ forest }) => {
    dispose = forest(element("scene"), fallback);
  })
  .catch((error) => {
    console.warn(error);
    fallback();
  });
