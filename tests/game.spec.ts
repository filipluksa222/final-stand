import { expect, type Page } from "@playwright/test";
import { io } from "socket.io-client";
import { balance } from "../src/server/waves.ts";
import type { CombatState } from "../src/shared/combat.ts";
import { config } from "../src/shared/config.ts";
import type { EnemySample } from "../src/shared/enemies.ts";
import type { Run, Snapshot, Ticket } from "../src/shared/protocol.ts";
import { test } from "./fixtures.ts";
import { cookie } from "./profiles.ts";
import { encounter, rescueEncounter } from "./scenario.ts";

test.use({ viewport: { width: 720, height: 480 } });

// Exercise real WebGL at the gameplay preset intended for constrained renderers.
async function useLow(page: Page) {
  if (process.env.GAME_CAPTURE) return;
  await page.addInitScript(() => {
    const key = "final-stand:preferences";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ graphics: "low" }));
  });
}
test.beforeEach(async ({ page }) => useLow(page));

async function snapshot(page: Page) {
  return page.locator("#game canvas").evaluate(
    (canvas) =>
      (
        canvas as HTMLCanvasElement & {
          snapshot: {
            playerId: string;
            characters: { id: string; x: number; z: number }[];
            confirmed: {
              x: number;
              z: number;
              run: Run;
              enemies: EnemySample[];
              combat: CombatState;
              projectiles: Snapshot["projectiles"];
              players: Snapshot["players"];
            };
            renderedEnemies: number;
            tick: number;
            x: number;
            z: number;
            yaw: number;
            mode: string;
            crouched: boolean;
            cameraY: number;
            aimPitch: number;
            spreadPixels: number;
            distance: number;
            fov: number;
          };
        }
      ).snapshot,
  );
}

test("prototype draws, moves, sprints, aims and freezes on pause", async ({ page }) => {
  await page.addInitScript(() => {
    const contexts = new Set<BaseAudioContext>();
    const loops = new Set<AudioBufferSourceNode>();
    let cues = 0;
    Object.defineProperty(window, "shortCues", { get: () => cues });
    const start = AudioBufferSourceNode.prototype.start;
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      contexts.add(this.context);
      if (this.loop) loops.add(this);
      else cues++;
    };
    AudioBufferSourceNode.prototype.stop = function (...args) {
      loops.delete(this);
      stop.apply(this, args);
    };
    Object.defineProperty(window, "soundCheck", {
      get: () => [contexts.size, [...contexts][0]?.state, loops.size],
    });
  });
  const audio = () => page.evaluate(() => Reflect.get(window, "soundCheck"));
  await page.goto("/?perf=1");
  expect(await audio()).toEqual([0, undefined, 0]);
  await page.getByRole("button", { name: "Singleplayer" }).click();
  await expect.poll(audio).toEqual([1, "running", 1]);
  expect(await page.evaluate(() => Reflect.get(window, "shortCues"))).toBe(1);
  await page.locator("#newGame").click();
  await running(page);
  const canvas = page.locator("#game canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator("#prototype")).toHaveText("Development prototype");
  const colors = await canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext("webgl2");
    if (!gl) throw new Error("Missing WebGL context");
    window.dispatchEvent(new Event("resize"));
    const pixels = new Uint8Array(el.width * 4);
    gl.readPixels(0, el.height / 2, el.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return new Set(new Uint32Array(pixels.buffer)).size;
  });
  expect(colors).toBeGreaterThan(10);
  await expect.poll(audio).toEqual([1, "running", 2]);
  await expect
    .poll(() => canvas.evaluate((el) => Reflect.get(el, "metrics").p95Ms))
    .toBeGreaterThan(0);
  const initial = await snapshot(page);
  await page.mouse.move(350, 240);
  await page.mouse.down({ button: "right" });
  await expect.poll(async () => (await snapshot(page)).fov).toBeLessThan(53);
  expect((await snapshot(page)).distance).toBeLessThan(initial.distance - 1);
  await page.mouse.up({ button: "right" });
  await expect.poll(async () => (await snapshot(page)).fov).toBeGreaterThan(64);
  await page.keyboard.down("Control");
  await expect.poll(async () => (await snapshot(page)).crouched).toBe(true);
  await expect
    .poll(async () => (await snapshot(page)).cameraY)
    .toBeLessThan(initial.cameraY - 0.35);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await snapshot(page)).crouched).toBe(false);
  await page.keyboard.press("c");
  await expect.poll(async () => (await snapshot(page)).crouched).toBe(true);
  await page.keyboard.press("c");
  await expect.poll(async () => (await snapshot(page)).crouched).toBe(false);
  await page.keyboard.down("w");
  await expect.poll(async () => (await snapshot(page)).confirmed.z).toBeLessThan(initial.z - 0.8);
  await page.keyboard.down("Shift");
  await expect.poll(async () => (await snapshot(page)).mode).toBe("sprint");
  await expect(page.locator("#energy")).not.toHaveJSProperty("value", 100);
  // Sprint and the stamina bar are predicted. Pause discards inputs still awaiting a server tick.
  await expect
    .poll(async () => {
      const { confirmed } = await snapshot(page);
      return Math.hypot(confirmed.x - initial.x, confirmed.z - initial.z);
    })
    .toBeGreaterThan(0.1);
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await snapshot(page)).mode).toBe("walk");
  const walk = await snapshot(page);
  await expect
    .poll(async () => (await snapshot(page)).confirmed.z)
    .toBeLessThan(walk.confirmed.z - 0.5);
  await page.keyboard.press("Escape");
  await expect(page.locator("#paused")).toBeVisible();
  expect(await audio()).toEqual([1, "running", 0]);
  const stopped = await snapshot(page);
  expect(Math.hypot(stopped.x - initial.x, stopped.z - initial.z)).toBeGreaterThan(0.1);
  await page.keyboard.up("w");
  await page.locator("#openSettings").click();
  await page.locator("#back").click();
  expect(await snapshot(page)).toEqual(stopped);
  await page.locator("#resume").click();
  await running(page);
  await expect.poll(async () => (await snapshot(page)).tick).toBeGreaterThan(stopped.tick);
  expect(await snapshot(page)).toMatchObject({ mode: "idle", z: stopped.z, x: stopped.x });
  await expect.poll(audio).toEqual([1, "running", 2]);
  await exit(page);
  // Only the new title theme remains after disposing the entire scene.
  expect(await audio()).toEqual([1, "running", 1]);
});

