import { expect } from "@playwright/test";
import { test } from "./fixtures.ts";

test("development menu and language selection", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("FINAL STAND");
  await expect(page.getByRole("heading")).toHaveText("FINAL STAND");
  await expect(page.locator("#version")).toHaveText("v0.9.4.3");
  const menu = page.locator("#menu button");
  await expect(menu).toHaveText([
    "Singleplayer",
    "CO-OP",
    "Spectate",
    "Statistics",
    "Settings",
    "Changelog",
  ]);
  await expect(menu.first()).toBeEnabled();
  await expect(menu.last()).toBeEnabled();
  await expect(page.locator("#menu button:disabled")).toHaveCount(0);
  await expect(page.getByText(/Online horde survival/)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Server online");
  await page.getByTitle("Hrvatski").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hr");
  await expect(menu).toHaveText([
    "Singleplayer",
    "CO-OP",
    "Spectate",
    "Statistika",
    "Postavke",
    "Novosti",
  ]);
  await expect(page.getByRole("status")).toHaveText("Poslužitelj je dostupan");
  await page.getByTitle("English").click();
  await expect(menu.first()).toHaveText("Singleplayer");
});

test("status recovers after transport becomes reachable", async ({ page }) => {
  const transport = "**/socket.io/**";
  let offline = true;
  await page.routeWebSocket(transport, (socket) => {
    if (offline) void socket.close();
    else socket.connectToServer();
  });
  await page.route(transport, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Server offline");
  offline = false;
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

test("failed gameplay module explains how to recover and prevents premature admission", async ({
  page,
}) => {
  await page.route("**/assets/session-*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Game files could not load");
  await expect(page.locator("#menu button").first()).toBeDisabled();
  await page.getByTitle("Hrvatski").click();
  await expect(page.getByRole("alert")).toContainText("Datoteke igre");
});

test("missing optional menu art still admits a player to real WebGL", async ({ page }) => {
  await page.route("**/assets/forest-*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("still play");
  await page.locator("#menu button").first().click();
  await page.locator("#newGame").click();
  await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
  await expect(page.locator("#game canvas")).toBeVisible();
});

test("head markers are red and English wave and funds clear the boss HUD", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Server online");
  await page.evaluate(async () => {
    const node = (id: string) => document.getElementById(id) as HTMLElement;
    for (const id of ["game", "bossBar", "hitmarker"]) node(id).hidden = false;
    node("wave").textContent = "Boss wave 70";
    node("remaining").textContent = "Remaining 1320";
    node("kills").textContent = "Kills 15000";
    node("funds").textContent = "Funds · €999,999,999";
    node("bossTitle").textContent = "Boss · 17500";
    await document.fonts.ready;
  });
  const marker = page.locator("#hitmarker");
  await expect(marker).toHaveCSS("color", "rgb(255, 255, 255)");
  await marker.evaluate((node) => node.classList.add("head"));
  await expect(marker).toHaveCSS("color", "rgb(255, 53, 69)");
  for (const [width, height] of [
    [720, 480],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const rect = (id: string) =>
        (document.getElementById(id) as HTMLElement).getBoundingClientRect();
      return {
        gap: rect("progress").left - rect("bossBar").right,
        below: rect("funds").top - rect("wave").bottom,
        margin: innerWidth - rect("funds").right,
      };
    });
    expect(layout.gap).toBeGreaterThan(0);
    expect(layout.below).toBeGreaterThanOrEqual(0);
    expect(layout.margin).toBeGreaterThan(0);
  }
});
test("bilingual player history fits narrow screens and returns to menu", async ({ page }) => {
  await page.goto("/");
  for (const hr of [false, true]) {
    if (hr) {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.getByTitle("Hrvatski").click();
    }
    await expect(page.locator("#signature")).toHaveText("Made by LuXa");
    await expect(page.locator("#map")).toHaveText("The Forest Cabin");
    await page.getByRole("button", { name: hr ? "Novosti" : "Changelog" }).click();
    const list = page.locator("#releases");
    await expect(list.locator("article").first()).toContainText(
      hr ? "Korak igrača" : "Player stride",
    );
    await expect(list.locator("article").nth(1)).toContainText(
      hr ? "Kretanje i ograničenje FPS-a" : "Movement and FPS limit",
    );
    await expect(list.locator("article").nth(2)).toContainText(
      hr ? "Prikaz oznaka plijena" : "Loot label performance",
    );
    await expect(list.locator("article").nth(3)).toContainText(
      hr ? "Plijen, pojačanja i nizovi ubojstava" : "Loot, power-ups and kill chains",
    );
    await expect(list.locator("article").nth(4)).toContainText(
      hr ? "Novi glas najavljivača" : "New announcer voice",
    );
    expect(
      await page.evaluate(async () => {
        await document.fonts.ready;
        const letters = "ČĆŽŠĐčćžšđ";
        const faces = await document.fonts.load('700 18px "Barlow Condensed"', letters);
        return faces.length > 0 && faces.every((face) => face.status === "loaded");
      }),
    ).toBe(true);
    await expect(list.locator("b").first()).toHaveText("0.9.4.3");
    await expect(list.locator("b").last()).toHaveText("0.1.0");
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator("#changeBack")).toBeInViewport({ ratio: 1 });
    await page.locator("#changeBack").click();
    await expect(page.locator("#menu")).toBeVisible();
  }
});
