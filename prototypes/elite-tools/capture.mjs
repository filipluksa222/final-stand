import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

export async function capture(url, kind, impact) {
  const dir = fileURLToPath(new URL(".", url));
  process.chdir(dir);
  const mode = process.argv[2] ?? "stills";
  // Use the original allocation inventory, readback and disposal path. The
  // production baseline is deliberately unavailable in this Elite-only lab.
  const eliteLab = {
    name: "elite-lab",
    transform(code, id) {
      if (!id.endsWith("/walker-motion/lab.js")) return;
      const source = code
        .replace(
          'import { baseline } from "virtual:walker";',
          'const baseline=()=>{throw Error("Elite only")};',
        )
        .replace(
          "const expected = { ordinary: 5072, elite: 5892 };",
          "const expected = { elite: " +
            JSON.parse(readFileSync("validation.json")).triangles +
            " };",
        )
        .replace("model.update(i / 60);", 'model.update(i / 60, "Run");');
      if (source.includes("virtual:walker") || !source.includes('model.update(i / 60, "Run")'))
        throw Error("Review Walker lab adapter");
      return source;
    },
  };
  const server = await createServer({
    root: resolve(dir, "../.."),
    configFile: false,
    plugins: [eliteLab],
    optimizeDeps: { exclude: ["virtual:walker"], entries: [`prototypes/elite-${kind}/index.html`] },
    server: { host: "127.0.0.1", port: 5193, hmr: false },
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
    await page.goto(
      `${server.resolvedUrls.local[0]}prototypes/elite-${kind}/${["measure", "reel", "bite"].includes(mode) ? `?${mode}` : ""}`,
    );
    if (mode === "measure") {
      await page.waitForFunction(() => window.measure !== undefined);
      const results = [];
      for (const [preset, count] of [
        ["high", 1],
        ["low", 16],
      ]) {
        const { image, ...r } = await page.evaluate(
          (args) => window.measure(...args),
          [preset, "elite", count, 8],
        );
        if (
          r.calls !== 7 ||
          r.triangles !== JSON.parse(readFileSync("validation.json", "utf8")).triangles * count ||
          r.end.geometries !== r.start.geometries ||
          r.end.textures !== r.start.textures
        )
          throw Error(JSON.stringify(r));
        if (image)
          writeFileSync(resolve(dir, "instance.png"), Buffer.from(image.split(",")[1], "base64"));
        console.log(r);
        results.push(r);
      }
      writeFileSync(
        "measurements.json",
        `${JSON.stringify({ browser: browser.version(), clip: "Run", results }, null, 2)}\n`,
      );
    } else {
      await page.waitForFunction(() => window.shot !== undefined, null, { timeout: 45000 });
      const shot = async (...args) =>
        Buffer.from(await page.evaluate((a) => window.shot(...a), args), "base64");
      if (mode === "bite") {
        const { bite } = await import("./reel.mjs");
        await bite(shot, JSON.parse(readFileSync("validation.json")).clips, impact);
      } else if (mode === "reel") {
        const { reel } = await import("./reel.mjs");
        await reel(shot, JSON.parse(readFileSync("validation.json")).clips);
      } else {
        for (const view of ["mouth", "mouthTurn", "mouthSide"])
          for (const [clip, f] of [
            ["Idle", 0],
            ["Attack", impact],
          ])
            writeFileSync(`${view}-${clip}.webp`, await shot(view, clip, f));
        if (mode !== "mouth") {
          for (const view of [
            "comparison",
            "full",
            "three-quarter",
            "face",
            "front",
            "side",
            ...(mode === "eyes" ? [] : ["rear"]),
            "night",
          ])
            writeFileSync(`${view}.webp`, await shot(view));
        }
      }
    }
    if (errors.length) throw Error(errors.join("\n"));
  } finally {
    await browser.close();
    await server.close();
  }
}