test.describe("Live combat", () => {
  test.use({ rules: encounter });
  test("lock recovery, solo shooting and reload work after re-entry", async ({ page }) => {
    await page.addInitScript(() => {
      let lock: Element | null = null;
      let attempts = 0;
      Object.defineProperty(document, "pointerLockElement", { get: () => lock });
      document.exitPointerLock = () => {
        lock = null;
        document.dispatchEvent(new Event("pointerlockchange"));
      };
      HTMLCanvasElement.prototype.requestPointerLock = async function () {
        if (++attempts > 1) throw new Error("denied");
        lock = this;
        document.dispatchEvent(new Event("pointerlockchange"));
      };
    });
    await page.goto("/");
    const play = page.getByRole("button", { name: "Singleplayer" });
    await play.click();
    await page.locator("#newGame").click();
    await running(page);
    const old = await page.locator("#game canvas").elementHandle();
    await page.evaluate(() => document.exitPointerLock());
    await expect(page.locator("#paused")).toBeVisible();
    await page.locator("#resume").click();
    await running(page);
    await expect(page.locator("#drag")).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect(page.locator("#paused")).toBeVisible();
    await exit(page);
    await expect(page.locator("#game canvas")).toHaveCount(0);
    await expect(page.getByRole("status")).toHaveText("Server online");
    expect(await old?.evaluate((el) => Reflect.get(el, "metrics"))).toMatchObject({
      geometries: 0,
      textures: 0,
      disposed: true,
    });
    const before = await old?.getProperty("snapshot").then((handle) => handle.jsonValue());
    await play.click();
    await page.locator("#newGame").click();
    await running(page);
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(page.locator("#drag")).toBeVisible();
    await expect(page.locator("#magazine")).toHaveText("12");
    const rested = await snapshot(page);
    await Promise.all([
      // A slow renderer can show the wider crosshair for just one frame.
      // Watch each animation frame in the page before triggering the shot.
      page.waitForFunction(
        (initial) => {
          const crosshair = document.getElementById("crosshair");
          return (
            crosshair && Number.parseFloat(crosshair.style.getPropertyValue("--cone")) > initial
          );
        },
        rested.spreadPixels,
        { polling: "raf", timeout: 15000 },
      ),
      page.locator("#game canvas").click(),
      expect.poll(async () => (await snapshot(page)).aimPitch).toBeGreaterThan(rested.aimPitch),
      expect.poll(async () => (await snapshot(page)).confirmed.enemies[0]?.[5]).toBe(66),
      // Locator backoff can span the whole 360 ms marker. Observe actual
      // visibility on the same animation clock as the transient crosshair.
      page.waitForFunction(
        () => {
          const marker = document.getElementById("hitmarker");
          return (
            marker?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
            marker.getBoundingClientRect().width > 0 &&
            marker.getBoundingClientRect().height > 0
          );
        },
        undefined,
        { polling: "raf", timeout: 15000 },
      ),
    ]);
    await expect(page.locator("#magazine")).toHaveText("11");
    await page.keyboard.press("r");
    await expect(page.locator("#reloading")).toBeVisible();
    await expect(page.locator("#reserve")).toHaveText("95");
    await expect(page.locator("#magazine")).toHaveText("12");
    await expect(page.locator("#reloading")).toBeHidden();
    await page.evaluate(() =>
      window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: 100 })),
    );
    expect((await snapshot(page)).yaw).toBeCloseTo(0.2);
    await page.keyboard.down("d");
    await expect.poll(async () => (await snapshot(page)).x).toBeGreaterThan(0);
    await expect.poll(async () => (await snapshot(page)).confirmed.x).toBeGreaterThan(0);
    expect(await old?.getProperty("snapshot").then((handle) => handle.jsonValue())).toEqual(before);
    await page.keyboard.press("Escape");
    await exit(page);
    await expect(play).toBeEnabled();
  });
});

// Keep the normal Easy wave size but put the first Walker in view for texture uploads.
const preferencesTest = test.extend({
  rules: { ...balance, locations: encounter.locations, safeDistance: encounter.safeDistance },
});
preferencesTest("Croatian and camera preferences persist across reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#volume-master").fill("0");
  await page.locator("#volume-music").fill("23");
  await page.locator("#mute").check();
  await page.locator("#performanceToggle").check();
  await expect(page.locator("#fpsLimit")).toHaveValue("unlimited");
  await page.locator("#fpsLimit").selectOption("60");
  await page.locator("#speed").fill("1.8");
  await page.locator("#shakeLevel").fill("0");
  await page.locator("#field").fill("78");
  await page.locator("#quality").selectOption("medium");
  await page.locator("#locale").selectOption("hr");
  await page.getByRole("button", { name: "Natrag" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Postavke" }).click();
  await expect(page.locator("#volume-master")).toHaveValue("0");
  await expect(page.locator("#volume-music")).toHaveValue("23");
  await expect(page.locator("#mute")).toBeChecked();
  await expect(page.locator("#performanceToggle")).toBeChecked();
  await page.getByRole("button", { name: "Vrati zadani zvuk" }).click();
  await expect(page.locator("#volume-master")).toHaveValue("70");
  await expect(page.locator("#mute")).not.toBeChecked();
  await expect(page.locator("#factor")).toHaveText("1.8×");
  await expect(page.locator("#degrees")).toHaveText("78°");
  await expect(page.locator("#quality")).toHaveValue("medium");
  await expect(page.locator("#fpsLimit")).toHaveValue("60");
  await expect(page.locator("#fpsLabel")).toHaveText("Ograničenje FPS-a");
  await expect(page.locator("#quality option:checked")).toHaveText("Srednja");
  await page.locator("#back").click();
  await page.getByRole("button", { name: "Singleplayer" }).click();
  await page.getByLabel("Težina za jednog igrača").selectOption("easy");
  await page.getByRole("button", { name: "Nova igra" }).click();
  await running(page);
  await expect(page.locator("#stamina")).toHaveText("Stamina");
  await expect(page.locator("#wave")).toHaveText("Wave 1");
  await expect(page.locator("#performanceReadout")).toHaveText(
    /\d+ FPS · Ping \d+ ms · Frame time \d+\.\d ms/,
  );
  const solo = await snapshot(page);
  expect(solo.fov).toBe(78);
  const surface = page.locator("#game canvas");
  await expect(surface).toHaveJSProperty("width", 648);
  expect(solo.confirmed.run).toMatchObject({ difficulty: "easy", total: 6 });
  expect(solo.confirmed.enemies[0]?.[5]).toBe(72);
  await page.keyboard.press("Escape");
  await expect(page.locator("#resume")).toHaveText("Resume");
  await expect(page.locator("#performanceReadout")).toBeEmpty();
  await page.locator("#openSettings").click();
  await expect(page.locator("#shakeLevel")).toHaveValue("0");
  await expect(page.locator("#locale")).toBeHidden();
  await page.locator("#fpsLimit").selectOption("30");
  expect(await surface.evaluate((el) => Reflect.get(el, "metrics").fpsLimit)).toBe(30);
  const canvas = await surface.elementHandle();
  const medium = await surface.evaluate((el) => Reflect.get(el, "metrics").textures);
  const textures = async (preset: "low" | "high") => {
    await page.locator("#quality").selectOption(preset);
    await expect(surface).toHaveJSProperty("width", preset === "high" ? 720 : 518);
    expect((await snapshot(page)).renderedEnemies).toBeGreaterThan(0);
    const metrics = await surface.evaluate((el) => Reflect.get(el, "metrics"));
    expect(metrics.enemies.loaded).toContain("walker");
    expect(metrics.enemies.failed).toEqual([]);
    return metrics.textures as number;
  };
  // Uploaded maps, palettes and Three's PBR lookup survive landscape replacement.
  const low = await textures("low");
  expect(low).toBeGreaterThan(0);
  const environmentTextures = 3; // Shadow color and depth attachments, plus the lamp halo.
  expect(medium).toBe(low + environmentTextures);
  for (let cycle = 0; cycle < 2; cycle++) {
    expect(await textures("high")).toBe(low + environmentTextures);
    expect(await textures("low")).toBe(low);
  }
  await page.locator("#back").click();
  await exit(page);
  expect(await canvas?.evaluate((el) => Reflect.get(el, "metrics"))).toMatchObject({
    disposed: true,
    geometries: 0,
    textures: 0,
  });
  await expect(page.locator("html")).toHaveAttribute("lang", "hr");
  await expect(page.locator("#menu")).toContainText("Postavke");
});

// Use drag controls to restore the initial sight line after a confirmed kick.
async function compensate(page: Page) {
  const pitch = (await snapshot(page)).aimPitch;
  await page.evaluate(
    (movementY) => window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementY })),
    Math.round((pitch + 0.14) / 0.002),
  );
}
async function running(page: Page) {
  await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
}
async function exit(page: Page) {
  if (await page.locator("body[data-phase=running]").count()) await page.keyboard.press("Escape");
  await page.locator("#returnMenu").click();
  await expect(page.locator("#menu")).toBeVisible();
}

