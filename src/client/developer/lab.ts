import { config } from "../../shared/config.ts";
import type { Preferences } from "../ui/settings.ts";
import { fmt, metadata } from "./export.ts";
import {
  type MovementInfo,
  MovementRecording,
  movementCsv,
  movementReader,
  movementReport,
  movementText,
} from "./movement.ts";
import { playerPreview, previewMarkup } from "./player-preview.ts";
import type { Game } from "./runner.ts";

export function movementLab(
  panel: HTMLDialogElement,
  settings: Preferences,
  game: () => Game | undefined,
) {
  const t = (en: string, hr: string) => (settings.language === "hr" ? hr : en);
  const get = <E extends HTMLElement = HTMLButtonElement>(id: string) =>
    panel.querySelector(`#${id}`) as E;
  const overlay = document.createElement("aside");
  overlay.id = "movementMetrics";
  const recording = new MovementRecording();
  let info: MovementInfo | undefined, disposePreview: (() => void) | undefined;
  let events: AbortController | undefined, expiry: number | undefined;
  let active: Game | undefined;
  let language = settings.language;
  const enabled = () => get<HTMLInputElement>("motionEnabled");
  const show = () => get<HTMLInputElement>("motionOverlay");
  function closePreview() {
    disposePreview?.();
    disposePreview = undefined;
    get("playerPreview").hidden = true;
    get("motionControls").hidden = false;
  }
  function refresh() {
    if (language !== settings.language) {
      const wasEnabled = enabled().checked,
        wasVisible = show().checked,
        duration = get<HTMLSelectElement>("motionDuration").value;
      language = settings.language;
      mount();
      enabled().checked = wasEnabled;
      show().checked = wasVisible;
      get<HTMLSelectElement>("motionDuration").value = duration;
    }
    get("motionStatus").textContent = recording.active
      ? t("Armed · resume to record", "Spremno · nastavi igru za snimanje")
      : recording.samples.length
        ? t("Sample retained for 15 minutes", "Uzorak se čuva 15 minuta")
        : t("No sample", "Nema uzorka");
    get("motionStart").disabled = recording.active;
    get("motionStop").disabled = get("motionCancel").disabled = !recording.active;
    get("motionDuration").toggleAttribute("disabled", recording.active);
    get("motionClear").disabled = !recording.samples.length;
    get("motionFiles").hidden = recording.active || !recording.samples.length;
    get("motionSummary").textContent =
      info && !get("motionFiles").hidden ? movementText(movementReport(info, recording)) : "";
  }
  function clear() {
    window.clearTimeout(expiry);
    recording.clear();
    info = undefined;
    refresh();
  }
  function finish() {
    recording.stop();
    window.clearTimeout(expiry);
    expiry = window.setTimeout(clear, 15 * 60 * 1000);
    if (panel.open) refresh();
  }
  function suspend() {
    if (active) {
      active.inspection.movement = undefined;
      active.inspection.endMovement = undefined;
    }
    active = undefined;
    events?.abort();
    overlay.remove();
    closePreview();
    if (recording.status === "recording") finish();
  }
  function resume() {
    if (!enabled().checked || document.hidden) return;
    const g = game();
    if (!g || active === g) return;
    active = g;
    g.inspection.endMovement = suspend;
    events?.abort();
    events = new AbortController();
    const read = movementReader();
    const visible = show();
    let next = 0,
      rejected = 0,
      stops = 0,
      count = 0,
      elapsed = 0;
    let tickAt = 0,
      lastTick = 0,
      hz = 0;
    if (recording.active) {
      const { browser, renderer, webgl } = g.hardware(),
        { gameVersion, build } = metadata();
      info = {
        gameVersion,
        build,
        browser,
        renderer,
        webgl,
        graphics: settings.graphics,
        fpsLimit: settings.fpsLimit,
        viewport: `${innerWidth}×${innerHeight}`,
      };
    }
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.repeat) return;
        if (event.code === "F7") {
          show().checked = !show().checked;
          overlay.remove();
        } else if (event.code === "F8" && recording.active) finish();
        else if (event.code === "F9" && recording.active) clear();
        else return;
        event.preventDefault();
      },
      { signal: events.signal },
    );
    g.inspection.movement = (...args) => {
      const row = read(...args);
      if (!row) return;
      const now = row.timeMs;
      if (recording.active) {
        recording.push(row);
        if (!recording.active) finish();
      }
      if (row.rejected) rejected++;
      if (row.stopped) stops++;
      if (row.ms > 0) {
        elapsed += row.ms;
        count++;
      }
      if (!tickAt || now - tickAt >= 1000) {
        if (tickAt) hz = ((row.serverTick - lastTick) * 1000) / (now - tickAt);
        tickAt = now;
        lastTick = row.serverTick;
      }
      if (!visible.checked || now < next) return;
      next = now + 300;
      const n = fmt;
      overlay.textContent = [
        `${recording.active ? `● REC ${n(row.timeMs / 1000)} s` : recording.status} · ${row.mode} / ${row.travel}`,
        `${elapsed ? n((1000 * count) / elapsed) : "—"} FPS / ${settings.fpsLimit} · ${n(row.ms)} ms · ${hz ? n(hz) : "—"}/${config.targetHz} Hz`,
        `${t("Input", "Ulaz")} ${row.forward}, ${row.right} · ${n(row.predictedSpeed)} → ${n(row.displayedSpeed)} m/s`,
        `φ ${n(row.phase % (2 * Math.PI))} · Δ ${n(row.delta)} · ${n(row.correction * 100)} cm`,
        `${t("Rejected", "Odbijeno")} ${rejected} · ${t("Stops", "Zastoji")} ${stops} · F7 / F8`,
      ].join("\n");
      elapsed = count = 0;
      if (!overlay.isConnected) document.body.append(overlay);
    };
  }
  function mount() {
    get("movement").innerHTML = `<div id="motionControls">
    <h3>${t("Live movement", "Kretanje uživo")}</h3>
    <div class="devGrid"><label><input id="motionEnabled" type="checkbox">${t("Enable diagnostics", "Uključi dijagnostiku")}</label>
    <label><input id="motionOverlay" type="checkbox" checked>${t("Show overlay", "Prikaži podatke")}</label></div>
    <p>${t("Start, return to Pause and resume. F7 hides readings, F8 stops, F9 cancels. Pause to inspect. A new recording replaces the last one.", "Pokreni snimanje, vrati se na pauzu i nastavi igru. F7 skriva prikaz, F8 zaustavlja, F9 poništava. Pauziraj za pregled. Nova snimka zamjenjuje prethodnu.")}</p>
    <div class="devPair"><label>${t("Duration", "Trajanje")}<select id="motionDuration"><option value="10">10 s</option><option value="30" selected>30 s</option></select></label>
    <button class="primary" id="motionStart">${t("Start recording", "Snimi")}</button></div>
    <div class="motionActions"><button id="motionStop">${t("Stop", "Zaustavi")}</button><button id="motionCancel">${t("Cancel", "Odustani")}</button><button id="motionClear">${t("Clear", "Obriši")}</button></div>
    <p id="motionStatus" role="status"></p>
    <div id="motionFiles" hidden><div class="motionActions">${["json", "txt", "csv"].map((ext) => `<button id="motion-${ext}">${t("Download", "Preuzmi")} ${ext.toUpperCase()}</button>`).join("")}</div><pre id="motionSummary"></pre></div>
    <button id="openPreview">${t("Player Animation Preview", "Pregled animacije igrača")}</button></div>${previewMarkup(t)}`;
    get("motionStart").onclick = () => {
      clear();
      enabled().checked = true;
      recording.arm(get<HTMLSelectElement>("motionDuration").value === "10" ? 10 : 30);
      refresh();
    };
    enabled().onchange = () => {
      if (!enabled().checked && recording.active) clear();
    };
    get("motionStop").onclick = finish;
    get("motionClear").onclick = get("motionCancel").onclick = clear;
    for (const ext of ["json", "txt", "csv"]) {
      get(`motion-${ext}`).onclick = () => {
        if (!info || recording.active) return;
        const report = movementReport(info, recording);
        const data =
          ext === "json"
            ? JSON.stringify(report)
            : ext === "txt"
              ? movementText(report)
              : movementCsv(report.samples);
        const a = document.createElement("a");
        a.download = `FINAL-STAND_Movement_${info.gameVersion}.${ext}`;
        a.href = URL.createObjectURL(
          new Blob([data], {
            type:
              ext === "json"
                ? "application/json"
                : ext === "csv"
                  ? "text/csv;charset=utf-8"
                  : "text/plain;charset=utf-8",
          }),
        );
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      };
    }
    get("openPreview").onclick = () => {
      get("motionControls").hidden = true;
      get("playerPreview").hidden = false;
      try {
        disposePreview = playerPreview(panel, settings, t);
      } catch {
        closePreview();
        get("motionStatus").textContent = t("Preview unavailable", "Pregled nije dostupan");
      }
    };
    get("previewBack").onclick = closePreview;
  }
  mount();
  panel.addEventListener("close", closePreview);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) suspend();
  });
  return {
    closePreview,
    refresh,
    resume,
    suspend,
    reset() {
      suspend();
      clear();
      enabled().checked = false;
    },
  };
}
