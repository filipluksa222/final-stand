import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Adapted from walker-motion/preview.mjs. Cache repeated cycles once.
export async function reel(shot, clips) {
  const tmp = mkdtempSync(join(tmpdir(), "elite-"));
  const sequence = Object.fromEntries(
    ["Idle", "Walk", "Run", "Attack", "Hit", "Stunned", "Death"].map((name) => [
      name,
      [Math.round(clips[name].seconds * 24), { Walk: 3, Run: 4, Attack: 2, Hit: 2 }[name] ?? 1],
    ]),
  );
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
      "20",
      "-movflags",
      "+faststart",
      "motion.mp4",
    );
    ffmpeg(
      "-filter_complex",
      "fps=12,scale=432:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer",
      "-loop",
      "0",
      "motion.gif",
    );
  } finally {
    rmSync(tmp, { recursive: true });
  }
}

export async function bite(shot, clips, impact) {
  const dir = mkdtempSync(join(tmpdir(), "portrait-"));
  try {
    let i = 0;
    for (const name of ["Idle", "Attack"]) {
      const frames = Math.round(clips[name].seconds * 24);
      for (let f = 0; f <= frames; f += 3) {
        const index = name === "Attack" && Math.abs(f - impact) <= 1 ? impact : f;
        writeFileSync(join(dir, `${i++}.jpg`), await shot("bite", name, index));
      }
    }
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      "-framerate",
      "8",
      "-i",
      join(dir, "%d.jpg"),
      "-pix_fmt",
      "yuv420p",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-movflags",
      "+faststart",
      "bite.mp4",
    ]);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
