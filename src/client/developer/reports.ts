import { csv, fmt, row, summaryText } from "./export.ts";
import type { RunReport } from "./runner.ts";

export const reportsMarkup = `<section id="reports" hidden><h3>Reports &amp; Export</h3>
<p id="reportTitle">Run a benchmark to compare stages.</p>
<div id="exports" hidden><div class="devPair"><button id="jsonExport">Download JSON</button><button id="csvExport">Download CSV</button></div>
<button id="copyReport">Copy Report</button>
<textarea id="reportText" readonly hidden aria-label="Report text"></textarea>
<div class="comparison"><table></table></div>
<p>Scroll for workload and network data. * Limited sample. — Unavailable. Stalls above 16.67 / 33.33 / 50 / 100 / 250 ms.</p></div></section>`;
function download(report: RunReport, format: "json" | "csv") {
  const json = format === "json";
  const blob = new Blob([json ? JSON.stringify(report, null, 2) : csv(report)], {
    type: json ? "application/json" : "text/csv;charset=utf-8",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `FINAL-STAND_Benchmark_${report.gameVersion}_${report.timestamp.slice(0, 19).replace("T", "_").replaceAll(":", "")}.${format}`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function reports(panel: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    panel.querySelector<T>(`#${id}`) as T;
  const labels = ["Machine", "CPU", "GPU", "RAM", "Refresh Hz", "Driver"].map((name) => {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.maxLength = 64;
    input.name = name;
    input.autocomplete = "off";
    label.append(name, input);
    get("machine").append(label);
    return input;
  });
  function show(report: RunReport) {
    get("reportTitle").textContent =
      `${report.plan.preset} · ${report.error ?? "Complete"} · ${fmt(report.elapsedMs / 1000)} s · FPS limit ${report.fpsLimit}`;
    get("exports").hidden = false;
    get("jsonExport").onclick = () => download(report, "json");
    get("csvExport").onclick = () => download(report, "csv");
    const area = get<HTMLTextAreaElement>("reportText");
    area.hidden = true;
    const copy = get("copyReport");
    copy.textContent = "Copy Report";
    copy.onclick = async () => {
      area.value = summaryText(report);
      try {
        await navigator.clipboard.writeText(area.value);
        copy.textContent = "Copied";
      } catch {
        area.hidden = false;
        area.select();
      }
    };
    const table = panel.querySelector("table") as HTMLTableElement;
    table.replaceChildren();
    const header = table.createTHead().insertRow();
    for (const name of [
      "Quality",
      "Active",
      "Boss",
      "Avg rendered FPS",
      "1% Low",
      "Min FPS",
      "P95 ms",
      "P99 ms",
      "Max ms",
      "Status",
      "Stalls",
      "Submitted",
      "Calls",
      "Triangles",
      "Server Hz",
      "RTT ms",
      "Snapshot ms",
      "Geometry",
      "Textures",
    ]) {
      const th = document.createElement("th");
      th.textContent = name;
      header.append(th);
    }
    const body = table.createTBody();
    for (const r of report.results) {
      const d = row(r),
        tr = body.insertRow();
      for (const value of [
        d.graphics,
        `${d.active}/${d.count}`,
        d.boss,
        d.averageFps,
        d.low1Fps,
        d.minFps,
        d.p95Ms,
        d.p99Ms,
        d.maxMs,
        d.status + (d.limited ? " *" : ""),
        r.summary.stalls.map((s) => s.count).join(" / "),
        d.submitted,
        d.calls,
        d.triangles,
        d.serverHz,
        d.pingMs,
        d.snapshotMs,
        d.geometries,
        d.textures,
      ]) {
        tr.insertCell().textContent = typeof value === "string" ? value : fmt(value);
      }
    }
  }
  return {
    show,
    labels: () => Object.fromEntries(labels.map((i) => [i.name, i.value.trim().slice(0, 64)])),
  };
}
