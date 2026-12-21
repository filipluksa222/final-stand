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
import { drops, type Loot } from "../src/shared/equipment.ts";
import { arena } from "../src/shared/world.ts";
import { profileBuild, profileHud } from "./hud-profile.ts";
import { cookie, temporary } from "./profiles.ts";

const load = Number(process.env.ENEMIES ?? 60);
const graphics = process.env.PRESET ?? "high";
const outlineOnly = process.argv.includes("--outline");
const fallback = outlineOnly && process.argv.includes("--fallback");
const mixedOnly = process.argv.includes("--mixed");
const lootLoad = process.argv.includes("--loot");
const directory =
  process.argv.slice(2).find((arg) => !arg.startsWith("--")) ?? "test-results/visuals";
mkdirSync(directory, { recursive: true });
const temp = temporary();
let now = 0;
const profile = process.argv.includes("--profile");
// Fix shot spread and lateral recoil for frame-by-frame label comparisons.
const rules = { ...balance, combatRandom: profile ? () => 0.5 : undefined };
if (profile && !(mixedOnly && lootLoad)) throw Error("Use --mixed --loot with --profile");
const client = profile ? `${temp.directory}/client` : "dist/client";
if (profile) await profileBuild(client);
const app = createApp(
  sirv(
    client,
    profile
      ? {
          setHeaders(res) {
            res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
            res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
          },
        }
      : {},
  ),
  new JsonStorage(temp.directory),
  () => now,
  rules,
);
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
const snapshot = Simulation.prototype.snapshot;
Simulation.prototype.snapshot = function (id) {
  const frame = snapshot.call(this, id);
  if (outlineOnly && frame.run.phase === "active") {
    frame.run.pending = stage === "pending" ? 1 : 0;
    frame.run.total = frame.run.pending + 1;
    frame.enemies = [[1, "walker", 350, 300, 3142, 80, "chase"]];
  }
  if (stage === "horde") {
    if (lootLoad) {
      const types = Object.keys(drops.chances) as Loot["type"][];
      frame.loot = Array.from({ length: 24 }, (_, i) => ({
        id: 9000 + i,
        x: ((i % 6) - 2.5) * 1.6,
        z: 7 - Math.floor(i / 6) * 1.3,
        remaining: 300,
        type: types[i % types.length] ?? "ammo",
      }));
      if (config.protocol >= 13)
        for (const p of Object.values(frame.players)) {
          p.combat.effects = {
            damageBoost: 400,
            adrenaline: 255,
            instantReload: 199,
            instantKill: 112,
            doubleCash: 250,
            rapidFire: 399,
            unlimitedAmmo: 245,
          };
          p.chain = { count: 15, remaining: 115, window: 120, total: 70, paid: 2 };
        }
    }
    frame.fires.push({ id: 900, x: -3, z: 7, remaining: 90 });
    frame.hazards.push({ id: 901, x: 4, z: 6, remaining: 90 });
  }
  return frame;
};
const original = { ...arena };
// Seed positions only in this isolated server. Use the normal session, WebGL loop and HUD.
Simulation.prototype.start = function (ids, ...args) {
  start.call(this, ids, ...args);
  const { active, run } = this.waves;
  run.ticks = (stage === "day" ? 75 : stage === "horde" ? 350 : 590) * config.targetHz;
  if (stage !== "horde" && stage !== "boss") return;
  active.length = 0;
  const count = stage === "horde" ? load : 1;
  let row = 0;
  for (let i = 0; i < count; i++) {
    const type = scheduled(count > 1 ? 30 : 10, i);
    let pos =
      count === 1 ? { x: 0.6, z: 8.2 } : { x: (((i * 5) % 9) - 4) * 1.45, z: 6.6 + (i % 3) * 1.12 };
    if (i >= 9) {
      do {
        pos = { x: ((row % 17) - 8) * 2.1, z: -6.6 - Math.floor(row / 17) * 2.3 };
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
  await page.addInitScript(
    (graphics) => localStorage.setItem("final-stand:preferences", JSON.stringify({ graphics })),
    graphics,
  );
  // Sample callback work separately from intervals. Count redundant HUD writes and depth draws.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    const probe = {
      raf,
      callbacks: [] as number[],
      hidden: 0,
      depth: 0,
      shadowPasses: [] as number[],
    };
    Object.assign(window, { probe });
    window.requestAnimationFrame = (fn) =>
      raf((time) => {
        const start = performance.now();
        fn(time);
        probe.callbacks.push(performance.now() - start);
      });
    const proto = WebGL2RenderingContext.prototype;
    const bind = proto.bindFramebuffer;
    const draw = proto.drawArrays;
    let offscreen = false,
      pass = 0;
    proto.bindFramebuffer = function (target, buffer) {
      if (target !== this.READ_FRAMEBUFFER) {
        if (offscreen && !buffer && pass) {
          probe.shadowPasses.push(pass);
          pass = 0;
        }
        offscreen = !!buffer;
      }
      bind.call(this, target, buffer);
    };
    proto.drawArrays = function (...args) {
      if (offscreen && this.canvas instanceof HTMLCanvasElement && this.canvas.closest("#game")) {
        probe.depth++;
        pass++;
      }
      draw.apply(this, args);
    };
    new MutationObserver((records) => {
      probe.hidden += records.length;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
  });
  if (fallback) await page.route("**/enemies/walker.glb", (route) => route.abort());
  await page.goto(url);
  await page.waitForSelector("#scene canvas");
  await page.locator("#menu button:enabled").first().waitFor();
  if (!mixedOnly && !outlineOnly) await shot("menu");
  for (const name of outlineOnly
    ? ["pending"]
    : mixedOnly
      ? ["horde"]
      : ["day", "night", "cabin", "boss", "horde"]) {
    stage = name;
    const mixed = name === "horde";
    rules.firstWave = mixed ? 30 : name === "boss" ? 10 : 1;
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
          (n) =>
            Reflect.get(document.querySelector("#game canvas") ?? {}, "snapshot")
              ?.renderedEnemies === n,
          load,
        );
        await page.mouse.click(576, 324);
        await page.waitForFunction(
          (magazine) => document.querySelector("#magazine")?.textContent === magazine,
          lootLoad && config.protocol >= 13 ? "∞" : "11",
        );
        if (lootLoad) {
          await shot("loot");
          console.log("HUD", await page.locator("#lootLabels > div,#powers > div").count());
        }
      }
      if (!mixedOnly && !outlineOnly) await shot(name);
      const old = await canvas.elementHandle();
      if (!old) throw Error("Missing canvas");
      const metrics = () => old.evaluate((el) => Reflect.get(el, "metrics"));
      if (outlineOnly) {
        await page.waitForFunction(
          () =>
            Reflect.get(document.querySelector("#game canvas") ?? {}, "snapshot")
              ?.renderedEnemies === 1,
        );
        const before = await metrics();
        stage = "covered";
        now += 100;
        await page.locator("#lastEnemy").waitFor();
        await shot(stage);
        const after = await metrics();
        console.log("Outline", before, after);
        // Two passes per source group. Each triangle is stamped once and offset eight times.
        const groups = fallback ? 3 : 7;
        const triangles = fallback ? 408 : 5072;
        if (
          before.enemies.failed.includes("walker") !== fallback ||
          after.calls - before.calls !== 2 * groups ||
          after.triangles - before.triangles !== 9 * triangles ||
          after.geometries !== before.geometries
        )
          throw Error("Unexpected outline cost");
        await page.evaluate(() =>
          window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: 1570 })),
        );
        await page.waitForFunction(() =>
          document.querySelector("#lastEnemy")?.textContent?.match(/[◀▶]/),
        );
        await shot("behind");
      }
      console.log(name, await metrics());
      if (profile) await profileHud(page, graphics === "high", load);
      else if (mixed) {
        const { durations, callbacks, hidden, depth, shadowPasses } = await page.evaluate(
          async () => {
            const probe = Reflect.get(window, "probe");
            const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
            const samples = [];
            let before = await frame();
            probe.depth = 0;
            probe.hidden = 0;
            probe.callbacks.length = 0;
            for (let i = 0; i < 20; i++) {
              const after = await frame();
              samples.push(after - before);
              before = after;
            }
            return { ...probe, durations: samples.sort((a, b) => a - b) } as {
              durations: number[];
              callbacks: number[];
              hidden: number;
              depth: number;
              shadowPasses: number[];
            };
          },
        );
        console.log(load, graphics, await metrics(), {
          mean: durations.reduce((a, b) => a + b) / durations.length,
          p95: durations[18],
          hidden,
          steadyDepthDraws: depth,
          shadowPasses,
          callbackMs: callbacks.reduce((a, b) => a + b, 0) / durations.length,
        });
      }
      await page.keyboard.press("Escape");
      if (mixedOnly) await page.locator("#returnMenu").evaluate((el: HTMLElement) => el.click());
      else await page.locator("#returnMenu").click();
      await canvas.waitFor({ state: "detached" });
      const released = await metrics();
      console.log("after exit", released);
      if (lootLoad && (await page.locator("#lootLabels > div,#powers > div").count()))
        throw Error("HUD retained");
      if (!released.disposed || released.textures || released.geometries)
        throw Error("Leaked scene resources");
      await old.dispose();
    } finally {
      peer?.close();
    }
  }
} finally {
  Object.assign(arena, original);
  Simulation.prototype.snapshot = snapshot;
  Simulation.prototype.start = start;
  Simulation.prototype.combat = combat;
  await browser.close();
  await app.close();
  temp.dispose();
}
