// Standalone Vite page. No sockets, game session or simulation.
import { actions, elites, ordinary, type Variant } from "../src/client/rendering/enemyAssets.ts";
import { preset } from "../src/client/rendering/quality.ts";
import { studio } from "./enemy-fixture.ts";

const select = document.querySelector<HTMLSelectElement>("#models");
const clip = document.querySelector<HTMLSelectElement>("#action");
const graphics = document.querySelector<HTMLSelectElement>("#graphics");
const play = document.querySelector<HTMLButtonElement>("#play");
const restart = document.querySelector<HTMLButtonElement>("#restart");
const beam = document.querySelector<HTMLInputElement>("#beam");
const night = document.querySelector<HTMLInputElement>("#night");
if (!select || !clip || !graphics || !play || !restart || !beam || !night)
  throw Error("Missing studio controls");
const mode = preset(new URL(location.href).searchParams.get("graphics"));
graphics.value = mode;
graphics.onchange = () => {
  location.search = new URLSearchParams({ graphics: graphics.value }).toString();
};
const keys = [...ordinary, ...elites];
const groups: Variant[][] = [keys, elites, [...ordinary]];
for (const key of keys) {
  select.add(new Option(key));
  groups.push([key]);
}
for (const action of actions) clip.add(new Option(action));
const s = await studio(mode);
s.canvas.removeAttribute("style");
let time = 0,
  previous = performance.now(),
  paused = false;
play.onclick = () => {
  paused = !paused;
  play.textContent = paused ? "Play" : "Pause";
};
restart.onclick =
  clip.onchange =
  select.onchange =
    () => {
      time = 0;
    };
s.renderer.setAnimationLoop((now) => {
  if (!paused) time += Math.min(0.25, (now - previous) / 1000);
  previous = now;
  s.draw(
    groups[select.selectedIndex] ?? keys,
    actions[clip.selectedIndex] ?? "Idle",
    time,
    night.checked,
    undefined,
    beam.checked,
  );
});
window.addEventListener(
  "pagehide",
  () => {
    s.renderer.setAnimationLoop(null);
    s.dispose();
  },
  { once: true },
);
