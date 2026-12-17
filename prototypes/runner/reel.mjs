import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Adapted from walker-motion/preview.mjs. Cache repeated cycles once.
export async function reel(shot) {
  const tmp = mkdtempSync(join(tmpdir(), "runner-"));
  const sequence = {
    Idle: [60, 1],
    Walk: [22, 3],
    Run: [14, 6],
    Attack: [22, 2],
    Hit: [14, 2],
    Stunned: [44, 1],
    Death: [34, 1],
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
