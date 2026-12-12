import { expect } from "@playwright/test";
import { test } from "./fixtures.ts";

test("development menu and language selection", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("FINAL STAND");
  await expect(page.getByRole("heading")).toHaveText("FINAL STAND");
  await expect(page.locator("#version")).toHaveText("v0.4.0-alpha.1");
  const menu = page.locator("#menu button");
  await expect(menu).toHaveText([
    "Singleplayer",
    "Co-op Survival",
    "Spectate",
    "Statistics",
    "Settings",
  ]);
  await expect(menu.first()).toBeEnabled();
  await expect(menu.last()).toBeEnabled();
  await expect(page.locator("#menu button:disabled")).toHaveCount(2);
  await expect(page.getByText(/Online combat prototype/)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Server online");
  await page.getByTitle("Hrvatski").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hr");
  await expect(menu).toHaveText([
    "Jedan igrač",
    "Suradničko preživljavanje",
    "Promatranje",
    "Statistika",
    "Postavke",
  ]);
  await expect(page.getByRole("status")).toHaveText("Poslužitelj je dostupan");
  await page.getByTitle("English").click();
  await expect(menu.first()).toHaveText("Singleplayer");
});

test("status recovers after transport becomes reachable", async ({ page }) => {
  const transport = "**/socket.io/**";
  await page.route(transport, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Server offline");
  await page.unroute(transport);
  await expect(page.getByRole("status")).toHaveText("Server online");
});

test("WebGL draws a nonuniform frame and follows viewport changes", async ({ page }) => {
  await page.goto("/");
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  for (const [width, height] of [
    [1100, 700],
    [860, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(canvas).toHaveCSS("width", `${width}px`);
    await expect(canvas).toHaveCSS("height", `${height}px`);
    const colors = await canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext("webgl2");
      if (!gl) throw new Error("No WebGL 2 context");
      // Read the freshly rendered frame before the compositor clears it.
      window.dispatchEvent(new Event("resize"));
      const pixels = new Uint8Array(el.width * 4);
      gl.readPixels(0, el.height / 2, el.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return new Set(new Uint32Array(pixels.buffer)).size;
    });
    expect(colors).toBeGreaterThan(10);
    await expect(page.locator("#menu")).toBeInViewport({ ratio: 1 });
  }
});
test("WebGL initialization failure leaves a usable localized menu", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", { value: () => null });
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Enable WebGL 2");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByTitle("Hrvatski").click();
  await expect(page.getByRole("alert")).toContainText("Uključite WebGL 2");
  await expect(page.getByRole("status")).toHaveText("Poslužitelj je dostupan");
});