test.describe("Cooperative combat", () => {
  // Two simultaneous software renderers. Keep the CSS viewport and native capture resolution.
  const deviceScaleFactor = process.env.GAME_CAPTURE ? 1 : 0.5;
  test.use({ rules: encounter, deviceScaleFactor });
  test("two browsers start together, move both ways, pause and recover a disconnected seat", async ({
    page,
    browser,
    server,
  }) => {
    test.setTimeout(75000);
    const guest = await browser.newPage({
      deviceScaleFactor,
      viewport: { width: 720, height: 480 },
      reducedMotion: "reduce",
    });
    try {
      await useLow(guest);
      await Promise.all([page.goto("/"), guest.goto("/")]);
      for (const [client, name] of [
        [page, "Ana"],
        [guest, "Ivan"],
      ] as const) {
        await client.getByRole("button", { name: "CO-OP" }).click();
        await client.locator("#nickname").fill(name);
        await client.locator("#nickname").blur();
        await expect(client.locator(".slot b", { hasText: name })).toBeVisible();
      }
      await expect(guest.locator("#level")).toBeDisabled();
      await page.locator("#level").selectOption("hard");
      await expect(guest.locator("#level")).toHaveValue("hard");
      await page.locator("#ready").click();
      await guest.locator("#ready").click();
      const both = [page, guest];
      await Promise.all(
        both.map((client) => expect(client.locator("#count")).toHaveText(/^[321]$/)),
      );
      await Promise.all(both.map(running));
      for (const client of both) {
        const models = await client
          .locator("#game canvas")
          .evaluate((el) => Reflect.get(el, "metrics").enemies);
        expect(models.loaded).toEqual(["walker", "runner", "brute", "toxic"]);
        expect(models.failed).toEqual([]);
        expect(models.actors[0]?.[1]).toBe("walker");
      }
      await expect(page.locator(".marker")).toHaveText("Ivan");
      await expect(page.locator("#ping")).toHaveText(/^\d+ ms$/);
      const original = await snapshot(guest);
      expect(original.characters).toHaveLength(2);
      await guest.keyboard.down("Control");
      const peerCrouch = async () =>
        (await snapshot(page)).confirmed.players[original.playerId]?.state.crouched;
      await expect.poll(peerCrouch).toBe(true);
      await guest.keyboard.up("Control");
      await expect.poll(peerCrouch).toBe(false);
      async function move(client: Page, observer: Page) {
        const initial = await snapshot(client);
        await client.keyboard.down("w");
        await expect
          .poll(
            async () =>
              (await snapshot(observer)).characters.find((p) => p.id === initial.playerId)?.z,
          )
          .toBeLessThan(initial.z - 0.3);
        await client.keyboard.down("Shift");
        await expect.poll(async () => (await snapshot(client)).mode).toBe("sprint");
        await client.keyboard.up("Shift");
        await expect.poll(async () => (await snapshot(client)).mode).toBe("walk");
        const resumed = await snapshot(client);
        await expect
          .poll(
            async () =>
              (await snapshot(observer)).characters.find((p) => p.id === initial.playerId)?.z,
          )
          .toBeLessThan(resumed.confirmed.z - 0.3);
        await client.keyboard.up("w");
      }
      // A peer pause must stop prediction even while a pointer request is pending.
      await page.evaluate(() => {
        HTMLCanvasElement.prototype.requestPointerLock = () => new Promise<void>(() => {});
      });
      // Turn the host's shoulder camera toward the spawning Walker using the drag fallback.
      await page.evaluate(() =>
        window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: 85 })),
      );
      await page.locator("#game canvas").click();
      await Promise.all([
        expect(page.locator("#hitmarker")).toBeVisible(),
        expect(guest.locator(".damage:visible")).toHaveText("14"),
        ...both.map((client) => expect(client.locator(".enemy").first()).toHaveText(/Walker · 74/)),
      ]);
      for (const client of both)
        expect((await snapshot(client)).confirmed.enemies[0]?.[5]).toBe(74);
      await expect(page.locator("#magazine")).toHaveText("11");
      await expect(guest.locator("#magazine")).toHaveText("12");
      await page.keyboard.press("r");
      await expect(page.locator("#reloading")).toBeVisible();
      await Promise.all(
        both.map((client) =>
          expect(client.locator(".reloadLabel:visible")).toHaveText(/^RELOADING[.]{0,3}$/),
        ),
      );
      if (process.env.GAME_CAPTURE) {
        await expect(page.locator("#count")).toBeHidden();
        await expect(page.locator(".marker")).toBeVisible();
        await page.setViewportSize({ width: 1152, height: 648 });
        await expect(page.locator("#game canvas")).toHaveCSS("width", "1152px");
        await page.screenshot({ path: process.env.GAME_CAPTURE });
        await page.setViewportSize({ width: 720, height: 480 });
      }
      await move(guest, page);
      await expect(page.locator("#reserve")).toHaveText("131");
      for (const client of both)
        await expect(client.locator(".reloadLabel:visible")).toHaveCount(0);
      await move(page, guest);
      await page.locator("#game canvas").click();
      await expect(page.locator("#magazine")).toHaveText("11");
      await guest.keyboard.press("Escape");
      await Promise.all(both.map((client) => expect(client.locator("#paused")).toBeVisible()));
      const frozen = await snapshot(page);
      expect((await snapshot(guest)).confirmed.run.ticks).toBe(frozen.confirmed.run.ticks);
      await page.locator("#openSettings").click();
      await page.locator("#back").click();
      expect(await snapshot(page)).toEqual(frozen);
      async function resume() {
        await page.locator("#resume").click();
        await expect(page.locator("#resume")).toBeDisabled();
        await expect(guest.locator("#paused")).toBeVisible();
        await guest.locator("#resume").click();
        await Promise.all(both.map(running));
      }
      await resume();
      await guest.keyboard.down("w");
      await guest.locator("#game canvas").click();
      await expect(guest.locator("#magazine")).toHaveText("11");
      server.dropPlayer(original.playerId, true);
      await guest.keyboard.up("w");
      await expect(guest.locator("#resume")).toBeEnabled();
      expect((await snapshot(guest)).playerId).toBe(original.playerId);
      expect((await snapshot(guest)).confirmed.combat.magazine).toBe(11);
      await resume();
      await guest.goto("about:blank");
      await expect(page.locator("#pauseInfo")).toContainText("reconnect");
      await guest.goto("/");
      await expect(guest.locator("#resume")).toBeEnabled();
      expect((await snapshot(guest)).playerId).toBe(original.playerId);
      expect((await snapshot(guest)).z).toBeLessThan(original.z);
      await expect(page.locator(".marker")).toHaveCount(1);
      await resume();
      await exit(page);
      await expect(guest.locator("#menu")).toBeVisible();
    } finally {
      await guest.close();
    }
  });
});

