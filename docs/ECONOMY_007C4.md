# Wave 1–50 budgets · 0.9.1

All prices, rewards, combat values and upgrade rules are unchanged. This is a conditional budget model. The same seeds compare strategies, so the counts describe the sample and do not estimate a player's chance to survive.

## Method

The earlier `node tests/opening-probe.ts` rerun had no unfunded ammo purchases across 16,000 five-wave runs and 24,000 seats (2.79 s). Its recovery and purchasing assumptions differ. Run `node tests/late-probe.ts` for 480 runs, 720 seats (48.4 s), then add `--pistol` for a Hard and Nightmare damage-first comparison (80 runs, 120 seats, 6.67 s). Seeds are 301 + 79i for i from 0 through 9 with a separate loot stream. Each output row summarizes ten runs at a checkpoint.

- Use scheduled types, counts, HP scaling, boss resistance, 65% or 80% hits, 15% heads among hits, one uniform 6–20 m distance per target, falloff, variation and purchased damage and critical bonuses. Assign whole targets alternately in pairs. Collect every drop and credit every kill and wave clear. Omit assists, transfers and shared fire. Estimate stationary reload time.
- Each seat starts every wave at full vitals and takes one scaled Walker hit before loot. The second player pays the respawn penalty on 20 and 40. Refill at breaks or when empty, attempting 20, 3 then 1 magazines through actual quotes and transactions, including the active surcharge. Buy health then armor. Try an SMG with €100 left over. Buy upgrades with a €300 buffer.
- Damage prioritizes damage, critical, overkill then reload speed. Defense prioritizes resistance, HP, armor, damage and Second Wind. Mixed rotates damage, magazine, SMG reserve, resistance, reload, extended and tactical levels as prerequisites allow. The pistol comparison omits the primary and invests immediately.
- A shortage means an empty weapon and no affordable refill from that sequence. Assume free melee finishes the target, then continue earning. For bosses count missing rounds separately in demand. Later totals are conditional on that fallback and full recovery even if care was missed. Travel, time to reach the shop, movement, actual incoming pressure, death risk and other weapons can materially change the outcome.

## Seats with at least one shortage by wave

| Difficulty / mode | Seats |   1 |   5 |  10 |  20 |  30 |  50 |
| ----------------- | ----: | --: | --: | --: | --: | --: | --: |
| Easy solo         |    60 |   0 |   0 |   0 |   0 |   0 |   0 |
| Easy pair         |   120 |   0 |   0 |   0 |   0 |   0 |   0 |
| Normal solo       |    60 |   0 |   0 |  11 |  11 |  11 |  11 |
| Normal pair       |   120 |   0 |   0 |   2 |   4 |   6 |   6 |
| Hard solo         |    60 |   0 |   0 |  24 |  43 |  44 |  50 |
| Hard pair         |   120 |   0 |   0 |  20 |  41 |  75 | 112 |
| Nightmare solo    |    60 |   0 |   9 |  60 |  60 |  60 |  60 |
| Nightmare pair    |   120 |   0 |  27 | 120 | 120 | 120 | 120 |

## Mixed plan, 80% accuracy

Rounded cumulative means per seat through wave 50. Levels show progression at 10 / 30 / 50. Costs are fictional euros. Boss cost estimates replacement at break prices including hypothetical missing shots. It overlaps ammo expenditure and should not be added to it.

| Mode           | Levels          | Rounds / reloads | Combat orders |    Ammo |  Care | Penalty | Upgrades |    Cash | Boss cost |
| -------------- | --------------- | ---------------: | ------------: | ------: | ----: | ------: | -------: | ------: | --------: |
| Easy solo      | 13 / 35 / 35    |  120,449 / 1,980 |           222 |  65,467 |   712 |       0 |   97,803 | 196,534 |     3,506 |
| Easy pair      | 11 / 33 / 35    |   91,143 / 1,514 |           164 |  49,422 |   936 |   5,693 |   97,803 | 128,678 |     1,771 |
| Normal solo    | 12 / 34 / 35    |  286,316 / 4,730 |           601 | 197,861 | 1,508 |       0 |  115,063 | 153,168 |     5,728 |
| Normal pair    | 10 / 32.0 / 35  |  217,853 / 3,649 |           457 | 150,399 | 1,728 |   3,462 |  115,063 |  94,002 |     2,686 |
| Hard solo      | 8 / 24.2 / 25.2 | 546,897 / 10,088 |         2,358 | 490,073 | 3,202 |       0 |   58,348 |     852 |     8,945 |
| Hard pair      | 6 / 21.8 / 23.9 |  419,765 / 8,109 |         2,044 | 376,817 | 3,477 |     748 |   48,560 |     813 |     4,554 |
| Nightmare solo | 0 / 0 / 0       | 622,121 / 17,832 |        13,888 | 674,123 | 6,454 |       0 |        0 |     813 |    20,649 |
| Nightmare pair | 0 / 0 / 0       | 481,455 / 13,817 |        10,380 | 521,699 | 6,710 |     152 |        0 |     795 |    10,308 |

## What to test next

- Easy and Normal produced large balances once the chosen tracks capped. Try broader spending before inferring inflation. No duplicate payout or repeatable farming exploit was demonstrated.
- On Hard at 80% accuracy, damage-first had shortages in 0/10 solo and 12/20 paired seats by 50. Both alternative tracks exhausted all sampled seats at that accuracy. Test whether the damage advantage persists with assists and more incoming damage.
- Every Nightmare early-primary seat needed a fallback by wave 10. The mixed solo 80% case bought no upgrade levels. Its first boss cost about €1,342 in rounds and all nine about €20,649 against €7,650 in direct boss pay and cash drops, before incidental ammo and wave rewards. Record actual shop trips, reload exposure and resupply during bosses.
- Pistol-only damage progression had shortages by wave 50 in 6/60 Hard and 60/60 Nightmare seats. At 80% solo on Nightmare it delayed the mean first shortage from wave 8.7 to 34.1 but took about 57,216 reloads versus 17,832. Neither option proves an unavoidable shortage across all loadouts or a permanently unreachable unlock. Compare other primaries, reload downtime and team contributions in play before revisiting ammo prices, damage progression or boss rewards.
