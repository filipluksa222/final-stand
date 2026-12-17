import { type Weapon, weapons } from "../../shared/combat.ts";
import type { Position } from "../../shared/world.ts";
import { announcementPriority, Samples } from "./samples.ts";
import { type Bed, type Cue, synth } from "./synthesis.ts";

export const channels = ["weapons", "enemies", "music", "environment", "interface"] as const;
export type Bus = (typeof channels)[number];
export const volumes = ["master", ...channels] as const;
export const defaults = {
  master: 70,
  weapons: 78,
  enemies: 80,
  music: 48,
  environment: 68,
  interface: 75,
  muted: false,
};
export type Levels = typeof defaults;
export function levels(raw: unknown): Levels {
  const values = { ...defaults };
  if (raw && typeof raw === "object") {
    for (const key of volumes) {
      const n = Reflect.get(raw, key);
      if (Number.isInteger(n) && n >= 0 && n <= 100) values[key] = n;
    }
    values.muted = Reflect.get(raw, "muted") === true;
  }
  return values;
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  priority: number;
  owner?: string;
  shot?: boolean;
  reload?: boolean;
  spoken?: number;
  bus: Bus;
  target?: number;
  position?: Position;
}
const limits: Record<Bus, number> = {
  weapons: 7,
  enemies: 5,
  music: 2,
  environment: 4,
  interface: 3,
};
export const voiceLimit = 16;
export class Mixer {
  private samples = new Samples();
  private ctx?: AudioContext;
  private buses = new Map<keyof Omit<Levels, "muted">, GainNode>();
  private cache = new Map<Cue | Bed, AudioBuffer>();
  private voices = new Set<Voice>();
  private beds = new Map<Bed, Voice>();
  private listener: Position = { x: 0, z: 0 };
  private yaw = 0;
  private settings = defaults;
  private factory: () => AudioContext;
  constructor(factory = () => new AudioContext()) {
    this.factory = factory;
  }

