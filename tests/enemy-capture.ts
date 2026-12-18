// Controlled-clock companion to visual-benchmark. Stage only on an isolated server.
// Run after the production build. Encode the resulting JPEG sequence at 10 fps.
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sirv from "sirv";
import { createApp } from "../src/server/server.ts";
import { Simulation } from "../src/server/simulation.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { createWalker } from "../src/server/walkers.ts";
import { balance } from "../src/server/waves.ts";
import { temporary } from "./profiles.ts";

const directory = "test-results/gameplay";
mkdirSync(directory, { recursive: true });
const temp = temporary();
let now = 0;
const rules = { ...balance, spawnInterval: 900, combatRandom: () => 0.5 };
const app = createApp(
  sirv("dist/client", { etag: true }),
  new JsonStorage(temp.directory),
  () => now,
  rules,
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const start = Simulation.prototype.start;
let current: Simulation | undefined;
let single: (typeof cast)[number] | undefined;
const cast = ["walker", "runner", "brute", "toxic"] as const;
Simulation.prototype.start = function (...args) {
  start.apply(this, args);
  current = this;
  const { active, run } = this.waves;
  run.ticks = 75 * 30;
  active.length = 0;
  const line = single ? [single] : rules.firstWave === 10 ? (["boss", ...cast] as const) : cast;
  for (const [i, type] of line.entries()) {
    const x = single ? 1.65 : type === "boss" ? 0.95 : ([-2.8, 2.65, 4.5, 1.05, -2.95][i] ?? 0);
    const e = createWalker(
      i + 1,
      { x, z: single ? 9.35 : type === "runner" ? 6.85 : 7.55 },
      0,
      type,
    );
    e.yaw = Math.atan2(-x, e.z - 11);
    e.behavior = "chase";
    active.push(e);
  }
  run.pending = run.total - active.length;
};
try {
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const address = app.http.address();
  if (!address || typeof address === "string") throw Error("No port");
  for (const stage of ["low", "high", "boss", ...cast]) {
    single = cast.find((type) => type === stage);
    rules.firstWave = stage === "boss" ? 10 : 1;
    const page = await browser.newPage({
      viewport: { width: 960, height: 540 },
      reducedMotion: "reduce",
    });
    page.on("pageerror", console.error);
    await page.addInitScript((stage) => {
      localStorage.setItem(
        "final-stand:preferences",
        JSON.stringify({ graphics: stage === "low" || stage === "boss" ? "low" : "high" }),
      );
      const raf = window.requestAnimationFrame.bind(window);
      const queue: FrameRequestCallback[] = [];
      let hold = false,
        time = 0;
      window.requestAnimationFrame = (fn) =>
        raf((t) => {
          if (hold) queue.push(fn);
          else fn(t);
        });
      Object.assign(window, {
        freeze() {
          time = performance.now();
          performance.now = () => time;
          hold = true;
        },
        step() {
          time += 100;
          for (const fn of queue.splice(0)) fn(time);
        },
      });
    }, stage);
    await page.goto(`http://127.0.0.1:${address.port}`);
    await page.getByRole("button", { name: "Singleplayer" }).click();
    await page.locator("#newGame").click();
    await page.waitForSelector("body[data-phase=running]");
    await page.waitForFunction(
      () =>
        Reflect.get(document.querySelector("#game canvas") ?? {}, "metrics")?.enemies.loaded
          .length === 4,
    );
    const surface = page.locator("#game canvas");
    const capture = (key: string) =>
      page.screenshot({ path: `${directory}/${key}.jpg`, quality: 92 });
    if (stage === "boss") {
      now += 100;
      await page.locator('#bossBar[data-warning="true"]').waitFor();
    }
    await capture(stage);
    if (stage === "low") {
      if (!current) throw Error("Simulation did not start");
      console.log(
        await surface.evaluate((el) => [
          Reflect.get(el, "metrics").enemies,
          performance
            .getEntriesByType("resource")
            .filter((e) => e.name.endsWith(".glb"))
            .map((entry) => {
              const e = entry as PerformanceResourceTiming;
              return [e.encodedBodySize, e.transferSize, e.duration];
            }),
        ]),
      );
      await page.evaluate(() => Reflect.get(window, "freeze")());
      for (let i = 0; i < 60; i++) {
        const enemies = current.waves.active;
        if (i === 5 && enemies[0]) enemies[0].health -= 15;
        if (i === 13 && enemies[1]) {
          enemies[1].stun = 33;
          enemies[1].windup = 0;
        }
        if (i === 31 || i === 40)
          for (const e of enemies) if (i === 40 || e.type === "toxic") e.health = 0;
        const before = current.waves.run.ticks;
        now += 100;
        await page.waitForFunction(
          (t) =>
            Reflect.get(document.querySelector("#game canvas") ?? {}, "snapshot")?.confirmed.run
              .ticks > t,
          before,
          { polling: 10, timeout: 5000 },
        );
        const state = await page.evaluate(() => {
          Reflect.get(window, "step")();
          const el = document.querySelector("#game canvas") ?? {};
          return [
            Reflect.get(el, "metrics").enemies.actors,
            Reflect.get(el, "metrics").effects.fallen,
            Reflect.get(el, "snapshot").confirmed.hazards.length,
          ];
        });
        console.log(i, JSON.stringify(state));
        await capture(String(i).padStart(3, "0"));
      }
    }
    await page.keyboard.press("Escape");
    await page.locator("#returnMenu").click();
    await page.locator("#menu").waitFor();
    await page.close();
  }
} finally {
  Simulation.prototype.start = start;
  await browser.close();
  await app.close();
  temp.dispose();
}
