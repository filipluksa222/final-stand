# FINAL STAND 0.9.0 · V1 readiness

## Windows 11 owner test

Target system is a Ryzen 5 7600X, RTX 4060 Ti and 32 GB DDR5. Install Git for Windows and Node.js 24 LTS with bundled npm 11. The cloud checks used Node 24.22.3 and npm 11.19.1. Use Chrome or Edge with hardware acceleration enabled. Check the renderer in `chrome://gpu` or `edge://gpu` and record GPU, driver, browser version, refresh rate and Windows scaling.

In PowerShell, start in the parent folder where you want the checkout. For a fresh clone run

```powershell
git clone --branch fix/windows-storage-compatibility https://github.com/filipluksa222/final-stand.git
Set-Location .\final-stand
```

For an existing clean checkout, stop the old server with Ctrl+C and use this instead. Keep any local edits separately.

```powershell
Set-Location .\final-stand
git status --short
git fetch origin
git switch fix/windows-storage-compatibility
git pull --ff-only origin fix/windows-storage-compatibility
```

Then run the following in the repository. Stop on any error. The dedicated local data directory keeps test runs separate from normal saves. Use the same browser profile and URL throughout the restart check.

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

- **Solo** — Play Normal first, then sample Easy, Hard and Nightmare. Try headshots, missed shots, empty reloads, each primary, melee, the three grenade types and pickups. Enter through both doors. Shop under pressure and during intermission. Compare all ten upgrades and try self-revive. Confirm Saved, leave, Continue and compare inventory, clock and progression. Check records after defeat.
- **Two browsers** — Open a second profile or InPrivate window on the same URL. Spectate solo, turn the camera, try inputs and confirm the player stays in control. Leave both seats. Start Co-op Survival, choose difficulty and ready both clients. Check synchronized countdown, sun position, boss warning, transfers, downing, revive, bleed-out and wave respawn. Pause, disconnect one player and reconnect within 60 seconds. Both must resume.
- **Sound** — Start at low system volume. Turn away from nearby movement and compare left/right with a headset. Check that nearby shots remain distinct, distant sounds fall off and warning cues cut through combat. Listen through day, sunset at 5 minutes, night at 7 and dawn at 13 active minutes. Check reduced intermission music, boss tension, silence on pause and no burst on recovery. Set each slider to zero separately, mute all, reload and reset. Switch language and verify labels, fullscreen, FOV and sensitivity.
- **Cleanup** — Leave and re-enter five times. Wait for the final logged row after each exit. Expect disposed true and zero geometries and textures, one canvas on re-entry and no lingering sound. Record browser task manager memory after each cycle and flag sustained growth. Record the steps, wave, preset and both clients' observations for any issue.

## Evidence and open questions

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
