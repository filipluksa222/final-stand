import type { Language } from "../../shared/config.ts";
import { displayName } from "../../shared/protocol.ts";
import { type Levels, levels } from "../audio/mixer.ts";
import { type FpsLimit, fpsLimit } from "../game/pacing.ts";
import { type Graphics, preset } from "../rendering/quality.ts";
export interface Preferences {
  shake: number;
  performance: boolean;
  audio: Levels;
  graphics: Graphics;
  fpsLimit: FpsLimit;
  language: Language;
  name?: string;
  sensitivity: number;
  fov: number;
}
const key = "final-stand:preferences";

export function preferences(): Preferences {
  const defaults: Preferences = {
    shake: 50,
    performance: false,
    audio: levels(null),
    graphics: "medium",
    fpsLimit: "unlimited",
    language: "en",
    sensitivity: 1,
    fov: 65,
  };
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    if (Number.isInteger(value.shake) && value.shake >= 0 && value.shake <= 100)
      defaults.shake = value.shake;
    defaults.performance = value.performance === true;
    defaults.audio = levels(value.audio);
    defaults.fpsLimit = fpsLimit(value.fpsLimit);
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

// Hide the menu locale during play without changing the saved preference.
export function languageContext(value: Preferences) {
  let playing = false;
  let menu = value.language;
  return {
    settings: {
      ...value,
      get language() {
        return playing ? ("en" as const) : menu;
      },
      set language(next: Language) {
        if (!playing) menu = next;
      },
      toJSON() {
        return { ...this, language: menu };
      },
    },
    gameplay(active: boolean) {
      playing = active;
    },
    get active() {
      return playing;
    },
  };
}

export function save(value: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Keep session settings in memory. */
  }
}
