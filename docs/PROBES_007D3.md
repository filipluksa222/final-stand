# 0.9.4 · Economy and performance

Baseline is main at `070bb7e`, including WARLORD 0.9.3.1. Both trees ran on the same Linux cloud computer with Node 24.22.3. These are small, conditional comparisons. Physical play, LAN latency, native Windows and owner hardware acceptance remain outstanding.

## Wave 50 budgets

Run `node tests/late-probe.ts --focused` on each revision. Also run the new probe with `--focused --no-powers` to estimate the combined effect of temporary modifiers. Each pass covers four difficulties × two modes × two accuracy levels (65% and 80%) × four seeds (301, 380, 459, 538). That is 64 runs and 96 seat budgets per pass. The table averages both accuracy levels and all seats in each cell. Figures are rounded to whole euros except free rounds. Arrows run from 0.9.3.1 to 0.9.4.

| Difficulty and mode |   Ordinary cash | Chain income | Double Cash extra | Free rounds | Ammo spend saved | Net power-up contribution |   Remaining funds |
| ------------------- | --------------: | -----------: | ----------------: | ----------: | ---------------: | ------------------------: | ----------------: |
| Easy solo           |  7,250 → 18,135 |       16,733 |               859 |         839 |            7,110 |                     2,206 | 208,809 → 244,879 |
| Easy CO-OP          |  5,550 → 14,106 |       12,873 |               620 |         654 |            5,574 |                     1,321 | 137,737 → 163,938 |
| Normal solo         |  9,450 → 24,291 |       20,638 |             1,062 |       1,361 |           12,038 |                     3,303 | 245,659 → 295,380 |
| Normal CO-OP        |  7,288 → 19,152 |       15,695 |               733 |       1,024 |            9,633 |                     2,375 | 160,601 → 197,106 |
| Hard solo           | 11,500 → 29,336 |       22,246 |             1,080 |       2,025 |           18,502 |                     4,240 | 210,854 → 273,170 |
| Hard CO-OP          |  8,781 → 22,771 |       16,988 |               897 |       1,407 |           14,282 |                     2,942 | 129,324 → 174,695 |
| Nightmare solo      | 14,175 → 37,463 |       24,661 |             1,236 |       2,816 |           30,219 |                     7,454 | 147,444 → 232,009 |
| Nightmare CO-OP     | 11,125 → 27,919 |       18,748 |               960 |       2,065 |           23,129 |                     5,254 |  74,859 → 137,205 |

- Assign whole targets alternately between seats, with separate wallets. Assume immediate collection of every usable drop by the killer. No misses due to travel, competition, expiry or saturation. No grenade spending, assists or transfers. Guaranteed boss money is separate. Baseline ordinary cash comes from replaying the old `seed + 73` loot stream once per target including boss rolls, counting only ordinary money at €50 each. The new amount uses a separate seeded stream. The probe holds loot ordering independent of shot RNG.
- Retain 6–20 m engagement distances, 15% heads among hits, one scaled Walker hit each wave and optimistic full vitals at wave start. Charge the second seat a respawn every twentieth clear. Buy refills, care, an SMG when affordable and the mixed seven-track upgrade plan. Assume instant shop access. If unable to refill, count a shortage, use melee on ordinary targets and continue estimating hypothetical rounds for bosses.
- Each seat independently adds a uniform 0.6–5.8 s acquisition gap per target plus firing and stationary reload time. Ordinary melee fallback adds six seconds. Use four-second chains with no sniper, reset on each wave. About 33–45% of eliminations earned an increment by wave 50. Model the duration of damage, ammo, reload, cadence and cash effects on those clocks. Adrenaline has no direct budget value here. This approximation ignores shared combat pacing, sub-tick precision, stuns and the cost of reaching a pickup.
- Net power-up contribution is the difference from the same new rules with effects disabled. It includes Double Cash, saved ammo, altered chains and subsequent shopping decisions. Ammo savings compare all changes against the old revision. **These columns overlap.** Free rounds are shots taken with Unlimited Ammo. Different shot counts shift later random draws.
- By wave 10, mean purchased levels rose from 13.0 to 13.9 on Normal solo and from 7.4 to 8.9 on Nightmare CO-OP. All cells reached the modeled 35 purchases by wave 50. Four baseline budgets could not refill (three Nightmare solo, one Nightmare CO-OP). The new run had three (two Nightmare solo, one Hard CO-OP). All first shortages occurred at wave 10. The small sample cannot establish a change in survival probability.

Wave-50 funds grew about €26,200–84,600 per seat. Nightmare CO-OP gained about 83% over the previous balance. Pickups, incremental rewards and ammo savings all compound after the model runs out of planned upgrades. Check actual collection rates, chain gaps and late spending before combined 0.9.9 tuning. No corrective changes to prices, base kill credit, weapons or difficulty factors.

## Focused load checks

Use the same probe files on both revisions. `node tests/loot-probe.ts` holds protected players on wave 30, warms up for 300 ticks, then samples 900 simulation ticks with 24 drops, 600 JSON snapshots and a chain step every six ticks. The new revision keeps all seven effects active per seat. Snapshot traffic is uncompressed JSON per recipient at 20 Hz, excluding transport overhead. Timings exclude snapshot encoding.

| Load      | Mean tick ms | p95 tick ms |   Snapshot kB/s |
| --------- | -----------: | ----------: | --------------: |
| 80 solo   |  1.05 → 0.90 | 1.98 → 1.75 | 112.59 → 116.72 |
| 120 CO-OP |  1.33 → 0.75 | 1.55 → 1.11 | 162.85 → 171.11 |

Each mode also drained 100 successive 24-item cash bursts, ending with zero loot. The fixture injects chain steps separately from kills to keep enemy counts constant. The simulation remained below the 33.3 ms tick budget at p95. Short samples and host contention preclude a speedup claim.

- Run `ENEMIES=120 PRESET=low node tests/visual-benchmark.ts --mixed --loot` after building, with `CHROMIUM_PATH` set if needed. The 1,152 × 648 SwiftShader fixture measured 20 intervals with a fixed clock, 24 items, a mixed horde, a hazard and a fire. The new HUD includes seven effects and a 15-kill chain. Both revisions measured 48 steady draws, 50 geometries and zero textures. The new HUD owns 24 reusable labels, seven rows with child timers, one receipt and one chain panel. Exit removed all pooled rows and labels, canvas, geometries and textures.
- The initial 24-label capture showed overlap. The revised pool projects visible items within 18 m, gives near items priority and suppresses conflicting labels if none of three offsets clears the crosshair and other labels. The baseline measured 2.75 ms callback work per interval and 255.8 ms mean frame interval. The first overlap pass measured 11.46 ms and 338.3 ms but could hide a lone label at 720 × 480. Moving it above the crosshair and caching projections while the camera, viewport and item IDs stay fixed gave 8.63 ms and 315.8 ms in the final sample. This is a risk for busy scenes. Software rendering and short timing windows make hardware checks essential.
- Run `node tests/atmosphere-probe.ts --audio-only` for the scoped audio test. Four 80-frame bursts included rising chains, pickup receipts, gunfire and competing effects. Both revisions used one 44.1 kHz context, at most 16 one-shots and five beds, with 63 transient nodes dropping to zero on mute. Decoded clips rose from 24 to 30 and decoded bytes from 3,238,312 to 4,845,436. The remaining six speech clips decoded separately. No new audio files or dependencies.
