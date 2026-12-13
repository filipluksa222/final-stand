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
  pistol: [
    [420, 65, 0.18, 0.55, 0.72],
    [1450, 300, 0.04, 0.8, 0.42],
  ],
  smg: [
    [550, 115, 0.095, 0.64, 0.65],
    [1200, 850, 0.03, 0.35, 0.32, 0.022],
  ],
  ar: [
    [300, 80, 0.16, 0.48, 0.7],
    [2400, 160, 0.07, 0.87, 0.6],
  ],
  shotgun: [
    [145, 34, 0.45, 0.45, 0.9],
    [750, 90, 0.32, 0.96, 0.85],
    [530, 130, 0.14, 0.95, 0.48, 0.13],
  ],
  lmg: [
    [170, 53, 0.21, 0.42, 0.8],
    [850, 240, 0.12, 0.87, 0.65, 0.023],
  ],
  sniper: [
    [2700, 145, 0.085, 0.6, 0.77],
    [185, 30, 0.63, 0.4, 0.85],
    [460, 110, 0.37, 0.87, 0.45, 0.17],
  ],
  reload: [
    [850, 320, 0.09, 0.75, 0.53],
    [510, 170, 0.15, 0.55, 0.58, 0.21],
    [950, 670, 0.06, 0.65, 0.4, 0.29],
  ],
  swap: [
    [230, 450, 0.15, 0.85, 0.45],
    [670, 440, 0.07, 0.4, 0.36, 0.1],
  ],
  empty: [[1750, 510, 0.055, 0.38, 0.35]],
  melee: [[140, 500, 0.24, 0.98, 0.44]],
  impact: [
    [155, 42, 0.19, 0.53, 0.73],
    [360, 90, 0.1, 0.87, 0.5],
  ],
  hit: [[1060, 620, 0.07, 0.23, 0.31]],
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
  step: [[140, 60, 0.13, 0.8, 0.29]],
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
export type Cue = keyof typeof patches;
export type Bed = "day" | "night" | "pulse" | "tension";
const rate = 22050;
const tau = Math.PI * 2;
export function synth(ctx: BaseAudioContext, name: Cue | Bed) {
  const layers: Layer[] = name in patches ? patches[name as Cue] : [];
  const duration = layers.length ? Math.max(...layers.map((l) => l[2] + (l[5] ?? 0))) : 8;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * duration), rate);
  const data = buffer.getChannelData(0);
  let seed = 391;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2147483648;
  }
  for (const [from, to, length, mix, volume, delay = 0] of layers) {
    let low = 0;
    for (let i = 0; i < length * rate; i++) {
      const t = i / rate,
        u = t / length;
      low += Math.min(1, from / 1300) * (noise() - low);
      const tone = Math.sin(tau * t * (from + ((to - from) * u) / 2));
      const index = i + Math.floor(delay * rate);
      data[index] =
        (data[index] ?? 0) +
        volume *
          (name === "dodge" ? Math.sin(Math.PI * u) ** 2 : Math.min(1, t * 800) * (1 - u) ** 3) *
          (tone * (1 - mix) + low * mix * 1.8);
    }
  }
  if (!layers.length) {
    let wind = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      const sine = (hz: number) => Math.sin(tau * hz * t);
      const swell = 0.68 + 0.22 * sine(0.125) + 0.1 * sine(0.375);
      wind += (noise() - wind) * (name === "day" ? 0.065 : 0.018);
      const fade = Math.min(1, t * 5, (duration - t) * 5);
      if (name === "day") data[i] = fade * swell * wind * 0.44;
      else if (name === "night")
        data[i] = fade * swell * (wind * 0.51 + 0.042 * sine(73) + 0.028 * sine(75));
      else {
        const boss = name === "tension";
        const beat = t % (boss ? 0.25 : 0.5);
        const hit = Math.min(1, beat * 90) * Math.exp(-beat * (boss ? 22 : 14));
        const bass = t < 4 ? 55 : 49;
        data[i] =
          fade *
          (boss
            ? 0.095 * hit * (sine(bass * 3) + noise() * 0.3) + 0.038 * swell * sine(113)
            : 0.22 * hit * sine(bass) + 0.072 * swell * (sine(110) + 0.6 * sine(164.75)));
      }
    }
  }
  return buffer;
}
