# 0.9.1 · Local performance and retention

Linux cloud, AMD EPYC 9V45, Node 24.22.3, two CPU cores of quota. The comparison uses e694d41 with percentile reporting added and the same scripts after the navigation changes. The [earlier cloud run](PERFORMANCE_007C3.md) used a different machine. All numbers are local samples. Keep the 80/120 active limits, two searches per tick, 30 Hz simulation and 20 Hz snapshot target.

## Where time went

A separate Node CPU profile of the baseline 120-enemy loopback process sampled 166 of 203 simulation update stacks in advanceWalkers, including 44 in A*, 28 in approach and 22 in steering. Clearance checks appeared on 21 self samples. Combat and field steps had 7 and 6 inclusive samples. The process also had 13 samples in Socket.IO string encoding and 39 in GC across startup and play. These are sparse, nested samples. They identify pursuit work but cannot explain a specific pause. Most updates had no checkpoint or wave transition.

Four-way A* now reuses two stacks per grid instead of allocating sparse priorities per search. A unit step changes Manhattan distance by ±1, so only the current score and the score two higher can be open. Chase goals are shared for one tick per player and enemy type. Separation rejects distant pairs before the other radius lookup, keeping actor order and the exact near-distance test. Search allowance, line of sight, collision, route reuse threshold, timers, damage and visuals are unchanged.

## Before → after

Run `node --expose-gc tests/matrix.ts --caps`. Each seeded wave-30 row warms 150 ticks and paces 450 ticks over 15 seconds with two bosses, full inventories, all levels, strafing, automatic fire and replenished grenades. Identical counts before and after include 200 / 400 shots, 448 / 446 full-cap ticks and mean frames of 5,507 / 9,063 bytes for solo / pair. Costs cover simulation update. CPU includes harness and JSON work.

Run `ENEMIES=80 node --expose-gc tests/benchmark.ts --solo` and `ENEMIES=120 node --expose-gc tests/benchmark.ts` separately. Real loopback WebSockets, three idle seconds, accelerated fill then about six seconds at cap, purchases, moving players, throws and fire. The real trace varies by spawn and scheduling. Time per tick divides each pump by steps advanced. Frequencies are measured per client for snapshots. Bandwidth estimates count JSON game payloads for all seats, excluding protocol overhead. CPU and memory include client sockets. RSS is process high water, heap is after explicit GC.

| Workload        | Mean / p95 / p99 / max ms                                       | >33.33 ms | Simulation / snapshot Hz      | Searches / expanded cells     |
| --------------- | --------------------------------------------------------------- | --------- | ----------------------------- | ----------------------------- |
| Seeded solo 80  | .806 / 1.364 / 2.595 / 4.325 → .676 / 1.097 / 3.839 / 5.471     | 0 → 0     | 30 / 20 → 30 / 20             | 690 / 60,938 both             |
| Seeded pair 120 | 1.071 / 1.578 / 2.452 / 2.659 → .867 / 1.198 / 1.511 / 2.523    | 0 → 0     | 30 / 20 → 30 / 20             | 883 / 76,553 both             |
| Socket solo 80  | 1.231 / 2.721 / 4.175 / 5.881 → 1.118 / 2.874 / 6.021 / 8.311   | 0 → 0     | 29.99 / 20.16 → 30.10 / 20.18 | 348 / 254,154 → 363 / 232,288 |
| Socket pair 120 | 2.747 / 3.079 / 50.871 / 132.805 → .996 / 1.900 / 4.085 / 6.878 | 2 → 0     | 29.94 / 19.77 → 29.91 / 20.08 | 359 / 374,182 → 362 / 355,357 |

| Workload    | CPU %        | RSS MiB         | Heap MiB      | In / out kB/s                 |
| ----------- | ------------ | --------------- | ------------- | ----------------------------- |
| Seeded solo | 4.10 → 3.38  | 151.86 → 154.69 | 34.73 → 34.75 | 4.21 / 110.13 → 4.21 / 110.14 |
| Seeded pair | 4.67 → 3.71  | 166.24 → 163.53 | 35.31 → 35.33 | 9.09 / 362.48 → 9.09 / 362.47 |
| Socket solo | 7.68 → 7.75  | 166.76 → 164.52 | 42.60 → 42.62 | 4.84 / 105.93 → 4.86 / 106.40 |
| Socket pair | 13.03 → 7.28 | 170.67 → 168.14 | 43.54 → 43.51 | 9.34 / 324.46 → 9.61 / 328.53 |

