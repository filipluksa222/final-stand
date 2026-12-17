import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Adapted from walker-motion/preview.mjs. Cache repeated cycles once.
export async function reel(shot) {
  const tmp = mkdtempSync(join(tmpdir(), "toxic-"));
  const sequence = {
    Idle: [80, 1],
    Walk: [20, 4],
    Run: [16, 5],
    Attack: [36, 2],
    Hit: [16, 2],
    Stunned: [48, 1],
    Death: [44, 1],
  };
  const capture = (clip, frame) => shot("motion", clip, frame);
  try {
    let i = 0;
    function frame(bytes) {
      writeFileSync(join(tmp, `${String(i++).padStart(4, "0")}.jpg`), bytes);
    }
    for (const [name, [frames, repeat]] of Object.entries(sequence)) {
      console.log(name, i);
      const images = [];
      for (let f = 0; f < frames; f++) images.push(await capture(name, f));
      for (let n = 0; n < repeat; n++) images.forEach(frame);
      if (name === "Death") {
        const last = await capture(name, frames);
        for (let n = 0; n < 30; n++) frame(last);
      }
    }
    const ffmpeg = (...args) =>
      execFileSync("ffmpeg", [
        "-loglevel",
        "error",
        "-y",
        "-framerate",
        "24",
        "-i",
        join(tmp, "%04d.jpg"),
        ...args,
      ]);
    ffmpeg(
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-crf",
      "17",
      "-movflags",
      "+faststart",
      "motion.mp4",
    );
    ffmpeg(
      "-filter_complex",
      "fps=12,scale=512:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer",
      "-loop",
      "0",
      "motion.gif",
    );
  } finally {
    rmSync(tmp, { recursive: true });
  }
}

// Review the bite throughout breathing and the strike without rerendering the full reel.
export async function bite(shot) {
  const tmp = mkdtempSync(join(tmpdir(), "toxic-bite-"));
  try {
    let index = 0;
    for (const [clip, frames] of [
      ["Idle", 80],
      ["Attack", 36],
    ]) {
      for (let frame = 0; frame < frames; frame += 2) {
        for (const view of ["mouth", "mouthTurn"]) {
          writeFileSync(join(tmp, `${view}-${index}.jpg`), await shot(view, clip, frame));
        }
        index++;
      }
    }
    const input = (view) => ["-framerate", "12", "-i", join(tmp, `${view}-%d.jpg`)];
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      ...input("mouth"),
      ...input("mouthTurn"),
      "-filter_complex",
      "hstack",
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-crf",
      "17",
      "-movflags",
      "+faststart",
      "bite.mp4",
    ]);
  } finally {
    rmSync(tmp, { recursive: true });
  }
}
