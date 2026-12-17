import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { clips, futureSpeech, Samples, sampleName } from "../src/client/audio/samples.ts";
import { type Weapon, weapons } from "../src/shared/combat.ts";

it("ships mono Vorbis clips and keeps future speech out of the loading list", () => {
  for (const clip of [...clips, ...futureSpeech]) {
    const ogg = readFileSync(`public/audio/${clip}.ogg`);
    expect(ogg.toString("ascii", 0, 4)).toBe("OggS");
    expect(ogg[ogg.indexOf("vorbis") + 10]).toBe(1);
  }
  expect(clips).toHaveLength(24);
  expect(futureSpeech).toHaveLength(12);
  for (const name of futureSpeech) expect(clips).not.toContain(name);
  expect(clips).not.toContain("bossWave");
  for (const gun of Object.keys(weapons) as Weapon[]) {
    expect(new Set(Array.from({ length: 100 }, (_, i) => sampleName(gun, gun, i)))).toEqual(
      new Set([`${gun}0`, `${gun}1`]),
    );
  }
  const patterns = (Object.keys(weapons) as Weapon[]).map((gun) =>
    (["reload", "insert", "chamber"] as const).map((stage) => sampleName(stage, gun)).join("/"),
  );
  expect(new Set(patterns).size).toBe(6);
  expect(sampleName("insert", "shotgun")).toBe("shell");
});
it("shares loads and leaves missing and corrupt files to procedural fallback", async () => {
  const bank = new Samples();
  const decode = vi.fn(async () => {
    throw Error("bad data");
  });
  const request = vi.fn(
    async (url: string) => new Response("", { status: url.endsWith("0.ogg") ? 404 : 200 }),
  );
  vi.stubGlobal("fetch", request);
  try {
    const ctx = { decodeAudioData: decode } as unknown as AudioContext;
    await Promise.all([bank.load(ctx), bank.load(ctx)]);
    expect(request).toHaveBeenCalledTimes(clips.length);
    expect(decode).toHaveBeenCalledTimes(clips.length - 6);
    expect(bank.get("ar")).toBeUndefined();
    expect(bank.get("bossWave")).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});
