import { type Weapon, weapons } from "../../shared/combat.ts";
import type { Cue } from "./synthesis.ts";

export const speech = {
  headshot: 1,
  start: 2,
  firstBlood: 3,
  double: 4,
  triple: 5,
  multi: 6,
  dominating: 7,
  rampage: 8,
  unstoppable: 9,
  annihilation: 10,
  eradication: 11,
  finalStand: 12,
  complete: 13,
  over: 15,
};
// The procedural warning occupies the same exclusive slot as speech.
export const announcementPriority = { ...speech, bossWave: 14 };
export const clips = [
  ...Object.keys(weapons).flatMap((name) => [`${name}0`, `${name}1`]),
  "reload",
  "insert",
  "chamber",
  "shell",
  ...Object.keys(speech),
];
export const futureSpeech = [
  "targetLocked",
  "lastManStanding",
  "objectiveCompleted",
  "missionFailed",
  "missionAccomplished",
  "targetSecured",
];

// Shared mechanical cuts give each weapon a different removal, seat and lock pattern.
const actions = {
  pistol: { reload: "reload", insert: "insert", chamber: "chamber" },
  smg: { reload: "insert", insert: "reload", chamber: "chamber" },
  ar: { reload: "reload", insert: "chamber", chamber: "insert" },
  shotgun: { reload: "insert", insert: "shell", chamber: "chamber" },
  lmg: { reload: "chamber", insert: "reload", chamber: "insert" },
  sniper: { reload: "reload", insert: "shell", chamber: "chamber" },
} as const;

export function sampleName(cue: Cue, weapon?: Weapon, variation = 0) {
  if (cue in weapons) return cue + (variation % 2);
  if (cue === "reload" || cue === "insert" || cue === "chamber")
    return weapon ? actions[weapon][cue] : cue;
  if (cue in speech) return cue;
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
