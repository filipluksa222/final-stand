import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { createServer } from "vite";
import { elites, ordinary } from "../src/client/rendering/enemyAssets.ts";
import { test } from "./fixtures.ts";
import { encounter } from "./scenario.ts";

test.use({
  rules: { ...encounter, spawnDelay: 0 },
  viewport: { width: 720, height: 480 },
  deviceScaleFactor: 0.5,
});

test("compiled server delivers all eight exact binaries, with no studio page", async ({
  request,
}) => {
  for (const key of [...ordinary, ...elites]) {
    const url = `/enemies/${key}.glb`;
    const response = await request.get(url);
    expect(response.ok()).toBe(true);
    expect((await response.body()).equals(readFileSync(`public${url}`))).toBe(true);
    expect(response.headers().etag).toBeTruthy();
  }
  expect((await request.get("/tests/enemy-fixture.ts")).ok()).toBe(false);
});

for (const failure of [false, true]) {
  test(
    failure
      ? "failed Walker uses isolated fallback"
      : "Ordinary models load once and Walker winds up in play",
    async ({ page }) => {
      const requests: string[] = [];
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.text().includes("Shader Error")) errors.push(message.text());
      });
      page.on("request", (r) => {
        if (r.url().endsWith(".glb")) requests.push(new URL(r.url()).pathname);
      });
      if (failure) await page.route("**/enemies/walker.glb", (route) => route.abort());
      await page.addInitScript(() =>
        localStorage.setItem("final-stand:preferences", JSON.stringify({ graphics: "low" })),
      );
      await page.goto("/");
      await page.getByRole("button", { name: "Singleplayer" }).click();
      await page.locator("#newGame").click();
      await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
      const surface = page.locator("#game canvas");
      const state = () => surface.evaluate((el) => Reflect.get(el, "metrics").enemies);
      await expect.poll(state).toMatchObject({
        loaded: failure ? ordinary.slice(1) : ordinary,
        failed: failure ? ["walker"] : [],
      });
      await expect
        .poll(() => surface.evaluate((el) => Reflect.get(el, "snapshot").renderedEnemies))
        .toBe(1);
      if (!failure) {
        await expect
          .poll(async () => (await state()).actors[0]?.[2], { intervals: [50, 100] })
          .toBe("Attack");
        expect(await surface.evaluate((el) => Reflect.get(el, "metrics").textures)).toBe(6);
      }
      await expect(page.locator("#hpMeter")).not.toHaveJSProperty("value", 100);
      await page.keyboard.press("Escape");
      await expect(page.locator("#resume")).toBeVisible();
      const frozen = await state();
      await page.locator("#openSettings").click();
      await page.locator("#quality").selectOption("medium");
      await page.locator("#quality").selectOption("low");
      expect(await state()).toEqual(frozen);
      expect(requests.sort()).toEqual(ordinary.map((k) => `/enemies/${k}.glb`).sort());
      expect(errors).toEqual([]);
    },
  );
}

test("isolated Elite studio keeps dedicated red emission and releases every batch", async ({
  page,
}) => {
  const vite = await createServer({ server: { host: "127.0.0.1", port: 0 }, appType: "custom" });
  try {
    await vite.listen();
    await page.route("**/probe.html", (route) =>
      route.fulfill({ contentType: "text/html", body: "<body></body>" }),
    );
    await page.goto(new URL("probe.html", vite.resolvedUrls?.local[0]).href);
    const runs = await page.evaluate(async (path) => {
      const fixture: typeof import("./enemy-fixture.ts") = await import(path);
      const runs = [];
      for (const mode of ["low", "medium"] as const) {
        const studio = await fixture.studio(mode, undefined, 480);
        studio.draw(studio.keys, "Walk", 0.2);
        studio.draw(studio.elites, "Idle", 0, true);
        const gl = studio.renderer.getContext();
        const px = new Uint8Array(gl.drawingBufferHeight * gl.drawingBufferWidth * 4);
        gl.readPixels(
          0,
          0,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          px,
        );
        const eyes = studio.scene.children.filter(
          (node) => "material" in node && (node.material as { name: string }).name === "Ember",
        );
        let crimson = 0;
        for (let i = 0; i < px.length; i += 4)
          if ((px[i] ?? 0) > 210 && (px[i + 1] ?? 255) < 65 && (px[i + 2] ?? 255) < 75) crimson++;
        runs.push({
          eyes: eyes.length,
          crimson,
          end: studio.dispose(),
          after: { ...studio.renderer.info.memory },
        });
      }
      return runs;
    }, "/tests/enemy-fixture.ts");
    for (const run of runs) {
      expect(run.eyes).toBe(4);
      expect(run.crimson).toBeGreaterThan(0);
      expect(run.end).toEqual({ children: 0, geometries: 0, textures: 1 });
      expect(run.after).toEqual({ geometries: 0, textures: 0 });
    }
  } finally {
    await vite.close();
  }
});
