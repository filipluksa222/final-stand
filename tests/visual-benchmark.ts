// Optional production-renderer probe. Run after building, outside CI.
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import sirv from "sirv";
import { io } from "socket.io-client";
import { grid } from "../src/server/navigation.ts";
import { createApp } from "../src/server/server.ts";
import { Simulation } from "../src/server/simulation.ts";
import { JsonStorage } from "../src/server/storage.ts";
import { createWalker } from "../src/server/walkers.ts";
import { balance, scheduled } from "../src/server/waves.ts";
import { config } from "../src/shared/config.ts";
import { arena } from "../src/shared/world.ts";
import { cookie, temporary } from "./profiles.ts";

const directory = process.argv[2] ?? "test-results/visuals";
mkdirSync(directory, { recursive: true });
const temp = temporary();
let now = 0;
const rules = { ...balance };
const app = createApp(sirv("dist/client"), new JsonStorage(temp.directory), () => now, rules);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1152, height: 648 },
  reducedMotion: "reduce",
});
page.on("pageerror", (error) => console.error(error));
const canvas = page.locator("#game canvas");
const shot = (name: string) => page.screenshot({ path: `${directory}/${name}.jpg`, quality: 86 });
const start = Simulation.prototype.start;
// Advance the fixture clock once the real socket command has reached the simulation.
const combat = Simulation.prototype.combat;
Simulation.prototype.combat = function (...args) {
  const accepted = combat.apply(this, args);
  if (accepted) now += 100;
  return accepted;
};
let stage = "day";
const original = { ...arena };
// Seed positions only in this isolated server. Use the normal session, WebGL loop and HUD.
Simulation.prototype.start = function (ids, ...args) {
  start.call(this, ids, ...args);
  const { active, run } = this.waves;
  run.ticks = (stage === "day" ? 75 : stage === "horde" ? 350 : 590) * config.targetHz;
  if (stage !== "horde" && stage !== "boss") return;
  active.length = 0;
  const count = stage === "horde" ? 60 : 1;
  let row = 0;
  for (let i = 0; i < count; i++) {
    const type = scheduled(10, i);
    let pos =
      count === 1 ? { x: 0.6, z: 8.2 } : { x: (((i * 5) % 9) - 4) * 1.45, z: 5.2 + (i % 3) * 1.46 };
    if (i >= 9) {
      do {
        pos = { x: ((row % 17) - 8) * 2.1, z: -6 - Math.floor(row / 17) * 2.3 };
        row++;
        if (pos.z < -29) throw Error("No clear horde positions");
      } while (!grid(type).clear(pos, pos));
    }
    const enemy = createWalker(i + 1, pos, 0, type);
    enemy.yaw = Math.atan2(-pos.x, pos.z - arena.spawnZ);
    enemy.behavior = "chase";
    active.push(enemy);
  }
  run.pending = run.total - active.length;
};
try {
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const address = app.http.address();
  if (!address || typeof address === "string") throw Error("Missing port");
  const url = `http://127.0.0.1:${address.port}`;
  await page.addInitScript(() =>
    localStorage.setItem("final-stand:preferences", JSON.stringify({ graphics: "high" })),
  );
  await page.goto(url);
  await page.waitForSelector("#scene canvas");
  await page.locator("#menu button:enabled").first().waitFor();
  await shot("menu");
  for (const name of ["day", "night", "cabin", "boss", "horde"]) {
    stage = name;
    const mixed = name === "horde";
    rules.firstWave = mixed || name === "boss" ? 10 : 1;
    arena.spawnZ = name === "cabin" ? 0 : 11;
    const peer = mixed
      ? io(url, {
          extraHeaders: { Cookie: await cookie(url) },
          auth: { protocol: config.protocol },
        })
      : undefined;
    try {
      if (peer) {
        peer.on("admitted", () => {
          peer.emit("action", { type: "loaded" });
          peer.emit("action", { type: "ready", value: true });
        });
        await page.locator("#menu button").nth(1).click();
        await page.locator("#lobby").waitFor();
        peer.emit("join", "cooperative", "Ivan");
        await page.locator("#ready").click();
        await page.locator("#count").waitFor();
        now += 3000;
      } else {
        await page.locator("#menu button").first().click();
        await page.locator("#newGame").click();
      }
      await page.waitForSelector("body[data-phase=running]");
      if (name === "cabin")
        await page.evaluate(() =>
          window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: -785 })),
        );
      now += 100;
      if (name === "boss") await page.locator('#bossBar[data-warning="true"]').waitFor();
      if (mixed) {
        await page.locator("#count").waitFor({ state: "hidden" });
        await page.waitForFunction(
          () =>
            Reflect.get(document.querySelector("#game canvas") ?? {}, "snapshot")
              ?.renderedEnemies === 60,
        );
        await page.mouse.click(576, 324);
        await page.waitForFunction(() => document.querySelector("#magazine")?.textContent === "11");
      }
      await shot(name);
      const old = await canvas.elementHandle();
      if (!old) throw Error("Missing canvas");
      const metrics = () => old.evaluate((el) => Reflect.get(el, "metrics"));
      console.log(name, await metrics());
      if (mixed) {
        const durations = await page.evaluate(async () => {
          const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
          const samples = [];
          let before = await frame();
          for (let i = 0; i < 20; i++) {
            const after = await frame();
            samples.push(after - before);
            before = after;
          }
          return samples.sort((a, b) => a - b);
        });
        console.log("60 enemies, High", await metrics(), {
          mean: durations.reduce((a, b) => a + b) / durations.length,
          p95: durations[18],
        });
      }
      await page.keyboard.press("Escape");
      await page.locator("#returnMenu").click();
      await canvas.waitFor({ state: "detached" });
      const released = await metrics();
      console.log("after exit", released);
      if (!released.disposed || released.textures || released.geometries)
        throw Error("Leaked scene resources");
      await old.dispose();
    } finally {
      peer?.close();
    }
  }
} finally {
  Object.assign(arena, original);
  Simulation.prototype.start = start;
  Simulation.prototype.combat = combat;
  await browser.close();
  await app.close();
  temp.dispose();
}
