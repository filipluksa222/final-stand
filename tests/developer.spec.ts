import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { io } from "socket.io-client";
import type { RunReport } from "../src/client/developer/runner.ts";
import { config } from "../src/shared/config.ts";
import type { SessionView } from "../src/shared/protocol.ts";
import { test } from "./fixtures.ts";
import { cookie } from "./profiles.ts";

const evidence = process.env.DEV_EVIDENCE;
test.use({ viewport: { width: 1120, height: 800 }, deviceScaleFactor: evidence ? 1 : 0.5 });
async function capture(page: Page, name: string) {
  if (!evidence) return;
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: `${evidence}/${name}.jpg`, quality: 82 });
}
async function open(page: Page, turn = false, fpsLimit = 0) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/GL_INVALID|Shader Error|WebGL: INVALID/.test(msg.text())) errors.push(msg.text());
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.addInitScript(
    (limit) =>
      localStorage.setItem(
        "final-stand:preferences",
        JSON.stringify({ graphics: "low", fpsLimit: limit }),
      ),
    fpsLimit,
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Singleplayer" }).click();
  await page.locator("#newGame").click();
  await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
  if (turn) {
    await page.evaluate(() =>
      window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1, movementX: 785 })),
    );
    await page.mouse.down({ button: "right" });
    await expect
      .poll(() =>
        page
          .locator("#game canvas")
          .evaluate(
            (el) =>
              Object.values<{ state: { yaw: number } }>(
                Reflect.get(el, "snapshot").confirmed.players,
              )[0]?.state.yaw,
          ),
      )
      .toBeGreaterThan(1.3);
    await page.mouse.up({ button: "right" });
  }
  await page.keyboard.press("Escape");
  await page.locator("#adminEntry").click();
  await capture(page, "admin");
  await page.locator("#developerEntry").click();
  await expect(page.locator("#saveGame")).toBeEnabled();
  return errors;
}
test("paused tools, 240 mixed actors, Bosses, corpses and cleanup", async ({ page, server }) => {
  test.setTimeout(120000);
  const movie = process.env.DEV_MOVIE;
  if (movie) {
    mkdirSync(movie, { recursive: true });
    const cdp = await page.context().newCDPSession(page);
    let frame = 0;
    cdp.on("Page.screencastFrame", ({ sessionId, data, metadata }) => {
      void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
      if (frame++ < 600)
        writeFileSync(`${movie}/${metadata.timestamp}.jpg`, Buffer.from(data, "base64"));
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 80 });
  }
  const errors = await open(page, !!evidence);
  const surface = page.locator("#game canvas");
  const workload = () => surface.evaluate((el) => Reflect.get(el, "metrics").workload);
  expect((await workload()).capacity).toBe(132);
  // Same-origin local spectator, exercising the compiled server alongside the real host.
  const guest = io(server.url, {
    auth: { protocol: config.protocol },
    transports: ["websocket"],
    extraHeaders: { Cookie: await cookie(server.url), Origin: server.url },
    reconnection: false,
  });
  try {
    const observed = new Promise<SessionView>((resolve) => guest.once("session", resolve));
    guest.emit("spectate");
    const {
      snapshot: { sessionId, round },
    } = await observed;
    guest.emit("develop", { sessionId, round, operation: { type: "reset" } });
    await new Promise<void>((resolve) => guest.emit("latency", resolve));
    expect(server.simulation().waves.development).toBeUndefined();
  } finally {
    guest.close();
  }
  expect(server.simulation().waves.rules.caps).toEqual({ solo: 80, coop: 120 });
  await page.locator('[data-page="diagnostics"]').click();
  await expect(page.locator("#readings")).toContainText("Models");
  await expect(page.locator("#saveGame")).toBeEnabled();
  await page.locator('[data-page="manual"]').click();
  await page.locator("#reset").click();
  await expect(page.locator("#testCount")).toContainText(/^0 active/);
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
  if (evidence) {
    await page.locator("#frozen").click();
    await expect(page.locator("#frozen")).toHaveText("Resume AI");
    await page.locator("#returnPause").click();
    await page.locator("#resume").click();
    await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
    await capture(page, "crowd");
    await page.keyboard.press("Escape");
    await page.locator("#adminEntry").click();
    await page.locator("#developerEntry").click();
    await page.locator("#frozen").click();
    await expect(page.locator("#frozen")).toHaveText("Freeze AI");
  }
  await page.locator("#kill").click();
  await expect.poll(async () => (await workload()).corpses).toBe(12);
  await page.locator("#clear").click();
  await expect.poll(async () => (await workload()).corpses).toBe(0);
  await page.locator("#species").selectOption("walker");
  await page.locator("#spawn").click();
  await expect(page.locator("#testCount")).toContainText("walker 240");
  const single = await workload();
  expect(single.animated).toBeGreaterThan(132);
  expect(single.animated).toBe(single.submitted);
  await page.locator("#clear").click();
  await expect(page.locator("#testCount")).toContainText(/^0 active/);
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
  await expect(page.locator("#liveMetrics")).toContainText(/Server [0-9]/);
  await capture(page, "bosses");
  await page.keyboard.press("Escape");
  await page.locator("#adminEntry").click();
  await page.locator("#developerEntry").click();
  await capture(page, "diagnostics");
  await page.locator('[data-page="manual"]').click();
  await page.locator("#reset").click();
  await expect(page.locator("#testCount")).toContainText(/^0 active/);
  const handle = await surface.elementHandle();
  await page.locator("#returnPause").click();
  await page.locator("#returnMenu").click();
  await expect(surface).toHaveCount(0);
  const disposal = await handle?.evaluate((el) => Reflect.get(el, "metrics").disposal);
  expect(disposal.before.geometries).toBeGreaterThan(disposal.after.geometries);
  expect(disposal.after.textures).toBe(0);
  expect(disposal.after.geometries).toBe(0);
  if (evidence) writeFileSync(`${evidence}/disposal.json`, JSON.stringify(disposal, null, 2));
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
  const errors = await open(page, false, 30);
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
  expect(report.fpsLimit).toBe(30);
  expect(report.results.map((r) => r.stage.graphics)).toEqual(["low", "medium", "high"]);
  for (const r of report.results) {
    expect(r.summary.durationMs).toBeGreaterThanOrEqual(1000);
    expect(r.summary.samples).toBe(r.intervalsMs.length);
    expect(r.summary.averageFps).toBeGreaterThan(0);
    expect(r.diagnostics.at(-1)?.enemies).toBe(4);
  }
  expect(json).not.toMatch(/sessionId|profileId|token|password|playerId|127\.0\.0\.1/);
  const csv = await download(page, "csv");
  expect(csv).toContain("fpsLimit");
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
  await expect(page.locator("#reportTitle")).toContainText("FPS limit 30");
  expect(
    await page.locator("#game canvas").evaluate((el) => Reflect.get(el, "metrics").fpsLimit),
  ).toBe(30);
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

test("owner movement preview, live capture and local downloads preserve gameplay", async ({
  page,
  server,
}) => {
  test.setTimeout(90000);
  const errors = await open(page, false, 60);
  const click = (id: string) => page.locator(`#${id}`).click();
  await page.locator('[data-page="movement"]').click();
  await expect(page.locator("#motionDuration")).toHaveValue("30");
  await click("motionStart");
  await click("motionCancel");
  await expect(page.locator("#motionStatus")).toHaveText("No sample");
  await click("openPreview");
  const surface = page.locator("#previewStage canvas");
  await expect(surface).toBeVisible();
  await click("previewPlay");
  await click("previewReset");
  const first = await surface.screenshot();
  await click("previewStep");
  expect(first.equals(await surface.screenshot())).toBe(false);
  await click("previewReset");
  expect(first.equals(await surface.screenshot())).toBe(true);
  await page.selectOption("#previewView", "3");
  expect(first.equals(await surface.screenshot())).toBe(false);
  await page.locator("#previewMarkers").check();
  for (const speed of ["0.25", "0.5", "2", "1"]) await page.selectOption("#previewSpeed", speed);
  for (let mode = 0; mode < 9; mode++) {
    await page.selectOption("#previewMode", String(mode));
    await page.selectOption("#previewView", String(mode % 5));
    await click("previewStep");
  }
  await click("previewPlay");
  await expect(page.locator("#previewStep")).toBeDisabled();
  await click("previewBack");
  await expect(surface).toHaveCount(0);
  await click("openPreview");
  await page.locator('[data-page="manual"]').click();
  await expect(surface).toHaveCount(0);
  await page.locator('[data-page="movement"]').click();
  await page.selectOption("#motionDuration", "10");
  await click("motionStart");
  await click("returnPause");
  await click("resume");
  await expect(page.locator("body")).toHaveAttribute("data-phase", "running");
  await page.keyboard.down("w");
  await expect(page.locator("#movementMetrics")).toContainText("REC");
  await page.keyboard.press("F7");
  await expect(page.locator("#movementMetrics")).toHaveCount(0);
  await expect
    .poll(() => page.locator("#game canvas").evaluate((el) => Reflect.get(el, "snapshot").phase))
    .toBeGreaterThan(6);
  await page.keyboard.press("F8");
  await page.keyboard.up("w");
  await page.keyboard.press("Escape");
  await click("adminEntry");
  await click("developerEntry");
  await expect(page.locator("#motionSummary")).toContainText("Boot peak");
  const file = async (ext: string) => {
    const event = page.waitForEvent("download");
    await click(`motion-${ext}`);
    return readFileSync(await (await event).path(), "utf8");
  };
  const data = JSON.parse(await file("json"));
  expect(data.gameVersion).toBe(config.version);
  expect(data.summary.walkingM).toBeGreaterThan(0);
  expect(
    data.samples.some(
      (s: { travel: string; forward: number }) => s.travel === "travel" && s.forward === 1,
    ),
  ).toBe(true);
  expect(await file("txt")).toContain("Frame median");
  expect(await file("csv")).toContain("leftKneeY");
  await click("motionClear");
  await expect(page.locator("#motionFiles")).toBeHidden();
  await expect(page.locator("#saveGame")).toBeEnabled();
  expect(server.simulation().waves.development).toBeUndefined();
  await click("returnPause");
  await click("returnMenu");
  await expect(page.locator("#movement,#movementMetrics,#game canvas")).toHaveCount(0);
  expect(errors).toEqual([]);
});