test.describe("Survival", () => {
  test.use({
    deviceScaleFactor: 0.5,
    moneyDrops: true,
    rules: { ...encounter, counts: [1, 8], bossInterval: 2, spawnDelay: 0 },
  });
  test("Walker attacks, wave clearance, Ready, defeat and fresh run", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = async () => {
        throw new Error("drag controls");
      };
    });
    await page.goto("/");
    const play = page.getByRole("button", { name: "Singleplayer" });
    const canvas = page.locator("#game canvas");
    await play.click();
    await page.locator("#newGame").click();
    await running(page);
    await expect(page.locator("#wave")).toHaveText("Wave 1");
    await expect(page.locator("#remaining")).toHaveText("Remaining 1");
    await expect.poll(async () => (await snapshot(page)).renderedEnemies).toBe(1);
    await expect.poll(async () => (await snapshot(page)).confirmed.combat.health).toBeLessThan(100);
    await expect(page.locator("#armorMeter")).not.toHaveJSProperty("value", 50);
    await page.evaluate(() =>
      window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: -100 })),
    );
    for (let hp = 80; hp > 0; hp -= 14) {
      await expect
        .poll(async () => {
          const { combat, enemies } = (await snapshot(page)).confirmed;
          return [combat.cooldown, enemies[0]?.[5]];
        })
        .toEqual([0, hp]);
      await compensate(page);
      await canvas.click();
    }
    await expect.poll(async () => (await snapshot(page)).confirmed.run.phase).toBe("intermission");
    const cleared = (await snapshot(page)).confirmed;
    expect(cleared.enemies).toEqual([]);
    expect(cleared.run).toMatchObject({ completed: 1, killed: 1, pending: 0 });
    expect(cleared.combat).toMatchObject({ magazine: 6, reserve: 96 });
    expect(cleared.combat.health).toBeLessThan(100);
    expect(cleared.combat.armor).toBeLessThan(50);
    await expect(page.locator("#kills")).toHaveText("Kills 1");
    await expect(page.locator("#funds")).toContainText("€781");
    await expect(page.locator("#waveSummary")).toContainText("Earnings €199");
    await expect(page.locator("#lastEnemy")).toBeHidden();
    const effects = () => canvas.evaluate((el) => Reflect.get(el, "metrics").effects);
    expect((await effects()).decals).toBeGreaterThan(0);
    await expect.poll(effects).toMatchObject({ tracers: 0, fallen: 0, numbers: 0, fragments: 0 });
    await expect(page.locator("#next")).toHaveText(/Next wave 2 · \d+ s/);
    await page.keyboard.press("e");
    await expect.poll(async () => (await snapshot(page)).confirmed.run.wave).toBe(2);
    await expect(page.locator("#remaining")).toHaveText("Remaining 5");
    await expect(page.locator("#wave")).toHaveText("Boss wave 2");
    await expect(page.locator("#bossHealth")).toHaveJSProperty("value", 5000);
    await expect(page.locator("#bossTitle")).toContainText("Ground slam");
    expect((await snapshot(page)).confirmed.enemies[0]?.[1]).toBe("boss");
    const delay = await canvas.evaluate(async (el) => {
      const next = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const state = () => Reflect.get(el, "snapshot");
      while (state().confirmed.run.phase !== "over") await next();
      const start = performance.now();
      const terminal = state();
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
      while (!document.querySelector("#results[open]")) await next();
      return {
        elapsed: performance.now() - start,
        stable: JSON.stringify(terminal) === JSON.stringify(state()),
      };
    });
    expect(delay.elapsed).toBeGreaterThan(1450);
    expect(delay.stable).toBe(true);
    await expect(page.locator("#results")).toBeVisible();
    expect((await snapshot(page)).confirmed.run.phase).toBe("over");
    await expect(page.locator("#summary")).toContainText("Waves cleared1Wave reached2");
    await expect(page.locator("#summary")).toContainText("Total kills1");
    await expect(page.locator("#summary")).toContainText("Revives0");
    await expect(page.locator("#resultStatus")).toHaveText("Saved");
    await page.locator("#dismiss").click();
    await page.getByRole("button", { name: "Statistics" }).click();
    await expect(page.locator("#personal")).toContainText("Completed runs1");
    await expect(page.locator("#personal")).toContainText("Waves cleared1Wave reached2");
    await page.locator("#recordMode").selectOption("cooperative");
    await expect(page.locator("#personal")).toContainText("No completed runs");
    await page.locator("#recordsBack").click();
    await play.click();
    await expect(page.locator("#continueGame")).toBeDisabled();
    await page.locator("#newGame").click();
    await running(page);
    expect((await snapshot(page)).confirmed.run).toMatchObject({
      wave: 1,
      completed: 0,
      killed: 0,
    });
    await expect(page.locator("#kills")).toHaveText("Kills 0");
    await exit(page);
  });
});

test.describe("Rescue", () => {
  test.use({ rules: rescueEncounter });
  test("holding E near a downed teammate restores half health on both clients", async ({
    page,
    server,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "CO-OP" }).click();
    await page.locator("#level").selectOption("nightmare");
    await expect(page.locator("#level")).toHaveValue("nightmare");
    const peer = io(server.url, {
      extraHeaders: { Cookie: await cookie(server.url) },
      auth: { protocol: config.protocol },
      transports: ["websocket"],
      reconnection: false,
    });
    try {
      const seat = new Promise<Ticket>((resolve) => peer.once("admitted", resolve));
      peer.on("welcome", () => peer.emit("join", "cooperative", "Ivan"));
      const ticket = await seat;
      peer.emit("action", { type: "loaded" });
      peer.emit("action", { type: "ready", value: true });
      await page.locator("#ready").click();
      await running(page);
      await expect(page.locator("#team")).toContainText("Downed");
      await expect(page.locator("#lifeMessage")).toHaveText("Hold E to revive");
      const before = await snapshot(page);
      expect(before.confirmed.players[ticket.playerId]?.life).toBe("downed");
      const revived = new Promise<Snapshot>((resolve) =>
        peer.on("snapshot", (frame: Snapshot) => {
          if (frame.players[before.playerId]?.score.revives === 1) resolve(frame);
        }),
      );
      await page.keyboard.down("e");
      await expect
        .poll(async () => (await snapshot(page)).confirmed.players[ticket.playerId]?.revive)
        .toBeGreaterThan(0);
      await expect(page.locator("#team")).toContainText("Alive · 50 HP");
      await page.keyboard.up("e");
      expect((await revived).players[ticket.playerId]).toMatchObject({
        life: "alive",
        combat: { health: 50 },
      });
      expect((await snapshot(page)).confirmed.players[before.playerId]?.score.revives).toBe(1);
      await exit(page);
    } finally {
      peer.close();
    }
  });
});

