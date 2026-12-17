import { type Weapon, weapons } from "../../shared/combat.ts";
import type { Cue } from "./synthesis.ts";

export const speech = { double: 1, triple: 2, multi: 3, bossWave: 4 };
export const clips = [
  ...Object.keys(weapons).flatMap((name) => [`${name}0`, `${name}1`]),
  "reload",
  "insert",
  "chamber",
  "shell",
  ...Object.keys(speech),
];
export const futureSpeech = [
  "quad",
  "rampage",
  "bloodbath",
  "carnage",
  "massacre",
  "annihilation",
  "extinction",
];

export function sampleName(cue: Cue, weapon?: Weapon, variation = 0) {
  if (cue in weapons) return cue + (variation % 2);
  if (cue === "insert" && weapon === "shotgun") return "shell";
  if (cue === "reload" || cue === "insert" || cue === "chamber" || cue in speech) return cue;
}

export class Samples {
  readonly buffers = new Map<string, AudioBuffer>();
  private loading?: Promise<void>;
  private variants = new Map<Cue, number>();

  load(ctx: BaseAudioContext) {
    // Don't wait for I/O on the trigger path or replay missed events.
    this.loading ??= Promise.all(
      clips.map(async (name) => {
        try {
          const response = await fetch(`/audio/${name}.ogg`);
          if (!response.ok) return;
          this.buffers.set(name, await ctx.decodeAudioData(await response.arrayBuffer()));
        } catch {
          /* The procedural patch stays available for this clip. */
        }
      }),
    ).then(() => {});
    return this.loading;
  }

  get(cue: Cue, weapon?: Weapon) {
    const variant = this.variants.get(cue) ?? 0;
    const name = sampleName(cue, weapon, variant);
    if (!name) return;
    if (cue in weapons) {
      this.variants.set(cue, 1 - variant);
      return this.buffers.get(name) ?? this.buffers.get(cue + (1 - variant));
    }
    return this.buffers.get(name);
  }
}
