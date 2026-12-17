# Walker horde benchmark

**Keep the animated assets isolated pending a hardware test.** At 120 enemies the existing renderer submits 48,960 triangles. The ordinary rig submits 608,640 and the Elite 707,040. Instancing holds the three paths to 3, 7 and 8 draws respectively. It cannot remove the per-vertex cost of skinning.

At 120 enemies, synchronized frame times varied substantially on the software renderer.

- LOW averaged 85.6 ms for baseline, 1053.8 ms for ordinary and 1386.3 ms for Elite.
- HIGH averaged 335.6 ms for baseline, 6015.4 ms for ordinary and 4572.0 ms for Elite.

The 120-actor High runs overlap widely in frame time (ordinary 3,731–9,665 ms, Elite 3,197–7,686 ms). The lower Elite mean in that cell is insufficient evidence of an advantage. These timings include a blocking read to bound the command queue. They are unsuitable for predicting player FPS. The callback columns below measure the CPU-side update and render submission separately.

## Measurements

All times are milliseconds. Sync ratio uses the matching baseline. Memory is the estimated active model buffer and texture payload in MiB. G/T counts are live renderer geometries and textures including one shared renderer texture.

Preset | Actors | Model | CPU mean | CPU p95 | Sync mean | Sync ratio | Calls | Triangles | MiB | G/T
--- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---:
low | 1 | baseline | 0.787 | 3.200 | 6.3 | 1.0× | 3 | 408 | 0.035 | 3/1
low | 1 | ordinary | 0.800 | 2.000 | 14.4 | 2.3× | 7 | 5,072 | 5.956 | 7/6
low | 1 | elite | 0.725 | 1.700 | 13.7 | 2.2× | 8 | 5,892 | 6.017 | 8/6
low | 80 | baseline | 0.697 | 1.100 | 51.1 | 1.0× | 3 | 32,640 | 0.059 | 3/1
low | 80 | ordinary | 0.977 | 2.000 | 788.3 | 15.4× | 7 | 405,760 | 5.991 | 7/6
low | 80 | elite | 1.585 | 4.200 | 997.1 | 19.5× | 8 | 471,360 | 6.056 | 8/6
low | 120 | baseline | 1.028 | 3.900 | 85.6 | 1.0× | 3 | 48,960 | 0.071 | 3/1
low | 120 | ordinary | 1.800 | 4.700 | 1053.8 | 12.3× | 7 | 608,640 | 6.008 | 7/6
low | 120 | elite | 1.333 | 3.200 | 1386.3 | 16.2× | 8 | 707,040 | 6.076 | 8/6
high | 1 | baseline | 1.092 | 4.600 | 8.7 | 1.0× | 3 | 408 | 0.035 | 3/1
high | 1 | ordinary | 1.142 | 3.500 | 40.6 | 4.7× | 7 | 5,072 | 5.956 | 7/6
high | 1 | elite | 1.443 | 4.000 | 64.2 | 7.4× | 8 | 5,892 | 6.017 | 8/6
high | 80 | baseline | 0.580 | 1.200 | 129.9 | 1.0× | 3 | 32,640 | 0.059 | 3/1
high | 80 | ordinary | 1.685 | 7.500 | 3799.3 | 29.2× | 7 | 405,760 | 5.991 | 7/6
high | 80 | elite | 2.337 | 8.400 | 5395.4 | 41.5× | 8 | 471,360 | 6.056 | 8/6
high | 120 | baseline | 1.442 | 3.700 | 335.6 | 1.0× | 3 | 48,960 | 0.071 | 3/1
high | 120 | ordinary | 3.490 | 10.300 | 6015.4 | 17.9× | 7 | 608,640 | 6.008 | 7/6
high | 120 | elite | 1.380 | 3.700 | 4572.0 | 13.6× | 8 | 707,040 | 6.076 | 8/6

[Raw samples, device and counters](measurements.json) · [Rebuild instructions](README.md)