test.describe("Cabin store", () => {
  test.use({
    funds: 1000,
    rules: { ...encounter, firstWave: 2, counts: [1, 1], spawnDelay: 1500 },
    deviceScaleFactor: 0.75,
  });
  test("co-op funds, a primary purchase and held fire agree with the peer", async ({
    page,
    server,
  }) => {
    // Drop only automatic trigger refreshes. Movement and snapshots continue through the gap.
    await page.addInitScript(() => {
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function (data) {
        if (
          typeof data === "string" &&
          data.includes('"type":"hold"') &&
          Reflect.get(window, "dropHolds")
        )
          return;
        send.call(this, data);
      };
    });
    await page.goto("/");
    await page.getByRole("button", { name: "CO-OP" }).click();
    const peer = io(server.url, {
      extraHeaders: { Cookie: await cookie(server.url) },
      auth: { protocol: config.protocol },
      transports: ["websocket"],
      reconnection: false,
    });
    try {
      const admitted = new Promise<Ticket>((resolve) => peer.once("admitted", resolve));
      peer.on("welcome", () => peer.emit("join", "cooperative", "Ivan"));
      const seat = await admitted;
      peer.emit("action", { type: "loaded" });
      peer.emit("action", { type: "ready", value: true });
      await page.locator("#ready").click();
      await running(page);
      const { playerId } = await snapshot(page);
      let observed: Snapshot | undefined;
      peer.on("snapshot", (frame: Snapshot) => {
        observed = frame;
      });
      const panel = page.locator("#shop");
      await page.keyboard.press("b");
      await expect(panel).toBeHidden();
      peer.emit("transact", {
        sessionId: seat.sessionId,
        round: 1,
        seq: 1,
        type: "send",
        recipient: playerId,
        amount: 350,
      });
      await expect(page.locator("#funds")).toContainText("€1,350");
      await page.keyboard.down("w");
      await expect(page.locator("#shopHint")).toBeVisible();
      await page.keyboard.up("w");
      await page.keyboard.press("e");
      await expect(panel).toBeVisible();
      await expect(panel.locator('[data-item="selfRevive"]')).toHaveCount(0);
      const start = (await snapshot(page)).confirmed.run.ticks;
      await page.locator("#amountSent").fill("50");
      await page.locator("#send").click();
      await expect(page.locator("#receipt")).toHaveText("Transfer complete");
      await expect.poll(() => observed?.players[seat.playerId]?.balance).toBe(700);
      await panel.locator('[data-item="smg"]').click();
      await expect(page.locator("#receipt")).toHaveText("Purchased");
      await expect(panel.locator('[data-item="ar"]')).toContainText("Locked");
      await expect
        .poll(() => observed?.players[playerId])
        .toMatchObject({ balance: 50, combat: { weapon: "smg", magazine: 35 } });
      expect((await snapshot(page)).confirmed.run.ticks).toBeGreaterThan(start);
      await page.keyboard.press("b");
      await expect.poll(() => observed?.players[playerId]?.combat.switching).toBe(0);
      await page.keyboard.press("2");
      await expect(page.locator("#activeWeapon")).toHaveText("Pistol");
      await expect.poll(() => observed?.players[playerId]?.combat.switching).toBe(0);
      await page.keyboard.press("1");
      await expect(page.locator("#activeWeapon")).toHaveText("SMG");
      await expect.poll(() => observed?.players[playerId]?.combat.switching).toBe(0);
      await page.mouse.move(350, 240);
      await page.mouse.down();
      await expect.poll(() => observed?.players[playerId]?.combat.magazine).toBeLessThan(32);
      await page.evaluate(() => Reflect.set(window, "dropHolds", true));
      const expiryTicks = Math.ceil((config.staleMs * config.targetHz) / 1000);
      const gap = observed?.tick ?? 0;
      await expect.poll(() => observed?.tick).toBeGreaterThan(gap + expiryTicks + 3);
      await expect.poll(() => observed?.players[playerId]?.combat.cooldown).toBe(0);
      const expiredAt = observed?.tick ?? 0;
      const expired = observed?.players[playerId]?.combat.magazine ?? 0;
      expect(expired).toBeGreaterThan(0);
      await expect.poll(() => observed?.tick).toBeGreaterThan(expiredAt + expiryTicks);
      expect(observed?.players[playerId]?.combat.magazine).toBe(expired);
      await page.evaluate(() => Reflect.set(window, "dropHolds", false));
      await expect.poll(() => observed?.players[playerId]?.combat.magazine).toBeLessThan(expired);
      await page.mouse.up();
      await expect
        .poll(async () => (await snapshot(page)).confirmed.combat.magazine)
        .toBeLessThan(32);
      // Let the last shot finish, then check the peer across a full input expiry window.
      await expect.poll(() => observed?.players[playerId]?.combat.cooldown).toBe(0);
      const stoppedAt = observed?.tick ?? 0;
      const stopped = observed?.players[playerId]?.combat.magazine;
      expect(stopped).toBeGreaterThan(0);
      await expect.poll(() => observed?.tick).toBeGreaterThan(stoppedAt + expiryTicks);
      expect(observed?.players[playerId]?.combat.magazine).toBe(stopped);
      await page.keyboard.down("Tab");
      await expect(page.locator("#statistics")).toContainText("Earnings");
      await expect(page.locator("#statistics")).toContainText("Ivan");
      await page.keyboard.up("Tab");
      await exit(page);
    } finally {
      peer.close();
    }
  });
});

test.describe("Solo equipment", () => {
  test.use({
    funds: 26744,
    deviceScaleFactor: 0.625,
    rules: { ...encounter, bossInterval: 1, locations: [{ x: 0, z: -5.5 }], spawnDelay: 240 },
  });
  test("upgraded health, shock damage and automatic self-revive are confirmed in play", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Singleplayer" }).click();
    await page.locator("#soloLevel").selectOption("nightmare");
    await page.locator("#newGame").click();
    await running(page);
    await page.keyboard.down("w");
    // Release on the first frame in range. A retried visibility check can outlast the walk across the mat.
    await page.waitForFunction(() => document.getElementById("shopHint")?.hidden === false);
    await page.keyboard.up("w");
    await expect(page.locator("#shopHint")).toBeVisible();
    await page.keyboard.press("b");
    await expect(page.locator("#shop")).toBeVisible();
    const buy = (item: string) => page.locator(`[data-item="${item}"]`).click();
    await page.locator('[data-tab="tier1"]').click();
    await buy("upgrade-maxHealth");
    await expect(page.locator("#hpValue")).toHaveText("100 / 120");
    await expect(page.locator('[data-item="upgrade-maxHealth"]')).toContainText("1/5");
    await page.locator('[data-tab="equipment"]').click();
    await buy("shock");
    await expect(page.locator("#belt")).toContainText("Shock 1");
    await buy("selfRevive");
    await expect(page.locator("#insurance")).toContainText("1/1");
    await expect(page.locator("#cash")).toContainText("150");
    await page.keyboard.press("b");
    await page.keyboard.press("h");
    await expect(page.locator("#belt [aria-current]")).toHaveText("Incendiary 0");
    await page.keyboard.press("h");
    await expect(page.locator("#belt [aria-current]")).toHaveText("Shock 1");
    // The boss pursues during shopping. Aim a short throw at its actual slam,
    // instead of relying on it still being at its original spawn two seconds later.
    await page.evaluate(() =>
      window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementY: 550 })),
    );
    await expect(page.locator("#bossBar")).toHaveAttribute("data-warning", "true");
    await page.keyboard.press("g");
    await expect
      .poll(async () => (await snapshot(page)).confirmed.projectiles[0]?.type)
      .toBe("shock");
    await expect(page.locator("#belt [aria-current]")).toHaveText("Shock 0");
    await expect(page.locator("#bossHealth")).toHaveJSProperty("value", 6000 - 60);
    await expect(page.locator("#lifeMessage")).toContainText("Self-revive");
    await expect(page.locator("#danger")).toHaveText("Protected");
    const { confirmed, playerId } = await snapshot(page);
    expect(confirmed.players[playerId]).toMatchObject({
      life: "alive",
      balance: 150,
      score: { damage: 60, selfRevives: 1, deaths: 0 },
      combat: { health: 60, selfRevive: false, levels: { maxHealth: 1 } },
    });
    await expect(page.locator("#insurance")).toContainText("0/1");
    await exit(page);
  });
});

