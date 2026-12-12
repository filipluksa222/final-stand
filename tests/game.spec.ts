import { expect, type Page, test } from "@playwright/test";

test.use({ viewport: { width: 720, height: 480 } });

async function snapshot(page: Page) {
  return page.locator("#game canvas").evaluate(
    (canvas) =>
      (
        canvas as HTMLCanvasElement & {
          snapshot: {
            tick: number;
            x: number;
            z: number;
            yaw: number;
            mode: string;
            distance: number;
            fov: number;
          };
        }
      ).snapshot,
  );
}

test("prototype draws, moves, sprints, aims and freezes on pause", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Singleplayer" }).click();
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
  const initial = await snapshot(page);
  await page.mouse.move(350, 240);
  await page.mouse.down({ button: "right" });
  await expect.poll(async () => (await snapshot(page)).fov).toBeLessThan(53);
  expect((await snapshot(page)).distance).toBeLessThan(initial.distance - 1);
  await page.mouse.up({ button: "right" });
  await expect.poll(async () => (await snapshot(page)).fov).toBeGreaterThan(64);
  await page.keyboard.down("Shift");
  await page.keyboard.down("w");
  await expect.poll(async () => (await snapshot(page)).mode).toBe("sprint");
  await expect(page.locator("#energy")).not.toHaveJSProperty("value", 100);
  await page.keyboard.press("Escape");
  await expect(page.locator("#paused")).toBeVisible();
  const stopped = await snapshot(page);
  expect(Math.hypot(stopped.x - initial.x, stopped.z - initial.z)).toBeGreaterThan(0.1);
  await page.keyboard.up("Shift");
  await page.keyboard.up("w");
  await page.locator("#openSettings").click();
  await page.locator("#back").click();
  expect(await snapshot(page)).toEqual(stopped);
  await page.locator("#resume").click();
  await expect.poll(async () => (await snapshot(page)).tick).toBeGreaterThan(stopped.tick);
  expect(await snapshot(page)).toMatchObject({ mode: "idle", z: stopped.z, x: stopped.x });
});

test("lock loss and denial recover, with one active session after re-entry", async ({ page }) => {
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
  const old = await page.locator("#game canvas").elementHandle();
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.locator("#paused")).toBeVisible();
  await page.locator("#resume").click();
  await expect(page.locator("#drag")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.locator("#returnMenu").click();
  await expect(page.locator("#game canvas")).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Server online");
  const before = await old?.getProperty("snapshot").then((handle) => handle.jsonValue());
  await play.click();
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.locator("#drag")).toBeVisible();
  await page.evaluate(() =>
    window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: 100 })),
  );
  expect((await snapshot(page)).yaw).toBeCloseTo(0.2);
  await page.keyboard.down("d");
  await expect.poll(async () => (await snapshot(page)).x).toBeGreaterThan(0);
  expect(await old?.getProperty("snapshot").then((handle) => handle.jsonValue())).toEqual(before);
  await page.keyboard.press("Escape");
  await page.locator("#returnMenu").click();
  await expect(play).toBeEnabled();
});

test("Croatian and camera preferences persist across reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.locator("#speed").fill("1.8");
  await page.locator("#field").fill("78");
  await page.locator("#locale").selectOption("hr");
  await page.getByRole("button", { name: "Natrag" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Postavke" }).click();
  await expect(page.locator("#factor")).toHaveText("1.8×");
  await expect(page.locator("#degrees")).toHaveText("78°");
  await page.locator("#back").click();
  await page.getByRole("button", { name: "Jedan igrač" }).click();
  await expect(page.locator("#stamina")).toHaveText("Izdržljivost");
  expect((await snapshot(page)).fov).toBe(78);
  await page.keyboard.press("Escape");
  await expect(page.locator("#resume")).toHaveText("Nastavi");
});
