import { config } from "../../shared/config.ts";
import type { RunReport } from "./runner.ts";

export const limitations = [
  "Rendered FPS reflects the selected limit, browser scheduling and display refresh. Use Unlimited for throughput comparisons.",
  "Real-time movement and scheduling vary. Submitted counts use the camera frustum and can include occluded bodies.",
  "Below 100 samples tail metrics are limited. 0.1% Low requires 1,000 intervals.",
  "Snapshot bytes and bandwidth estimate JSON only. Buffer sizes estimate owned data. No total VRAM, utilization or temperature.",
  "Browser device memory and concurrency are hints. GPU queries are optional, delayed and may be unavailable. Actor work includes animation and HUD.",
  "Antialiasing is fixed when the game canvas starts. Live preset changes use the existing graphics path.",
];
export function metadata() {
  return {
    schema: 1,
    gameVersion: config.version,
    build: import.meta.env.VITE_REVISION ?? null,
    limitations,
  };
}
export function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (typeof value === "string" && /^\s*[=+@\-\t\r\n]/.test(value)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
type Result = RunReport["results"][number];
export function row(r: Result) {
  const { stage, summary, actual, diagnostics } = r;
  const last = diagnostics.at(-1);
  const avg = (get: (s: Result["diagnostics"][number]) => number | null) => {
    const values = diagnostics.map(get).filter((v) => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const { stalls, ...stats } = summary;
  return {
    status: r.error ?? "Complete",
    ...stage,
    active: Object.values(actual).reduce((a, b) => a + b, 0),
    ...actual,
    ...r.initial,
    preparationMs: r.preparationMs,
    graphicsMs: r.graphicsMs,
    actualWarmupMs: r.warmupMs,
    ...stats,
    ...Object.fromEntries(
      stalls.flatMap((s) => [
        [`above${s.aboveMs}ms`, s.count],
        [`percentAbove${s.aboveMs}ms`, s.percent],
      ]),
    ),
    submitted: avg((d) => d.submitted),
    culled: avg((d) => d.culled),
    corpses: avg((d) => d.corpses),
    calls: avg((d) => d.calls),
    triangles: avg((d) => d.triangles),
    geometries: last?.geometries,
    textures: last?.textures,
    width: last?.width,
    height: last?.height,
    pixelRatio: last?.pixelRatio,
    renderScale: last?.renderScale,
    fov: last?.fov,
    callbackMs: avg((d) => d.callbackMs),
    actorMs: avg((d) => d.actorMs),
    submitMs: avg((d) => d.submitMs),
    gpuMs: avg((d) => d.gpuMs),
    serverHz: last?.serverHz,
    stepMs: last?.stepMs,
    catchUpTicks: last?.catchUpTicks,
    tickSpacingMs: last?.serverTickMs.mean,
    pingMs: avg((d) => d.pingMs),
    snapshotMs: last?.snapshotMs.mean,
    snapshotHz: last?.snapshotHz,
    ackMs: last?.ackMs.mean,
    meanJsonBytes: last?.meanJsonBytes,
    estimatedJsonBytesPerSecond: last?.estimatedJsonBytesPerSecond,
    correctionFraction: last?.correctionFraction,
    positionErrorM: last?.positionErrorM.mean,
    visualOffsetM: last?.visualOffsetM.mean,
  };
}
export function csv(report: RunReport) {
  const rows = report.results.map((r) => ({
    schema: report.schema,
    gameVersion: report.gameVersion,
    build: report.build,
    timestamp: report.timestamp,
    preset: report.plan.preset,
    fpsLimit: report.fpsLimit,
    runError: report.error,
    ...report.labels,
    ...row(r),
  }));
  const headers = Object.keys(
    rows[0] ?? { schema: 1, gameVersion: 1, build: 1, timestamp: 1, preset: 1, runError: 1 },
  );
  return [headers, ...rows.map((r) => Object.values(r))]
    .map((values) => values.map(csvCell).join(","))
    .join("\r\n");
}
export function fmt(n?: number | null) {
  return n == null ? "—" : String(Math.round(n * 100) / 100);
}
export function summaryText(report: RunReport) {
  return [
    `FINAL STAND ${report.gameVersion} · ${report.build ?? "unknown build"} · ${report.timestamp}`,
    `${report.plan.preset} · ${report.error ?? "Complete"} · ${fmt(report.elapsedMs / 1000)} s`,
    `FPS limit · ${report.fpsLimit}`,
    `Manual labels · ${JSON.stringify(report.labels)}`,
    `Browser · ${JSON.stringify(report.hardware)}`,
    ...report.results.map((r) => {
      const d = row(r);
      return `${d.graphics} · ${d.status} · ${d.active}/${d.count} active (${d.boss} Boss, ${d.species}) · ${fmt(d.submitted)} submitted · ${d.width ?? "—"}×${d.height ?? "—"} · ${d.ai}, ${d.placement}, ${d.time}, seed ${d.seed}, wave ${d.wave}, ${d.difficulty}, ${d.players} player(s) · ${d.warmup}+${d.measure} s
${d.samples} intervals${d.limited ? " (limited)" : ""} · FPS avg/min/max/1%/0.1% ${[d.averageFps, d.minFps, d.maxFps, d.low1Fps, d.low01Fps].map(fmt).join(" / ")} · ms mean/P95/P99/max ${[d.meanMs, d.p95Ms, d.p99Ms, d.maxMs].map(fmt).join(" / ")} · stalls ${r.summary.stalls.map((s) => `>${s.aboveMs}ms ${s.count}`).join(", ")}
${fmt(d.calls)} calls · ${fmt(d.triangles)} triangles · GPU ${fmt(d.gpuMs)} ms · server ${fmt(d.serverHz)} Hz · step ${fmt(d.stepMs)} ms · RTT ${fmt(d.pingMs)} ms · snapshots ${fmt(d.snapshotHz)} Hz / ${fmt(d.snapshotMs)} ms · ack ${fmt(d.ackMs)} ms`;
    }),
    "— or null means unavailable.",
    ...report.limitations,
  ].join("\n");
}
