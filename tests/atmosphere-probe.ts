// Local, isolated real Web Audio and renderer probe. No event hooks in the game bundle.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { Simulation } from "../src/server/simulation.ts";
import { scheduled } from "../src/server/waves.ts";

const sim = new Simulation();
sim.start(["a", "b"], 0);
const base = sim.frame("probe");
base.run.ticks = 360 * 30;
base.enemies = Array.from({ length: 120 }, (_, i) => [
  i + 1,
  scheduled(30, i),
  ((i % 12) - 5.5) * 155,
  1280 - Math.floor(i / 12) * 62,
  3142,
  80,
  "chase",
]);
const directory = "test-results/atmosphere";
mkdirSync(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const server = await createServer({ server: { host: "127.0.0.1", port: 0 }, appType: "custom" });
try {
  await server.listen();
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  await page.route("**/probe.html", (route) =>
    route.fulfill({ contentType: "text/html", body: "<button>Start</button>" }),
  );
  await page.goto(new URL("probe.html", server.resolvedUrls?.local[0]).href);
  await page.getByRole("button").click();
  const path = "/tests/atmosphere-fixture.ts";
  const { recording, ...metrics } = await page.evaluate(
    async ({ path, base }) => {
      const fixture: typeof import("./atmosphere-fixture.ts") = await import(path);
      return fixture.audio(base);
    },
    { path, base },
  );
  writeFileSync(`${directory}/mix.webm`, Buffer.from(recording, "base64"));
  console.log(metrics);
  if (
    metrics.voices > 16 ||
    metrics.beds > 5 ||
    metrics.contexts !== 1 ||
    metrics.sessions.at(-1)?.buffers !== metrics.sessions[0]?.buffers
  )
    throw Error("Audio budget exceeded");
  const presets = process.argv.includes("--audio-only") ? [] : (["low", "high"] as const);
  for (const graphics of presets) {
    const rows = await page.evaluate(
      async ({ path, graphics, base }) => {
        const fixture: typeof import("./atmosphere-fixture.ts") = await import(path);
        return fixture.render(graphics, base);
      },
      { path, graphics, base },
    );
    for (const { image, ...row } of rows) {
      if (image)
        writeFileSync(
          `${directory}/${row.stage}.jpg`,
          Buffer.from(image.slice(image.indexOf(",") + 1), "base64"),
        );
      console.log(JSON.stringify(row));
    }
    const [day, night, beam, dark, emergency, restore] = rows.map((r) => r.meanRgb);
    if (
      !(
        day &&
        night &&
        beam &&
        dark !== undefined &&
        emergency &&
        restore &&
        day > night &&
        beam > night &&
        night > dark &&
        emergency > dark &&
        Math.abs(restore - night) < 0.1
      )
    )
      throw Error("Lighting contrast or restoration failed");
  }
} finally {
  await browser.close();
  await server.close();
}
