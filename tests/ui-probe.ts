import { chromium } from "@playwright/test";
import { createServer } from "vite";
import type { Preferences } from "../src/client/ui/settings.ts";
import { Simulation } from "../src/server/simulation.ts";
import { economy } from "../src/shared/economy.ts";

const server = await createServer({ server: { host: "127.0.0.1", port: 5191 } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const sim = new Simulation();
  sim.start(["a"], 0);
  const frame = sim.snapshot("bench"),
    me = frame.players.a;
  if (!me) throw Error();
  Object.assign(me.state, economy.station);
  console.log("combat bytes", JSON.stringify(me.combat).length);
  const page = await browser.newPage();
  await page.route("**/src/client/main.ts", (route) =>
    route.fulfill({ body: "", contentType: "application/javascript" }),
  );
  await page.goto("http://127.0.0.1:5191/");
  console.log(
    await page.evaluate(async (frame) => {
      const shopPath = "/src/client/ui/shop.ts",
        runPath = "/src/client/ui/run.ts";
      const { store }: typeof import("../src/client/ui/shop.ts") = await import(shopPath);
      const { showRun }: typeof import("../src/client/ui/run.ts") = await import(runPath);
      const prefs = { language: "en" } as Preferences;
      const storeView = store(
        prefs,
        () => {},
        () => {},
        () => {},
      );
      storeView.show();
      const results = [];
      for (const changes of [false, true]) {
        const samples = [];
        for (let i = 0; i < 1100; i++) {
          const me = frame.players.a;
          if (!me) throw Error();
          if (changes) me.balance++;
          const now = performance.now();
          storeView.update(frame, "a", []);
          showRun(frame, "a", [], prefs);
          if (i >= 100) samples.push(performance.now() - now);
        }
        results.push({
          changes,
          mean: samples.reduce((a, b) => a + b) / samples.length,
          p95: samples.sort((a, b) => a - b)[949],
        });
      }
      return results;
    }, frame),
  );
} finally {
  await browser.close();
  await server.close();
}
