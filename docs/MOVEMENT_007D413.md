# Player locomotion and Movement Lab · 0.9.4.3

## What remains open

On 0.9.4.2 (`8a3d4f3`) the owner still saw repeated catches holding W and walking diagonally. Sprint briefly helped. Solo Windows Chrome, RTX 4060 Ti, High, 2560×1440 at 144 Hz, about 1 ms ping. Reproduced at 30, 60, 90, 120 and Unlimited (about 144 FPS), both in combat and between waves. Neither planning recording was attached here. Physical reproduction and acceptance of 0.9.4.3 are outstanding.

## Where the measurements changed

[007D.4.1.2](MOVEMENT_007D412.md) corrected simultaneous body-relative ankle reversals and sliding at floor height. Those tests could still pass when both boots barely moved **on screen**. A planted foot should stay still in world space while the camera passes it. A moving foot can travel mostly in depth, or lift just as perspective moves it down the screen. The old probe sampled a center offset but did not project the mesh, toe, heel, pelvis or knee.

- Held W/A/S/D feed the 30 Hz command accumulator. Shared movement normalizes the axes before strafe and backward factors, stamina, crouch and collision. The server coalesces held inputs. Prediction replays unacknowledged commands on 20 Hz snapshots. Its raw tick position repeats. Fractional interpolation and the collision-checked, damped correction supply the displayed root.
- Gameplay uses the same character through participants. Only remote actors use the remote buffer. The synthetic trace directly creates a model, draws each scheduled input callback and follows the root. Gameplay advances controls, interpolation and camera even on skipped callbacks. On a timed draw it sets root position and facing, evaluates the local pose once with accumulated capped elapsed time, follows with zoom, crouch, recoil and boom collision, then renders. Session sync and resize can also pose at zero elapsed time. The probe now uses the actual projection parameters, zoom and crouch drop. It still cannot model real browser scheduling, scene occlusion or packet delivery.
- A temporary observer on the unchanged baseline in local Chromium with SwiftShader saw zero-time setup calls and 50 steady W poses after 4 radians. All 50 advanced, all stayed in walk with forward weight above 0.99. The largest elapsed interval was 249.9 ms. This low-rate capture cannot reproduce the owner's display. There was no evidence to remove the 0.00001 m minimum, 12 × elapsed seconds + 0.02 m maximum or dodge/reset exclusions. Prediction, limiter and synchronization are unchanged.
- At 4 m/s and 2.5 rad/m a half-cycle covers 1.257 m in 314 ms. A full half-cycle plant on this rig would require about 0.628 m of reach on either side. At even 0.62 m vertical extension this exceeds the 0.39 + 0.34 m links. The prior shorter plant helped, but its quadratic turn changed acceleration abruptly, the foot stayed low around reversal and the combined leg-extension correction drove a rapid pelvis dip followed by a near plateau. Sprint advances at 15.08 instead of 10 rad/s, shortening the time in these poses.
- Keep the cadence, left/right π offset, direction damping, stance blends and two-link solve. During contact the foot cancels root travel. Forward contact spans ±0.36 rad (72 ms at 4 m/s, previously 100 ms). A polynomial now joins stance and cosine recovery with matching velocity and acceleration. An asymmetric lift brings the heel up earlier, pitches the airborne boot and levels the sole at landing. The pelvis follows one smooth transfer per step with space for knee flexion. Side steps use narrower reach and spread the boots. The thigh tilts the leg plane, the knee solves flexion and the ankle cancels the rotations before applying foot pitch. No extra meshes or gameplay draw calls. This remains a stylized fast gait with short unsupported intervals, no persistent ground lock through turns and no terrain IK.

## Equivalent inputs

Run `node tests/walk-probe.ts --screen` with Node 24. Baseline used this same expanded probe against the archived source of `8a3d4f3`. Compare 10 s of W, speed and offset from 180 ms, paired plants from 500 ms. For projection use 0.5–3 s in the clear lane at 65° FOV, pitch −0.14, 2560×1440. Transform the baked boot bounds and joints through their world matrices. Acceleration is the difference of adjacent velocity vectors divided by the time between interval midpoints. Reversals count vertical sign changes across both boot centers. Centers separated in projection do not prove an unoccluded silhouette.

| W at 144 Hz                                 |               0.9.4.2 |               0.9.4.3 |
| ------------------------------------------- | --------------------: | --------------------: |
| Root min / max (m/s)                        |                 4 / 4 |                 4 / 4 |
| Steps/s and sampled interval (ms)           |         3.18, 312–320 |         3.18, 312–320 |
| Phase stops / rejected displacements        |                 0 / 0 |                 0 / 0 |
| Phase change maximum (rad)                  |                  0.07 |                  0.07 |
| Planted drift (m/s) and pairs               |           <0.001, 402 |           <0.001, 281 |
| Vertical pelvis range (cm)                  |                  8.81 |                  5.05 |
| Minimum flexion (rad)                       |                 0.448 |                 0.518 |
| Peak knee angular acceleration (rad/s²)     |                   208 |                   189 |
| Largest single joint change (rad)           |                0.0502 |                0.0527 |
| Peak pelvis / knee acceleration (px/s²)     |         10054 / 14860 |          4491 / 12543 |
| Peak boot / toe / heel acceleration (px/s²) | 15957 / 15179 / 17843 | 14869 / 11590 / 17363 |
| Minimum center separation (px) / reversals  |             60.2 / 16 |             59.7 / 16 |
| Both centers below 144 px/s (ms)            |                   168 |                     0 |

