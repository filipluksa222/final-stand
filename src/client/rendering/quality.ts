export const quality = {
  low: {
    scale: 0.72,
    ceiling: 1,
    shadow: 0,
    distance: 0,
    vegetation: 550,
    particles: 4,
    halos: false,
  },
  medium: {
    scale: 0.9,
    ceiling: 1.25,
    shadow: 1024,
    distance: 24,
    vegetation: 1500,
    particles: 8,
    halos: true,
  },
  high: {
    scale: 1,
    ceiling: 2,
    shadow: 2048,
    distance: 36,
    vegetation: 3000,
    particles: 12,
    halos: true,
  },
};
export type Graphics = keyof typeof quality;
export function preset(value: unknown): Graphics {
  return value === "low" || value === "high" ? value : "medium";
}
export function resolution(mode: Graphics, ratio: number) {
  const { scale, ceiling } = quality[mode];
  return Math.min(ceiling, ratio * scale);
}
