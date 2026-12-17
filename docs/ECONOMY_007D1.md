# 007D.1 supply comparison through wave 50

The same mixed purchase plan used seeds 301, 380, 459 and 538 per combination at 0.9.1 and 0.9.2. Run `node tests/late-probe.ts --focused` on each ruleset with this probe. Checkpoints were 1, 5, 10, 20, 30 and 50. All pairs below read old → new. Values are cumulative averages per seat across four solo runs or eight seats in four pairs. First is the earliest shortage across the sample. Empty means none observed.

Targets alternate by seat. Shots use 6–20 m retention, variable damage, 15% head hits among hits and independent seeded drops. Refill attempts step down from 20 to three to one magazine. A shortfall counts a target for which even that refill failed. Free melee then clears it. Boss cost estimates full hypothetical ammunition at shop rates, even after fallback. One scaled Walker hit per wave, full starting vitals each wave and a simulated second-seat respawn every twentieth wave simplify incoming damage. Travel and time pressure are excluded. Results describe budgets conditional on survival.

| Difficulty | Mode  | Hit % |            Rounds |     Shortfalls | First wave |         Boss € |     Levels |            Cash € |
| ---------- | ----- | ----: | ----------------: | -------------: | ---------: | -------------: | ---------: | ----------------: |
| Easy       | SP    |    65 | 147,882 → 112,159 |          0 → 0 |      — → — |  4,369 → 3,761 |    35 → 35 | 179,318 → 202,059 |
| Easy       | SP    |    80 |  120,982 → 91,086 |          0 → 0 |      — → — |  3,730 → 3,114 |    35 → 35 | 196,478 → 215,559 |
| Easy       | CO-OP |    65 |  111,924 → 84,263 |          0 → 0 |      — → — |  2,097 → 1,819 |    35 → 35 | 116,417 → 133,049 |
| Easy       | CO-OP |    80 |   91,208 → 68,472 |          0 → 0 |      — → — |  1,808 → 1,557 |    35 → 35 | 128,782 → 142,424 |
| Normal     | SP    |    65 | 352,198 → 180,740 |       0.75 → 0 |     10 → — |  6,532 → 5,039 |    35 → 35 | 103,984 → 232,875 |
| Normal     | SP    |    80 | 286,008 → 146,784 |          0 → 0 |      — → — |  5,642 → 4,068 |    35 → 35 | 153,751 → 258,442 |
| Normal     | CO-OP |    65 | 268,740 → 136,765 |          0 → 0 |      — → — |  3,459 → 2,293 |    35 → 35 |  57,856 → 151,633 |
| Normal     | CO-OP |    80 | 217,851 → 111,453 |          0 → 0 |      — → — |  2,708 → 2,101 |    35 → 35 |  93,903 → 169,569 |
| Hard       | SP    |    65 | 590,946 → 258,673 |    2586.75 → 0 |     10 → — | 12,970 → 6,311 | 12.25 → 35 |     880 → 188,436 |
| Hard       | SP    |    80 | 547,180 → 210,721 |     206.75 → 0 |     10 → — |  9,198 → 5,501 | 25.25 → 35 |     858 → 233,270 |
| Hard       | CO-OP |    65 | 459,685 → 198,392 |    2731.88 → 0 |     10 → — |  6,749 → 3,270 |    10 → 35 |     875 → 112,776 |
| Hard       | CO-OP |    80 | 420,059 → 160,868 |     269.38 → 0 |     30 → — |  4,661 → 2,531 | 23.75 → 35 |     811 → 145,871 |
| Nightmare  | SP    |    65 | 622,395 → 384,662 |   12700 → 0.75 |     5 → 10 | 25,279 → 8,468 |     0 → 35 |     810 → 106,584 |
| Nightmare  | SP    |    80 | 622,086 → 312,473 |   11340.75 → 0 |      9 → — | 20,911 → 7,450 |     0 → 35 |     816 → 188,304 |
| Nightmare  | CO-OP |    65 | 481,650 → 295,482 |    9169.63 → 0 |      5 → — | 12,880 → 4,497 |     0 → 35 |      800 → 42,447 |
| Nightmare  | CO-OP |    80 | 481,428 → 238,742 | 8210.63 → 0.13 |     9 → 10 | 10,501 → 3,610 |     0 → 35 |     792 → 107,271 |

## Progression across the sample

Equal weight per difficulty, mode and accuracy combination. The mixed plan buys at most 35 levels.

| Wave |                  Rounds |      Shortfalls |              Boss € |        Levels |                 Cash € |
| ---: | ----------------------: | --------------: | ------------------: | ------------: | ---------------------: |
|    1 |          112.42 → 76.34 |     0.00 → 0.00 |         0.00 → 0.00 |   0.00 → 0.00 |        816.05 → 834.74 |
|    5 |     1,725.13 → 1,075.37 |     0.10 → 0.00 |         0.00 → 0.00 |   1.67 → 2.28 |        623.07 → 690.12 |
|   10 |     9,926.85 → 5,584.06 |    11.28 → 0.06 |     616.73 → 342.50 |  7.16 → 10.55 |      735.12 → 1,036.95 |
|   20 |   46,194.55 → 23,422.53 |   200.17 → 0.06 |   1,340.39 → 671.68 | 15.74 → 23.84 |    1,712.24 → 3,787.83 |
|   30 |  115,043.74 → 56,761.70 |   703.01 → 0.06 | 3,055.53 → 1,500.79 | 20.89 → 32.95 |    4,288.66 → 9,115.10 |
|   50 | 363,889.00 → 186,983.42 | 2,951.03 → 0.06 | 8,343.42 → 4,086.79 | 21.95 → 35.00 | 64,820.75 → 164,410.61 |

Nightmare still had shortages starting on wave 10 in some seeds. Late cash surpluses in the model merit a real playtest with travel, repeated damage and other purchases. No price, reward or loot adjustments were made.
