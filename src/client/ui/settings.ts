import type { Language } from "../../shared/config.ts";
import { displayName } from "../../shared/protocol.ts";
import { type Levels, levels } from "../audio/mixer.ts";
import { type Graphics, preset } from "../rendering/quality.ts";
export interface Preferences {
  performance: boolean;
  audio: Levels;
  graphics: Graphics;
  language: Language;
  name?: string;
  sensitivity: number;
  fov: number;
}
const key = "final-stand:preferences";

export function preferences(): Preferences {
  const defaults: Preferences = {
    performance: false,
    audio: levels(null),
    graphics: "medium",
    language: "en",
    sensitivity: 1,
    fov: 65,
  };
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    defaults.performance = value.performance === true;
    defaults.audio = levels(value.audio);
    defaults.graphics = preset(value.graphics);
    defaults.name = displayName(value.name);
    if (value.language === "hr") defaults.language = "hr";
    if (Number.isFinite(value.sensitivity) && value.sensitivity >= 0.2 && value.sensitivity <= 3)
      defaults.sensitivity = value.sensitivity;
    if (Number.isInteger(value.fov) && value.fov >= 50 && value.fov <= 90) defaults.fov = value.fov;
  } catch {
    /* Blocked storage or invalid data leaves usable defaults. */
  }
  return defaults;
}

export function save(value: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Keep session settings in memory. */
  }
}
