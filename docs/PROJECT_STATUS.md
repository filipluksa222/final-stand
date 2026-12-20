# FINAL STAND 0.9.4.3 · Review status

## Task 007D.4.1.3 · Player locomotion and Movement Lab

PR #30 continues on `fix/movement-frame-pacing-polish` from `8a3d4f3`, targeting PR #29 (`feat/developer-tools-benchmark`, `1afa314`) above #28 (`e6bcd6d`). The owner reproduced the hesitation on 0.9.4.2. [Projection results, limitations and recording instructions](MOVEMENT_007D413.md) cover the revised gait and the local host tools. Confirmation is pending, especially W+A and backing up. Protocol 13, profile 1, solo 3, team 2, game limits and approved assets remain unchanged. Preserve all earlier pending checks. Enemy Evolution gameplay remains pending.

## Task 007D.4.1.2 · Movement, frame pacing and visual polish

`fix/movement-frame-pacing-polish` targets the open Developer Tools PR #29 at `1afa314`, stacked on PR #28 at `e6bcd6d`. [Replay results and limitations](MOVEMENT_007D412.md) document simultaneous boot reversals, planted drift and the revised foot path. The update also adds a persistent FPS limit, moves kill chains and extends the damage vignette. Protocol 13, profile v1, solo v3, team v2 and the enemy budgets are unchanged.

Owner testing on the **base** recorded 50 passes, four reported issues and 42 skips. The new build still needs Windows, physical GPU and LAN review. The previous hardware and gameplay checklists remain open.

### Local verification for 0.9.4.2

Linux, Node 24.22.3 and Chromium 156 with SwiftShader. Command wall times were 0.92 s for format, 2.38 s for typecheck, 0.59 s for lint, 18.14 s for 450 passing Vitest tests in 27 files, 1.15 s for build and 358.23 s for all 32 passing Playwright scenarios. The existing 596.89 kB chunk warning remains. No remote CI monitoring.

The chain and timer cleared the tested HUD elements at 1280×720, 1366×768, 1920×1080, 2560×1440, 3440×1440 and 1024×576 CSS pixels at device scale 0.5. The live quality test retained the loaded Walker through repeated preset changes and released textures and geometry on exit. Benchmark export and cancellation ran with a 30 FPS limit. These software tests do not establish physical display or GPU performance.

## Task 007D.4.1.1 · Developer Tools

