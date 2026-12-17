import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function preview(page) {
  await page.evaluate(async () => {
    const { studio } = await import("./studio.js");
    await studio();
  });
  const tmp = mkdtempSync(join(tmpdir(), "walker-"));
  const sequence = {
    Idle: [72, 1],
    Walk: [20, 3],
    Run: [16, 4],
    Attack: [28, 2],
    Hit: [14, 2],
    Stunned: [48, 1],
    Death: [38, 1],
  };
  const capture = async (clip, frame, still = false) =>
    Buffer.from(
      await page.evaluate((args) => window.shot(...args), [clip, frame, still]),
      "base64",
    );
  try {
    writeFileSync("comparison.png", await capture("Idle", 0, true));
    let i = 0;
    function frame(bytes) {
      writeFileSync(join(tmp, String(i++).padStart(4, "0") + ".jpg"), bytes);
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
      "fps=8,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer",
      "-loop",
      "0",
      "motion.gif",
    );
  } finally {
    rmSync(tmp, { recursive: true });
  }
}