## Scope and method

- Baseline is the project Walker at main a7f2240. The private Vite module in [run.mjs](run.mjs) extracts the existing torso, limb and pose functions from walkers.ts. It omits contact discs, other enemy types, labels, networking and gameplay. No production source changes. The test only draws animated characters, with no terrain, shadow passes, postprocessing or UI on any path.
- [lab.js](lab.js) creates a fresh WebGL2 renderer for each case. The viewport is 960 × 540 at DPR 1. The project resolution function gives Low 691 × 388 without antialiasing and High 960 × 540 with antialiasing. The scene uses a 65° vertical field of view, fixed camera and lights, and up to twelve actors per row. All actors are submitted without culling.
- Browser 156.0.8078.79. Renderer ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). The cloud machine has a two-CPU quota. CPU and software graphics share that budget.
- One run per cell, eight warm-up frames and 40 measured frames at 1/60 s simulation steps. All actors walk in place with offset phases. Each path rewrites instance transforms every frame. The old path uses its original phase speed. The new path plays the exported Walk cycle. Loading, pose sampling, compilation and setup are excluded.
- performance.now() spans pose update through renderer.render return. It measures elapsed callback time, including possible driver stalls. Nearest-rank p95 is the 38th sorted sample. A one-pixel WebGL readPixels after each submission forces completion before the next sample. Sync includes that wait and readback. Small callback differences approach browser timer precision. One short run does not establish a stable speedup.
- Calls and triangles are renderer.info counters. Payload sums unique attribute, index and instance backing buffers, the float pose table and decoded RGBA textures with mip chains. This is an allocation estimate from loaded arrays and image dimensions. It excludes CPU object overhead, shader programs, framebuffers, driver allocations and the renderer's own lookup. It is not process RSS or measured VRAM.

## Asset cost and cleanup

Model | GLB bytes | BLEND bytes | Mesh and instance bytes at 120 | Texture and pose bytes
--- | ---: | ---: | ---: | ---:
Baseline | 0 | — | 74,688 | 0
Ordinary | 2,535,364 | 2,489,062 | 403,224 | 5,896,400
Elite | 2,600,356 | 2,512,478 | 474,480 | 5,896,400

Baseline geometry is procedural and has no separate download. Each animated GLB embeds the same four V2 PNGs, totaling 2,007,543 bytes per file. Standalone delivery duplicates those bytes across variants. A mixed crowd should cache identical maps once. This test measures one variant at a time.

**18/18 cases returned to their initial renderer counters.** A PBR warm-up creates the renderer-owned DFG lookup before counting. Each test removes instances, disposes geometry, textures, materials, skeletons and the pose table, closes image bitmaps and renders the empty scene. Counters start and end at 0 geometries and 1 texture. The context is then released. This checks renderer resource ownership, not long-term browser heap collection.

## Rendering decision

[The prototype shader](crowd.js) samples all seven clips once per model load, stores 19 bone matrices per pose in one floating-point texture, and interpolates adjacent matrix rows in the vertex shader. One shared per-instance row selects the phase for all material groups. The proof of concept times Walk only. It does not implement transitions, shadow-depth skinning or a live enemy controller. Matrix interpolation can differ slightly from quaternion playback between keys.

- Draw calls stay constant across counts. An atlas would not reduce the large triangle increase. Keep the approved separate, repeating maps and avoid new seams or repacking cost.
- The high submitted geometry and slow synchronized software results justify testing a reduced distant mesh on representative hardware. They do not establish a distance threshold or target budget. No LOD was substituted in these measurements. Compare the full models at matched screen sizes first, then test distance culling and reduced geometry before changing the approved close-up mesh.
- For a mixed crowd, share the matched maps, material instances and compatible pose tables across variants. Keep separate geometry batches for the different silhouettes. Verify shader and animation compatibility on the intended GPU before any gameplay work.
