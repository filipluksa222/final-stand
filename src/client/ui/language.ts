import type { Language } from "../../shared/config.ts";

const en = {
  build: "Development build",
  options: ["Singleplayer", "Co-op Survival", "Spectate", "Statistics", "Settings"],
  notice: "All options are unavailable in this build.",
  connecting: "Connecting",
  online: "Server online",
  offline: "Server offline",
  incompatible: "Protocol mismatch",
  map: "The Forest Cabin",
  fallback: "3D preview unavailable. Enable WebGL 2 or try another browser.",
};
const hr: typeof en = {
  build: "Razvojna verzija",
  options: ["Jedan igrač", "Suradničko preživljavanje", "Promatranje", "Statistika", "Postavke"],
  notice: "Sve su opcije nedostupne u ovoj verziji.",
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
