# FINAL STAND 0.9.4.1 · Verification

## 007D.4.1.1 Developer Tools

With Node 24 and the committed lockfile, run `npm ci` on a fresh checkout, then `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` and `npm run test:e2e`. Use `npm run test:e2e -- tests/developer.spec.ts` after building for a focused browser check. Set `CHROMIUM_PATH` when using a system Chromium. For the [review recipe](DEV_TOOLS_007D411.md#software-rendered-review), point `DEV_EVIDENCE` at a new absolute scratch directory outside the client. This switches to DPR 1 and three measured seconds per stage, enables screenshots and retains downloads. Optional `DEV_MOVIE` points to a separate directory for up to 600 manual screencast frames.

- Exercise malformed requests, wrong roles, stale rounds, hosting restrictions, interrupted plans and pending solo and pair writes. Compare legitimate save and record data after testing.
- Check normal 80/120 caps, safe sites, Boss and 240 limits, single-species and mixed batches, contacts, 12 corpses and disposal. In Chromium, submitted plus culled must equal active. A spectator command must leave the session clean.
- Verify plan ordering and deadlines independently of browser speed. Check percentile and low formulas, stalls, unavailable metrics, CSV formula protection and JSON sample counts. Run a shortened real-time Custom test across Low, Medium and High, download both formats, copy text, stop a second test and check graphics, arena cleanup and save exclusion.
- Reserve full-duration and physical comparisons for the [owner checklist](HANDOVER.md). Keep native Windows storage coverage in CI.

## 007D.4.1 enemy rendering

Run the standard suite in AGENTS.md with Node 24 and the committed lockfile. Use `CHROMIUM_PATH` for a system Chromium. Production browser tests require the build.

- `npm run test -- tests/enemy-rendering.test.ts tests/visuals.test.ts` checks GLB hashes against the [inventory](ENEMY_RENDERING_007D41.md), texture identity, emission, disposal, stale ticks, one-shots, gait, Brute contact, same-tick pause and the 12-body cap.
- `npm run test:e2e -- tests/enemy.spec.ts` checks all eight compiled assets, a blocked Walker request, loaded keys, attack, pause, preset changes and the isolated studio. The full game suite adds two-browser model selection, disconnect, saves, observer, shooting, defeat and restart.
- To reproduce the PR #28 checks, leave `CHROMIUM_PATH` unset and install the pinned shell with `npx playwright install --only-shell chromium`. Run `npm run test:e2e -- tests/game.spec.ts -g "Croatian and camera"`. [The original failure and allocation trace](ENEMY_RENDERING_007D41.md#paused-preset-regression) explain why a loaded but unseen Walker can leave Low at zero. The test now keeps a Walker in view and checks the paused Medium → Low → High → Low → High → Low sequence. Verify the three environment textures are added and removed each cycle, the Walker still renders, and the renderer reaches zero on exit.
- For local visual review, run `npm run dev` and open `/tests/enemies.html` on that local server. Choose any one of the eight models, either group or the full lineup. Compare actions, Replay, Pause, Night, Flashlight and presets. This page is outside the production entry graph and has no gameplay authority. Preset selection reloads this test page for a clean renderer.
- Compare `node tests/visual-benchmark.ts --outline` with `node tests/visual-benchmark.ts --outline --fallback`. Each checks the precise draw and triangle increase for its model, constant geometry count and cleanup.
- Run `node tests/enemy-benchmark.ts` with main commit `a7f2240` available locally. It loads the baseline renderer in memory using git show. Compare paired runs without concurrent CPU load. See the [method and results](ENEMY_RENDERING_007D41.md#measurements).
- `node tests/enemy-probe.ts --movie` records in `test-results/enemies`. Omit the flag for stills and measurements. `node tests/enemy-capture.ts` uses the compiled client and the isolated server clock pattern from the visual benchmark. It writes to `test-results/gameplay`. Review captures before another Playwright run clears that directory. In either output directory, encode the numbered frames with `ffmpeg -framerate 10 -i %03d.jpg -c:v libx264 -pix_fmt yuv420p -crf 19 -movflags +faststart review.mp4`. The studio reel uses CRF 18.

Local verification of the preset correction on Chrome Headless Shell 160.0.8195.19 passed the targeted preferences scenario, all four enemy scenarios and the complete 29-scenario run. Vitest passed 399/399. The new remote run and physical Windows GPU and LAN checks remain unverified.

## 007D.3.1 targeted checks

Run `npm run test -- tests/loot-hud.test.ts` and, after building, `npm run test:e2e -- --grep "near drops|confirmed loot"`. Check the 720 × 480 reticle gap, nearby item priority, resize and doorway transitions. The [HUD probe](HUD_007D31.md) compares placement across full frame sequences.

## 007D.3 targeted checks

Use Node 24 and the committed dependency graph. Run `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` and `npm run test:e2e` with Chromium. Keep the existing native Windows persistence and ownership job. See [measurements](PROBES_007D3.md) and [deferred physical checks](HANDOVER.md#094-checklist).

- `equipment`, `powers`, `progression`, `polish`, `survival` and `audio` exercise all 1,000 roll slots, capacities, concurrent eligibility, boss overflow, timed modifiers, exact deadlines, recorded calls, damage attribution, reconnect and payouts.
- `shopping` and `horde` exercise 1,800 ticks, zero holds, invalid identities, stale interactions, active seat changes, reopen, manual votes and one restart. `persistence` and `ownership` cover actual disk restarts, saved durations, invalid effects, legacy inventory and same-tick orders.
- Chromium uses production assets with an isolated server fixture. In the loot scenario the fixture places a drop, stages an owned frag and advances the break to two remaining ticks. The real client walks to collect, displays the confirmed timer, chain bonus and wallet, opens the store and changes tabs while the wave waits. Verify mouse purchases, Q/E wrapping, B and Escape in the other store scenarios. No production test endpoint is exposed.

## Previous 0.9.3 checks

Run the standard checks in AGENTS.md. After npm ci, run `node tests/atmosphere-probe.ts` with Playwright Chromium or CHROMIUM_PATH. It starts an isolated Vite page, uses the game mixer and renderer, and writes a WebM mix plus five High views under test-results/atmosphere. Run separately from Playwright, which clears test-results.

Inspect the day, night, beam and override captures. Compare restored pixels and check disposed resource counts. The probe uses identical fixed poses for 120 enemies at 800 × 450 CSS pixels and DPR 1 under both presets. It samples 12 render callbacks after four warmups per state. It excludes server, network and UI work. Software callback costs do not predict native GPU FPS. See [measurements](PROJECT_STATUS.md) and [deferred listening, LAN and GPU checks](HANDOVER.md).

## Previous release 0.9.2

Use the [007D.1 acceptance checklist](HANDOVER.md) and [local evidence](PROJECT_STATUS.md). Run `node tests/walk-probe.ts --gait` for joint, boot, correction and speed diagnostics. Run `node tests/spectator-probe.ts` separately. After building, `node tests/visual-benchmark.ts --outline` contrasts the same occluded target with pending spawns and without. Use `node tests/late-probe.ts --focused` for the four-seed economy sample.

## Previous release 0.9.1

Start with [release acceptance](RELEASE_0.9.1.md). See the [local workload measurements](PERFORMANCE_007C4.md), [wave budgets](ECONOMY_007C4.md) and [deployment review](DEPLOYMENT.md).

## 007C.4 local evidence

- Node 24.22.3 on Linux. Typecheck, lint, 333 tests in 17 files (9.75 s) and production build passed. The storage and ownership subset passed 32 tests (1.90 s). The native Windows job remains separate. Vite warned about the 555.89 kB client chunk (137.42 kB gzip). Both npm audits returned zero known advisories.
- Reproduced an unchanged manual save after a same-tick order. Continue, purchase, pause and save now restore the paid balance and inventory. Repeat without changes stays suppressed. The pair test transfers before another tick, restarts in reverse join order and verifies both wallets and the shared timer. A wave-30 test combines simultaneous slams, downing, an interrupted rescue, overlapping final explosions, respawn, drops and one boundary.
- A configured directory alias into static content allowed private writes. The store now rejects it before sweeping temporary files or writing. Test only with disposable paths. Production admin stays closed with both development settings supplied. Origin, membership, malformed payloads, duplicate orders, observer restrictions and stale run checks remain in the suite. No ordinary-client escalation was identified. Public exposure still requires edge limits and private storage.
- Chromium 156 software WebGL passed 21/22 on the first run (3.1 min). Locator polling missed a short hitmarker. The corrected test samples visibility, opacity and dimensions each animation frame, retaining ammo and damage checks. The affected scenario passed in 8.8 s. No timeout increases. Two real browser clients also moved and fired through a WebSocket test relay with 35 ms each way and 30 ms extra every seventh downstream message. Both displayed 74 ms ping.
- Walking sampled 100 paths without unexplained stops or stale input. Peak correction was 0.350 m. With injected input loss the motion probe measured p95 0.267 m and max 0.4 m. Spectator interpolation held 0 of 647 samples versus 557 raw. W interruption and spontaneous LAN rescue disconnect remain open.
- A separate 105-sample browser layout sweep covered 720×480, 1024×768, 1280×720, 1920×1080 and 2560×1440, both menu languages, shop tabs, pause and admin. No measured horizontal overflow or clipped controls. HUD coverage spans those sizes. Results and observation checks focused on the narrow screen. Physical readability, listening and frame pacing remain open.
- Three compiled production start, health, profile and SIGTERM cycles reused a loopback port with temporary storage. The origin was modeled locally without a public TLS proxy. Backup and restore used isolated copies only.

## Two-device Windows LAN

Start with the [earlier LAN checklist and backup procedure](PLAYTEST_007C2_007C3.md). Ignore the old password procedure. Use localhost for the host and the LAN address for the guest. Run ordinary restores before admin changes. Use protocol 12 on both devices. The [007C.3 measurement report](PERFORMANCE_007C3.md) covers earlier capacities, walking diagnostics, timings and limitations. Earlier benchmark tables below refer to their respective releases.

1. Choose **CO-OP** on the host first, then on the second device. Select Normal and New Game or ready up for a fresh pair. Confirm replacement only for a disposable team. Both players click Ready. Check the four-second hold within 2.5 m, interrupt with release or cover, then finish a rescue. Expect half HP, two seconds of protection and one revive. Check Escape and resume while holding E.
2. Briefly interrupt the guest's network while moving and firing. For localhost use Chrome DevTools Network → Offline and return to No throttling. Verify both users see the freeze and both can Resume within 60 seconds without F5. Repeat with the host during a rescue. Compare seat, ammo, wallet, score and frozen counters before resuming. For unexpected failures record `window.connectionHistory` and the server's sanitized Connection lines. Never send cookies, storage contents, request headers, passwords or ticket values.
3. Check both reload labels during crouch, movement, switch cancellation, pause and observation. Compare backward and sideways hip fire, ADS and automatic fire. Listen for a soft roll and watch the teammate after bleeding out. Separately observe a moving solo host. Check the difficulty matrix in [game design](GAME_DESIGN.md#death-revival-and-continuity), grenade damage and both capacity upgrades.
4. Before wave one clears, Escape → Save Game must explain the missing checkpoint. After **Saved**, spend or transfer money in the break, pause and save again. Verify active-wave Save Game describes rollback. Leave, stop with Ctrl+C, restart with `npm.cmd start` in the same shell and join in reverse order. Have the host dismiss the New Game confirmation, then Continue. Compare both wallets, ammo, reload timers, equipment, stats and next wave. Verify one payout, separate solo saves and no team save offered to a third profile.

## 007C.2 local evidence

Historical measurements from 0.9.1-alpha.2 follow.

### Sustained walking

From idle hold W for one second, add Shift for 130 ms, release Shift alone and continue W until 2.2 seconds. Repeat on a new run, after one second idle, immediately after spawning, after pause and after reconnect. Do this solo and with a teammate in open ground, by the tree, rock and cabin wall, and walking directly into the wall. Record both views at normal frame pacing and with the controlled jitter below. On hardware capture frame times, input gaps and acknowledgement age with the performance display enabled. Compare the canvas snapshot's confirmed and predicted coordinates, characters, cameraZ, mode, phase and correction. Record whether the camera, feet or world displacement pauses. Keep browser tabs in focus on separate devices.

`node tests/walk-probe.ts` runs 100 combinations of the above starts, modes, paths and clocks. It uses shared input, simulation, prediction, the actual model and camera. Pause and reconnect exercise the same clear and restart boundary. The second player sends synthetic input. This isolates logic from transport, physical keyboards and GPU timing. Trace arrays include tick and frame displacement or coordinates, sample counts, held input, stale state, acknowledgements, mode, stride phase, frame duration and correction. Compare 60 Hz with 15/21 ms frames, an 86 ms frame every 27 samples and 12/67 ms command delay. The browser suite separately exercises holding W through a Shift tap solo and with a moving peer in two Chromium contexts, plus pause, seat recovery and live rescue.

Before and after, each path and pacing group had 608 ticks after 180 ms of startup. Across the four unobstructed paths there were zero stale, zero stationary server ticks and zero stopped render or stride samples. Open minimum rendered speed before / after the tap was 4.00 / 4.00 m/s at regular pacing and 3.24 / 3.44 under jitter, excluding the transition. Peak jitter presentation offset was 0.350 m. Only the tree pass held or reversed camera Z (222 regular and 190 jitter samples across ten runs per clock) while the body continued. The intentional wall stop stayed at Z 4.48. The independent five-second `node tests/motion-probe.ts` dropped-input replay retained 56 corrections in 99 samples, mean / p95 / max error 0.096 / 0.267 / 0.400 m, p95 visual speed error 0.416 m/s and p95 acknowledgement age 142 ms.

Body.tick consumes the newest coalesced axes until replaced or stale at 200 ms. Shift changes the sprint flag. It leaves held W intact. Reconciliation replays unacknowledged movement and sweeps the visual correction against solids. No alternating 50–100 ms stops relieved by Shift were reproduced. No smoothing or stale timeout adjustment was justified. The trace cannot identify a hardware cause or explain the original LAN rescue disconnect.

### Opening budget

Run `node tests/opening-probe.ts`. For each difficulty and mode, run 500 seeds per combination of 80% or 65% accuracy and buying the SMG first or refilling first with one SMG magazine's cost held back. This gives 16,000 five-wave runs and 24,000 individual budgets. At 10 m use actual falloff, ±10% damage variation, 15% heads among hits, scheduled types, linear HP, supply limits, kill and clear credit, and reduced loot. Alternate whole targets between seats with separate wallets. No assists, transfers, damage taken or other spending. Collect usable drops, buy one active magazine when dry, refill between waves when affordable and use melee if unable to buy. Output lists the four combinations in that order per accuracy. Each seat reports median SMG wave (6 if unavailable through five), mean first wallet, wave-one ammo purchase fraction, cumulative rounds, stationary reload seconds, combat orders and count of unfunded seats.

| Difficulty | First wallet solo / seat A / seat B at 80% | Median SMG wave solo 80/65% | Median wave both seats 80/65% | Solo needing wave-one ammo at 65% | Solo rounds / reload seconds through wave five at 80% |
| ---------- | ------------------------------------------ | --------------------------- | ----------------------------- | --------------------------------- | ----------------------------------------------------- |
| Easy       | €856 / €825 / €794                         | 3 / 3                       | 3 / 3                         | 0%                                | 590 / 40                                              |
| Normal     | €916 / €856 / €855                         | 3 / 3                       | 3 / 3                         | 3%                                | 1,093 / 76                                            |
| Hard       | €949 / €887 / €887                         | 3 / 3                       | 3 / 3                         | 16%                               | 1,748 / 122                                           |
| Nightmare  | €1,046 / €949 / €951                       | 3 / 4                       | 4 / 4                         | 58%                               | 2,974 / 209                                           |

Table uses buy-first, rounded figures. Refill-first changes the median to wave four for Hard pairs at 65% and Nightmare solo at 80%. No co-op seat needed paid wave-one ammo in the rounded results. At old €12 / €70 pistol and SMG magazine equivalents, 420 of 500 Hard and all 500 Nightmare solo buy-first trials at 80% ran out of purchasing power. Provisional €6 / €21 kept all tested budgets solvent with €500 and opening reserves unchanged. Other magazine prices retain the previous unit rates. The model assumes access to the cabin and omits danger and travel. On Nightmare the 65% buy-first solo mean was 112 combat orders across five waves. Measure actual safe bulk resupply opportunities and time spent reloading before concluding that difficulty is viable.

A separate Normal wave-ten boss budget used 500 seeds per accuracy (301 + 79 × index), fresh unupgraded rifle, 10 m, the same hit model and a resisted 1.5× head multiplier. Mean demand was 239 / 295 rounds at 80 / 65%. Replacing spent rounds at break rates costs about €718 / €884. Starting with 180 rounds, buying full single magazines in combat adds about €275 / €487 in immediate cash outlay. The provisional €250 pickup plus €600 kill sits between those replacement costs. A 50/50 magazine or 25 HP provides limited relief. Test boss packs, shared credit and late-game shopping separately.

### Runtime and payload

Linux cloud guest, Node 24.22.3, AMD EPYC 9V74. Baseline 0ae23c4. Run probes separately. `node tests/benchmark.ts` drives two loopback WebSocket clients on Normal wave ten with 60 enemies and the same equipment. Fixture wallets rose from €10,000 to €15,000 to buy that loadout. Simulation update timing excludes socket and serialization costs. CPU and memory include both clients. JSON excludes wire headers.

| Measurement                          |                 Before |                  007C.2 |
| ------------------------------------ | ---------------------: | ----------------------: |
| Ticks / seconds / frame deliveries   |       180 / 6.01 / 241 |        181 / 6.03 / 243 |
| Simulation mean / p95 / max ms       |  1.124 / 1.971 / 6.784 |  1.568 / 2.554 / 15.156 |
| JSON mean / largest bytes            |          5,698 / 5,979 |           5,702 / 5,987 |
| Combined out / in kB/s               |          228.47 / 9.71 |           229.77 / 9.65 |
| CPU / peak RSS MiB / ending heap MiB | 8.10% / 155.93 / 40.77 | 10.32% / 154.63 / 58.20 |
| Unchanged shop and HUD mean / p95 ms |           0.014 / 0.10 |            0.013 / 0.10 |
| Changing balance mean / p95 ms       |           0.137 / 0.20 |            0.166 / 0.30 |

The short sample was slower. Navigation expanded 276,400 versus 320,296 cells. Randomized play and garbage collection limit attribution. `node tests/ui-probe.ts` uses headless Chromium and Vite modules, 100 warmup and 1,000 timed updates per case. It measures JavaScript and DOM changes without forced layout, painting or GPU rendering. Set CHROMIUM_PATH for an external browser. Starting combat JSON remained 382 bytes. A pistol and SMG took 436 bytes, all six 631, and all six with every level set to V 924. The 542-byte increase over starter state would add about 43.4 kB/s for two fully upgraded players sent to two clients at 20 Hz. Catalog data stays off the wire.

### Owner checks

- Compare A, D and S while walking and sprinting, then diagonals, crouch toggle, both Ctrl keys, focus loss and spectator views. Inspect the 100 ms body turn during automatic fire. Confirm white body and red head markers, localized reload dots and wave/funds clearance at 720×480 through 2560×1440.
- Check every shop tab, locked waves, partial and bulk grants, the combat surcharge and Tier II locks. Spend different amounts on each player, save mid-break and restart. Compare timers, all stored magazines, reserve levels, global levels and balances for both owners, including reversed join order. Confirm a fresh start requires explicit replacement and a restored break never pays twice.
- With disposable admin runs compare waves 10, 20, 30 and 50. Check each boss warning, resisted head hits, paired drops, and no payment on skip. Compare both grenade radii and friendly fire. In solo pause during the three-second fall and check the cue, protection and targeting after resume. Return to ordinary runs without applying admin commands for save and record checks.

## Historical hotfix 007C.1.1 measurements

Linux cloud guest, Node 24.22.3, AMD EPYC 9V74. Baseline `21cf13e`. The two-device owner's roughly 80% reduction in glitches, approximately 2 ms latency and locked 144 FPS on an RTX 3070 laptop are observations. These probes cannot establish physical GPU performance or reproduce the original LAN conditions.

| Probe                                              |                Before |                 After |
| -------------------------------------------------- | --------------------: | --------------------: |
| Local absolute speed error, mean / p95 / max (m/s) |   .259 / .553 / 1.121 |    .185 / .416 / .803 |
| Visual correction offset, mean / p95 / max (m)     |    .093 / .213 / .329 |    .091 / .205 / .329 |
| Watched position, held intervals / 647             |                   557 |                     0 |
| Watched absolute speed error p95 (m/s)             |                34.400 |                  .192 |
| Two-client simulation mean / p95 / max (ms)        | 1.300 / 2.335 / 9.817 | 1.194 / 2.137 / 9.410 |
| Combined JSON outbound (kB/s)                      |                228.46 |                228.65 |

- `node tests/motion-probe.ts` replays five seconds of dropped and coalesced commands, jitter and short stalls. Both traces had 56 corrections in 99 samples, 0.4 m maximum authoritative error, 21 / 86 ms p95 / max frame spacing, 85 ms p95 snapshot spacing and 142 ms p95 acknowledgement age. Damping changes presentation only. Collision sweeps, input samples, fixed stepping, speeds and diagonal normalization are unchanged. Frame stalls and boundary corrections remain possible.
- `node tests/spectator-probe.ts` compares the latest raw position with one interpolated sample per synthetic 144 Hz frame after warmup. A 4 m/s path, 30 Hz steps and 20 Hz snapshots with delayed arrivals yield mean speeds of 4.006 and 3.999 m/s. This models camera target pacing and excludes GPU and camera collision time.
- `node tests/benchmark.ts` held 60 enemies for 180 / 181 ticks in 6.00 / 6.05 seconds. Frame deliveries were 241 / 243. These short randomized runs include different navigation work. The results cannot establish a speedup.
- On the baseline, a Normal two-context rescue with 40 repeat keydowns produced one revive action and no unplanned disconnect. The original disconnect trigger remains unknown. A deliberate Socket.IO server disconnect reproduces the no-retry condition. Hotfix coverage forces that event during a hold, verifies automatic admission to the same seat and completes the rescue. A separate guest transport close exercises recovery while moving and firing.

## Windows 11 owner test

For the existing Windows checkout, use the [combined LAN instructions](PLAYTEST_007C2_007C3.md#update-the-host) including the stopped-server backup. Only use the following localhost setup for a fresh clone and disposable test profile.

Install Git for Windows and Node.js 24 LTS with bundled npm 11. The cloud checks used Node 24.22.3 and npm 11.19.1. Use Chrome or Edge with hardware acceleration enabled. Check the renderer in `chrome://gpu` or `edge://gpu` and record GPU, driver, browser version, refresh rate and Windows scaling.

In PowerShell, start in the parent folder where you want the checkout. For a fresh clone run

```powershell
git clone --branch main https://github.com/filipluksa222/final-stand.git
Set-Location .\final-stand
```

Then run the following in the repository. Stop on any error. For an existing save, keep the same DATA_DIR and browser profile you used before. For a fresh test directory, use a separate browser profile. Browser cookies are shared across ports on the same host. Use the same profile and URL throughout the restart check.

```powershell
git rev-parse HEAD
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run build
$env:HOST = "127.0.0.1"
$env:PORT = "3000"
$env:DATA_DIR = Join-Path $PWD "data\qa"
npm.cmd start
```

Leave this window running. Open a second PowerShell window and run

```powershell
Start-Process "http://127.0.0.1:3000/?perf=1"
```

Wait for **Server online**. Stop the server with Ctrl+C when finished. No Playwright install is needed for human tests. Use the plain URL without `?perf=1` for normal play.

### Windows storage check (007B)

Keep existing JSON files in `data\qa` and retain browser cookies. Earlier failed first visits may have left files without issuing a cookie. A new first visit can create its own profile alongside them. Reload the page and check that the storage warning clears. If it persists, record only the server operation and error code. Do not share cookies, filenames or file contents.

Clear a solo wave and wait for **Saved**. Stop the server with Ctrl+C, run `npm.cmd start` in the same PowerShell window and reload the same URL. Choose **Continue Game** and verify the completed wave, equipment and balance in the shopping break.

The Windows CI job runs `npm.cmd run test -- tests/persistence.test.ts tests/ownership.test.ts` after installation. It includes a real server restart and Continue with the original cookie. Linux runs the full suite including Chromium.

### Alpha playtest

- Keep the same data directory, browser profile and URL throughout. Use a separate browser profile with a new test directory. An existing profile cookie requires its matching directory. Back up saves first. A valid 0.9.0 checkpoint should show a localized warning with Continue disabled. Cancel New Game to keep it. Confirm only to replace it. Clear a wave on the alpha, restart and verify Continue, difficulty, equipment, balances, records and remaining timers.
- Compare straight and diagonal runs through each door and along walls. Pan while turning. Watch for periodic speed changes. Compare Ctrl on both sides, release, Shift, dodge, blur, pause and reconnect with the teammate's view. Check the three-second recovery delay after sprint, exhaustion and rolls, then compare standing and crouched recovery.
- Compare individual pistol shots, compensated SMG and rifle bursts, and long LMG bursts. Check aim rise, lateral variation, crosshair size, partial recovery, slower LMG movement and ADS. Check release, switching halfway through reload and no shots before equip. Vary movement mid-reload on each difficulty.
- Compare shotgun body and high shots at 3–5 m and beyond 10 m, near cover and with overlapping enemies. Look for per-target totals and bounded pushes. Try sniper head hits on durable ordinary enemies and a Boss. Watch for ordinary stagger and instant outcomes. Record opening ammunition left and any forced shop trips on Hard and Nightmare.
- Enable **Performance display** or **Prikaz performansi**, reload and verify persistence. Check FPS, ping and mean frame time, including pause and backgrounding. Report whether a visible hitch coincides with a position error, frame spike, late acknowledgement or irregular tick. Capture a browser trace if possible.

### Capture a sample

1. Set Windows display resolution to 1920 × 1080, scaling and browser zoom to 100%. Use fullscreen. Open DevTools in a separate undocked window before playing. Select the preset before entering each session so context antialiasing also matches. Keep the game focused.
2. In Console run the snippet below while in a game, then resume and play. It logs one row every ten seconds until the canvas is removed. Run once per session. A row summarizes the most recent 600 animation intervals at most. Resume and resize start a new window. Ignore partial windows, time in background tabs and initial shader warmup.
3. Save rows from ordinary daylight, sunset, night and sustained mixed combat with shots, grenades and field effects. Note visible stutters, player count and actual enemy count. Include the boss wave if reached. Copy the rows with the commit ID. A steady 60 FPS means roughly 16.7 ms per frame. Check p95 for stalls even with good mean FPS.
4. Repeat for Low, Medium and High, then switch to 2560 × 1440 and repeat. Check the reported drawing buffer dimensions. Low and Medium scale down the buffer. Targets are 60+ FPS on High at 1080p and, where practical, 1440p. A second local browser shares the same CPU and GPU. Record that load separately.

```js
(() => {
  const canvas = document.querySelector("#game canvas");
  const timer = setInterval(() => {
    if (canvas.isConnected) console.table(canvas.metrics);
    else {
      console.table(canvas.metrics);
      clearInterval(timer);
    }
  }, 10000);
})();
```

The timing window measures browser callback intervals. Calls and triangles are the latest main pass, with current sky, wave, phase, actors, fields, projectiles and allocation counters. These measurements do not directly time GPU work. Use a browser Performance trace for a repeatable stall.

### Playtest route

- **Solo** — Play Normal first, then sample Easy, Hard and Nightmare. Try headshots, missed shots, empty reloads, each primary, melee, the three grenade types and pickups. Enter through both doors. Shop under pressure and during intermission. Compare both tiers and all six reserve tracks and try self-revive. Confirm Saved, leave, Continue and compare inventory, clock and progression. Check records after defeat.
- **Two browsers** — Open a second profile or InPrivate window on the same URL. Spectate solo, turn the camera, try inputs and confirm the player stays in control. Leave both seats. Start CO-OP, choose difficulty and ready both clients. Check synchronized countdown, sun position, boss warning, transfers, downing, revive, bleed-out and wave respawn. Pause, disconnect one player and reconnect within 60 seconds. Both must resume.
- **Sound** — Start at low system volume. Turn away from nearby movement and compare left/right with a headset. Check that nearby shots remain distinct, distant sounds fall off and warning cues cut through combat. Listen through day, sunset at 5 minutes, night at 7 and dawn at 13 active minutes. Check reduced intermission music, boss tension, silence on pause and no burst on recovery. Set each slider to zero separately, mute all, reload and reset. Switch language and verify labels, fullscreen, FOV and sensitivity.
- **Cleanup** — Leave and re-enter five times. Wait for the final logged row after each exit. Expect disposed true and zero geometries and textures, one canvas on re-entry and no lingering sound. Record browser task manager memory after each cycle and flag sustained growth. Record the steps, wave, preset and both clients' observations for any issue.

## Historical 0.9.1-alpha.1 measurements

Compared against `95b8766` on Linux, Node 24.22.3, AMD EPYC 7763. The [baseline run](https://github.com/filipluksa222/final-stand/actions/runs/49050768963) passed after PR #15. The following are engineering probes. Owner hardware, human feel and real WAN behavior remain open.

### Movement

`node tests/motion-probe.ts` runs five seconds of straight 4 m/s walking with real prediction and simulation. Server pump 16 ms, client frames 15/21 ms and 86 ms every 47th, inputs delayed 12/67 ms with every 31st dropped, snapshots every 50 ms delayed 12/47 ms. On the baseline omit the new crouch field and sample the same correction vector. The scripted schedule is identical. Values are mean / p95 / max.

| Metric                                        | Baseline             | Alpha               |
| --------------------------------------------- | -------------------- | ------------------- |
| Position error after replay, m                | .096 / .267 / .400   | .096 / .267 / .400  |
| Visual correction offset, m                   | .098 / .252 / .293   | .093 / .213 / .329  |
| Absolute visual speed error after 400 ms, m/s | .970 / 2.492 / 3.704 | .259 / .553 / 1.121 |
| Frame interval, ms                            | 18.22 / 21 / 86      | same                |
| Acknowledgement age, ms                       | 75.70 / 142 / 177    | same                |
| Snapshot interval, ms                         | 50.12 / 85 / 85      | same                |
| Advancing pump interval, ms                   | 33.40 / 48 / 48      | same                |

Both traces had 56 corrections in 99 samples (11.2/s). The server holds or coalesces input while replay advances once per outstanding command. Uneven arrivals expose small tick differences. The previous exponential return converted them into abrupt speed changes. Preserving correction velocity cuts p95 speed error by 78% at the cost of a larger peak visual offset. A long render stall still skips frames. The owner symptom could have other causes, including scheduling, GC or GPU stalls. No hardware trace identifies one. Fixed steps, four-tick catch-up limit, collision, normalization, 30 Hz simulation, 20 Hz snapshot target and 40/60 caps remain.

### Combat

`node tests/balance-probe.ts` uses seed 301 and 500 independent initial hip shots per aim against a 1,000 HP Walker at (0.68, 6.9) from spawn, yaw zero, pitch −.14 / −.018 radians. Average effective damage for body / high aim includes misses, mixed impacts and instant outcomes.

| Weapon  |        Baseline |           Alpha |
| ------- | --------------: | --------------: |
| Pistol  |         20 / 60 |   13.95 / 24.53 |
| SMG     |      14 / 41.10 |   12.95 / 19.47 |
| Shotgun | 101.66 / 122.50 | 165.42 / 164.65 |
| Rifle   |         30 / 90 |   33.87 / 68.09 |
| LMG     |      24 / 65.95 |   23.91 / 35.19 |
| Sniper  |    110 / 262.46 | 149.42 / 520.70 |

Shotgun connected 6.89 / 5.18 pellets before and 7.38 / 5.52 now. A high cone loses pellets over the head and can mix zones. The previous first-impact total could also combine enemies. No evidence of missing HP deductions in the probe. The Walker head box is 0.4 m across at 1.48–1.90 m, close to the rendered 0.36 m head centered at 1.70 m. Pose, shoulder parallax and solid cover still matter. Kept existing boxes and two-stage obstruction checks.

### Opening wave

The same probe models 2,000 solo wave-one clears per difficulty, 10 m, 80% body accuracy, zero other damage, drops, upgrades or shopping. Supply includes 12 loaded. Wallet assumes all kills and a clear. This estimates ammunition demand only.

| Difficulty | Walkers | Old median / p95 | New median / p95 | Supply | Short of ammo | Wallet |
| ---------- | ------: | ---------------: | ---------------: | -----: | ------------: | -----: |
| Easy       |       6 |          30 / 35 |          48 / 54 |    108 |             0 |  1,025 |
| Normal     |       8 |          50 / 56 |          83 / 92 |    108 |             0 |  1,125 |
| Hard       |       9 |          79 / 87 |        123 / 133 |    144 |             1 |  1,175 |
| Nightmare  |      12 |        135 / 145 |        210 / 222 |    228 |            20 |  1,325 |

Kept 500 start and added three or ten magazines of opening reserve on Hard or Nightmare. Melee, pickups and paid resupply remain available. Check co-op surplus and missed shots on hardware. With the proposed 40% kill and 25% wave reward cuts, the same clears yield about 849/909/939/1,029 before shopping. In 007C.2 test a wave-two SMG plus a refill against those budgets, difficulty prices and 60% fewer ordinary drops. Revisit the grant before raising currency.

### Mixed load and measurement cost

`node --random-seed=301 tests/benchmark.ts` with a temporary timer around Simulation.input. Two loopback clients, same starting mix of 35 Walkers, 12 Runners, six Brutes, six Toxics and a Boss, about six seconds and 181 advancing ticks each. One earlier unseeded run lost full load on two simultaneous deaths. The guard stayed in place for both seeded measurements.

| Metric                         |             Baseline |               Alpha |
| ------------------------------ | -------------------: | ------------------: |
| Simulation ms mean / p95 / max |  2.09 / 6.44 / 16.05 |  1.54 / 3.10 / 6.93 |
| Input µs mean / p95 / max      | 5.48 / 7.39 / 129.77 | 4.05 / 6.77 / 98.57 |
| Snapshot JSON bytes mean / max |        5,280 / 5,569 |       5,695 / 5,977 |
| Combined JSON kB/s in / out    |        8.77 / 212.26 |       9.70 / 228.19 |
| Process CPU / peak RSS MiB     |      13.63% / 156.63 |     10.86% / 134.57 |
| Heap MB start → end            |        41.36 → 46.72 |       34.26 → 47.07 |

Timing excludes serialization and network traffic. Sizes exclude transport headers. Added authoritative state costs about 8% more snapshot bytes. Random paths, runtime scheduling and combat differ. The aim script does not compensate for recoil (26 vs six delivered hits across peers). These short runs establish no sustained CPU or memory improvement.

`node tests/visual-benchmark.ts --mixed` used Chromium SwiftShader, High 1152 × 648, 60 enemies, a held simulation clock and 20 intervals. Mean / p95 frame time was 798 / 1,433 ms before and 762 / 1,483 ms after. Callback time averaged 6.78 / 2.54 ms. Both recorded 53 calls, 141,294 triangles and zero remaining geometries and textures after exit. Software rendering dominates. These results cannot predict RTX performance.

Five Node loops of 100,000 samples with input every second frame and snapshot plus reconciliation every third measured median collector cost 0.055 µs per simulated frame. A full 600-sample report cost about 116 µs. This excludes browser DOM and GPU costs. Sorting runs on inspection only.

## Historical 0.9.0 evidence and open questions

The baseline is main at `422890e`. PR #11 merged at `01b17e3`. Its push run failed the automatic-fire assertion. PR #12 fixed held fire across input gaps and the [subsequent main run passed](https://github.com/filipluksa222/final-stand/actions/runs/49027020840). Protocol 8, schema 1, 30 Hz simulation, 20 Hz snapshot target and 40/60 active caps remain in place.

### Economy

`node --expose-gc tests/repeat.ts` derives the opening solo budget from current configuration. Assume body hits only, no misses, drops, upgrades or spending. Wallet includes all kills and the wave bonus.

| Difficulty | Walkers | Hits needed | Rounds left of 108 | Wallet | Wave 10 total |
| ---------- | ------: | ----------: | -----------------: | -----: | ------------: |
| Easy       |       6 |          24 |                 84 |  1,025 |            49 |
| Normal     |       8 |          40 |                 68 |  1,125 |            65 |
| Hard       |       9 |          63 |                 45 |  1,175 |            78 |
| Nightmare  |      12 |         108 |                  0 |  1,325 |            98 |

All can afford the 750 SMG after a clear. On Nightmare, a miss can require headshots, melee, a drop or a live shop trip. Check whether this pressure feels fair. The station is accessible through both open doors and leaves the player vulnerable. Can both players reach it and coordinate transfers during the 20-second break? Assess the spike when a Boss joins every tenth wave after Runners, Brutes and Toxics appear on 3, 5 and 7. Check whether good Normal runs last 30–45 minutes. No balance changes were made from arithmetic or accelerated fixtures.

### Server and storage

Optional probes ran on Linux, Xeon Platinum 8370C with a two-CPU quota. CPU percentages use one logical core as 100%. Memory figures cover Node and the TypeScript harness.

| Probe                                                              | Result                                                                                                                                                                |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node tests/benchmark.ts` idle listener, no connected clients, 3 s | 0.16% CPU, 103.72 MiB RSS, 34.59 MiB heap                                                                                                                             |
| Same process with server and two real WebSocket clients, 6.04 s    | 16.40% CPU, 151.77 MiB peak RSS, heap 38.88 to 59.54 MB before forced collection                                                                                      |
| Simulation only, 181 ticks                                         | Mean 2.25 ms, p95 4.87 ms, max 9.91 ms, excluding socket handling and serialization                                                                                   |
| 243 delivered frames                                               | 5,273 bytes mean, 5,522 max. Both clients combined, 8.71 kB/s inbound and 212.16 kB/s outbound JSON                                                                   |
| Entities                                                           | 2 players, 35 Walkers, 12 Runners, 6 Brutes, 6 Toxics and 1 Boss at start. 60 enemies throughout. Peaks of 8 drops, 4 flights and 2 fires                             |
| `node --expose-gc tests/endurance.ts`                              | 9,000 ticks with incoming damage disabled, 697 kills, 8,664 full-horde samples. Peak drops/flights/fires 24/4/4. Post-GC heap 24.28 to 24.45 MiB, peak RSS 155.89 MiB |
| `node --expose-gc tests/repeat.ts`                                 | 40 fresh solo simulations, 36,360 ticks, 80 purchases and frag clears, 40 deaths. Post-GC heap at runs 10/20/30/40 was 24.27/24.32/24.33/24.34 MiB                    |

The socket fixture accelerates spawns, funds purchases and counts commands and frames without setup, envelopes or transport headers. Payload is close to the prior 211.24 kB/s outbound. The short active heap rise includes allocation churn. The two longer probes run without sockets. The repeated sessions use one delayed Walker per wave, a staged shop spawn and a third-wave defeat. Neither probe establishes long-term network retention or production capacity.

### Renderer

After the build and Chromium setup, run `node tests/visual-benchmark.ts --mixed`. This optional probe stages two players, 60 wave-ten enemies, one toxic pool and one fire at sunset. It fires a confirmed shot and holds the fixture clock while visual effects animate. The original 007A scene without these fields had 60 calls and 140,478 triangles. Compare the same field load on both revisions below.

| 1152 × 648 High, Chromium SwiftShader            |  Main before changes |                0.9.0 |
| ------------------------------------------------ | -------------------: | -------------------: |
| Steady main-pass calls                           |                   63 |                   53 |
| Triangles                                        |              141,294 |              141,294 |
| Geometries / textures                            |               46 / 3 |               46 / 3 |
| DOM hidden-attribute mutations over 20 intervals |                1,243 |                    1 |
| Mean callback work per interval                  |              8.63 ms |              2.57 ms |
| Mean / p95 interval                              | 1,996.6 / 3,533.1 ms | 1,505.8 / 2,649.9 ms |
| Geometries / textures after exit                 |                0 / 0 |                0 / 0 |

Eleven lit boxes now share a single instanced draw. Each enemy computes its parent transform once per pose and uses a common sample time. Labels keep their visibility until it changes. Existing instance pools and scratch vectors remain in place. Snapshot interpolation still copies poses. No allocation or GPU time savings are inferred from the draw counters. The two observed High shadow refreshes each submitted two offscreen geometry draws. The cached pass submitted none during the fixed-clock interval. Its three-second refresh and preset resolutions remain intact.

The cloud machine has no target GPU. These short software measurements include browser scheduling, instrumentation and possible driver waits. Callback work sums time inside animation callbacks, excluding other tasks. They cannot establish gaming FPS or attribute timing differences to a single change. The full JPEG capture path hit a local timeout on the baseline, so both comparison samples used the mixed-only path without screenshots. The separate Chromium suite retains pixel and re-entry assertions.

### Build footprint

The 20 production client files total 899,942 bytes, including notices and fonts. Compressing each separately at gzip level 9 totals 362,069 bytes, increases of 12,631 and 3,920 bytes against 007A. No external audio files or new dependencies. `npm ls --omit=dev --all --parseable` listed 30 installed production packages including five direct dependencies. Summing regular package files once, excluding nested node_modules from each parent, gave 30,063,534 bytes on Linux. That installed tree includes Three.js sources. The existing large Three.js chunk warning remains. No threshold or chunk changes were justified.

### V1 checklist

- [x] **Implemented** — Approved single-session V1 play, persistence, two languages, three graphics presets and configurable sound. Development labels remain for 0.9.0.
- [x] **Automatically verified** — Typecheck, lint, production build, 203 unit/integration checks and 16 Chromium scenarios. The merged automatic-fire correction raised the starting count from 180 to 185. Coverage includes four difficulties, all six firearms and melee, five enemies, ten upgrade categories, three grenades, drops, wallets, purchases, transfers, rescue and wave respawn. Browser flows cover real WebGL, camera and movement, synchronized co-op, pause/recovery, solo shock and self-revive, checkpoint restart, read-only observation, preferences and real audio source lifecycle. Lighting math, saved time and records also have deterministic coverage. These are complementary checks across suites.
- [x] **Manually verified** — Reviewed approved scope against code and regression cases, package and protocol versions, asset origin, balance calculations and probe results. No human listening or full human playthrough was performed.
- [ ] **Owner hardware testing pending** — Record the matrix above, review audio quality, pacing, accessibility and repeat-session behavior, and resolve any release-blocking findings.
- [ ] **Production deployment pending** — Task 008 owns owner approval, production configuration, backups, rollback, deployment and smoke testing.
