# Movement, frame pacing and visual polish · 0.9.4.2

Task 007D.4.1.2 stacks `fix/movement-frame-pacing-polish` on PR #29 at `1afa314`, which includes PR #28 at `e6bcd6d`. Main was `a7f2240`. Both dependencies were open at verification.

## Why walking could look uneven

On the owner-tested build, holding W gave regular forward travel and regular phase increments in the deterministic replay. The animation still had two measurable defects. Both ankles reversed together at each extremum of the same sine wave, just as lift and its slope reached zero. At that instant neither foot moved relative to the body. The ground contact constraint only held the height. During a nominal half-cycle plant the body moved π / 2.5 = 1.257 m, but the boot compensated for only 0.54 m. It slid forward even on a perfectly smooth path.

The replacement retains distance-based phase, the existing stride frequency, turn damping, sprint and crouch blends, dodge and two-link leg solver. A linear section cancels root travel in stance. A rounded turn joins a longer swing with matching slopes. Each leg now reverses at a different point. Side steps use a shorter contact and wider stance. The pelvis lowers with actual leg extension to avoid locking a knee. Transitions, turning and collisions can change the support point. The rig has no persistent world-space foot lock.

### Where the trace isolated the problem

- W sets the held forward axis. Each accumulated 30 Hz tick generates one sequenced command. The authoritative simulation coalesces held inputs and handles collisions and stamina. Prediction uses the same movement function, replays unacknowledged commands on 20 Hz snapshots and eases small offsets. A predicted position can repeat between ticks.
- Display interpolation uses the fractional tick and collision-checked offset. The character measures planar travel after this step. The shoulder camera follows the rendered root with an independent collision boom. Neither uses the leg transforms to move the player.
- During seconds 1–3 of the 144 Hz forward replay, server motion, displayed displacement and camera travel were all 4.00 m/s. Across 288 callback intervals, raw prediction took 60 steps of 13.33 cm and repeated 228 times as expected for fixed ticks. Interpolated phase advanced at 10 rad/s. The two boots slowed together in 26 intervals on the baseline and zero after the change. There was no intervening idle, reset, root stop or camera stop. The same test on unobstructed W+A and W+D from 1 to 1.75 s gave 11 such intervals per diagonal before and zero after.
- Shift raised speed to 6.5 m/s and settled phase speed to 15.08 rad/s. The longest simultaneous slowdown fell from 35 ms walking to 14 ms sprinting on the old rig. This could make it less obvious. The owner's perception and any persistent improvement after releasing Shift remain unverified. No physical recording was attached.

### Reproduce the comparison

Run `node tests/walk-probe.ts --gait` on Node 24. For the baseline, use the same probe with `src/client/rendering/character.ts` from `1afa314` in an isolated checkout. The probe exercises actual controls, simulation, prediction, pose and camera. Each W trace lasts 10 s along the clear corridor. The separate 30 s tests keep W held and reverse heading every 4.6 s to stay inside the arena. They cover both doors, exhaustion and recovery.

| Render schedule | Mean speed, both (m/s) | Peak offset, both (cm) | Slow intervals, before → after | Longest, before → after (ms) | Mean planted drift, before → after (m/s) | Half-cycle range, both (ms) |
| --------------- | ---------------------: | ---------------------: | -----------------------------: | ---------------------------: | ---------------------------------------: | --------------------------: |
| 144 Hz          |                  4.000 |                      0 |                        129 → 0 |                       35 → 0 |                           2.250 → <0.001 |                     312–320 |
| 30 Hz           |                  3.990 |                   9.50 |                         27 → 0 |                       34 → 0 |                           2.118 → <0.001 |                     300–334 |
| Variable        |                  3.991 |                  26.33 |                         47 → 0 |                       86 → 0 |                           2.174 → <0.001 |                     219–407 |

Speed and offset use samples from 180 ms. After 500 ms, count an interval as slow when **both** boots move below 0.5 m/s relative to the translating root. A single reversal is normal. Drift is the mean planar world speed of a boot at ground height at both ends of an interval. At 144 Hz that covers 1,337 contact pairs before and 402 after. The shorter stance is intentional. Half-cycle timings use the first sampled crossing of each multiple of π. Sampling and real displacement variation both affect the range. The variable schedule includes 15, 21 and 86 ms frames and delayed commands. Long frames still skip visible poses. The change leaves network corrections intact.

## Render pacing and measurement

Settings offers 30, 60, 90, 120, 144, 165, 240 and Unlimited. Missing or invalid values select Unlimited. The existing browser preference stores the choice. Menu animation, gameplay and the final fall use the browser animation callback. A deadline advances by whole target periods, dropping missed slots while preserving fractional timing. There is no timer loop. A change starts a new schedule immediately. Resume and visibility changes discard accumulated time. The existing 250 ms maximum delta bounds stalls.

Fixed-step commands, prediction, camera and listener updates continue on callbacks. The renderer samples presentation once per selected frame with elapsed time since the last draw. The performance display and benchmark sample rendered callbacks. Loading, resize and paused settings redraws are outside the timed loop. A synthetic 144 Hz feed produced 240 timed draws at a 60 FPS target over four seconds, with 120 simulation ticks. Actual delivery depends on load, browser scheduling and display refresh. In a 30 s 144 Hz clock check at 60 FPS the limiter delivered 1,080 intervals of 13.89 ms and 720 of 20.83 ms. WebGL submission does not prove display scanout.

A separate 30 s straight-line check used actual W controls, fixed-step movement on flat ground, fractional-tick interpolation and the character rig. The harness accumulated distance from repeated unobstructed ticks at the spawn position to avoid hitting the arena boundary. This isolates pacing from network corrections. At 144 Hz input, all eight choices produced 900 ticks, 120 m travel, 299.667 radians of displayed phase and zero simultaneous slow intervals after 500 ms. Render counts excluding the initial draw were 900, 1,800, 2,700, 3,600 and 4,320 for every choice at or above 144.

Benchmarks retain the requested limit through completion, errors and cancellation. The overlay, diagnostics and exports separate the request from results. Use **Unlimited** when comparing hardware throughput. A capped run still measures pacing under that cap.

## Combat presentation and quality

Both announcement and reward elements center at 23% of viewport height. The countdown stays attached. Active announcements reserve space above the wave panel. Confirmed net health or armor loss starts a bounded 500 ms smooth fade at the existing peak. Repeated hits refresh from the stronger of current and incoming intensities. Pause, reset and recovery clear transient state. Critical-health and armor warnings remain separate.

All presets intentionally keep the same approved skinned geometry, materials, animation palette and contact shadows. Ordinary actors share instanced material groups, with frustum culling and no distance-based mesh or animation-rate switch. The Boss remains procedural and Elite previews stay local to the studio. Low, Medium and High change rendering resolution, vegetation, static lighting shadows, halos, particle and decal budgets. Antialiasing is set at canvas creation. Live changes replace the landscape and retain the enemy bank. No new shader, draw batch, dependency, gameplay cap, protocol or save change.

## Physical evidence and remaining work

The owner reported 50 passes, four issues and 42 skipped checks on **1afa314**. On Windows Chrome, RTX 4060 Ti, 2560×1440 at 144 Hz, High, solo, the Standard stage with 240 mixed enemies including four Bosses averaged 144 FPS. Lows were 132.51 and 122.7 FPS, mean 6.94 ms, P95 7.2 ms, P99 7.3 ms, maximum 8.5 ms, zero intervals over 16.67 ms. These are baseline observations only. See [handover](HANDOVER.md) for the open physical checks.
