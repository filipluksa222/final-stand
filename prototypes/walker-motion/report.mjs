import { readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const { browser, results } = JSON.parse(readFileSync("measurements.json", "utf8"));
const fmt = (n) => n.toLocaleString("en-US");
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const p95 = (a) => [...a].sort((a, b) => a - b)[Math.ceil(0.95 * a.length) - 1];
const mib = (n) => (n / 1048576).toFixed(3);
const size = (f) => fmt(statSync(f).size);
const find = (preset, count, variant) =>
  results.find((r) => r.preset === preset && r.count === count && r.variant === variant);
const clean = results.filter(
  (r) => r.start.geometries === r.end.geometries && r.start.textures === r.end.textures,
);
const low = find("low", 1, "baseline"),
  high = find("high", 1, "baseline");
if (
  results.length !== 18 ||
  !high.aa ||
  low.aa ||
  results.some((r) => r.callbacks.length !== 40 || r.sync.length !== 40)
)
  throw Error("Incomplete measurements");
const table = [];
for (const preset of ["low", "high"])
  for (const n of [1, 80, 120])
    for (const model of ["baseline", "ordinary", "elite"]) {
      const r = find(preset, n, model);
      const base = find(preset, n, "baseline");
      table.push(
        [
          preset,
          n,
          model,
          mean(r.callbacks).toFixed(3),
          p95(r.callbacks).toFixed(3),
          mean(r.sync).toFixed(1),
          (mean(r.sync) / mean(base.sync)).toFixed(1) + "×",
          r.calls,
          fmt(r.triangles),
          mib(r.bytes + r.textureBytes),
          r.active.geometries + "/" + r.active.textures,
        ].join(" | "),
      );
    }
function highRange(variant) {
  const values = find("high", 120, variant).sync;
  return [Math.min(...values), Math.max(...values)].map((n) => fmt(Math.round(n))).join("–");
}
const summary = ["low", "high"]
  .map((p) => {
    const times = ["baseline", "ordinary", "elite"].map((v) =>
      mean(find(p, 120, v).sync).toFixed(1),
    );
    return (
      "- " +
      p.toUpperCase() +
      " averaged " +
      times[0] +
      " ms for baseline, " +
      times[1] +
      " ms for ordinary and " +
      times[2] +
      " ms for Elite."
    );
  })
  .join("\n");
writeFileSync(
  "PERFORMANCE.md",
  `# Walker horde benchmark

**Keep the animated assets isolated pending a hardware test.** At 120 enemies the existing renderer submits 48,960 triangles. The ordinary rig submits 608,640 and the Elite 707,040. Instancing holds the three paths to 3, 7 and 8 draws respectively. It cannot remove the per-vertex cost of skinning.

At 120 enemies, synchronized frame times varied substantially on the software renderer.

${summary}

The 120-actor High runs overlap widely in frame time (ordinary ${highRange("ordinary")} ms, Elite ${highRange("elite")} ms). The lower Elite mean in that cell is insufficient evidence of an advantage. These timings include a blocking read to bound the command queue. They are unsuitable for predicting player FPS. The callback columns below measure the CPU-side update and render submission separately.

## Measurements

All times are milliseconds. Sync ratio uses the matching baseline. Memory is the estimated active model buffer and texture payload in MiB. G/T counts are live renderer geometries and textures including one shared renderer texture.

Preset | Actors | Model | CPU mean | CPU p95 | Sync mean | Sync ratio | Calls | Triangles | MiB | G/T
--- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---:
${table.join("\n")}

[Raw samples, device and counters](measurements.json) · [Rebuild instructions](README.md)

## Scope and method

- Baseline is the project Walker at main a7f2240. The private Vite module in [run.mjs](run.mjs) extracts the existing torso, limb and pose functions from walkers.ts. It omits contact discs, other enemy types, labels, networking and gameplay. No production source changes. The test only draws animated characters, with no terrain, shadow passes, postprocessing or UI on any path.
- [lab.js](lab.js) creates a fresh WebGL2 renderer for each case. The viewport is 960 × 540 at DPR 1. The project resolution function gives Low ${low.size.join(" × ")} without antialiasing and High ${high.size.join(" × ")} with antialiasing. The scene uses a 65° vertical field of view, fixed camera and lights, and up to twelve actors per row. All actors are submitted without culling.
- Browser ${browser}. Renderer ${low.device}. The cloud machine has a two-CPU quota. CPU and software graphics share that budget.
- One run per cell, eight warm-up frames and 40 measured frames at 1/60 s simulation steps. All actors walk in place with offset phases. Each path rewrites instance transforms every frame. The old path uses its original phase speed. The new path plays the exported Walk cycle. Loading, pose sampling, compilation and setup are excluded.
- performance.now() spans pose update through renderer.render return. It measures elapsed callback time, including possible driver stalls. Nearest-rank p95 is the 38th sorted sample. A one-pixel WebGL readPixels after each submission forces completion before the next sample. Sync includes that wait and readback. Small callback differences approach browser timer precision. One short run does not establish a stable speedup.
- Calls and triangles are renderer.info counters. Payload sums unique attribute, index and instance backing buffers, the float pose table and decoded RGBA textures with mip chains. This is an allocation estimate from loaded arrays and image dimensions. It excludes CPU object overhead, shader programs, framebuffers, driver allocations and the renderer's own lookup. It is not process RSS or measured VRAM.

## Asset cost and cleanup

Model | GLB bytes | BLEND bytes | Mesh and instance bytes at 120 | Texture and pose bytes
--- | ---: | ---: | ---: | ---:
Baseline | 0 | — | ${fmt(find("low", 120, "baseline").bytes)} | 0
Ordinary | ${size("ordinary.glb")} | ${size("ordinary.blend")} | ${fmt(find("low", 120, "ordinary").bytes)} | ${fmt(find("low", 120, "ordinary").textureBytes)}
Elite | ${size("elite.glb")} | ${size("elite.blend")} | ${fmt(find("low", 120, "elite").bytes)} | ${fmt(find("low", 120, "elite").textureBytes)}

Baseline geometry is procedural and has no separate download. Each animated GLB embeds the same four V2 PNGs, totaling 2,007,543 bytes per file. Standalone delivery duplicates those bytes across variants. A mixed crowd should cache identical maps once. This test measures one variant at a time.

**${clean.length}/${results.length} cases returned to their initial renderer counters.** A PBR warm-up creates the renderer-owned DFG lookup before counting. Each test removes instances, disposes geometry, textures, materials, skeletons and the pose table, closes image bitmaps and renders the empty scene. Counters start and end at ${low.start.geometries} geometries and ${low.start.textures} texture. The context is then released. This checks renderer resource ownership, not long-term browser heap collection.

## Rendering decision

[The prototype shader](crowd.js) samples all seven clips once per model load, stores 19 bone matrices per pose in one floating-point texture, and interpolates adjacent matrix rows in the vertex shader. One shared per-instance row selects the phase for all material groups. The proof of concept times Walk only. It does not implement transitions, shadow-depth skinning or a live enemy controller. Matrix interpolation can differ slightly from quaternion playback between keys.

- Draw calls stay constant across counts. An atlas would not reduce the large triangle increase. Keep the approved separate, repeating maps and avoid new seams or repacking cost.
- The high submitted geometry and slow synchronized software results justify testing a reduced distant mesh on representative hardware. They do not establish a distance threshold or target budget. No LOD was substituted in these measurements. Compare the full models at matched screen sizes first, then test distance culling and reduced geometry before changing the approved close-up mesh.
- For a mixed crowd, share the matched maps, material instances and compatible pose tables across variants. Keep separate geometry batches for the different silhouettes. Verify shader and animation compatibility on the intended GPU before any gameplay work.
`,
);