`feat/developer-tools-benchmark` stacks on `feat/enemy-rendering-animation` at `e6bcd6d` (PR #28). [Owner guide, software evidence and report files](DEV_TOOLS_007D411.md) cover local-only disposable scenarios up to 240 enemies, diagnostics and automatic benchmarks. Ordinary caps remain 80/120. Physical Windows GPU and LAN review remain pending. No new dependencies, version bump, Elite gameplay or deployment.

## Task 007D.4.1 · Enemy rendering in review

Branch `feat/enemy-rendering-animation` from `a7f2240`. The [integration report](ENEMY_RENDERING_007D41.md) covers eight frozen assets, animated Ordinary presentation, a development-only Elite studio, bounded corpses and the unchanged procedural Boss. [Owner checks](HANDOVER.md#007d41-windows-gpu-and-lan) remain pending. No new dependencies, protocol or save changes, version bump, Elite gameplay, merge or deployment.

Remote checkpoints cover GLBs and caching (`259e0f1`), instanced palettes and stencil (`1a6f085`), gameplay (`a3a3067`), authoritative transitions (`0be8878`) and regression and visual evidence (`4ce6d17`). See [review captures](ENEMY_RENDERING_007D41.md#review-captures).

### Local verification for Task 007D.4.1

Linux, Node 24.22.3 and Chromium 156 SwiftShader. Typecheck passed in 1.44 s and lint in 0.51 s. Vitest passed 399 tests in 23 files in 14.63 s. The production build passed in 1.22 s with the existing chunk warning at 596.89 kB. Chromium passed all 29 scenarios in 4m27s, including the original 25. The compiled server delivered all eight exact binaries. [Controlled measurements](ENEMY_RENDERING_007D41.md#measurements) show a substantial increase in software rendering time at 80 and 120 submissions. No physical GPU, native Windows or LAN acceptance yet. CI was not monitored.

## Previous release 0.9.4.1 · Task 007D.3.1

Based on main `5ecfae6` via `fix/hud-loot-performance`. The [HUD measurements](HUD_007D31.md) show that full-world cover traces dominated moving label work. Checking placement first and narrowing the candidate solids reduced Low moving HUD time from 1.371 to 0.204 ms. Overall callback work averaged 6.14 ms. SwiftShader results varied and the earlier 8.63 ms stationary sample did not reproduce consistently.

The 18 m range, 24 items, near-first placement, authoritative effects and rewards remain intact. Protocol 13 and schemas 1 / 3 / 2 are unchanged. No new dependencies. [Cumulative owner checks](HANDOVER.md), including physical GPU and LAN, remain pending. No deployment.

## Local verification for 0.9.4.1

Linux, Node 24.22.3 and Chromium 156. Typecheck passed in 1.78 s. Vitest passed 387 cases across 22 files in 14.58 s. The production build passed in 1.35 s with the existing 555.96 kB rendering chunk warning. All 25 Chromium scenarios passed in 3m52s, including the original 24 and a new test covering timers, label priority, crosshair clearance, resize and cover at 720 × 480 and 960 × 540. The native Windows storage job remains in CI. CI was not monitored.

## Previous release 0.9.4 · Task 007D.3

Base `070bb7e` on main includes WARLORD PR #24 at `a064fed` and the handover formatting fix. Branch `feat/loot-powerups-kill-chains` started with no competing branch. Remote checkpoints are `7e70574` (server loot and power-ups), `155ff61` (chains, rewards and presentation) and `8390e33` (shop, saves and integration).

- [Gameplay rules](GAME_DESIGN.md#equipment-and-loot) cover 14 drops, seven simultaneous personal timers, kill credit, chain calls and a one-minute break with validated shopping holds. The English HUD includes receipts, cumulative and last credits, and Q/E tab hints. The player changelog is bilingual.
- Protocol 13. Profile 1, solo 3 and team 2 retain compatible optional effect ticks. No new dependencies, assets, deployment or CI monitoring. Native Windows and the [cumulative hardware checklist](HANDOVER.md) remain pending.
- The [seeded comparison and probes](PROBES_007D3.md) show higher late cash and snapshot traffic. Hold economy changes for 0.9.9. Check actual frame pacing, labels and sound on the target hardware.

## Local verification for 0.9.4

Linux, Node 24.22.3 and Chromium 156 with SwiftShader. The production build passed in 1.72 s with the existing 555.96 kB rendering chunk warning. The first complete browser pass exposed an over-aggressive label exclusion near the reticle at 720 × 480. The corrected layout moves the label up and reuses stable projections. The same targeted browser scenario passed in 15.1 s.

Typecheck and lint passed. Vitest passed 385 tests in 21 files in 17.34 s, including 40 ownership and persistence tests on Linux. All 24 Chromium scenarios passed in 4.0 minutes. Native Windows coverage remains in CI. CI was not monitored.

## Previous release 0.9.3.1 · Task 007D.2.1

Based on main `efda3a2` via `fix/warlord-announcer`. Protocol 12, profile 1, solo 3 and team 2 unchanged. [Owner acceptance and chain reference](HANDOVER.md) remain pending. No deployment.

## WARLORD audio

- [VoiceBosch](../THIRD_PARTY_NOTICES.md) supplied the 20 individual WAVs via OpenGameArt. Offline closed-vocabulary speech recognition matched all 20 names. FFmpeg trimmed and faded the mono cuts, compressed them at 2:1, adjusted loudness and limited peaks. Decoded Vorbis measured −18.9 to −18.5 LUFS and at most −2.4 dBTP. Original timing and pitch retained.
- 399,399 bytes of new audio replace 173,597 bytes of Flite audio. Total 529,886 bytes across 36 files. The bank loads 16 firearm and mechanical clips plus 8 calls. All 12 reserved files decoded separately in Chromium 156.
- Four stress bursts at 44.1 kHz held one context, 24 decoded clips (3,238,312 bytes), 13 procedural buffers (6,261,240 bytes), at most 16 one-shots and 5 beds. All 63 transient nodes released on mute. Stress capture peaked at −6.6 dBFS. A separate mixer capture verified each active sample, suppression of competing Headshot calls and the procedural boss transition. No speech queue.

## Local verification for 0.9.3.1

Node 24.22.3 on Linux. Typecheck, lint, 365 Vitest cases (14.55 s) and the production build passed. The existing 556 kB rendering chunk warning remains. Verified the distributed notice and all 36 assets. All 23 Chromium scenarios passed in 3m55s. Native Windows coverage remains in CI. CI was not monitored.

## Previous release 0.9.3 · Task 007D.2

Base main was 0.9.2 at `2664dc3`. Branch `feat/audio-horror-atmosphere` started with checkpoints `cec35d0` and `50dcd8f`. Protocol 12, profile 1, solo 3 and team 2 remain unchanged. No deployment. Both [owner checklists](HANDOVER.md) remain pending.

## Local measurements

- [27 mono Vorbis clips](../THIRD_PARTY_NOTICES.md) occupy 304,084 bytes plus a 4,542-byte notice. Six firearms use two takes each and six patterns built from four mechanical cuts. Four radio calls are active and seven reserved. Combat, music, forest and infected use Web Audio patches.
- Chromium 158, 44.1 kHz. Four repeated bursts with 120 enemies, two automatic shooters, grenades, hits, boss warnings, speech and five beds reached 16 one-shots. One context, 20 decoded clips (2,214,584 bytes) and 12 generated buffers (6,061,908 bytes) in each burst. The probe tracked 63 transient source, gain and pan nodes and zero after each stop. All seven reserved speech files also decoded separately. No new timers. A 5.28 s WebM capture peaked at −6.6 dBFS. Listening quality remains unverified.
- [Isolated software WebGL](QA.md) with 120 visible enemies. Low held 17 geometries, 19 materials and no textures. High held 18, 20 and 3. The first run exposed a retained High sprite quad. Disposing that shared lamp geometry left both scenes with zero geometries, textures and children.

| Stage             | Low calls / callback ms | High calls / callback ms | High mean RGB (0–255) |
| ----------------- | ----------------------: | -----------------------: | --------------------: |
| Day               |                14 / 1.3 |                 24 / 1.0 |                 86.34 |
| Night             |                14 / 0.9 |                 24 / 1.5 |                 15.61 |
| Night with F      |                14 / 0.7 |                 24 / 1.1 |                 20.72 |
| Isolated Blackout |                13 / 0.7 |                 13 / 1.1 |                  0.12 |
| Override with F   |                13 / 0.7 |                 13 / 1.0 |                  6.34 |
| Restored night    |                14 / 0.6 |                 24 / 1.2 |                 15.61 |

F added zero draws. Callback differences are within the variation of this short run. Day, night, beam and override images were inspected. No Blackout gameplay event.

## Verification on Linux

Node 24.24.0. Typecheck, lint, all 362 Vitest cases (3.66 s) and the production build passed. Vite retained its 556 kB chunk warning. The browser wrapper lacked a binary and the Playwright download was unavailable. Chromium 158 from an isolated npm package ran the tests without project dependency changes.

Chromium passed 21 of 23 scenarios in 3m33s. The solo equipment test missed shop entry and a bulk order used the default count after the catalogue refreshed. Release W on the first frame with the shop hint and wait for the confirmed weapon switch before selecting quantities. Both affected tests then passed in 28.3 s with the same build and timeouts. Native Windows coverage remains in CI. CI was not monitored.

## Previous release 0.9.2 · Task 007D.1

Core Gameplay & Movement Fix is implemented and locally checked. Base 0.9.1 was `47211a7cd52689b0268d9094f62c6b607f4cf133` on main. The assigned remote branch was absent at kickoff. Checkpoints on `feat/core-gameplay-movement-fix` were `554020c` and `310dd9d`. Protocol 12, profile 1, solo 3 and team 2 remain unchanged.

[Owner acceptance](HANDOVER.md) remains deferred, especially high-refresh movement and two-device LAN.

## Movement evidence

On Linux with Node 24.24.0, replaying the same input through controls, simulation, prediction, reconciliation, camera and the Three.js rig reproduced floating feet and sharp mode changes. The old clock advanced by mode even as displayed distance varied. The old independent leg swing and hip lift did not enforce contact. The new phase follows displayed distance and leg angles solve for the floor. No simulation speed, collision or prediction changes.

The W trace covers ten seconds after discarding the initial 180 ms from statistics. Floating means both boot centers exceed 14 cm above ground with 10 cm half-height. Shift and Ctrl are separate 130 ms taps. Values show maximum per-frame thigh or knee change during 1.0–1.4 seconds in radians. All pairs read 0.9.1 → 0.9.2.

| Render Hz                 | Floating samples |         Shift |          Ctrl |
| ------------------------- | ---------------: | ------------: | ------------: |
| 30                        |          222 → 0 | 0.518 → 0.335 | 0.923 → 0.644 |
| 60                        |          443 → 0 | 0.481 → 0.206 | 0.543 → 0.294 |
| 144                       |        1,065 → 0 | 0.494 → 0.090 | 0.244 → 0.119 |
| 240                       |        1,780 → 0 | 0.513 → 0.058 | 0.162 → 0.082 |
| Variable, stalls to 86 ms |          376 → 0 | 0.873 → 0.603 | 1.622 → 1.349 |

At 144 Hz walking averaged 4.00 m/s, peak correction was zero and maximum phase increment was 0.070 rad in both builds. Ctrl hip vertical step fell from 4.48 to 2.20 cm. At 30 Hz both builds averaged 3.99 m/s and peaked at 9.5 cm correction. Variable timing still produced up to 26.3 cm correction and larger visible steps. A/D, S, diagonal, toggle and held crouch, aiming, firing and reloading also retained contact. Existing collision, pause and reconnect checks remain. Spectator interpolation held zero of 647 samples at 144 Hz, averaging 3.999 m/s. Physical reproduction remains unresolved until owner testing.

## Local verification

- Typecheck, lint and build passed. Vite still warns about the 556 kB shared rendering chunk. No dependency changes.
- Full Vitest pass initially had 349 successes and one obsolete pistol insert expectation in 3.41 s. Updated that boundary and added completion and damage-flash regressions. All 19 audio tests and 10 visual tests passed in targeted runs. Combined coverage is 352 passing cases including 39 Linux storage and ownership tests. Native Windows coverage remains in CI. CI was not monitored.
- Chromium 158 with software WebGL passed 20 of 22 scenarios in 3.0 minutes. One test sent a second purchase before the switch completed. Another intercepted only polling. After waiting for confirmed equipment and intercepting both transports the two affected tests passed in 16.5 s. A final cue placement and fade adjustment passed both affected browser scenarios in 22.1 s. The direct localhost panel applied God Mode after ordinary compiled and dev starts.
- Median W pose cost at 144 Hz rose from 1.40 to 1.79 µs. A 20-frame Low preset sample with 12 enemies and two players at 1152×648 measured 2.34 → 1.69 ms of callbacks per frame, 98.3 → 103.3 ms mean frame interval, 44 → 48 draws and 46 → 50 geometries. The ankle meshes add two draws per visible player. This short software sample cannot establish GPU performance.
- With a Walker behind the cabin wall the outline changed draws from 25 to 31 and triangles from 65,254 to 68,926. The six batches share two materials and existing geometry. Geometries held at 34. Both probes ended with zero live renderer geometries and textures. All five silhouettes, motion, culling and removal were checked.
- The [seeded economy sample](ECONOMY_007D1.md) still showed some Nightmare wave 10 shortages and large late surpluses. Prices and rewards remain unchanged.
