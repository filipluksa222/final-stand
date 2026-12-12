import type { Language } from "../../shared/config.ts";

const en = {
  prototype: "Development prototype",
  hp: "HP",
  armor: "Armor",
  stamina: "Stamina",
  pause: "Paused",
  resume: "Resume",
  settings: "Settings",
  returnMenu: "Return to main menu",
  sensitivity: "Mouse sensitivity",
  fov: "Field of view",
  language: "Language",
  fullscreen: "Fullscreen",
  exitScreen: "Exit fullscreen",
  screenError: "Fullscreen unavailable",
  back: "Back",
  drag: "Drag with the left mouse button to look around",
  controls:
    "WASD · Move    Shift · Sprint    Space · Dodge    RMB · Aim    F · Flashlight    Esc · Pause",
  build: "Development build",
  options: ["Singleplayer", "Co-op Survival", "Spectate", "Statistics", "Settings"],
  notice: "Singleplayer is a movement prototype. Survival is in development.",
  connecting: "Connecting",
  online: "Server online",
  offline: "Server offline",
  incompatible: "Protocol mismatch",
  map: "The Forest Cabin",
  fallback: "3D preview unavailable. Enable WebGL 2 or try another browser.",
};
const hr: typeof en = {
  prototype: "Razvojni prototip",
  hp: "Zdravlje",
  armor: "Oklop",
  stamina: "Izdržljivost",
  pause: "Pauza",
  resume: "Nastavi",
  settings: "Postavke",
  returnMenu: "Povratak na glavni izbornik",
  sensitivity: "Osjetljivost miša",
  fov: "Vidno polje",
  language: "Jezik",
  fullscreen: "Cijeli zaslon",
  exitScreen: "Izađi iz cijelog zaslona",
  screenError: "Cijeli zaslon nije dostupan",
  back: "Natrag",
  drag: "Za okretanje kamere povucite miš držeći lijevu tipku",
  controls:
    "WASD · Kretanje    Shift · Trčanje    Razmaknica · Izmicanje    Desna tipka miša · Ciljanje    F · Svjetiljka    Esc · Pauza",
  build: "Razvojna verzija",
  options: ["Jedan igrač", "Suradničko preživljavanje", "Promatranje", "Statistika", "Postavke"],
  notice: "Način za jednog igrača služi za isprobavanje kretanja. Preživljavanje je u razvoju.",
  connecting: "Povezivanje",
  online: "Poslužitelj je dostupan",
  offline: "Poslužitelj nije dostupan",
  incompatible: "Nepodudarne verzije protokola",
  map: "Šumska koliba",
  fallback: "3D prikaz nije dostupan. Uključite WebGL 2 ili pokušajte s drugim preglednikom.",
};
const labels: Record<Language, typeof en> = { en, hr };
export function translate(locale: string) {
  return locale === "hr" ? labels.hr : labels.en;
}
