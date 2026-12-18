import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

process.chdir(import.meta.dirname);
const mode = process.argv[2] ?? "stills";
const server = await createServer({
  root: resolve("../.."),
  configFile: false,
  server: { host: "127.0.0.1", port: 5193, hmr: false },
  optimizeDeps: {
    exclude: ["virtual:walker"],
    entries: ["prototypes/elite-collection/index.html"],
  },
  plugins: [
    {
      name: "mixed-lab",
      transform(code, id) {
        if (id.endsWith("/walker-motion/lab.js")) {
          const source = code
            .slice(0, code.indexOf("window.measure"))
            .replace('import { baseline } from "virtual:walker";', "");
          return `${source}\nexport { graphics, inventory };`;
        }
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(`${server.resolvedUrls.local[0]}prototypes/elite-collection/?${mode}`);
  if (mode === "portrait") {
    await page.waitForFunction(() => window.shot !== undefined);
    for (const view of ["face", "full", "night"]) {
      const data = await page.evaluate((v) => window.shot(v), view);
      writeFileSync(`../walker-motion/elite-${view}.webp`, Buffer.from(data, "base64"));
    }
  } else if (mode === "mixed") {
    await page.waitForFunction(() => window.mixed !== undefined);
    const { image, ...data } = await page.evaluate(() => window.mixed());
    const stats = ["runner", "brute", "toxic"].map((k) =>
      JSON.parse(readFileSync(`../elite-${k}/validation.json`)),
    );
    const total = stats.reduce((v, r) => v + r.triangles, 5892);
    const draws = stats.reduce((v, r) => v + r.materials, 8);
    assert.deepEqual(data.start, data.end);
    assert.equal(data.active.geometries, draws);
    assert.equal(data.active.textures - data.start.textures, 20);
    assert.equal(data.frames.length, 7);
    for (const sample of data.frames) {
      assert.equal(sample.calls, draws);
      assert.equal(sample.triangles, total * 4);
    }
    writeFileSync("mixed.png", Buffer.from(image, "base64"));
    writeFileSync(
      "mixed.json",
      `${JSON.stringify({ browser: browser.version(), ...data }, null, 2)}\n`,
    );
    console.log(data);
  } else {
    await page.waitForFunction(() => window.lineup !== undefined, null, { timeout: 60000 });
    const capture = async (...args) =>
      Buffer.from(await page.evaluate((a) => window.lineup(...a), args), "base64");
    if (mode === "reel") {
      const dir = mkdtempSync(join(tmpdir(), "showcase-"));
      try {
        let n = 0;
        for (const [clip, frames] of Object.entries({
          Idle: 48,
          Walk: 30,
          Run: 30,
          Attack: 28,
          Hit: 12,
          Stunned: 32,
          Death: 36,
        })) {
          console.log(clip, n);
          for (let f = 0; f < frames; f++)
            writeFileSync(join(dir, `${n++}.jpg`), await capture("elite", clip, f * 2));
        }
        execFileSync("ffmpeg", [
          "-loglevel",
          "error",
          "-y",
          "-framerate",
          "12",
          "-i",
          join(dir, "%d.jpg"),
          "-c:v",
          "libx264",
          "-crf",
          "18",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          "showcase.mp4",
        ]);
      } finally {
        rmSync(dir, { recursive: true });
      }
    } else {
      for (const view of ["all", "eyes"].includes(mode)
        ? [mode]
        : ["all", "elite", "walker", "night", "eyes"])
        writeFileSync(`${view}.webp`, await capture(view));
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
