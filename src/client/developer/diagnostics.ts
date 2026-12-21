import { fmt } from "./export.ts";
import type { Game } from "./runner.ts";

export const diagnosticsMarkup = `<section id="diagnostics" hidden>
<h3>Live Diagnostics</h3>
<label><input id="enableLive" type="checkbox"> Show live readings during manual play</label>
<p>Resume to collect timing. Pause to inspect the last reading. Submitted includes occluded enemies.</p>
<div id="readings"></div>
<details><summary>Hardware &amp; resource details</summary><pre id="resources"></pre></details>
</section>`;
function lines(d: ReturnType<Game["inspect"]>) {
  const n = fmt;
  return [
    `${d.graphics} · ${d.width}×${d.height} · viewport ${d.viewport.join("×")} · DPR ${d.pixelRatio} · scale ${n(d.renderScale)}`,
    `Rendered FPS ${n(d.currentFps)} · limit ${d.fpsLimit} · avg ${n(d.fps)} · frame ${n(d.meanMs)} ms · σ ${n(d.deviationMs)} ms`,
    `P95 / P99 / max · ${[d.p95Ms, d.p99Ms, d.maxMs].map(n).join(" / ")} ms`,
    `Callback ${n(d.callbackMs)} · actors + HUD ${n(d.actorMs)} · submit ${n(d.submitMs)} · GPU ${n(d.gpuMs)} ms`,
    `${d.enemies} active · ${d.submitted} submitted · ${d.culled} culled · ${d.corpses} fallen`,
    Object.entries(d.species)
      .map(([k, v]) => `${k} ${v}`)
      .join(" · "),
    `${d.calls} calls · ${d.triangles} triangles · ${d.geometries} geometries · ${d.textures} textures`,
    `Server ${n(d.serverHz)} Hz · spacing ${n(d.serverTickMs.mean)} ms · step ${n(d.stepMs)} ms · catch-up ${n(d.catchUpTicks)}`,
    `RTT ${n(d.pingMs)} ms · ack ${n(d.ackMs.mean)} ms · snapshots ${n(d.snapshotHz)} Hz / ${n(d.snapshotMs.mean)} ms`,
    `JSON estimate ${n(d.meanJsonBytes)} B · ${n(d.estimatedJsonBytesPerSecond)} B/s`,
    `Correction fraction ${n(d.correctionFraction)} · error ${n(d.positionErrorM.mean)} m · offset ${n(d.visualOffsetM.mean)} m`,
  ];
}
export function diagnostics(panel: HTMLElement, game: () => Game | undefined) {
  const box = panel.querySelector<HTMLInputElement>("#enableLive") as HTMLInputElement;
  const overlay = document.createElement("aside");
  overlay.id = "liveMetrics";
  let last = "",
    next = 0;
  function refresh() {
    const g = game();
    if (!g || !panel.isConnected) return;
    const resources = g.resources();
    const readings = panel.querySelector("#readings");
    if (readings)
      readings.textContent = [
        ...lines(g.inspect()),
        `Models · ${resources.loaded.join(", ")} · Fallback · ${resources.failed.join(", ") || "none"}`,
        last ? `\nLast live reading\n${last}` : "",
      ].join("\n");
    const info = panel.querySelector("#resources");
    if (info) info.textContent = JSON.stringify({ ...g.hardware(), ...resources }, null, 2);
  }
  function resume() {
    const g = game();
    if (!g) return;
    g.inspection.live = box.checked;
    g.inspection.frame = box.checked
      ? (now) => {
          if (now < next) return;
          next = now + 400;
          last = lines(g.inspect()).join("\n");
          overlay.textContent = last;
          if (!overlay.isConnected) document.body.append(overlay);
        }
      : undefined;
  }
  box.onchange = resume;
  return {
    refresh,
    resume,
    hide: () => overlay.remove(),
    reset() {
      box.checked = false;
      resume();
      overlay.remove();
      last = "";
    },
  };
}