test.describe("Profiles", () => {
  test.use({ rules: { ...encounter, spawnDelay: 900 }, deviceScaleFactor: 0.5 });
  test("solo checkpoint survives restart and New Game requires confirmation", async ({
    page,
    server,
  }) => {
    // Keep a single CI timeline even when teardown interrupts the restart.
    const start = performance.now();
    const times: Record<string, number> = {};
    function milestone(name: string) {
      times[name] = Math.round(performance.now() - start);
    }
    page.once("close", () => {
      milestone("closed");
      if (process.env.CI) console.info("Checkpoint elapsed ms", JSON.stringify(times));
    });
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.requestPointerLock = async () => {
        throw new Error("drag controls");
      };
    });
    await page.goto("/");
    milestone("loaded");
    const play = page.getByRole("button", { name: "Singleplayer" });
    await play.click();
    await expect(page.locator("#continueGame")).toBeDisabled();
    await page.locator("#soloLevel").selectOption("easy");
    await page.locator("#newGame").click();
    await running(page);
    milestone("running");
    const before = await snapshot(page);
    for (const health of [72, 58, 44, 30, 16, 2]) {
      await expect
        .poll(async () => {
          const { combat, enemies } = (await snapshot(page)).confirmed;
          return [combat.cooldown, enemies[0]?.[5]];
        })
        .toEqual([0, health]);
      await compensate(page);
      await page.locator("#game canvas").click();
    }
    await expect(page.locator("#saveStatus")).toHaveText("Saved");
    milestone("saved");
    await exit(page);
    // Unload the menu before shutdown so its socket can't reconnect to the new server.
    await page.goto("about:blank");
    milestone("blank");
    await server.restart();
    milestone("restarted");
    // Keep the profile cookie but request fresh HTML instead of a cached document.
    const response = await page.goto("/?restart=1");
    expect(response?.status()).toBe(200);
    milestone("reloaded");
    await expect(page.getByRole("status")).toHaveText("Server online");
    milestone("online");
    await play.click();
    await expect(page.locator("#saveInfo")).toContainText("Waves cleared 1 · Next wave 2 · Easy");
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.locator("#newGame").click();
    milestone("dismissed");
    await page.locator("#continueGame").click();
    await running(page);
    milestone("continued");
    const after = await snapshot(page);
    expect(after.playerId).not.toBe(before.playerId);
    expect(after.confirmed.run).toMatchObject({
      phase: "intermission",
      completed: 1,
      difficulty: "easy",
    });
    expect(after.confirmed.players[after.playerId]).toMatchObject({
      balance: 699,
      combat: { magazine: 6 },
    });
    await exit(page);
    await play.click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#newGame").click();
    await running(page);
    milestone("replaced");
    expect((await snapshot(page)).confirmed.run.completed).toBe(0);
    await exit(page);
    await play.click();
    await expect(page.locator("#continueGame")).toBeDisabled();
  });

  test("spectator sees live solo play with local camera and settings", async ({ page, server }) => {
    const host = io(server.url, {
      auth: { protocol: config.protocol },
      extraHeaders: { Cookie: await cookie(server.url) },
      reconnection: false,
    });
    try {
      host.on("welcome", () => host.emit("join", "singleplayer", "Ana"));
      host.on("admitted", () => host.emit("action", { type: "loaded" }));
      await new Promise((resolve) => host.once("snapshot", resolve));
      await page.goto("/");
      await page.getByRole("button", { name: "Spectate" }).click();
      await running(page);
      await expect(page.locator("#prototype")).toContainText("Spectating · Ana");
      await expect.poll(async () => (await snapshot(page)).renderedEnemies).toBe(1);
      const first = await snapshot(page);
      await page.keyboard.down("w");
      await page.locator("#game canvas").click();
      await page.evaluate(() =>
        window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: 100 })),
      );
      await expect.poll(async () => (await snapshot(page)).yaw).toBeCloseTo(0.2);
      await page.keyboard.press("Escape");
      await page.locator("#openSettings").click();
      await page.locator("#field").fill("74");
      await page.locator("#back").click();
      await expect.poll(async () => (await snapshot(page)).tick).toBeGreaterThan(first.tick);
      const state = await snapshot(page);
      expect(state.confirmed.z).toBe(first.confirmed.z);
      expect(state.confirmed.combat.magazine).toBe(12);
      expect(Object.keys(state.confirmed.players)).toHaveLength(1);
      await page.locator("#returnMenu").click();
      await expect(page.locator("#menu")).toBeVisible();
      await new Promise((resolve) => host.once("snapshot", resolve));
    } finally {
      host.close();
    }
  });
});

test.describe("LAN rescue", () => {
  test.use({ rules: rescueEncounter, deviceScaleFactor: 0.5 });
  test("two independent Normal browsers hold E through key repeats", async ({
    browser,
    page,
    server,
  }) => {
    const guest = await browser.newPage({
      deviceScaleFactor: 0.5,
      viewport: { width: 720, height: 480 },
    });
    try {
      await useLow(guest);
      for (const client of [page, guest]) {
        await client.goto(`${server.url}/?perf=1`);
        await client.getByRole("button", { name: "CO-OP" }).click();
        await client.locator("#ready").click();
      }
      await Promise.all([page, guest].map(running));
      const hostId = (await snapshot(page)).playerId;
      const guestId = (await snapshot(guest)).playerId;
      expect(hostId).not.toBe(guestId);
      await expect(page.locator("#lifeMessage")).toHaveText("Hold E to revive");
      await page.keyboard.down("e");
      await expect
        .poll(async () => (await snapshot(guest)).confirmed.players[guestId]?.revive)
        .toBeGreaterThan(0);
      for (let i = 0; i < 40; i++) await page.keyboard.down("e");
      expect(server.diagnostics()).toEqual([]);
      server.dropPlayer(hostId);
      for (const client of [page, guest]) await expect(client.locator("#resume")).toBeEnabled();
      expect((await snapshot(page)).playerId).toBe(hostId);
      expect(await page.evaluate(() => Reflect.get(window, "connectionHistory"))).toContain(
        "io server disconnect",
      );
      expect(server.diagnostics()).toMatchObject([
        { reason: "server namespace disconnect", abusive: false, holding: true },
        { restore: "admitted" },
      ]);
      await page.locator("#resume").click();
      await guest.locator("#resume").click();
      await expect(page.locator("#team")).toContainText("Alive · 50 HP");
      await page.keyboard.up("e");
      for (const client of [page, guest]) {
        await running(client);
        await expect
          .poll(async () => (await snapshot(client)).confirmed.players[hostId]?.score.revives)
          .toBe(1);
      }
    } finally {
      await guest.close();
    }
  });
});

test.describe("Team continuity", () => {
  test.use({
    rules: { ...encounter, spawnDelay: 900, locations: [{ x: 1.48, z: 6.9 }] },
    deviceScaleFactor: 0.5,
  });
  test("host chooses new or continued team game and saves the shopping break", async ({
    page,
    server,
  }) => {
    const identity = await cookie(server.url);
    for (const continuing of [false, true]) {
      await page.goto("/");
      await page.getByRole("button", { name: "CO-OP" }).click();
      await expect(page.locator("#ready")).toBeEnabled();
      if (!continuing) await page.locator("#level").selectOption("easy");
      const guest = io(server.url, {
        auth: { protocol: config.protocol },
        extraHeaders: { Cookie: identity },
        reconnection: false,
        autoConnect: false,
      });
      try {
        let seq = 0,
          player = "";
        guest.on("welcome", () => guest.emit("join", "cooperative", "Ivan"));
        guest.on("admitted", (ticket: Ticket) => {
          player = ticket.playerId;
          guest.emit("action", { type: "loaded" });
        });
        guest.on("snapshot", (frame: Snapshot) => {
          const p = frame.players[player];
          if (continuing || !p || frame.run.phase !== "active" || p.combat.cooldown) return;
          guest.emit("combat", {
            type: "fire",
            tick: frame.tick,
            seq: ++seq,
            sessionId: frame.sessionId,
            round: frame.round,
            yaw: 0,
            pitch: -0.14 - (p.recoil?.pitch ?? 0),
          });
        });
        guest.connect();
        if (continuing) {
          await expect(page.locator("#teamContinue")).toBeEnabled();
          await expect(page.locator("#ready")).toBeDisabled();
          page.once("dialog", (dialog) => dialog.dismiss());
          await page.locator("#teamNew").click();
          await page.locator("#teamContinue").click();
          await expect(page.locator("#level")).toHaveValue("easy");
          await page.locator("#ready").click();
        } else {
          await expect(page.locator("#teamContinue")).toBeDisabled();
          await page.locator("#teamNew").click();
        }
        guest.emit("action", { type: "ready", value: true });
        await running(page);
        if (!continuing) await expect(page.locator("#saveStatus")).toHaveText("Saved");
        await expect(page.locator("#transition")).toBeVisible();
        const state = await snapshot(page);
        expect(state.confirmed.players[player]).toMatchObject({
          balance: 699,
          combat: { magazine: 6 },
          score: { kills: 1 },
        });
        expect(state.confirmed.players[state.playerId]?.balance).toBe(669);
        await page.keyboard.press("Escape");
        await expect(page.locator("#adminEntry")).toBeVisible();
        await page.locator("#adminEntry").click();
        await page.locator("#adminPanel").getByText("Back").click();
        if (!continuing) {
          await page.locator("#saveGame").click();
          await expect(page.locator("#pauseStatus")).toHaveText("Saved");
          await page.locator("#saveGame").click();
          await expect(page.locator("#pauseStatus")).toContainText("up to date");
        }
        await exit(page);
      } finally {
        guest.close();
      }
      if (!continuing) {
        await page.goto("about:blank");
        await server.restart();
      }
    }
  });
});

