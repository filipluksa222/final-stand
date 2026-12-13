# Local performance · 0.9.1-alpha.3

**The 80 solo and 120 CO-OP caps held in the local stress tests.** The 120-enemy real socket sample peaked at 31.53 ms against 33.33 ms per tick. Its p95 was 5.94 ms. Large navigation bursts and garbage collection still deserve attention. These short Linux cloud runs on Node 24.22.3 and AMD EPYC 9V74 cannot establish production capacity or predict a physical GPU's frame rate.

## Seeded simulation

Run `node --expose-gc tests/matrix.ts` separately. Each cell shows **007C.2 → 007C.3** using the same trace and seed 301 against d1abf91 and the expanded world. The old server's caps were overridden in this isolated fixture. Solo 80 and CO-OP 80/120 were never supported limits in 007C.2. The layout changes paths and hits even under identical inputs.

Each row warms up 150 ticks, then paces 450 ticks over 15 seconds and builds 300 frames. Wave 30 includes two bosses. The fixture accelerates spawn attempts to one per tick and uses immune, strafing players with all guns and levels, automatic LMG fire, cycling and replenished grenades every 36 ticks. Each seat fired 200 shots. Up to two grenades per seat were in flight. Normal games use one spawn attempt per second. Simulation time measures update alone. Process CPU includes command generation and JSON work. Frequency measures the paced harness. Bandwidth estimates count JSON payloads for all seats, excluding protocol overhead and retransmission.

| Seats × enemies | Mean / p95 / max ms                           | Over 33.33 ms | Tick / frame Hz                   | Ticks at cap | Searches / expanded cells |
| --------------- | --------------------------------------------- | ------------- | --------------------------------- | ------------ | ------------------------- |
| 1 × 40          | 0.535 / 0.833 / 3.218 → 0.632 / 1.382 / 5.479 | 0 → 0         | 29.995 / 19.997 → 30 / 20         | 447 → 450    | 330 / 22360 → 318 / 28236 |
| 2 × 40          | 0.699 / 1.089 / 9.582 → 0.577 / 0.976 / 2.966 | 0 → 0         | 29.999 / 19.999 → 30 / 20         | 442 → 449    | 377 / 25945 → 359 / 34361 |
| 2 × 60          | 0.884 / 1.362 / 6.623 → 0.731 / 1.078 / 2.408 | 0 → 0         | 29.998 / 19.998 → 30 / 20         | 449 → 445    | 530 / 35551 → 594 / 48364 |
| 1 × 80          | 1.125 / 2.016 / 4.595 → 0.853 / 1.233 / 5.729 | 0 → 0         | 29.999 / 20 → 29.999 / 20         | 447 → 448    | 596 / 39958 → 690 / 60938 |
| 2 × 80          | 1.537 / 3.793 / 7.801 → 1.62 / 3.712 / 14.485 | 0 → 0         | 29.999 / 19.999 → 29.999 / 19.999 | 444 → 444    | 682 / 43452 → 733 / 64822 |
| 2 × 120         | 1.55 / 2.422 / 8.744 → 2.032 / 4.39 / 17.293  | 0 → 0         | 29.997 / 19.998 → 29.996 / 19.997 | 441 → 446    | 881 / 60978 → 883 / 76553 |

| Seats × enemies | CPU %         | Peak RSS MiB      | Heap after GC MiB | Mean / peak bytes                 | In / out kB/s                     |
| --------------- | ------------- | ----------------- | ----------------- | --------------------------------- | --------------------------------- |
| 1 × 40          | 3.014 → 3.498 | 118.887 → 146.883 | 24.992 → 34.477   | 3817.99 / 4028 → 3828.693 / 4092  | 4.205 / 76.348 → 4.206 / 76.574   |
| 2 × 40          | 3.47 → 2.621  | 120.238 → 153.133 | 25.117 → 34.743   | 5684.783 / 6111 → 5724.747 / 6220 | 9.086 / 227.381 → 9.086 / 228.989 |
| 2 × 60          | 3.848 → 3.181 | 120.738 → 161.633 | 25.224 → 35.074   | 6494.237 / 6860 → 6545.73 / 6988  | 9.086 / 259.749 → 9.086 / 261.826 |
| 1 × 80          | 4.371 → 3.268 | 152.738 → 162.258 | 25.246 → 35.242   | 5468.343 / 5660 → 5506.98 / 5823  | 4.206 / 109.364 → 4.206 / 110.137 |
| 2 × 80          | 5.679 → 6.417 | 153.738 → 162.258 | 25.305 → 35.348   | 7326.11 / 7677 → 7428.723 / 7874  | 9.086 / 293.031 → 9.086 / 297.141 |
| 2 × 120         | 5.902 → 7.186 | 153.988 → 165.008 | 25.445 → 35.648   | 9028.223 / 9473 → 9062.503 / 9445 | 9.086 / 361.095 → 9.085 / 362.447 |