  resources() {
    const bytes = (buffers: Iterable<AudioBuffer>) =>
      Array.from(buffers).reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0);
    return {
      decoded: this.samples.buffers.size,
      decodedBytes: bytes(this.samples.buffers.values()),
      patchBytes: bytes(this.cache.values()),
    };
  }
  counts() {
    return { voices: this.voices.size, beds: this.beds.size, buffers: this.cache.size };
  }
  unlock() {
    try {
      if (!this.ctx || this.ctx.state === "closed") {
        this.stop();
        this.buses.clear();
        const ctx = this.factory();

        this.ctx = ctx;
        if (typeof ctx.decodeAudioData === "function") void this.samples.load(ctx);
        ctx.onstatechange = () => {
          if (ctx === this.ctx && ctx.state !== "running") this.stop();
        };
        const master = ctx.createGain();
        const limiter = ctx.createWaveShaper();
        limiter.curve = Float32Array.from(
          { length: 1025 },
          (_, i) => 0.94 * Math.tanh((i - 512) / 480),
        );
        master.connect(limiter).connect(ctx.destination);
        this.buses.set("master", master);
        for (const bus of channels) {
          const node = ctx.createGain();
          node.connect(master);
          this.buses.set(bus, node);
        }
        this.configure(this.settings);
      }
      if (this.ctx.state !== "running") void this.ctx.resume().catch(() => this.stop());
    } catch {
      this.stop();
    }
  }
  configure(settings: Levels) {
    this.settings = settings;
    try {
      for (const [bus, node] of this.buses)
        node.gain.value = bus === "master" && settings.muted ? 0 : settings[bus] / 100;
      if (settings.muted || !settings.master) this.stop();
      else {
        for (const voice of this.voices) if (!settings[voice.bus]) this.remove(voice);
        for (const [name, bed] of this.beds)
          if (!settings[bed.bus]) {
            this.remove(bed);
            this.beds.delete(name);
          }
      }
    } catch {
      this.stop();
    }
  }
  listen(position: Position, yaw: number) {
    this.listener = position;
    this.yaw = yaw;
    try {
      for (const v of this.voices) if (v.position) this.spatial(v, v.position);
    } catch {
      this.stop();
    }
  }
  private spatial(v: Voice, p: Position) {
    const dx = p.x - this.listener.x,
      dz = p.z - this.listener.z,
      d = Math.hypot(dx, dz);
    v.pan.pan.value = Math.max(
      -1,
      Math.min(1, (dx * Math.cos(this.yaw) + dz * Math.sin(this.yaw)) / Math.max(3, d)),
    );
    v.gain.gain.value = 1 / (1 + (d / 9) ** 2);
  }
  private remove(v: Voice) {
    this.voices.delete(v);
    v.source.onended = null;
    try {
      v.source.stop();
    } catch {
      /* Already ended or failed to start. */
    }
    v.source.disconnect();
    v.gain.disconnect();
    v.pan.disconnect();
  }
  fadeTitle() {
    const bed = this.beds.get("menu");
    if (bed && this.ctx) {
      bed.target = 0;
      bed.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
  }
  stop(fade = false) {
    for (const v of this.voices) this.remove(v);
    for (const [name, v] of this.beds) {
      if (fade && this.ctx?.state === "running") {
        const now = this.ctx.currentTime;
        v.target = undefined;
        v.gain.gain.setTargetAtTime(0, now, 0.11);
        v.source.onended = () => {
          if (this.beds.get(name) === v) this.beds.delete(name);
          this.remove(v);
        };
        v.source.stop(now + 0.65);
      } else {
        this.remove(v);
        this.beds.delete(name);
      }
    }
  }
  private start(
    ctx: AudioContext,
    name: Cue | Bed,
    bus: Bus,
    loop: boolean,
    priority: number,
    position?: Position,
    weapon?: Weapon,
  ): Voice {
    let buffer =
      (!loop ? this.samples.get(name as Cue, weapon) : undefined) ?? this.cache.get(name);
    if (!buffer) {
      buffer = synth(ctx, name);
      this.cache.set(name, buffer);
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    const voice = { source, gain, pan, bus, priority, position };
    try {
      source.loop = loop;
      source.buffer = buffer;
      if (loop) gain.gain.value = 0;
      else {
        source.onended = () => this.remove(voice);
        if (position) this.spatial(voice, position);
        if (bus !== "interface") source.playbackRate.value = 0.965 + Math.random() * 0.07;
      }
      const destination = this.buses.get(bus);
      if (!destination) throw Error("Audio bus unavailable");
      source.connect(gain).connect(pan).connect(destination);
      source.start();
      return voice;
    } catch (error) {
      this.remove(voice);
      throw error;
    }
  }
  cancelReload(owner: string) {
    for (const v of this.voices) if (v.reload && v.owner === owner) this.remove(v);
  }
  play(
    name: Cue,
    bus: Bus,
    position?: Position,
    priority = 2,
    rate = 1,
    owner?: string,
    weapon?: Weapon,
  ) {
    const ctx = this.ctx;
    if (
      ctx?.state !== "running" ||
      this.settings.muted ||
      !this.settings.master ||
      !this.settings[bus]
    )
      return;
    const distance = position
      ? Math.hypot(position.x - this.listener.x, position.z - this.listener.z)
      : 0;
    if (distance > 45) return;
    const shot = name in weapons;
    const spoken =
      name in announcementPriority
        ? announcementPriority[name as keyof typeof announcementPriority]
        : undefined;
    const rank = spoken ? 6 + spoken : priority - distance / 45;
    // Keep at most three report tails per shooter. Leave room for the other player.
    let tails = 0,
      oldest: Voice | undefined;
    for (const v of this.voices) {
      if (spoken && v.spoken) {
        if (v.spoken >= spoken) return;
        this.remove(v);
      }
      if (shot && owner && v.shot && v.owner === owner) {
        tails++;
        oldest ??= v;
      }
    }
    if (tails >= 3 && oldest) this.remove(oldest);
    let count = 0,
      weakest: Voice | undefined,
      same: Voice | undefined;
    for (const v of this.voices) {
      if (!weakest || v.priority < weakest.priority) weakest = v;
      if (v.bus === bus) {
        count++;
        if (!same || v.priority < same.priority) same = v;
      }
    }
    const victim =
      count >= limits[bus] ? same : this.voices.size >= voiceLimit ? weakest : undefined;
    try {
      if (victim) {
        if (victim.priority > rank || (victim.priority === rank && !shot)) return;
        this.remove(victim);
      }
      const voice = this.start(ctx, name, bus, false, rank, position, weapon);
      voice.owner = owner;
      voice.shot = shot;
      voice.spoken = spoken;
      voice.reload = name === "reload" || name === "insert" || name === "chamber";
      this.voices.add(voice);
      voice.source.playbackRate.value *= rate;
      return true;
    } catch {
      this.stop();
    }
  }
  mix(day: number, active: boolean, boss: boolean, menu = false) {
    const ctx = this.ctx;
    if (ctx?.state !== "running" || this.settings.muted || !this.settings.master) return;
    // A rapid replay can arrive before scheduled Game Over fades have ended.
    for (const [name, v] of this.beds)
      if (v.target === undefined || (menu && name !== "menu")) {
        this.remove(v);
        this.beds.delete(name);
      }
    const fade = (name: Bed, bus: Bus, target: number) => {
      let bed = this.beds.get(name);
      if (!bed) {
        if (!target || !this.settings[bus]) return;
        bed = this.start(ctx, name, bus, true, 0);
        this.beds.set(name, bed);
      }
      if (bed.target === target) return;
      bed.target = target;
      bed.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.5);
    };
    try {
      fade("day", "environment", menu ? 0 : day);
      fade("night", "environment", menu ? 0 : 1 - day);
      const title = this.beds.get("menu");
      if (!menu && title) {
        this.beds.delete("menu");
        this.remove(title);
      } else if (menu) fade("menu", "music", 0.88);
      fade("rest", "music", !active && !menu ? 0.68 : 0);
      fade("pulse", "music", active ? (boss ? 0.57 : 0.78) : 0);
      fade("tension", "music", active && boss ? 0.72 : 0);
    } catch {
      this.stop();
    }
  }
}
