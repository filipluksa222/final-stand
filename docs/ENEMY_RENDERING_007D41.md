# Enemy rendering · Task 007D.4.1

This branch replaces four Ordinary visuals in gameplay and provides a local Elite studio. Game version 0.9.4.1 stays in place. [Review captures](#review-captures) · [Measurements](#measurements) · [Owner checks](HANDOVER.md#007d41-windows-gpu-and-lan)

## Frozen inventory

Frozen on December 18, 2026 by Filip (LuXa). Source paths below are relative to [prototypes](https://github.com/filipluksa222/final-stand/tree/d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17/prototypes) at binary revision `d863cf4c233a0da43c2a90bc1830dcdc6a2b9f17`. The [approval record](https://github.com/filipluksa222/final-stand/blob/a746a86f3a6d3da410dd84c541efd8289e51bd29/prototypes/README.md) at `a746a86f3a6d3da410dd84c541efd8289e51bd29` refers to these same bytes. Vite copies `public/enemies/` to `dist/client/enemies/` once. The existing server serves these paths with ETags.

| Source                     | File in public/enemies |   Bytes | SHA-256                                                          |
| -------------------------- | ---------------------- | ------: | ---------------------------------------------------------------- |
| walker-motion/ordinary.glb | walker.glb             | 2535364 | a0fa6568a4e0c27dc64ae45d186ed46e284c3adf7fb03fdb7e2b6980ada8e7cc |
| runner/runner.glb          | runner.glb             | 2851376 | 9b337b14ccd94ea6485789208494fa3ed3d31864c807b9718180db8d2b1f8e45 |
| brute/brute.glb            | brute.glb              | 2871088 | 919a1bc86ee3b1b6fbab1a5715e337fbb7d9e93e98cf77e61544c63fe6a2aa8b |
| toxic/toxic.glb            | toxic.glb              | 2820092 | 630b3100befb800af139a74f42c4ad90722273ed1a5e477050369bd5611a92ab |
| walker-motion/elite.glb    | elite-walker.glb       | 2600372 | 33b7a7cef25f923af9612b4119b07f8f834bd415bbd4cf1749a2710e5a06b964 |
| elite-runner/elite.glb     | elite-runner.glb       | 2799020 | a2b3ac48a9d4344be474684561fc835434ae1eb087bc93d6d4666f4ae5552f29 |
| elite-brute/elite.glb      | elite-brute.glb        | 2900432 | d83a3c0d56b5e008af3198db5a0a6e125ccf99259115b324d3add1ccdd8b087a |
| elite-toxic/elite.glb      | elite-toxic.glb        | 2838208 | bb36715a6180c7236d51f5ba063d1daa2898388a78e33581eb6f2581a94dd06e |

## Review captures

[Gameplay video](visuals/enemies/gameplay.mp4) · [Mixed CO-OP crowd](visuals/enemies/mixed.jpg) · [Last enemy through cover](visuals/enemies/covered.jpg) · [All seven actions in the studio](visuals/enemies/studio.mp4)

- The compiled game shows [Walker](visuals/enemies/walker.jpg), [Runner](visuals/enemies/runner.jpg), [Brute](visuals/enemies/brute.jpg), [Toxic](visuals/enemies/toxic.jpg), the [existing Boss with ground slam](visuals/enemies/boss.jpg), [melee and Toxic zone](visuals/enemies/strike.jpg) and [simultaneous falls](visuals/enemies/fall.jpg). Compare [Low](visuals/enemies/low.jpg) with [High](visuals/enemies/high.jpg) at 960 × 540.
- The six-second Low video uses the real game loop, HUD, Socket.IO and server movement and melee on loopback. The capture script seeds a mixed encounter, steps time by 100 ms and injects a health decrease, stun and lethal health values on the test server. This explains the zero credited kills. The server removes the bodies and creates the Toxic zone. The regular Chromium encounter separately exercises actual pistol kills, wave clearance and defeat.
- The isolated studio shows [all eight](visuals/enemies/all.jpg), [Elites](visuals/enemies/elite.jpg), [night](visuals/enemies/night.jpg), [5 m](visuals/enemies/eyes5.jpg), [10 m](visuals/enemies/eyes10.jpg), [beam](visuals/enemies/beam.jpg), [pose outline](visuals/enemies/outline.jpg), [Hit](visuals/enemies/Hit.jpg), [Stunned](visuals/enemies/Stunned.jpg), [Death](visuals/enemies/Death.jpg), [Toxic contraction](visuals/enemies/toxic-contract.jpg) and [fall](visuals/enemies/toxic-fall.jpg). Distances are along the view axis. The 8.8-second Medium reel aligns clip starts for comparison. Both videos are silent, encoded at 10 fps from stepped frames. Playback speed does not measure throughput.

## Scene and asset ownership

The session starts the four Ordinary requests when creating its game scene. Its existing loaded acknowledgement waits for settlement, checks the active scene and admission ticket again, and leaves the menu independent of GLBs. A spectator joining live may briefly see the procedural model. A failed variant uses its original procedural batches for that scene. Read the game canvas property `metrics.enemies` to distinguish loaded keys, failures and actor states. Development logs one warning per failed key. A new scene retries.

`enemyAssets.ts` owns one GLTFLoader, an abort controller and a promise per requested variant. Fetch has a ten-second timeout. Parsing already in progress can finish after cancellation, so the bank checks the signal before attaching any model. Disposal aborts downloads and releases instanced meshes, geometries, materials, palettes, textures and image bitmaps. Source skeletons are discarded after sampling. Tests verify identical embedded images and sampler settings across the collection. Four map slots keyed by role and image name survive per bank. Each GLB still carries its approved images and can briefly duplicate the decoded data. Preset changes rebuild the existing landscape and keep the bank. Scene re-entry relies on normal browser caching and server ETags.

## Pose and drawing

The Walker lab supplied the mesh-space palette technique. Its unconditional modulo would restart a fall. Here one temporary mixer samples each rig at 24 Hz, including each final key. Sampling starts at the first key because both Walkers and the Ordinary Runner have nonzero start times. Store the first three rows of each affine joint matrix in RGBA32F, once per variant. The shader interpolates adjacent rows, skips zero weights and reconstructs the implicit fourth row. This saves one quarter of the prototype matrix storage. Matrix interpolation can differ slightly from playing quaternion curves directly.

The renderer keeps all 19–21 bones, authored dimensions, groups, standard materials, normal maps and emission. It applies the exported base matrix and rotates by π minus server yaw to face the game's negative Z axis. No collision fitting. Every group shares a dynamic two-float pose and flash attribute within its variant. Each group has 132 transform slots covering the worst case of 120 live plus 12 falling. Visible slots are rewritten from actor state every draw. Empty groups are hidden. Existing frustum tests run after animation advancement, with a larger sphere for falling bodies. Distance alone does not cut silhouettes or lower pose fidelity. CPU update timings gave little justification for a second distance scheduler.

The normal, color and stencil paths share the deformation. The through-cover mask and eight offsets reuse geometry, palette and a uniform row for the one highlighted target. No extra skeleton or full-screen buffer. A per-instance damage flash adds transient radiance without modifying other instances. The procedural Boss keeps its own pose, warnings, limbs and contact disc. Ground effects, traces, hitmarkers, blood, loot, chains and HUD projections remain on their existing paths.

WebGL2 needs vertex texture fetch, at least 12 attributes and 512-pixel texture support. No preset changes to fog, flashlight, FOV, antialiasing, contact shadows, lighting or static shadow caching. Elite Ember uses the embedded crimson emissive factor and strength 8. There is no preview halo, bloom or eye light. Distant red details become subpixel, especially on Low and in fog. Check nighttime readability on the target display.

## State and interruption

1. Death leaves the actor map. A separate oldest-first queue retains up to 12 for 1.3 seconds. Map the full Ordinary clip onto 1.2 seconds, then hold the last sample until expiry. The long falls look faster. Toxic contraction at authored 0.42–0.64 s appears around 0.27–0.42 s, independently of server hazard creation. Full recovery, wave changes and game over cannot create historical kills.
2. Stunned takes precedence over attacks and hits. A fresh attack starts on the behavior edge. While attacking, advance toward the authored strike over the ceiling of server windup × 30 ticks, correcting forward from observed ticks. Hold there through a missing packet. Recover plays the remainder once. Chase, idle or stun interrupts. No animation applies damage. A full view already in attack uses the contact pose because protocol 13 carries no individual windup. A lost windup or a target change without a behavior edge cannot be reconstructed. Arrival latency and 100 ms position interpolation can offset visible contact.
3. Health loss on accepted snapshots can start Hit outside Attack and Stunned. Repeated damage refreshes the flash without rewinding Hit. Death, stun or a new attack can interrupt. The client discards stale ticks and mismatched sessions or rounds before presentation. Gaps over the 12-tick buffer suppress historical hits. Stationary actors settle to Idle after 120 ms of no displacement. Stunned and waiting attack follow server state until a new snapshot arrives.
4. Idle, Walk, Run and Stunned loop. Phase begins at an ID-dependent offset. Divide displayed horizontal displacement by reference speed, including wave scaling, separation and turns in the observed path. Walk uses 1.8, 1.5 and 2.2 m/s for Walker, Brute and Toxic. Runner uses Run at 4.5 m/s. All clips are available in the studio. Ignore a single jump above min(3.1 m, 0.35 m + 9 m/s × frame delta). Lateral corrections, short stops and rigid transitions can still slide. Synthetic 30/60/144 Hz tests exercise the calculation.
5. The existing session stops drawing on pause and resets its clock on resume. A full view at the same tick, wave and session retains the pose even when the input round increments. Other full views rebuild from authoritative data. No animation state crosses saves. Protocol 13, 30 Hz simulation, 20 Hz snapshot target and profile/solo/team schemas 1/3/2 remain unchanged.

## Alignment

The fixture transforms vertices using the sampled production matrix rows at Idle zero and the strike reference. Forward means maximum vertex Z in model-facing space. Ground error was below 0.001 mm in these two samples per Ordinary model. This does not certify every stance or pose.

| Type   | Idle top m | Head box top m | Strike s | Windup ticks | Extension m | Reach m |
| ------ | ---------- | -------------- | -------- | ------------ | ----------- | ------- |
| walker | 1.820      | 1.9            | 0.57     | 12           | 1.110       | 1.15    |
| runner | 1.705      | 1.71           | 0.292    | 9            | 1.182       | 1.1     |
| brute  | 2.119      | 2.128          | 0.75     | 23           | 1.701       | 1.55    |
| toxic  | 1.821      | 1.843          | 0.5      | 15           | 1.200       | 1.2     |

The Brute strike reaches 1.701138 m visually, 0.151138 m beyond its 1.55 m range. The Runner reaches 1.182329 m, 0.082329 m beyond 1.10 m. These are sampled mesh extrema along the facing axis, rounded to six decimal places, not measurements of damage or prediction error. The [Brute regression](../tests/enemy-rendering.test.ts) runs the server's advanceWalkers for 23 ticks at 1.54 m. It moves one copy to 1.56 m on the damage tick and checks that health stays unchanged and windup resets. The control at 1.54 m takes damage. Runner boundary behavior still needs visual playtesting.

Walker falls about 4 cm short. The Toxic sample agrees within a millimetre. Fixed head and body boxes do not track the moving skull, hunched neck, limbs or mutations. Aiming at exposed anatomy may disagree with a hit. No authoritative box, range or navigation adjustment was made.

## Measurements

Linux cloud guest, Node 24.22.3, Chromium 156.0.8078.79, ANGLE Vulkan SwiftShader, two CPU cores of quota. The optional [benchmark](../tests/enemy-benchmark.ts) serves the same Vite fixture twice, first substituting walkers and outline from main `a7f22407eb5ae3650a3172cca7633aa580a560ab`. The client modules render the production landscape and lighting without game UI, networking, player or AI. The camera at (0, 7, 23) looks at (0, 1, 7) with 65° FOV. The landscape uses tick 2250. A deterministic 12-column grid cycles Walker, Runner, Brute and Toxic. Column and row indices start at zero. Positions in metres are x = (column − 5.5) × 1.5 and z = 12.90 − row × 0.67. Each step adds 3 cm to z. Yaw is 3.142 radians. The single model is a Walker at x = 0. Each target passed frustum culling and was submitted. Overlap and world occlusion are possible. The 80 and 120 cases are rendering stress tests, separate from gameplay.

Three warmups then 12 measured 1/30 s steps per row. Values pair **main → integrated**. Sizes are drawing buffers at DPR 1 in a 640 × 360 viewport. Counts include the scene. Update is mean time in walkers.draw including sampling, culling, poses and labels. Submit is mean time from update start through renderer.render return. Sync adds a blocking one-pixel readback. Median and p90 use nearest ranks 6 and 11. All times are elapsed milliseconds. Snapshot application, asset preparation and first shader compilation are outside the timed section. Short samples cannot establish physical FPS. The first integrated High run overlapped other local checks and averaged 1,798.025 and 1,922.075 ms synchronized at 80 and 120. The table uses an isolated repeat of those two integrated cases. See the [recorded summaries](ENEMY_BENCHMARK_007D41.csv) for both runs, including median and p90 for each timer, startup times and teardown counters. The probe retained aggregate statistics only.

| Preset | Case | Submitted | Calls   | Triangles       | Geo/tex      | Update        | Submit        | Sync mean          | Sync median    | Sync p90       |
| ------ | ---- | --------- | ------- | --------------- | ------------ | ------------- | ------------- | ------------------ | -------------- | -------------- |
| low    | 1    | 1         | 10 → 14 | 63824 → 68488   | 17/0 → 17/6  | 0.117 → 0.183 | 0.708 → 0.958 | 52.675 → 68.642    | 43.7 → 70.6    | 74.6 → 86.2    |
| low    | 16   | 16        | 13 → 34 | 71422 → 154702  | 17/0 → 37/9  | 0.25 → 0.225  | 0.742 → 1.25  | 62.858 → 134.183   | 70.8 → 121.4   | 78.9 → 163.9   |
| low    | 40   | 40        | 13 → 34 | 83446 → 291646  | 17/0 → 37/9  | 0.3 → 0.733   | 0.725 → 1.592 | 74.075 → 216.55    | 79.5 → 209     | 87.4 → 274.1   |
| low    | 80   | 80        | 13 → 34 | 103486 → 519886 | 17/0 → 37/9  | 0.3 → 0.358   | 0.742 → 1.65  | 91.083 → 411.175   | 90 → 405.6     | 105 → 472.3    |
| low    | 120  | 120       | 13 → 34 | 123526 → 748126 | 17/0 → 37/9  | 0.367 → 0.792 | 0.75 → 2.3    | 111.85 → 601.758   | 105.8 → 617.4  | 139.9 → 643.5  |
| low    | boss | 17        | 14 → 37 | 72124 → 155404  | 17/0 → 40/9  | 0.125 → 0.333 | 0.55 → 1.317  | 68.4 → 152.817     | 72.6 → 144.3   | 87 → 175.6     |
| low    | hits | 28        | 13 → 34 | 77434 → 223174  | 17/0 → 40/9  | 0.708 → 0.992 | 1.15 → 1.808  | 69.883 → 203.042   | 74.3 → 204.2   | 84.4 → 240.6   |
| medium | 40   | 40        | 23 → 44 | 108204 → 316404 | 18/3 → 38/12 | 0.225 → 0.233 | 0.975 → 4.308 | 152.783 → 323.642  | 154.7 → 296.6  | 191.3 → 447.2  |
| high   | 80   | 80        | 23 → 44 | 144865 → 561265 | 18/3 → 38/12 | 0.308 → 0.783 | 1 → 3.142     | 433.625 → 1335.375 | 419.6 → 1316.7 | 491.1 → 1402.5 |
| high   | 120  | 120       | 23 → 44 | 164905 → 789505 | 18/3 → 38/12 | 0.75 → 0.583  | 1.658 → 2.258 | 452.058 → 1803.875 | 441.2 → 1813.8 | 493.9 → 1896   |

Low used 460 × 259, Medium 576 × 324, High 640 × 360. Boss is one Boss plus 16 Ordinary. Hits is 16 hurt plus 12 simultaneous deaths. Geometry and texture counts include resources already uploaded earlier in that preset. The separate High studio measured 73 calls, 151,309 triangles, 64 geometries and 16 textures with all eight at Idle after warmup. The four Elites at night at 5 m used 46 calls and 128,485 triangles with the full bank resident.

At 120 on Low the renderer submits 624,600 extra triangles per frame (6.06× the baseline total). The mixed crowd uses 34 calls from 16 through 120 actors on Low. Instancing keeps the number of draws flat while the submitted geometry grows. At 120 on High, synchronized elapsed time rises from 452.058 to 1,803.875 ms (3.99×). The interval after submission through readback alone grows from about 450.400 to 1,801.617 ms. This interval accounts for nearly all the measured increase.

Update includes animation advancement, interpolation, culling, aiming and labels. It does not isolate the animation state machine. Submit includes Update and measures elapsed time on the main thread, which can include stalls. Sync includes Submit, outstanding rendering work and the blocking readPixels call. No separate GPU timer, shader compilation duration or allocation trace was captured. The measurements locate the largest delay in waiting for software rendering and readback to finish. They cannot apportion that delay among vertex work, fragment processing, synchronization and copying. Do not convert these values to gaming FPS.

**Full-capacity hardware performance remains an open acceptance requirement.** No lower-detail substitutions, cap reductions or quality changes. Confirm GPU time, frame pacing and first-use shader stalls on Windows. If necessary, profile vertex throughput and overdraw before considering any owner-approved visual change.

### Compiled game and outline

The existing visual benchmark at 1152 × 648 CSS pixels, Low, with `ENEMIES=16` and `--mixed` exercised a built client and a Socket.IO peer. It staged wave 30 at sunset with a held server clock and fired once. All 16 were submitted. The [CO-OP still](visuals/enemies/mixed.jpg) comes from a separate capture of this setup with 14 Ordinary enemies and two procedural Bosses. Some are behind the cabin or other characters. The HUD count includes pending spawns. Across 20 animation frame intervals the mean was 274.99 ms and p95 was 483.30 ms. The callback probe averaged 9.67 ms per interval. Its sampled scene reported 71 calls, 144,856 triangles, 73 geometries and nine textures. Exit left zero geometries and textures. This is separate from the synchronized rendering-only comparison.

The [last Walker behind the cabin](visuals/enemies/covered.jpg) used 29 → 43 draws and 69,918 → 115,566 triangles, with 34 geometries throughout. Each of seven groups has two extra draws and nine copies of its triangles for stencil and border. Blocking the Walker GLB explicitly reproduced the original 25 → 31 draws and 65,254 → 68,926 triangles, with 30 geometries throughout. Both probes ended at zero geometries and textures.

## Bytes and lifetimes

The production client grew from 1,491,104 to 23,803,332 bytes, a 22,312,228-byte increase. Frozen GLBs account for 22,215,952 bytes. The remaining 96,276 bytes include the glTF loader, supporting Three code and integration. The existing Vite warning remains at the default threshold. The shared batch chunk grew from 555.96 to 596.89 kB minified and session from 82.16 to 137.45 kB. No new dependency. No evidence files or studio page are in dist/client.

On a fresh loopback game capture, four concurrent Ordinary responses carried 11,077,920 body bytes, 11,079,120 transferred including browser-reported overhead. Individual durations were 79.3, 136.9, 159.0 and 174.5 ms in inventory order. The Low benchmark prepared the Ordinary bank in 317.7 ms including loading, parsing and baking. The all-eight Vite probe measured 22,218,352 transferred and 914.5 ms to readiness. These separate runs are neither LAN estimates nor peak memory measurements.

| Variant      | Geometry bytes | Instance bytes | Palette bytes |
| ------------ | -------------- | -------------- | ------------- |
| walker       | 348984         | 60192          | 221616        |
| runner       | 488688         | 68640          | 197904        |
| brute        | 477744         | 51744          | 294720        |
| toxic        | 445380         | 51744          | 269136        |
| elite-walker | 412560         | 68640          | 221616        |
| elite-runner | 462780         | 60192          | 175680        |
| elite-brute  | 473628         | 60192          | 327360        |
| elite-toxic  | 462180         | 60192          | 268128        |

Counted typed-array payloads from runtime attributes, indices and pose data are 2,976,492 bytes for Ordinary and 6,029,640 for all eight. Four decoded 512² RGBA maps add approximately 4,194,304 bytes of image data. If fully uploaded with mipmaps, estimate about 5,592,405 bytes for maps, plus the same geometry, palette and instance payloads on GPU. This gives about 8.57 MB Ordinary or 11.62 MB all-eight GPU payload. Excludes temporary decode buffers, JS objects, procedural fallback, stencil matrices, renderer caches, driver overhead and render targets. No hardware allocation or heap high-water mark was measured.

Each benchmark teardown removed every child and geometry. Three retains one renderer-owned DFG lookup for PBR until renderer.dispose. Repeated Low and Medium studio teardown checks measured zero textures and geometries after renderer disposal. The procedural baseline had zero before renderer disposal. Long-session stability remains a hardware check.

## Verification and boundary

The recovered Linux logs cover the application and suite at `4ce6d17`. TypeScript and Biome passed. Vitest passed 399/399 in 23 files in 14.63 s. The production build passed in 1.22 s with the existing chunk warning. Chromium passed 29/29 in 4m27s, preserving all 25 baseline scenarios. The four additions cover compiled asset delivery, ordinary loading and attack, isolated Walker failure and Elite emission and teardown. Two-browser CO-OP loading, pause and seat recovery, solo checkpoint restart, team continuation, observer and fresh-run paths passed on loopback. Native Windows storage coverage remains in place. CI was not monitored.

The initial closeout in `12d2998` updated two standalone review tools. Both outline modes passed with exact geometry and draw assertions. The studio smoke check selected Elite Toxic, Death, night and beam, then replayed and paused without page, console or WebGL errors. The application and suite were unchanged through `1147f4e`. Checks also cover delayed parse completion, scene ownership, one-shot clamping, interrupted attacks, hit isolation, stale snapshots, gait and the corpse cap. The tested paths exposed no severe outstanding lifecycle defect. Extended native play remains pending.

### Paused preset regression

[PR #28 verification at `1147f4e`](https://github.com/filipluksa222/final-stand/actions/runs/50305459037/job/155169952907) passed 28 of 29 Chromium scenarios. The Croatian preferences test expected zero textures after switching from High to Low and observed six. It assumed every texture belonged to the landscape. The game loads the four Ordinary assets before admission, but Three uploads each visible variant's resources when it draws. A random perimeter spawn can leave the first Walker outside the frustum.

A local WebGL allocation and deletion trace on Chrome Headless Shell 160.0.8195.19 used the compiled game and controlled only the spawn location and safe distance. Both cases had all four models loaded. The original assertion passed with the Walker behind the camera and failed with the Walker in view.

| Placement     | Medium | High | Low | High again | Low again | Exit |
| ------------- | -----: | ---: | --: | ---------: | --------: | ---: |
| Behind camera |      3 |    3 |   0 |          3 |         0 |    0 |
| In view       |      9 |    9 |   6 |          9 |         6 |    0 |

- The same six WebGL textures persisted across both visible cycles. The scene owned four 512 × 512 shared material maps and one 57 × 243 Walker pose palette. Three owned the 16 × 16 PBR lookup. Other visible variants can add their own palettes.
- Medium and High added a 32 × 32 lamp halo and two shadow attachments (color and depth) at 1024² or 2048² respectively. Each replacement deleted the previous set. Low uploaded none of these. The woodland meshes added no textures.
- Changing quality while paused disposes the landscape, recreates it and calls `draw(0)` via resize. The enemy bank survives and the renderer updates its counters during that draw. Exit released the tracked textures. No runtime disposal change was needed.

The unmodified scenario also passed locally on the pinned shell with random placement. The earlier Chromium 156 run did not record spawn positions or texture identities. Visibility explains how both outcomes are possible on the same browser. The historical allocation sequence cannot be reconstructed.

The [corrected scenario](../tests/game.spec.ts) fixes the Walker in view, keeps the normal Easy counts and measures Low with an uploaded model. Medium and each High must have exactly the three additional environment textures. Both returns to Low must reproduce the measured baseline. The detached canvas must report disposal and zero textures and geometries.

Local correction verification on Linux with Node 24.22.3 and the pinned SwiftShader shell passed the Croatian scenario, all four enemy scenarios and 22 targeted Vitest cases. TypeScript, formatting, changed-file and repository lint passed. The full Vitest suite passed 399/399 in 23 files (14.08 s). The production build passed in 1.10 s with the existing chunk warning. The full Chromium run passed 29/29 in 4m45.55s wall time. All eight GLBs matched both frozen revisions and the rebuilt client. These are local results. The new GitHub run is unverified. Physical GPU and LAN acceptance remain open.

See [QA](QA.md#007d41-enemy-rendering), [local results](PROJECT_STATUS.md) and [Windows and LAN checklist](HANDOVER.md#007d41-windows-gpu-and-lan). No version increment, Elite statistics, abilities, spawning, rewards, evolution or balance. Further v0.9.5 gameplay needs separate owner approval. Boss Evolution remains deferred.
