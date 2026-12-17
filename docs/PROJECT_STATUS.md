# FINAL STAND 0.9.2 · Task 007D.1

Core Gameplay & Movement Fix is implemented and locally checked. Base 0.9.1 was `47211a7cd52689b0268d9094f62c6b607f4cf133` on main. The assigned remote branch was absent at kickoff. Checkpoints on `feat/core-gameplay-movement-fix` were `554020c` and `310dd9d`. Protocol 12, profile 1, solo 3 and team 2 remain unchanged.

Next step is [owner acceptance](HANDOVER.md), especially high-refresh movement and two-device LAN. No production approval or deployment. Future stages remain planned.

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