Seeded means fell 16% solo and 19% paired. Solo tails were higher in both comparisons. The baseline pair spike did not recur even in the separate pre-change profile (4.091 ms max). There is no evidence that all rare stalls are gone. Recheck under representative hosting load before estimating capacity.

## Accelerated play

`node --expose-gc tests/endurance.ts` with and without `--solo` exercises 9,000 ticks (five simulated minutes) of wave 10, accelerated spawning, high funds, disabled incoming damage, repeated purchases, held fire, cycling throws and forced loot. A routed sample counts an enemy with a nonempty route at a tick boundary, including newly planned routes. It measures continued use, not a cache hit rate. The unpaced process can exceed one core. No transport is present.

| Load | Wall seconds / CPU % | Mean / p95 / p99 / max ms    | At cap / kills | Searches / cells / routed samples | RSS / heap minute 1 → 5 MiB |
| ---- | -------------------- | ---------------------------- | -------------- | --------------------------------- | --------------------------- |
| Solo | 3.66 / 116.6         | .389 / .563 / .810 / 16.623  | 8,904 / 32     | 403 / 133,739 / 50,933            | 167.66 / 35.18 → 35.35      |
| Pair | 5.40 / 111.4         | .573 / .844 / 1.577 / 20.712 | 8,547 / 431    | 1,281 / 579,417 / 226,391         | 168.95 / 35.40 → 36.19      |

Zero overruns. Maximum two searches per tick and 133 / 132 route points. Loot peaked at 24, flights and fires at 2 each solo and 4 each paired. `node --expose-gc tests/repeat.ts` ran 36,360 ticks in 40 isolated simulations with 80 clears, 80 purchases and 40 deaths. Post-GC heap was 33.81 → 33.87 MiB from cycle 10 to 40. Reconnect and disk writes were exercised separately. These short probes do not establish multi-hour stability.

## Disk and restart

`node tests/persistence-benchmark.ts` ran 100 synthetic solo results and 100 successive fully upgraded solo and pair boundaries on temporary Linux storage. The simple profile with checkpoint grew from 1,091 to 7,400 bytes with 20 recent results. The final full profile, included solo checkpoint and separate pair document were 7,952 / 1,407 / 2,837 bytes. Mean / p95 save 2.17 / 5.20 ms, read .87 / 1.46 ms and team write 3.66 / 7.67 ms. The latter runs alongside a solo write. These timings overlapped software rendering. Two operations peaked, none remained and all key queues drained. Three expected files remained. After a stopped-write copy and second isolated restore, both profiles and the pair matched exactly, including all 155 levels. No owner data was used.

The old observer comparison assumed 40 enemies but inherited the larger production cap and failed at 63. It now pins its historical fixture to 40 and retains the exact assertion. It measured 80 frames and 57.04 → 114.08 kB/s with a watcher. The normal caps are tested separately above.

## Software rendering and sound

Chromium 156 with SwiftShader, 1152 × 648, 120 staged enemies. After building, set CHROMIUM_PATH as needed and run `ENEMIES=120 PRESET=high node tests/visual-benchmark.ts --mixed`, then repeat on low. Twenty intervals with the simulation frozen after a shot. The reference column is [007C.3](PERFORMANCE_007C3.md), on different hardware. Callback times exclude much of presentation wait.

| Preset | Draws / triangles, both versions | Geometry / textures | Mean callback ms .3 → .4 | Interval mean / p95 ms .4 |
| ------ | -------------------------------- | ------------------- | ------------------------ | ------------------------- |
| High   | 54 / 164,081                     | 47 / 3              | 4.950 → 3.825            | 603 / 1,100               |
| Low    | 44 / 122,318                     | 46 / 0              | 2.500 → 3.880            | 217 / 367                 |

Low overlapped part of the disk probe. No graphics change or physical FPS conclusion follows. Both settled at one decal, zero transient effects, four audio beds, zero one-shots and 12 buffers. Exit returned geometry and texture counters to zero and one menu bed. Driver memory was not observed. A separate browser fixture applied 30 batches of 120 synthetic head hits and removals to the High presentation code. It held 20 numbers, 20 tracers, 960 fragments, 12 falling bodies and 80 stains. All expired. Its container peaked at 140 children and emptied on disposal. This bypassed actual fire rate and GPU submission.

The mixer tests saturate 16 one-shots plus four concurrent beds, stop twice and check disconnection. Five gameplay beds can coexist across phase fades. The page reuses a single audio context and cached buffers. Mute, suspension, recovery, stale frames and scene exits have automated coverage. Sound quality still needs listening. `node tests/ui-probe.ts` measured mean shop and HUD updates of .013 ms unchanged and .059 ms with changing funds in a synthetic DOM loop.