test.describe("Run inventory", () => {
  test.use({
    funds: 20000,
    rules: { ...encounter, firstWave: 10, counts: Array(10).fill(1), spawnDelay: 1500 },
    deviceScaleFactor: 0.5,
  });
  test("shop tabs quote bulk totals and retain owned weapons without a second charge", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Singleplayer" }).click();
    await page.locator("#newGame").click();
    await running(page);
    const hud = await page.locator("#progress").evaluate((node) => {
      const funds = node.querySelector("#funds")?.getBoundingClientRect();
      const wave = node.querySelector("#wave")?.getBoundingClientRect();
      return (
        !!funds &&
        !!wave &&
        funds.top >= wave.bottom &&
        funds.right <= innerWidth &&
        funds.left > innerWidth / 2
      );
    });
    expect(hud).toBe(true);
    await page.keyboard.down("w");
    await expect(page.locator("#shopHint")).toBeVisible();
    await page.keyboard.up("w");
    await page.keyboard.press("b");
    const item = (id: string) => page.locator(`[data-item="${id}"]`);
    const tab = (id: string) => page.locator(`[data-tab="${id}"]`).click();
    await expect(page.locator("#shopTabs button")).toHaveCount(6);
    const selected = page.locator('#shopTabs button[aria-pressed="true"]');
    for (const key of [
      "vitals",
      "primary",
      "ammo",
      "tier1",
      "tier2",
      "equipment",
      "vitals",
      "primary",
    ]) {
      await page.keyboard.press(
        key === "vitals" && (await selected.getAttribute("data-tab")) === "primary" ? "q" : "e",
      );
      await expect(selected).toHaveAttribute("data-tab", key);
      await expect(page.locator("#shop")).toBeVisible();
    }
    await expect(item("smg")).toContainText("€1,250");
    await item("smg").click();
    // Wait for the authoritative purchase and switch lock before the next request.
    await expect(item("smg")).toContainText("Equipped");
    await expect(item("ar")).toBeEnabled();
    await item("ar").click();
    await expect(item("ar")).toContainText("Equipped");
    await expect(item("smg")).toContainText("Owned");
    await expect(item("smg")).toBeEnabled();
    await item("smg").click();
    await expect(item("smg")).toContainText("Equipped");
    await expect(page.locator("#cash")).toContainText("€14,375");
    // Finishing the last switch rebuilds the catalogue and resets quantity selectors.
    await expect.poll(async () => (await snapshot(page)).confirmed.combat.switching).toBe(0);
    await tab("tier2");
    await expect(item("upgrade-deadeye")).toBeDisabled();
    await tab("tier1");
    await item("reserve-smg").click();
    await tab("ammo");
    await item("ammo-smg").locator("..").locator("select").selectOption("2");
    await expect(item("ammo-smg")).toContainText("+53");
    await expect(item("ammo-smg")).toContainText("€40");
    await item("ammo-smg").click();
    await expect(item("ammo-smg")).toContainText("228/228");
    await tab("equipment");
    await item("frag").locator("..").locator("select").selectOption("3");
    await expect(item("frag")).toContainText("€563");
    await item("frag").click();
    await expect(page.locator("#cash")).toContainText("€13,272");
    await tab("vitals");
    await expect(item("armor")).toBeDisabled();
    await page.keyboard.press("b");
    await exit(page);
  });
});
test.describe("English gameplay context", () => {
  test.use({ rules: { ...encounter, spawnDelay: 1500 } });
  test("Croatian menu opens an English shop, last-target marker and automatic Admin Area", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTitle("Hrvatski").click();
    await page.locator("#menu button").first().click();
    await page.locator("#newGame").click();
    await running(page);
    await expect(page.locator("#lastEnemy")).toContainText("Last enemy");
    await page.keyboard.down("w");
    await expect(page.locator("#shopHint")).toBeVisible();
    await page.keyboard.up("w");
    await page.keyboard.press("b");
    await expect(page.locator("#shopTitle")).toContainText("Cabin store");
    await expect(page.locator("#shopTabs")).toContainText("Weapons");
    await page.keyboard.press("b");
    await page.keyboard.press("Escape");
    await expect(page.locator("#adminEntry")).toHaveText("Admin Area");
    await page.locator("#adminEntry").click();
    await expect(page.locator("#adminPanel")).toContainText("Toggle God Mode");
    await expect(page.locator("#adminPanel input[type=password]")).toHaveCount(0);
  });
});

test("uses one decoded bank and still fires with both pistol takes unavailable", async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route("**/audio/*.ogg", (route) => {
    const name = route.request().url().split("/").at(-1) ?? "";
    requests.push(name);
    if (name === "pistol0.ogg") return route.fulfill({ status: 404 });
    if (name === "pistol1.ogg")
      return route.fulfill({ body: "bad data", contentType: "audio/ogg" });
    return route.continue();
  });
  await page.goto("/");
  await page.locator("#menu button").first().click();
  await page.locator("#newGame").click();
  await running(page);
  const canvas = page.locator("#game canvas");
  const metrics = () => canvas.evaluate((el) => Reflect.get(el, "metrics").audio);
  await expect.poll(async () => (await metrics()).decoded).toBe(28);
  expect(new Set(requests).size).toBe(30);
  await page.keyboard.press("f");
  await expect
    .poll(async () => await canvas.evaluate((el) => Reflect.get(el, "metrics").flashlight))
    .toBe(true);
  await canvas.click();
  await expect.poll(async () => (await snapshot(page)).confirmed.combat.magazine).toBe(11);
  await page.keyboard.press("f");
  await expect
    .poll(async () => await canvas.evaluate((el) => Reflect.get(el, "metrics").flashlight))
    .toBe(false);
  expect(requests).toHaveLength(30);
  await exit(page);
});

