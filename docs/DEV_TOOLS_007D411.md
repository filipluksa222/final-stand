# Developer Tools · 007D.4.1.1

Permanent local tooling for the paused host. The server binds the extension only through the existing Admin Area direct loopback WebSocket gate. Every operation requires the current session and round. It rejects pending solo or pair writes and marks the session ineligible before applying a change. Manual, automatic and final writes use the same irreversible session flag. Reconnection preserves it. Opening the panel is read-only.

Start with a separate absolute DATA_DIR outside static files and a fresh browser profile. New Game in a normal profile can replace a checkpoint **before** the first pause. Never choose Replace to test tools on a valued save. Use Continue and pause immediately if inspecting an existing run. Changes cannot undo legitimate writes that finished before testing.

From 0.9.4.2, choose **Settings → FPS limit → Unlimited** for throughput tests. The suite keeps your setting. Live diagnostics, progress and reports show the requested limit alongside rendered FPS. JSON and CSV include `fpsLimit`. Compare runs at the same limit and refresh rate. Browser callbacks can constrain even Unlimited. The older example files below predate this field.

From 0.9.4.3 the [Player Movement Lab](MOVEMENT_007D413.md) tab records the local rendered character and offers an isolated preview. Neither action runs a server development command.

## Filip's local checklist

Use Node 24, a clean local checkout and a new PowerShell window. Leave production and HTTPS deployments alone. Use a separate machine or checkout for testing if your server is hosted. On a fresh checkout, from the repository root, run

```powershell
npm ci
npm run build
$env:HOST = "127.0.0.1"
$env:PORT = "3000"
$env:DATA_DIR = Join-Path $env:TEMP ("final-stand-test-" + [guid]::NewGuid().ToString())
npm start
```

1. In a **fresh private browser session**, visit http://localhost:3000/ directly. Select **Singleplayer → New Game** on Normal. Keep this test profile separate from regular play.
2. Press **Escape → Admin Area → Developer Tools**. The first change asks for confirmation. A development session stays ineligible even after reset or reconnect. Exit to the menu and start a fresh run for regular play.
3. Choose **Auto Benchmark → Standard Test**. Optionally add machine labels. Use an alias and omit personal details.
4. Choose **Start Benchmark** and confirm. Leave the game visible, in focus and at the same window size. Allow 3 min 45 s plus loading and transitions. Use **Stop** or Escape to interrupt.
5. Inspect **Reports & Export**. Scroll the table horizontally for rendering and network data. Check actual totals, submitted counts, sample sizes and completion before interpreting FPS.
6. Select **Download JSON**, **Download CSV** and **Copy Report**. If the clipboard is blocked, select and copy the displayed text. Export before starting another test or reloading.
7. For the longer run choose **Auto Benchmark → Extended Stress Test → Start Benchmark**. Allow 8 min 45 s plus transitions. Export it separately.
8. To request analysis, paste the summary and attach JSON and CSV. State whether this was solo or LAN, the display resolution and refresh rate, power mode, browser acceleration and any visible hitches. Check the labels first. Nothing uploads automatically.
9. Return to the menu and stop the local server with Ctrl+C. Keep the downloaded files outside the temporary save directory.

### Access and LAN

The existing gate requires the connected solo player or current co-op host, a paused session, a direct loopback WebSocket and a single matching HTTP Host and Origin on the listening port. LAN peers, guests, spectators, polling, stale sessions or rounds, mismatched origins, forwarded requests and ordinary running commands cannot control the tools. Secure hosting, `NODE_ENV=production` or `HTTPS=1` disables the gate. Never expose this mode through a proxy, tunnel or public network. Local loopback is a trust boundary, not a password system.

