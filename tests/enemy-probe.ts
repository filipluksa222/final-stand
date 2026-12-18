import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const directory = "test-results/enemies";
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
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type())) console.log(m.text().slice(0, 2000));
  });
  await page.route("**/probe.html", (route) =>
    route.fulfill({ contentType: "text/html", body: "<body></body>" }),
  );
  await page.goto(new URL("probe.html", server.resolvedUrls?.local[0]).href);
  const result = await page.evaluate(async (path) => {
    const fixture: typeof import("./enemy-fixture.ts") = await import(path);
    const s = await fixture.studio();
    const shots: Record<string, string> = {};
    const metrics: Record<string, object> = {};
    function capture(name: string, ...args: Parameters<typeof s.draw>) {
      metrics[name] = s.draw(...args);
      shots[name] = s.canvas.toDataURL("image/jpeg", 0.94).split(",")[1] ?? "";
    }
    capture("all", s.keys, "Idle", 0);
    capture("elite", s.elites, "Idle", 0);
    capture("night", s.elites, "Idle", 0.4, true);
    capture("eyes5", s.elites, "Walk", 0.2, true, 5);
    capture("eyes10", s.elites, "Walk", 0.2, true, 10);
    capture("beam", s.elites, "Idle", 0.4, true, 5, true);
    capture("outline", ["walker"], "Attack", 0.57, false, 3, false, true);
    for (const action of s.actions)
      capture(action, s.keys, action, action === "Death" ? 0.65 : 0.28);
    capture("toxic-contract", ["toxic"], "Death", 0.56, false, 2.4);
    capture("toxic-fall", ["toxic"], "Death", 1.3, false, 2.7);
    const inventory = s.inventory();
    const resources = performance
      .getEntriesByType("resource")
      .filter((e) => e.name.endsWith(".glb"))
      .map((entry) => {
        const e = entry as PerformanceResourceTiming;
        return [e.name.split("/").pop(), e.encodedBodySize, e.transferSize, e.duration];
      });
    return { shots, metrics, inventory, resources, load: s.load, end: s.dispose() };
  }, "/tests/enemy-fixture.ts");
  const { shots, ...info } = result;
  for (const [key, data] of Object.entries(shots))
    writeFileSync(`${directory}/${key}.jpg`, Buffer.from(data, "base64"));
  console.log(JSON.stringify(info));
  if (process.argv.includes("--movie")) {
    const frames = await page.evaluate(async (path) => {
      const fixture: typeof import("./enemy-fixture.ts") = await import(path);
      const s = await fixture.studio("medium", undefined, 960);
      const frames = [];
      for (const [action, length] of [
        ["Idle", 7],
        ["Walk", 12],
        ["Run", 12],
        ["Attack", 18],
        ["Hit", 7],
        ["Stunned", 10],
        ["Death", 22],
      ] as const) {
        for (let i = 0; i < length; i++) {
          s.draw(s.keys, action, i / 10);
          frames.push(s.canvas.toDataURL("image/jpeg", 0.92).split(",")[1] ?? "");
        }
      }
      s.dispose();
      return frames;
    }, "/tests/enemy-fixture.ts");
    for (const [i, data] of frames.entries())
      writeFileSync(`${directory}/${String(i).padStart(3, "0")}.jpg`, Buffer.from(data, "base64"));
  }
} finally {
  await browser.close();
  await server.close();
}