test.describe("Loot and team shopping", () => {
  test.use({
    rules: {
      ...encounter,
      counts: [3, 1],
      spawnInterval: 1,
      spawnDelay: 1500,
      locations: [
        { x: 0, z: 7 },
        { x: 1.5, z: 7 },
        { x: 8, z: 9 },
      ],
    },
    deviceScaleFactor: 0.5,
  });
  test("confirmed loot, chain income and CO-OP shop hold through zero", async ({
    page,
    server,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "CO-OP" }).click();
    const peer = io(server.url, {
      extraHeaders: { Cookie: await cookie(server.url) },
      auth: { protocol: config.protocol },
      reconnection: false,
    });
    try {
      peer.on("welcome", () => peer.emit("join", "cooperative", "Ivan"));
      peer.on("admitted", () => {
        peer.emit("action", { type: "loaded" });
        peer.emit("action", { type: "ready", value: true });
      });
      await page.locator("#ready").click();
      await running(page);
      const sim = server.simulation();
      const { playerId } = await snapshot(page);
      sim.field.drop({ x: -0.8, z: 8.5 }, 0.153);
      await expect(page.locator('[data-kind="damageBoost"]')).toBeVisible();
      await page.keyboard.down("w");
      await expect(page.locator("#pickup")).toContainText("DAMAGE BOOST");
      await page.keyboard.up("w");
      await expect(page.locator("#powers")).toContainText(/DAMAGE BOOST\d+\.\ds/);
      await expect.poll(() => sim.waves.active.length).toBe(3);
      const projectiles = "projectiles",
        random = "random";
      sim[random] = () => 0.99; // Do not let random extra money affect the exact wallet check.
      sim.field[projectiles].push({
        id: 900,
        owner: playerId,
        type: "frag",
        x: 0,
        z: 7,
        y: 0,
        dx: 0,
        dz: 0,
        remaining: 1,
      });
      await expect(page.locator("#chainBonus")).toContainText("DOUBLE KILL x2");
      await expect(page.locator("#chainBonus")).toContainText("€5 TOTAL");
      await expect(page.locator("#funds")).toContainText("€565");
      await page.keyboard.down("w");
      await expect(page.locator("#shopHint")).toBeVisible();
      await page.keyboard.up("w");
      await page.keyboard.press("b");
      await expect.poll(() => sim.waves.run.shopping).toEqual([playerId]);
      for (const e of sim.waves.active) e.health = 0;
      await expect.poll(() => sim.waves.run.phase).toBe("intermission");
      sim.waves.run.intermission = 2;
      await expect(page.locator("#shopStatus")).toContainText(
        "Finish shopping to start the next wave.",
      );
      await page.keyboard.press("e");
      await expect(page.locator('[data-tab="ammo"]')).toHaveAttribute("aria-pressed", "true");
      expect(sim.waves.active).toHaveLength(0);
      expect(sim.waves.run.intermission).toBe(0);
      await page.keyboard.press("Escape");
      await expect(page.locator("#shopWaiting")).toContainText("Starting in");
      await expect(page.locator("#wave")).toHaveText("Wave 2");
    } finally {
      peer.close();
    }
  });
});

test.describe("Loot label placement", () => {
  test.use({ rules: { ...encounter, spawnDelay: 1500 } });
  test("near drops take the three clear slots and follow resize and cover", async ({
    page,
    server,
  }) => {
    await page.goto("/");
    await page.locator("#menu button").first().click();
    await page.locator("#newGame").click();
    await running(page);
    const sim = server.simulation();
    const original = sim.snapshot.bind(sim);
    const kinds = ["money", "ammo", "health", "armor"] as const;
    let items: Snapshot["loot"] = kinds.map((type, i) => ({
      id: i,
      type,
      remaining: 90,
      x: 0.75,
      z: 8.2 + i * 0.1,
    }));
    let remaining = 120;
    sim.snapshot = (id) => {
      const frame = original(id);
      frame.loot = items;
      for (const player of Object.values(frame.players)) {
        if (remaining) {
          player.combat.effects = { damageBoost: remaining };
          player.chain = { count: 15, total: 70, paid: 2, remaining, window: 120 };
        }
      }
      return frame;
    };
    const timer = page.locator("#powers > div:visible .powerClock");
    const chain = page.locator("#chainBonus");
    await expect(timer).toHaveText(/^(3\.9|4\.0)s$/);
    await expect(chain).toContainText("€70 TOTAL   ·   +€2 LAST");
    remaining = 1;
    await expect(timer).toHaveText(/^0\.[01]s$/);
    await expect(chain).toContainText(/0\.[01]s/);
    remaining = 120;
    await expect(timer).toHaveText(/^(3\.9|4\.0)s$/);
    remaining = 0;
    await expect(timer).toHaveCount(0);
    await expect(chain).toBeHidden();
    const visible = page.locator("#lootLabels > div:visible");
    await expect(visible).toHaveCount(3);
    await expect(visible).toHaveText([/AMMO/, /HEALTH/, /ARMOR PACK/]);
    const boxes = await visible.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().toJSON()),
    );
    const crosshair = await page.locator("#crosshair").boundingBox();
    expect(boxes[0].bottom).toBeLessThanOrEqual(boxes[1].top);
    expect(boxes[1].bottom).toBeLessThanOrEqual(boxes[2].top);
    expect(boxes[2].bottom).toBeLessThan((crosshair?.y ?? 0) - 10);
    await page.setViewportSize({ width: 960, height: 540 });
    await expect
      .poll(async () => (await visible.last().boundingBox())?.x ?? 0)
      .toBeGreaterThan(boxes[2].x + 90);
    // Keep the ID and type while crossing the cabin wall and returning to the doorway.
    items = [{ id: 3, type: "armor", remaining: 60, x: 3, z: 4 }];
    await expect(visible).toHaveCount(0);
    items = [{ id: 3, type: "armor", remaining: 45, x: 0, z: 4 }];
    await expect(visible).toHaveText([/ARMOR PACK/]);
    items = [];
    await expect(visible).toHaveCount(0);
    await exit(page);
    await expect(page.locator("#lootLabels > div,#powers > div")).toHaveCount(0);
  });
});

test.describe("Kill chain layout", () => {
  test.use({ rules: { ...encounter, spawnDelay: 1500 }, deviceScaleFactor: 0.5 });
  test("chain and timer clear the crosshair, wave and boss HUD", async ({ page, server }) => {
    await page.goto("/");
    await page.locator("#menu button").first().click();
    await page.locator("#newGame").click();
    await running(page);
    const sim = server.simulation();
    const snapshot = sim.snapshot.bind(sim);
    sim.snapshot = (id) => {
      const frame = snapshot(id);
      for (const player of Object.values(frame.players)) {
        player.chain = { count: 15, total: 70, paid: 2, remaining: 105, window: 120 };
        player.combat.effects = { damageBoost: 105 };
      }
      return frame;
    };
    await expect(page.locator("#chainBonus")).toContainText("FINAL STAND x15");
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
      [3440, 1440],
      [1024, 576],
    ] as const) {
      await page.setViewportSize({ width, height });
      const layout = await page.evaluate(() => {
        const get = (id: string) => document.getElementById(id) as HTMLElement;
        const chain = get("chainBonus");
        const r = chain.getBoundingClientRect();
        // Exercise simultaneous announcements even when the server normally separates them.
        const boss = get("bossBar"),
          transition = get("transition");
        boss.hidden = transition.hidden = false;
        get("bossTitle").textContent = "Boss · Slam 1.2s";
        get("next").textContent = "Wave 11";
        const overlaps = [
          "bossBar",
          "transition",
          "progress",
          "powers",
          "drag",
          "crosshair",
        ].filter((id) => {
          const rect = get(id).getBoundingClientRect();
          return (
            rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top
          );
        });
        boss.hidden = transition.hidden = true;
        return {
          x: r.x + r.width / 2,
          y: r.y + r.height / 2,
          bottom: r.bottom,
          overlaps,
          bar: getComputedStyle(chain, "::after").height,
        };
      });
      expect(layout.x).toBeCloseTo(width / 2, 0);
      expect(layout.y).toBeCloseTo(height * 0.23, 0);
      expect(layout.bottom).toBeLessThan(height * 0.32);
      expect(layout.overlaps, `${width} × ${height}`).toEqual([]);
      expect(layout.bar).toBe("2px");
      if (process.env.CHAIN_EVIDENCE && width === 2560)
        await page.screenshot({ path: process.env.CHAIN_EVIDENCE, quality: 86 });
    }
    await exit(page);
  });
});
