import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import type { RunReport } from "../src/client/developer/runner.ts";
import { test } from "./fixtures.ts";

const evidence = process.env.DEV_EVIDENCE;
test.use({ viewport: { width: 1120, height: 800 }, deviceScaleFactor: evidence ? 1 : 0.5 });
async function capture(page: Page, name: string) {
  if (!evidence) return;
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: `${evidence}/${name}.jpg`, quality: 82 });
}
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/GL_INVALID|Shader Error|WebGL: INVALID/.test(msg.text())) errors.push(msg.text());
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.addInitScript(() =>
    localStorage.setItem("final-stand:preferences", JSON.stringify({ graphics: "low" })),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Singleplayer" }).click();
  await page.locator("#newGame").click();
  await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
  await page.keyboard.press("Escape");
  await page.locator("#adminEntry").click();
  await capture(page, "admin");
  await page.locator("#developerEntry").click();
  await expect(page.locator("#saveGame")).toBeEnabled();
  return errors;
}
test("paused tools, 240 mixed actors, Bosses, corpses and cleanup", async ({ page, server }) => {
  test.setTimeout(120000);
  const errors = await open(page);
  const surface = page.locator("#game canvas");
  const workload = () => surface.evaluate((el) => Reflect.get(el, "metrics").workload);
  expect((await workload()).capacity).toBe(132);
  expect(server.simulation().waves.rules.caps).toEqual({ solo: 80, coop: 120 });
  await page.locator('[data-page="diagnostics"]').click();
  await expect(page.locator("#readings")).toContainText("Models");
  await expect(page.locator("#saveGame")).toBeEnabled();
  await page.locator('[data-page="manual"]').click();
  await page.locator("#reset").click();
  await expect(page.locator("#testCount")).toContainText("0 active");
  await page.locator("#amounts").getByText("240", { exact: true }).click();
  await capture(page, "spawner");
  await page.locator("#mixed").click();
  await expect(page.locator("#devStatus")).toContainText("Spawned 240 of 240");
  await expect(page.locator("#saveGame")).toBeDisabled();
  const w = await workload();
  expect(w.capacity).toBe(252);
  expect(w.submitted + w.culled).toBe(240);
  expect(w.animated).toBe(w.submitted);
  expect(w.contacts).toBe(w.submitted);
  expect(w.submitted).toBeGreaterThan(120);
  await capture(page, "horde");
  await page.locator("#kill").click();
  await expect.poll(async () => (await workload()).corpses).toBe(12);
  await page.locator("#clear").click();
  await expect.poll(async () => (await workload()).corpses).toBe(0);
  await page.locator("#species").selectOption("boss");
  await page.locator("#devAmount").fill("4");
  await page.locator("#spawn").click();
  await expect(page.locator("#testCount")).toContainText("boss 4");
  await page.locator("#attacks").click();
  await expect(page.locator("#attacks")).toHaveText("Enable attacks");
  await page.locator('[data-page="diagnostics"]').click();
  await page.locator("#enableLive").check();
  await page.locator("#returnPause").click();
  await page.locator("#resume").click();
  await expect(page.locator("#liveMetrics")).toContainText("boss 4");
  await expect.poll(() => server.simulation().waves.active.some((e) => e.z > 8)).toBe(true);
  await capture(page, "bosses");
  await page.keyboard.press("Escape");
  await page.locator("#adminEntry").click();
  await page.locator("#developerEntry").click();
  await capture(page, "diagnostics");
  await page.locator('[data-page="manual"]').click();
  await page.locator("#reset").click();
  await expect(page.locator("#testCount")).toContainText("0 active");
  expect(errors).toEqual([]);
});
async function download(page: Page, format: "json" | "csv") {
  const file = page.waitForEvent("download");
  await page.locator(`#${format}Export`).click();
  const value = readFileSync(await (await file).path(), "utf8");
  if (evidence) writeFileSync(`${evidence}/example.${format}`, value);
  return value;
}
test("real-time automatic stages, local exports and partial abort restore preferences", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors = await open(page);
  await page.locator('[data-page="plan"]').click();
  await page.locator("#preset").selectOption("Custom");
  await page.locator("#totals").fill("4");
  await page.locator("#warm").fill("1");
  await page.locator("#duration").fill(evidence ? "3" : "1");
  await page.locator("#startTest").click();
  await expect(page.locator("#benchmarkProgress")).toContainText("measurement");
  await capture(page, "running");
  await expect(page.locator("#reportTitle")).toContainText("Complete", { timeout: 60000 });
  await expect(page.locator("#reports tbody tr")).toHaveCount(3);
  await capture(page, "results");
  const json = await download(page, "json");
  const report = JSON.parse(json) as RunReport;
  expect(report.results.map((r) => r.stage.graphics)).toEqual(["low", "medium", "high"]);
  for (const r of report.results) {
    expect(r.summary.durationMs).toBeGreaterThanOrEqual(1000);
    expect(r.summary.samples).toBe(r.intervalsMs.length);
    expect(r.summary.averageFps).toBeGreaterThan(0);
    expect(r.diagnostics.at(-1)?.enemies).toBe(4);
  }
  expect(json).not.toMatch(/sessionId|profileId|token|password|playerId|127\.0\.0\.1/);
  const csv = await download(page, "csv");
  expect(csv.split("\r\n")).toHaveLength(4);
  await page.locator("#copyReport").click();
  const text = await page.locator("#reportText").inputValue();
  expect(text).toContain("FINAL STAND");
  if (evidence) writeFileSync(`${evidence}/example.txt`, text);
  await page.locator('[data-page="plan"]').click();
  await page.locator("#q-low").uncheck();
  await page.locator("#duration").fill("15");
  await page.locator("#startTest").click();
  await expect(page.locator("#benchmarkProgress")).toContainText("measurement");
  await page.locator("#benchmarkProgress button").click();
  await expect(page.locator("#reportTitle")).toContainText("Stopped");
  await capture(page, "abort");
  await expect(page.locator("#saveGame")).toBeDisabled();
  await page.locator("#returnPause").click();
  await expect(page.locator("#game canvas")).toHaveAttribute(
    "width",
    String(await page.evaluate(() => Math.floor(innerWidth * devicePixelRatio * 0.72))),
  );
  await expect
    .poll(() =>
      page
        .locator("#game canvas")
        .evaluate((el) => Reflect.get(el, "metrics").enemies.actors.length),
    )
    .toBe(0);
  expect(errors).toEqual([]);
});