Peak RSS is a running process high-water mark. The larger clearance grids increased retained heap by roughly 10 MiB. At 120 the expanded map increased search work and mean and tail time. Shorter paths at some lower loads were cheaper. Reusing generation-tagged search fields avoids rebuilding per-search maps. Local collision bands, rotating the two-search allowance and retaining clear routes reduce repeated work. Moving actors still simulate every tick. Full inventories remain in snapshots for restore and reconciliation. The measured JSON increase at 120 was about 34 bytes per frame.

## Real WebSocket loopback

Run `node tests/benchmark.ts` with ENEMIES set to 60 or 120, or add `--solo` with ENEMIES set to 80. The script starts a private server, idles for three seconds, fills the wave quickly and samples about six seconds of real client input, purchases, shooting, grenades and loot. Wave 10 has one boss at 60. The larger rows use wave 30. Players buy upgrades here. Only the previous matrix maxes every level. Process figures include the client sockets. Per-tick cost divides a multi-tick pump by its step count. The historical 60 row comes from the [007C.2 QA notes](QA.md#007c2-local-evidence). These encounters are randomized and cannot isolate a single change.

| Version and load | Mean / p95 / max ms    | Overruns | Ticks / deliveries | Hz sim / per client | CPU % | Peak RSS MiB | End heap MiB | Searches / cells |
| ---------------- | ---------------------- | -------- | ------------------ | ------------------- | ----- | ------------ | ------------ | ---------------- |
| .2 CO-OP 60      | 1.568 / 2.554 / 15.156 | 0        | 181 / 243          | ~30 / ~20           | 10.32 | 154.63       | 58.20        | — / 320296       |
| .3 CO-OP 60      | 1.433 / 4.389 / 12.736 | 0        | 180 / 241          | 29.95 / 20.05       | 9.42  | 165.92       | 45.48        | 350 / 414471     |
| .3 solo 80       | 1.983 / 5.187 / 29.732 | 0        | 180 / 121          | 29.98 / 20.16       | 12.53 | 165.91       | 48.26        | 353 / 233159     |
| .3 CO-OP 120     | 2.752 / 5.942 / 31.529 | 0        | 180 / 241          | 29.99 / 20.08       | 15.64 | 169.74       | 68.44        | 358 / 346188     |

| Version and load | Mean / largest JSON bytes | In / out kB/s | Idle CPU % / RSS MiB / heap MiB |
| ---------------- | ------------------------- | ------------- | ------------------------------- |
| .2 CO-OP 60      | 5702 / 5987               | 9.65 / 229.77 | —                               |
| .3 CO-OP 60      | 5757 / 6046               | 9.68 / 230.87 | 0.20 / 129.57 / 46.01           |
| .3 solo 80       | 5257 / 5475               | 4.83 / 105.97 | 0.87 / 131.78 / 39.65           |
| .3 CO-OP 120     | 8222 / 8572               | 9.64 / 330.13 | 0.25 / 130.87 / 40.10           |

A second solo run after the benchmark client setup was type-checked had 1.424 / 3.076 / 8.499 ms mean / p95 / max and zero overruns. An earlier 60-enemy run under concurrent browser load had a 40.018 ms peak. Navigation cost and allocation were investigated before the final passes. Different paths and scheduling prevent attributing the entire change to one optimization. Short samples cannot rule out future overruns.

## Software WebGL

Build once. Set CHROMIUM_PATH to a local Chromium executable if needed. Run `node tests/visual-benchmark.ts --mixed` with ENEMIES set to 40, 60, 80 or 120. PRESET defaults to high. The same staged wave-30 fixture and two seats ran at 1152 × 648 on both builds where supported. The clock stops after a confirmed shot. The animation loop continues for 20 measured intervals. Counts describe the submitted scene after culling. Callback CPU time excludes much of the GPU and presentation wait. The old 40 sample partly overlapped a browser run. Compare timings cautiously.

| Build / enemies | Draw calls | Triangles | Geometries / textures | Mean callback ms | Interval mean / p95 ms | Hidden writes | Steady shadow draws |
| --------------- | ---------- | --------- | --------------------- | ---------------- | ---------------------- | ------------- | ------------------- |
| .2 High 40      | 53         | 131750    | 46 / 3                | 11.695           | 681.6 / 1299.9         | 3             | 0                   |
| .3 High 40      | 54         | 127569    | 47 / 3                | 6.675            | 715.0 / 1399.8         | 1             | 0                   |
| .2 High 60      | 53         | 141838    | 46 / 3                | 2.750            | 680.8 / 750.0          | 3             | 0                   |
| .3 High 60      | 54         | 136697    | 47 / 3                | 5.170            | 748.3 / 1399.9         | 1             | 0                   |
| .3 High 80      | 54         | 145825    | 47 / 3                | 4.215            | 743.3 / 800.0          | 1             | 0                   |
| .3 High 120     | 54         | 164081    | 47 / 3                | 4.950            | 769.1 / 1500.0         | 1             | 0                   |
| .3 Low 120      | 44         | 122318    | 46 / 0                | 2.500            | 205.8 / 250.0          | 1             | 0                   |

The final High probes took 30–32 s each and Low took 12.5 s. All five final samples ended with one decal, zero active tracers, numbers, falling bodies and fragments, zero one-shots, four loops and 12 cached buffers. An earlier frame of the 120 High run captured 36 live fragments and one number at 55 calls and 164,513 triangles. The baseline lacked live effect counters.

Earlier full-scene smoke captures on the expanded map measured 33 draws / 106,633 triangles in day and night, 23 / 106,203 inside and 36 / 107,229 with a boss. All five full-scene exits and the matrix exits returned geometry and texture counters to zero. Three.js counters do not measure driver memory. Low reduces resolution, plants, particles and shadows. These software intervals are unsuitable for extrapolating laptop FPS. The owner's earlier locked 144 FPS observation predates this build.

## Effects, sound and retention

| Resource or exercise                                             | 007C.2                                              | 007C.3                                               |
| ---------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------- |
| Shot slots / maximum instanced fragments                         | 8 / 96                                              | 20 / 960                                             |
| Ground stains, Low / Medium / High                               | 0                                                   | 24 / 48 / 80, 30 seconds                             |
| Falling body limit                                               | 12                                                  | 12                                                   |
| Mixer saturation test, one-shots / with boss layers / after stop | 16 / 20 / 0                                         | 16 / 20 / 0                                          |
| Maximum gameplay loop bank across phase transitions              | 4                                                   | 5                                                    |
| Five simulated minutes, cap, first → last post-GC heap           | 8844/9000 ticks at 60, 157 kills, 25.08 → 25.22 MiB | 8547/9000 ticks at 120, 431 kills, 35.23 → 35.93 MiB |
| 40 session cycles, first → last post-GC heap                     | 24.91 → 24.92 MiB                                   | 33.80 → 33.83 MiB                                    |

The first three rows describe hard limits. The mixer test saturates a controlled Web Audio graph. The real browser checks trusted unlock, single click, pause, recovery and exit. Active gameplay can combine two environmental loops with three phase layers. Muting disconnects sources. Exiting returns to one title track. Previously generated buffers stay cached for the page.

`node --expose-gc tests/endurance.ts` uses seed 123, accelerated wave 10, disabled incoming damage, large fixture wallets and repeated firing, orders, throws and synthetic drops. The final run peaked at 24 loot, four fires, four flights and 167.18 MiB RSS. `node --expose-gc tests/repeat.ts` simulated 36,360 ticks, 80 clears, 80 orders and 40 deaths. Small post-GC samples do not prove absence of leaks. Watch long real sessions and dense door queues.

## Movement and verification

- `node tests/walk-probe.ts` covered 100 combinations of solo/paired input, five start conditions, five paths and two clocks. Each path and clock had 608 ticks after startup. On unobstructed paths both builds had zero stale samples, stopped bodies, stationary server ticks or stalled strides. Near the same two trees non-forward camera samples fell from 222 to 0 at steady pacing and from 190 to 0 with jitter. Open walking minima before/after Shift stayed 4.00/4.00 m/s or 3.24/3.44 with jitter. The parallel wall path moved with the wall. Deliberate contact stopped at Z 6.08 instead of 4.48.
- `node tests/motion-probe.ts` measured 56 corrections in 99 samples, p95 residual 0.205 m, p95 acknowledgement age 142 ms and mean/p95/max visual speed error 0.185/0.416/0.803 m/s. `node tests/spectator-probe.ts` measured 557 held raw samples versus zero interpolated out of 647, p95 speed error 34.4 versus 0.192 m/s.
- The walking result isolates camera obstruction. The reported W/Shift behavior and unexpected LAN revive disconnect remain unconfirmed. Chromium rescue, repeat keydown and reconnect checks passed. Collect evidence on the [combined owner checklist](PLAYTEST_007C2_007C3.md).
- Local Linux verification passed typecheck, lint, 329 unit/integration tests in 11.85 s, the 29-test storage subset in 2.35 s, production build in 0.91 s and 22 Chromium scenarios in 187.75 s. Walking, motion, spectator and repeated-session probes took 0.76, 0.20, 0.07 and 0.75 s. Native Windows and physical GPU results remain pending.
