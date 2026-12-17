import { chainCalls } from "../../shared/chains.ts";

// Original mono patches. Each layer sweeps from start to end with a filtered noise component.
type Layer = [
  start: number,
  end: number,
  seconds: number,
  noise: number,
  gain: number,
  delay?: number,
];
export const patches = {
  click: [
    [1120, 660, 0.046, 0.33, 0.2],
    [370, 240, 0.067, 0.4, 0.14, 0.012],
  ],
  head: [
    [3200, 240, 0.049, 0.97, 0.53],
    [166, 63, 0.133, 0.29, 0.48],
    [1150, 210, 0.06, 0.93, 0.33, 0.019],
  ],
  headKill: [
    [3600, 310, 0.065, 0.96, 0.54],
    [148, 44, 0.23, 0.22, 0.64],
    [880, 125, 0.135, 0.94, 0.48, 0.04],
  ],
  critical: [
    [2000, 355, 0.106, 0.89, 0.52],
    [287, 90, 0.15, 0.45, 0.46],
  ],
  hurt: [
    [172, 52, 0.23, 0.61, 0.61],
    [780, 138, 0.2, 0.97, 0.4, 0.021],
  ],
  bossHit: [
    [490, 64, 0.24, 0.76, 0.57],
    [101, 43, 0.27, 0.18, 0.45],
  ],
  bossKill: [
    [181, 36, 0.64, 0.51, 0.74],
    [930, 105, 0.4, 0.96, 0.46],
    [112, 33, 0.56, 0.3, 0.15, 0.16],
  ],
  kill: [
    [830, 136, 0.09, 0.95, 0.45],
    [192, 57, 0.21, 0.45, 0.45, 0.03],
  ],
  double: [
    [167, 50, 0.26, 0.31, 0.56],
    [114, 47, 0.31, 0.54, 0.45, 0.11],
  ],
  triple: [
    [191, 48, 0.4, 0.4, 0.55],
    [950, 240, 0.21, 0.93, 0.6, 0.09],
    [110, 42, 0.3, 0.41, 0.52, 0.18],
  ],
  multi: [
    [233, 49, 0.51, 0.53, 0.65],
    [710, 103, 0.43, 0.96, 0.49, 0.11],
    [120, 43, 0.43, 0.21, 0.56, 0.21],
  ],
  start: [[165, 330, 0.42, 0.08, 0.36]],
  firstBlood: [[216, 60, 0.35, 0.3, 0.42]],
  headshot: [[710, 320, 0.14, 0.2, 0.22]],
  bossWave: [
    [112, 31, 1.28, 0.17, 0.57],
    [68, 34, 1.45, 0.12, 0.43, 0.04],
    [71, 207, 1.52, 0.29, 0.29, 0.12],
    [74, 219, 1.52, 0.33, 0.26, 0.12],
    [480, 1530, 1.32, 0.95, 0.18, 0.32],
    [90, 39, 0.71, 0.26, 0.54, 1.55],
  ],
  walker: [[89, 54, 1.08, 0.46, 0.34]],
  runner: [[174, 110, 0.56, 0.64, 0.38]],
  brute: [[70, 37, 1.24, 0.38, 0.45]],
  toxicCall: [[137, 67, 0.88, 0.78, 0.36]],
  boss: [[83, 32, 1.62, 0.49, 0.57]],
  broken: [
    [3700, 180, 0.19, 0.86, 0.61],
    [1230, 600, 0.28, 0.4, 0.37, 0.035],
    [340, 80, 0.22, 0.32, 0.5, 0.06],
  ],
  heart: [
    [92, 46, 0.18, 0.1, 0.42],
    [78, 42, 0.16, 0.14, 0.32, 0.185],
  ],
  wave: [
    [165, 165, 0.35, 0.08, 0.38],
    [220, 220, 0.3, 0.08, 0.32, 0.13],
    [330, 330, 0.49, 0.11, 0.44, 0.27],
    [102, 46, 0.4, 0.4, 0.4, 0.27],
  ],
  insert: [
    [380, 166, 0.14, 0.55, 0.49],
    [2100, 800, 0.07, 0.7, 0.32, 0.026],
  ],
  chamber: [
    [1900, 525, 0.08, 0.7, 0.4],
    [480, 168, 0.123, 0.35, 0.48, 0.042],
  ],
  howl: [
    [234, 410, 1.3, 0.28, 0.086, 0.2],
    [408, 225, 1.7, 0.18, 0.072, 1.1],
  ],
  pistol: [
    [2580, 720, 0.055, 0.75, 0.47],
    [234, 90, 0.16, 0.31, 0.36, 0.008],
    [1620, 580, 0.06, 0.62, 0.22, 0.063],
    [420, 65, 0.18, 0.55, 0.72],
    [1450, 300, 0.04, 0.8, 0.42],
  ],
  smg: [
    [3350, 620, 0.038, 0.82, 0.54],
    [720, 190, 0.075, 0.55, 0.35, 0.026],
    [550, 115, 0.095, 0.64, 0.65],
    [1200, 850, 0.03, 0.35, 0.32, 0.022],
  ],
  ar: [
    [165, 59, 0.21, 0.4, 0.36],
    [1480, 250, 0.14, 0.9, 0.28, 0.067],
    [300, 80, 0.16, 0.48, 0.7],
    [2400, 160, 0.07, 0.87, 0.6],
  ],
  shotgun: [
    [4100, 130, 0.145, 0.92, 0.89],
    [295, 52, 0.37, 0.64, 0.65, 0.012],
    [1600, 122, 0.36, 0.95, 0.42, 0.089],
    [145, 34, 0.45, 0.45, 0.9],
    [750, 90, 0.32, 0.96, 0.85],
    [530, 130, 0.14, 0.95, 0.48, 0.13],
  ],
  lmg: [
    [125, 42, 0.29, 0.37, 0.6],
    [2300, 360, 0.11, 0.88, 0.44],
    [532, 243, 0.12, 0.55, 0.32, 0.076],
    [170, 53, 0.21, 0.42, 0.8],
    [850, 240, 0.12, 0.87, 0.65, 0.023],
  ],
  sniper: [
    [4300, 215, 0.12, 0.82, 0.69],
    [900, 130, 0.38, 0.85, 0.39, 0.093],
    [2700, 145, 0.085, 0.6, 0.77],
    [185, 30, 0.63, 0.4, 0.85],
    [460, 110, 0.37, 0.87, 0.45, 0.17],
  ],
  reload: [
    [850, 320, 0.09, 0.75, 0.53],
    [510, 170, 0.12, 0.55, 0.48, 0.04],
  ],
  swap: [
    [230, 450, 0.15, 0.85, 0.45],
    [670, 440, 0.07, 0.4, 0.36, 0.1],
  ],
  empty: [[1750, 510, 0.055, 0.38, 0.35]],
  melee: [
    [850, 180, 0.18, 0.95, 0.37, 0.05],
    [140, 500, 0.24, 0.98, 0.44],
  ],
  impact: [
    [155, 42, 0.19, 0.53, 0.73],
    [360, 90, 0.1, 0.87, 0.5],
  ],
  hit: [
    [460, 92, 0.088, 0.87, 0.4],
    [170, 78, 0.085, 0.31, 0.2],
  ],
  death: [
    [195, 48, 0.46, 0.38, 0.45],
    [154, 32, 0.39, 0.66, 0.42, 0.08],
  ],
  frag: [
    [110, 26, 0.88, 0.4, 0.95],
    [450, 50, 0.72, 0.95, 0.94],
  ],
  incendiary: [[280, 63, 0.56, 0.85, 0.73]],
  burn: [
    [170, 300, 0.65, 0.99, 0.38],
    [680, 160, 0.07, 0.7, 0.26, 0.23],
  ],
  shock: [
    [1800, 120, 0.34, 0.23, 0.48],
    [190, 1200, 0.25, 0.48, 0.38, 0.04],
  ],
  toxic: [
    [350, 740, 0.18, 0.37, 0.28],
    [220, 540, 0.29, 0.43, 0.3, 0.11],
  ],
  claw: [[245, 74, 0.28, 0.62, 0.56]],
  shuffle: [[100, 53, 0.21, 0.81, 0.29]],
  warning: [
    [146, 290, 0.8, 0.08, 0.42],
    [150, 296, 0.8, 0.07, 0.36],
    [216, 410, 0.54, 0.11, 0.39, 0.36],
  ],
  slam: [
    [95, 28, 0.76, 0.31, 0.95],
    [260, 34, 0.5, 0.75, 0.72, 0.06],
  ],
  step: [
    [910, 205, 0.12, 0.95, 0.14, 0.026],
    [140, 60, 0.13, 0.8, 0.29],
  ],
  sprint: [
    [119, 44, 0.16, 0.63, 0.4],
    [310, 110, 0.1, 0.9, 0.22, 0.04],
  ],
  dodge: [
    [780, 300, 0.24, 1, 0.18],
    [260, 100, 0.34, 1, 0.31, 0.045],
    [86, 43, 0.17, 0.88, 0.39, 0.19],
  ],
  down: [[360, 65, 0.66, 0.14, 0.45]],
  revive: [
    [330, 440, 0.4, 0.03, 0.34],
    [660, 660, 0.48, 0.02, 0.28, 0.18],
  ],
  self: [
    [220, 440, 0.24, 0.08, 0.4],
    [550, 660, 0.34, 0.03, 0.32, 0.13],
    [880, 880, 0.53, 0.02, 0.28, 0.29],
  ],
  pickup: [[540, 940, 0.13, 0.04, 0.25]],
  bought: [
    [660, 660, 0.13, 0.02, 0.3],
    [990, 990, 0.21, 0.02, 0.28, 0.08],
  ],
  rejected: [
    [210, 170, 0.17, 0.1, 0.37],
    [155, 132, 0.18, 0.06, 0.34, 0.12],
  ],
  count: [[740, 740, 0.17, 0.015, 0.32]],
  complete: [
    [330, 330, 0.52, 0, 0.32],
    [495, 495, 0.49, 0, 0.27, 0.15],
    [660, 660, 0.7, 0, 0.27, 0.3],
  ],
  over: [
    [220, 110, 1.3, 0.05, 0.38],
    [165, 82, 1.5, 0.04, 0.36, 0.25],
  ],
  bird: [
    [1800, 2400, 0.18, 0.02, 0.09],
    [2160, 1640, 0.21, 0.02, 0.07, 0.23],
  ],
  owl: [
    [380, 305, 0.53, 0.05, 0.13],
    [330, 290, 0.8, 0.03, 0.11, 0.64],
  ],
} satisfies Record<string, Layer[]>;
export type Cue = keyof typeof patches | keyof typeof import("../../shared/chains.ts").chainCalls;
export type Bed = "day" | "night" | "pulse" | "tension" | "menu" | "rest";
const rate = 22050;
const tau = Math.PI * 2;
export function synth(ctx: BaseAudioContext, name: Cue | Bed) {
  const layers: Layer[] =
    name in patches
      ? patches[name as keyof typeof patches]
      : name in chainCalls
        ? patches.multi
        : [];
  const forest = name === "day" || name === "night";
  const duration = forest
    ? name === "day"
      ? 19
      : 23
    : layers.length
      ? Math.max(...layers.map((l) => l[2] + (l[5] ?? 0)))
      : 8;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * duration), rate);
  const data = buffer.getChannelData(0);
  let seed = 391;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2147483648;
  }
  for (const [from, to, length, mix, volume, delay = 0] of layers) {
    let low = 0,
      phase = 0;
    const call = ["walker", "runner", "brute", "toxicCall", "boss"].includes(name);
    for (let i = 0; i < length * rate; i++) {
      const t = i / rate,
        u = t / length;
      low += Math.min(1, from / 1300) * (noise() - low);
      const tone = Math.sin(tau * t * (from + ((to - from) * u) / 2));
      const index = i + Math.floor(delay * rate);
      if (call) {
        // Rough voiced harmonics with a slower subharmonic and irregular breath.
        const tremor = name === "toxicCall" ? 21 : name === "runner" ? 12 : 5;
        const flutter = Math.sin(tau * t * tremor + 3 * Math.sin(13 * t));
        phase += (tau * (from + (to - from) * u) * (1 + 0.07 * flutter + 0.09 * low)) / rate;
        const throat =
          Math.sin(phase) +
          0.56 * Math.sin(2 * phase) +
          0.41 * Math.sin(4 * phase) +
          0.35 * Math.sin(phase * 0.49);
        data[index] =
          volume *
          Math.sin(Math.PI * u) ** 2 *
          (0.78 + 0.22 * flutter) *
          Math.tanh(throat + low * mix * 8);
        continue;
      }
      if (name === "bossWave" && to > from) {
        // Swell the dissonant rising pair and noise into the final impact.
        data[index] =
          (data[index] ?? 0) +
          volume * u ** 2 * Math.min(1, (1 - u) * 12) * (tone * (1 - mix) + low * mix);
        continue;
      }
      data[index] =
        (data[index] ?? 0) +
        volume *
          (name === "dodge" ? Math.sin(Math.PI * u) ** 2 : Math.min(1, t * 800) * (1 - u) ** 3) *
          (tone * (1 - mix) + low * mix * 1.8);
    }
  }
  if (forest) {
    // Continue the low-pass noise past the loop, folding its tail over the opening.
    // The sample preceding the seam and the first sample are consecutive filter outputs.
    const overlap = 2 * rate;
    let air = 0,
      wind = 0;
    for (let i = 0; i < data.length + overlap; i++) {
      const t = i / rate;
      air += (noise() - air) * (name === "day" ? 0.049 : 0.023);
      wind += (noise() - wind) * 0.004;
      const gust = 0.72 + 0.17 * Math.sin(0.73 * t) + 0.11 * Math.sin(1.47 * t);
      const value =
        gust * (air * 0.089 + wind * 0.33) +
        (name === "night" ? 0.012 * Math.sin(tau * 61 * t + 1.6 * Math.sin(t)) : 0);
      if (i < data.length) data[i] = value;
      else {
        const j = i - data.length,
          angle = (Math.PI * j) / (2 * overlap);
        data[j] = (data[j] ?? 0) * Math.sin(angle) + value * Math.cos(angle);
      }
    }
    return buffer;
  }
  if (!layers.length) {
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const sine = (hz: number) => Math.sin(tau * hz * t);
      const swell = 0.68 + 0.22 * sine(0.125) + 0.1 * sine(0.375);
      const fade = Math.min(1, t * 5, (duration - t) * 5);
      if (name === "menu" || name === "rest") {
        const note =
          (name === "menu" ? [220, 261.63, 246.94, 164.81] : [164.81, 196, 146.83, 130.81])[
            Math.floor(t / 2)
          ] ?? 110;
        const u = t % 2;
        data[i] =
          fade *
          (swell * 0.058 * (sine(55) + sine(82.5)) +
            0.105 * Math.min(1, u * 7) * Math.exp(-u * 2) * (sine(note) + 0.3 * sine(note * 2.01)));
      } else {
        const boss = name === "tension";
        const beat = t % (boss ? 0.25 : 0.5);
        const hit = Math.min(1, beat * 90) * Math.exp(-beat * (boss ? 22 : 14));
        const bass = [55, 55, 65.41, 49, 55, 82.41, 73.42, 49][Math.floor(t)] ?? 55;
        const off = t % 0.25;
        const rhythm =
          Math.min(1, off * 200) * Math.exp(-off * 34) * (0.11 * noise() + 0.095 * sine(bass * 4));
        data[i] =
          fade *
          (rhythm +
            (boss
              ? 0.095 * hit * (sine(bass * 3) + noise() * 0.3) + 0.038 * swell * sine(113)
              : 0.22 * hit * sine(bass) + 0.072 * swell * (sine(110) + 0.6 * sine(164.75))));
      }
    }
  }
  return buffer;
}