144 px/s is one pixel per nominal 144 Hz interval. This descriptive threshold is sensitive to direction, FOV, resolution and frame timing. At half that threshold both builds measured zero. At 216 px/s the same totals were 350 and 287 ms. Single reversals are expected. Holding W at 30 Hz gave 133 → 0 ms and irregular delivery gave 138 → 21 ms. Peak offset stayed at 0, 9.50 and 26.33 cm for 144 Hz, 30 Hz and irregular respectively. Peak knee angular acceleration rose at 30 Hz (130 → 155 rad/s²) and irregular timing (177 → 201). Long frames still skip poses.

For a separate 0.5–1.7 s window at 144 Hz the same slow-screen measure gave W 70 → 0 ms, sprint 14 → 0, W+D 35 → 14, W+A 0 → 69, S 174 → 244 and both strafes 0 → 0. All maintained phase progression. The direction-dependent results and short software captures leave the owner's exact symptom uncertain. Check both diagonals, reverse and forward at normal speed. Use the preview to distinguish self-occlusion from an actual stop and the live sample for real camera, collision and correction effects.

## Record a local sample

1. Follow the [local setup](DEV_TOOLS_007D411.md) with Node 24, loopback HTTP, a fresh private browser and an isolated DATA_DIR. Avoid a valued checkpoint. The paused solo player or current local host needs the existing server authorization. Guests, spectators, forwarded connections, secure hosting and production mode cannot open the Lab.
2. Select High and the desired FPS limit. Start solo. Press Escape → Admin Area → Developer Tools → Player Movement Lab. Check **Enable diagnostics**, select **30 s** (default) or **10 s** and choose **Show overlay**. **Start recording** arms the next resume and replaces the previous sample.
3. Choose **Back to Pause → Resume**. Hold W without Shift. Turn around before reaching the boundary. Keep the tab visible until **complete**. F7 toggles readings without stopping. F8 stops early, F9 cancels and discards. Before resuming, Stop or Cancel disarms. Pause or tab hiding finishes a partial capture.
4. Pause and reopen the same Lab. Read the summary, then choose **Download JSON** and **Download TXT**. CSV contains sample rows. Share TXT and JSON manually with the observed seconds, keys, wave state, settings and refresh rate. Clear removes the sample. Repeat for diagonals and Shift separately.
5. The Lab is observational. It neither disqualifies a run nor blocks ordinary saves. Preview uses its own scene and never sends commands. Benchmark stages exclude live sampling. No export includes identities, session data, names, addresses, labels, save data or credentials. One recording stays in page memory for up to 15 minutes after stopping, cleared on disconnect, host change, exit or reload. No upload.

**Read the report.** Schema 1 uses relative render callback times in ms. The first interval is zero. Actual intervals can exceed the 250 ms animation cap. `poses` counts evaluations since the prior draw. `discontinuity` flags extra or missing evaluations or a clock mismatch over 1 ms. Predicted speed uses displacement per changed player tick and holds between ticks. Displayed speed uses pose displacement over actual elapsed time. Server positions and shot flags are from the latest available snapshot, which can repeat. The overlay estimates received tick progression over about a second beside the configured target.

Coordinates are metres, angles radians. U/V are normalized device coordinates, positive up. The slowest pair reports the faster boot's minimum projected speed during visible, consecutive walk samples at a reference height of 1440 px. Contact is the commanded plant. Step timing uses sampled π crossings within uninterrupted modes. A stop flags zero advance during predicted walking or sprinting while alive and unstunned. Rejections count implausible jumps and still samples during that movement. Check startup, wall contact, turns and redraws before interpreting a flag. The first twelve suspect intervals are examples. JSON retains every sample up to 16,384 flat rows (7,201 at steady 240 Hz for 30 s including the initial sample). Overflow stops with capacity status. Overlay text refreshes at most once per 300 ms. The Lab loads on demand and does no matrix sampling when disabled.

## Inspect the rig

From the same tab open **Player Animation Preview**. Pick idle, forward, backward, left, right, diagonal, sprint or either crouch state. A shared unobstructed tick sets the travel speed. The real character moves over a half-metre grid. Gameplay uses the clear spawn camera. Front, rear and both sides support rotation. Choose 0.25×, 0.5×, 1× or 2×, pause, step by 1/60 s or restart. Optional markers show pelvis, knees and ankles, green at contact. **Back to Lab** disposes the isolated rig and renderer. The gameplay camera and settings remain untouched.