For a trusted [two-device Windows LAN](QA.md#two-device-windows-lan), use the same test server with `$env:HOST = "0.0.0.0"` before startup. Limit incoming access to the private test network. The host opens localhost directly and creates the co-op run first. The guest uses the host's LAN IPv4 address and port in a separate fresh profile. Both use the same build. Warn the guest that testing affects both players. Guests see the arena but cannot control Developer Tools. A player pause or disconnect interrupts automation. Restore loopback binding when finished.

## Manual scenarios

- **240 enemies**. Face an open part of the forest away from the cabin before pausing. Aim to turn your character. Open **Enemy Spawner → Reset test scenario → 240 → Spawn mixed horde**. Check “Spawned 240 of 240”. Choose **Freeze AI** for a stationary crowd or **Disable attacks** to watch it approach. Use **Back to Pause → Resume**.
- **Several Bosses**. Pause and reopen **Enemy Spawner**. Reset, select **Boss**, enter **4** in **Requested** and click **Spawn selected**. Alternatively use **Spawn one Boss** repeatedly. At most eight Bosses count toward the total of 240. Ground warnings apply individually. The existing HUD focuses on one Boss.
- **Placement**. Choose Walker, Runner, Brute, Toxic, Boss or Mixed Horde. Mixed cycles through the four Ordinary species with a seeded offset. The server validates integers, species and sites, checks obstacles, bounds, spacing and survivor distance, and limits the request to available space. Front uses character heading. Around surrounds the player. Normal sites use the finite wave spawn list. Check the returned count. Reset and change direction, location or placement if space is short.
- **Clear all** removes actors without deaths. **Kill all** exercises death visuals and Toxic hazards without crediting player kills or granting loot. Deaths can change wave counters. **Reset test scenario** clears enemies, effects from combat, loot and hazards, resumes AI and attacks, parks automatic waves and restores the sky cycle. It preserves player test changes. Use **Player Testing · Admin Area** for existing player commands.
- **World Controls**. Automatic waves can be parked or resumed. Wave changes in Admin Area can re-enable them. Freeze holds enemy behavior while transport and rendering continue. Disable attacks cancels strikes and suppresses hazard damage. Set Day and Set Night override lighting independently of the simulation clock.
- **Live Diagnostics**. Check **Show live readings during manual play**, return to Pause and resume. Pause again to inspect the last reading and expand hardware and resource details. The overlay updates roughly every 400 ms. Looking at diagnostics alone leaves saves eligible.
- Solo and co-op retain **80 and 120** live enemies respectively in ordinary play. Development batches grow from 132 to 252 slots to accommodate 240 living actors plus 12 bounded corpses. Elite models stay in the isolated [studio](ENEMY_RENDERING_007D41.md) under `npm run dev`. They have no gameplay or benchmark spawn option.

## Automated plans

Complete every total at Low, then Medium, then High. Durations exclude preparation and stage transitions. Bosses are included in each total.

| Test     | Active totals per quality     | Bosses in the same order | Stages | Warm-up + measurement | Scheduled |
| -------- | ----------------------------- | ------------------------ | -----: | --------------------- | --------- |
| Quick    | 40, 80, 120                   | 0, 1, 2                  |      9 | 5 + 10 s              | 2:15      |
| Standard | 0, 40, 80, 120, 240           | 0, 0, 1, 2, 4            |     15 | 5 + 10 s              | 3:45      |
| Extended | 0, 40, 80, 120, 160, 200, 240 | 0, 0, 1, 2, 3, 3, 4      |     21 | 5 + 20 s              | 8:45      |

**Custom** takes one to three qualities, one to seven comma-separated totals from 0 to 240 and a fixed 0–8 Bosses no greater than the smallest total. Pick an Ordinary species or mixed, front/around/normal, moving/frozen/attacking, day/night, seed 1–2147483646, warm-up 1–15 s and measurement 1–60 s. Use whole numbers. The complete plan must fit 600 scheduled seconds.

Presets use seed 301, front, day, mixed Ordinary remainder, moving AI and attacks off. Each stage prepares a fresh controlled arena with automatic waves off, temporary God Mode players and neutral input. Solo starts at (0, 11) with yaw π/2 and pitch −0.14 radians. Keep the same player count, difficulty, wave, FOV, initial graphics preset, viewport, display scaling and browser settings across comparisons. Live quality changes use the game's existing render scale and scene settings. Antialiasing is fixed at canvas creation. Movement, asset caches and frame scheduling can vary. Repeat comparisons on the same machine. No FPS target or hardware pass is implied.

The host starts one fully validated plan while paused. Only that connection can advance the authorized stage, with matching session, round and index. No new parameters can be supplied in flight. Preparation allows 30 s, the active stage its budget plus 15 s, and the complete plan its schedule plus 45 s per stage. The progress display updates about every 300 ms with phase, stage, crowd, FPS and elapsed and remaining time.

**Recovery**. Stop, Escape, tab hiding, resizing, prolonged stalls, context loss, count or load failures, timeout, lost authority or disconnect can interrupt testing. The server clears the scenario, restores player bodies and ends automation. The client restores graphics and aim without saving temporary preferences. The normal connected return is paused and still disposable. The pre-test crowd is discarded. Review the error and partial measurements in Reports & Export when authorized again. One report stays in page memory. A closed tab, crash or reload can lose it. Restart from a fresh run if the graphics context fails.

## Reading the numbers

**Frame samples** use monotonic callback start times from the running game. Preparation includes server setup and waiting for assets. Graphics configuration time is a component of it. Warm-up ends at a callback boundary. The first interval starts there and the last whole interval crossing the measurement target is retained. Nonpositive or nonfinite intervals are excluded and counted. Long valid intervals stay in the data. A hidden tab interrupts the stage instead of sampling background performance. A gap over ten seconds can stop a test. Times represent scheduled browser frames, without a display presentation guarantee.

- For _n_ valid intervals in milliseconds, average FPS is 1000 divided by their arithmetic mean. Min and max FPS use the largest and smallest intervals respectively. For 1% and 0.1% Low use 1000 divided by the mean of the slowest ceil(0.01 × n) and ceil(0.001 × n) intervals. Below 1,000 intervals the latter is unavailable. Fewer than 100 marks the stage limited.
- The median averages the middle pair for even counts. P95 and P99 use sorted ascending rank ceil(p × n), starting at 1. Deviation is population standard deviation. Counts and percentages above 16.67, 33.33, 50, 100 and 250 ms use strict comparisons, so a long stall contributes to several thresholds. JSON keeps raw precision.
- The full collector holds at most 65,536 intervals per stage and interrupts on overflow. Diagnostics sample about every 500 ms plus the end, capped at 160 entries per stage. The existing rolling 600-sample monitor resets at measurement start. Its readings can cover shorter windows than the full summary.
- Callback, actors (including animation and HUD) and render submission are elapsed JavaScript times. Animation has no independent timer. GPU elapsed time uses optional WebGL2 disjoint timer queries around rendering, at most four pending. Results can lag. Disjoint or reset drops outstanding queries. Unsupported or missing results remain unavailable. The browser does not reliably expose GPU utilization, temperature or total VRAM occupancy.
- Workload includes graphics, viewport and drawing-buffer pixels, device pixel ratio, effective renderer pixel ratio, FOV in degrees, yaw and pitch in radians, day cycle, calls, triangles, geometry and texture counts, species, active, submitted, culled, animated and procedural actors, contacts and corpses. Submitted means accepted by the camera frustum. Trees or walls can still hide them.
- Model load, failure and fallback state come from the game assets. Browser resource timings and transfer bytes can be limited by caching or privacy controls. Geometry attribute/index, pose palette, instance and base texture sizes estimate owned data only. The renderer disposal record fills on teardown. A live export can have null counters. See the [separate teardown capture](visuals/developer/disposal.json).
- Network readings include RTT, input gaps, acknowledgement age, snapshot spacing and rate, correction fraction, position error and visual offset in metres. Serialized UTF-8 JSON bytes and bytes/s estimate payload only, excluding framing and compression. Server tick spacing measures scheduling, tick rate counts actual steps over elapsed time, step time measures simulation execution and catch-up counts extra ticks. The 30 Hz simulation and 20 Hz snapshot targets are configuration.
- Browser version, OS, WebGL version, renderer, antialiasing and limits on texture size, vertex textures and attributes depend on exposed APIs. Logical concurrency and memory hints can be rounded or masked. Machine, CPU, GPU, installed RAM, refresh Hz and driver labels are optional owner input.

## Report files and evidence

**Schema 1**. [JSON](visuals/developer/example.json) includes game version, Git build when available, UTC start, plan, hardware, labels, resources, disposal, limitations, elapsedMs and error. Each started result stores its stage, initial conditions, requested and actual composition, attacks, timings, error, intervalsMs, summary and diagnostics. Null means missing or unavailable. A run can stop between stages with no new result.

[CSV](visuals/developer/example.csv) contains one row per recorded stage. It quotes cells, doubles embedded quotes and protects formula-like text. Empty values are unavailable. Summary statistics use all measured intervals. Workload, callback, GPU and ping columns average available readings. Resolution, resource counters, server and remaining network columns use the last reading. Units are seconds for scheduled warm-up and measurement, ms for elapsed timings, FPS, Hz, pixels, metres, bytes and bytes/s. Fractions use 0–1, percentages 0–100. [Copy Report](visuals/developer/example.txt) gives the readable summary. Review manual labels before sharing.

### Software-rendered review

[39.75 s video](visuals/developer/demo.mp4) · [Admin entry](visuals/developer/admin.jpg) · [Spawner](visuals/developer/spawner.jpg) · [240 active](visuals/developer/horde.jpg) · [Frozen crowd](visuals/developer/crowd.jpg) · [Four Bosses](visuals/developer/bosses.jpg) · [Live readings](visuals/developer/diagnostics.jpg) · [Running](visuals/developer/running.jpg) · [Results and exports](visuals/developer/results.jpg) · [Stopped stage](visuals/developer/abort.jpg)

Linux Chromium 156, SwiftShader, 1120 × 800, DPR 1, build `80956d1`. The silent video combines a manual browser screencast with shortened pauses and three benchmark stills. Playback cadence does not measure game FPS. The example is a real-time **Custom** smoke test with four moving enemies, one of each Ordinary species, day, front, seed 301, solo Normal wave 1, 1 s warm-up and 3 s measurement per quality. It recorded 13, 6 and 6 intervals. Screenshot capture can affect timing. All three are limited samples. Use the full presets for hardware comparisons.

## Verification and extensions

See [QA](QA.md) for reproduction. The suite uses deterministic plans and synthetic interval tests plus real browser play and downloads. Keep validators and stage expansion in shared code, command ownership and scenario mutation on the server, presentation and sampling in the client. For a future approved species extend the shared roster, placement and rendering tests together. Keep unsupported data nullable and version incompatible report changes. Stutter markers, persistent history, charts, separate sample CSV and crash recovery remain future options. No external telemetry is used.

### Local verification record

Code revision `80956d1` on Node 24.22.3 passed typecheck (2.153 s), lint (1.151 s), 421 Vitest tests in 26 files (16.369 s wall), the production build (1.239 s) and all 31 Chromium tests including the 29 prior scenarios (5 min 54.891 s). Vite still warns about the 596.89 kB minified batch chunk. The final formatting and lint checks also include the evidence files. Example data are unchanged after repository whitespace normalization.

A separate setup check called the actual simulation's stage method for all 21 Extended stages with one and two players. Active totals, Boss counts and starting species and positions matched across qualities. This checked placement only. The browser exercised the shortened Custom plan described above. The manual capture verified more than 120 submitted animated actors, 240 active, 12 bounded corpses and four moving Bosses. The fallback test covered 240 bodies plus 12 corpses and contacts. Renderer counts went from 57 geometries and 9 textures to 0 and 1 on scene release, then 0 and 0 after renderer disposal. These are renderer counters, with no claim about total process memory.

All eight [approved binaries](ENEMY_RENDERING_007D41.md#frozen-inventory) matched their source revision, recorded SHA-256, branch base and compiled output. Windows storage CI remains configured. Remote CI results, physical GPU and two-device LAN acceptance are outside this local verification.
