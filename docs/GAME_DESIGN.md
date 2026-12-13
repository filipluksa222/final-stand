# FINAL STAND · V1 game design

## Vision and current status

A lightweight, visually appealing browser-based 3D third-person horde survival shooter for two friends on desktop. Survival play draws inspiration from Killing Floor and the shoulder camera from Fortnite. Aim for quick launch, enjoyable repeat runs and easy maintenance. Use original or properly licensed content.

This document defines the **approved V1 destination**. Version 0.9.1-alpha.1.1 implements endless solo and co-op waves, five enemy types, four difficulties, rescues, intermissions, results, pause and reconnect. The Weapons & Economy milestone includes the firearm roster, melee, cabin purchases, transfers, upgrades, grenades, drops and solo self-revive. Anonymous profiles now retain solo and team wave boundaries and personal records. A second participant can observe solo play.

Eventually self-host on an existing Linux VPS with CloudPanel and NGINX. Keep infrastructure small. No paid services or assets, AI APIs, external databases, generative AI, LLM integrations, machine learning or external inference. Use ordinary programmed behaviors, state machines and navigation. The scenery and sound are procedural.

## Approved V1 scope

### Modes and access

- One active game session at a time, at most two participating users total. Solo survival has one active player without NPC teammates. A second user may only spectate a solo run. Co-op starts a new or continued run with two active players.
- Endless waves without a final wave. Easy, Normal, Hard and Nightmare with separate singleplayer and co-op balancing.
- Main menu offers Singleplayer, Co-op Survival, Spectate, Statistics and Settings. Editable display names are remembered locally. No public matchmaking, registration or login UI. URL access provides no authentication or privacy guarantee, even with a two-user limit.
- Both cooperative players click Ready. Wait for both clients to load required assets before starting a synchronized 3, 2, 1 countdown.

### The Forest Cabin

One stylized low-poly forest clearing with trees, vegetation, rocks, simple static obstacles and multiple forest spawn locations. A single-story wooden cabin has two usable entrances and a physical upgrade shop inside. The cabin offers cover. Enemies can enter through open entrances and players remain vulnerable. Dynamic day/night cycle with atmospheric fog, moonlight and cabin lighting. No jumping, climbing, building or destructible structures.

### Camera and controls

Third-person over-the-shoulder view with free 360-degree mouse rotation, aim-down-sights camera adjustment and camera collision near trees and walls. Adjustable sensitivity and field of view.

| Input              | Planned action                      |
| ------------------ | ----------------------------------- |
| WASD               | Move                                |
| Mouse              | Camera and aim                      |
| Left / right mouse | Fire / aim                          |
| Ctrl               | Hold to crouch                      |
| Shift / Space      | Sprint / dodge roll                 |
| R                  | Reload                              |
| E                  | Interact, revive or shop            |
| F                  | Flashlight                          |
| G / H              | Throw grenade / select grenade type |
| V                  | Melee                               |
| 1 / 2              | Primary weapon / pistol             |
| B                  | Shop inside shop zone               |
| Tab                | Statistics                          |
| Escape             | Pause menu                          |

### Player, equipment and economy

All players start equally with health, armor, stamina and currency. No permanent classes. Sprinting and dodging consume stamina. Firing while sprinting reduces accuracy. Partially recovering recoil, extra headshot damage, automatic reload on empty and limited reserves. Only grenades on Hard and Nightmare can hurt teammates.

Carry one primary weapon plus a pistol. The physical shop sells weapons. The roster includes pistol, SMG, shotgun, assault rifle, LMG and sniper. Frag, incendiary and shock grenades plus a simple melee attack round out the equipment.

Global weapon stat upgrades include damage, fire rate, reload speed and magazine capacity. Other upgrades include maximum health, maximum armor, movement speed, maximum stamina, stamina recovery and life steal. Each has levels with increasing prices. Health, armor, ammunition and grenades are also purchasable. Separate player balances support cooperative transfers. Reward kills, assists and completed waves. Occasionally drop health, ammunition or money. Reset all run-specific progression at game over.

### Enemies and wave flow

| Enemy  | Role                                     |
| ------ | ---------------------------------------- |
| Walker | Basic slow zombie                        |
| Runner | Faster zombie                            |
| Brute  | Slow, high-health mutant                 |
| Toxic  | Area effect on death                     |
| Boss   | Scripted attacks on recurring boss waves |

Use conventional finite state machines and A* navigation. Target the nearest reachable active player, reevaluate periodically, avoid obstacles and navigate cabin entrances. Separate enemies to reduce stacking. Raise enemy counts and difficulty over time. Limit simultaneously active enemies and progressively spawn the remainder.

Intermissions can be skipped via Ready. Both players must be ready in co-op. The physical shop stays accessible during play and never pauses combat.

### Death, revival and continuity

Co-op bleed-out lasts 60 seconds on Easy, 45 on Normal, 30 on Hard and 15 on Nightmare. Hold E for four active seconds with line of sight within 2.5 m. Pause and disconnect freeze both timers. Dead players spectate surviving teammates and respawn after a successful wave with a current-money penalty. Preserve purchased weapons and upgrades across respawns. End the game when nobody can continue or revive. Solo players may buy self-revive and carry at most one at a time.

Singleplayer supports true pause. Either co-op player may request a global pause and both confirm resume. Pause on disconnection and reserve the disconnected player's slot. Restore authoritative state on successful reconnect or end the cooperative session on timeout. A spectator cannot modify gameplay.

### Persistence and records

Issue a persistent anonymous profile identifier on the server. Keep player identity separate from socket connection identity. Without registered accounts, clearing local identity data or changing devices can make a profile unrecoverable. A display name is insufficient proof of ownership.

Automatically checkpoint solo and cooperative play after each completed wave. Resume from that boundary with player stats, equipment, upgrades, currency, difficulty, inventory, wave and world time. Never persist partial rewards from unfinished waves. Delete the active checkpoint at game over and keep completed-game statistics. Initially use server-side JSON with versioned schemas and atomic file replacement. No database required.

Track highest wave, kills, headshots, damage dealt, accuracy, active playtime, money earned, revives and deaths where applicable. Keep separate records by mode and difficulty and show a final results screen.

### Presentation

Stylized low-poly 3D action with horror ambience, animated players and enemies, attractive lighting and shadows, abundant stylized blood and hit effects. Bound particle counts, decals and persistent effects. Show damage numbers, enemy health bars when aimed at or damaged, and a teammate marker. No minimap. Environmental audio and action music with configurable volume. Low, Medium and High graphics presets, fullscreen support and English and Croatian localization.

## Movement and gunplay

### Approved rules

Hold either Ctrl key for crouch. Releasing stands the player up. Dodge overrides stance. Crouch and aiming each prevent sprint. Diagonals stay normalized. Walk at 4 m/s or sprint at 6.5 m/s before modifiers. Sprint costs 15 stamina/s and dodge costs 25 for 3 m in 10 ticks. Exhaustion blocks sprint until 25 stamina. Every sprint or dodge resets the 90-tick recovery delay. After three seconds recover 15/12/10/8 per second on Easy/Normal/Hard/Nightmare. Multiply by 1.25 in crouch and by 1 + 0.15 per recovery level. Each maximum stamina level adds 20 to the base 100.

The pistol keeps its base reload and the LMG takes 25% longer. At reload start, divide the base duration by 1 + 0.10 per Reload Speed level and round up to ticks at 30 Hz. Subtract 1 / current movement multiplier each tick after equip. Use 1 when stationary, including crouch. Walking costs 1.20/1.30/1.40/1.50 and sprinting costs 1.60/1.90/2.20/2.50 in difficulty order. Moving crouch counts as walking and dodge as sprinting. Changing pace preserves progress. An empty magazine automatically reloads with available reserves.

An incoming weapon determines the entire switch, including the holster motion. Round up to ticks. Selection interrupts reload without transfer, clears held fire and cadence credit, preserves shared cooldown and accumulated recoil, and locks attacks until ready. Buying a primary equips it with a full load and replaces the previous primary without resale. The pistol is permanent. Each slot keeps its own ammunition. V strikes one visible enemy in the forward arc within 1.5 m for 35 damage with a 0.8 s cooldown.

Each firearm hit uses base damage × damage upgrade factor × interpolated retention at validated distance × independent server variation (0.90–1.10) × zone multiplier. A valid non-boss sniper head hit has a separate 33% chance to take exactly remaining HP. Round to hundredths and cap at remaining HP for contributions, statistics, healing and feedback. Each pellet resolves independently. The lethal pellet determines headshot kill credit. No friendly fire. Life steal now grants 1% per level up to 5%. Sniper reserve starts at 40.

### Initial design targets and provisional timings

These are the proposed damage, head, RPM and retention values under test. Other than the approved pistol and LMG reload rules, base reload increases and all switch durations remain provisional. SMG, shotgun, rifle and sniper reload increases are 16.7%, 15.4%, 14.3% and 13.8%. LMG reload rounds up to 143 stationary ticks. Switch columns show configured seconds and actual ticks.

| Weapon        | Damage | Head × | RPM | Trigger | Loaded / refill limit | Reload s | Switch s / ticks | Range m | Price / round cost |
| ------------- | -----: | -----: | --: | ------- | --------------------: | -------: | ---------------: | ------: | -----------------: |
| Pistol        |     14 |   1.75 | 220 | Semi    |               12 / 96 |      1.5 |         0.20 / 6 |      65 |              0 / 1 |
| SMG           |     13 |    1.5 | 900 | Auto    |              35 / 175 |      2.1 |         0.30 / 9 |      48 |            750 / 2 |
| Shotgun       | 8 × 16 |      2 |  90 | Semi    |                8 / 40 |      3.0 |        0.45 / 14 |      30 |           1200 / 7 |
| Assault rifle |     34 |      2 | 600 | Auto    |              30 / 150 |      2.4 |        0.35 / 11 |      76 |           1500 / 3 |
| LMG           |     24 |    1.5 | 700 | Auto    |             100 / 300 |     4.75 |        0.65 / 20 |      70 |           2800 / 2 |
| Sniper        |    150 |      3 |  40 | Semi    |                5 / 40 |      3.3 |        0.50 / 15 |      90 |          3500 / 12 |

Pistol opening reserve is provisionally 96/96/132/216 by difficulty in either mode. The Hard and Nightmare grants cover the [estimated first-wave demand](QA.md#opening-wave). The excess is spent once. Shop orders and pickups only refill to 96. Starting money remains 500.

| Retained %    | 0 m | 5 m | 10 m | 20 m | 30 m | 50 m |
| ------------- | --: | --: | ---: | ---: | ---: | ---: |
| Pistol        | 100 | 100 |   90 |   65 |   40 |   25 |
| SMG           | 100 | 100 |   85 |   50 |   30 |   20 |
| Shotgun       | 100 | 100 |   75 |   35 |   15 |    5 |
| Assault rifle | 100 | 100 |  100 |   95 |   85 |   75 |
| LMG           | 100 | 100 |  100 |   90 |   80 |   65 |
| Sniper        | 100 | 100 |  100 |  100 |  100 |  100 |

Interpolate linearly and hold the final value beyond 50 m. Maximum range and solid cover always take precedence.

### Provisional handling

Angles are radians. Each shot adds one heat up to eight. Scale both kick axes by 1 + growth × prior heat, then by stance. Side kick is uniform within ±side. Wait the delay in ticks, then linearly return 62% of accumulated kick and clear heat over the recovery ticks. The remaining 38% requires mouse compensation. Another shot postpones recovery.

| Weapon        |     Up |   Side | Growth | Bloom per heat | Delay / recovery ticks | Spread hip / ADS / sprint |
| ------------- | -----: | -----: | -----: | -------------: | ---------------------: | ------------------------- |
| Pistol        |   .031 |   .008 |    .08 |           .003 |                  5 / 9 | .008 / .0015 / .045       |
| SMG           | .00880 | .00560 |    .06 |           .002 |                 4 / 10 | .019 / .006 / .066        |
| Shotgun       |   .075 |   .014 |    .04 |           .004 |                 8 / 16 | .071 / .052 / .105        |
| Assault rifle | .01206 | .00536 |    .08 |          .0025 |                 5 / 11 | .012 / .003 / .055        |
| LMG           | .01474 | .00804 |    .14 |           .004 |                 6 / 15 | .024 / .008 / .080        |
| Sniper        |   .090 |   .016 |    .04 |           .004 |                 9 / 18 | .033 / .0005 / .090       |

- Walking and sprinting multiply kick by 1.30 and 2.00 except for shotgun. ADS interpolates kick to 0.72 and base spread to the aimed value. Walking multiplies base spread by 1.25. Sprint uses its own cone. Add bloom × heat before crouch. No separate stationary bonus.
- Crouch multiplies walk speed by 0.55, kick by 0.70 and spread by 0.75. Drop shoulder height by 0.40 m. LMG multiplies walk and sprint speed by 0.85, including crouch. ADS takes nine ticks instead of six.
- At full heat the upright LMG adds .04664 rad of vertical kick per shot versus .02952 for rifle and .01628 for SMG. This preserves first-shot control while distinguishing sustained fire. Pistol climb outlasts the minimum firing interval. The two strongest single shots use longer settling times.
- Shotgun and sniper stagger surviving ordinary targets for seven ticks, with the existing 60-tick immunity afterward. Shotgun also pushes up to 0.38 m within 5 m using world collision. Resolve once per target after all pellets. Bosses ignore both reactions.
- Future Quick Draw can pass 10% speed per level to the equip calculation. Deadeye can add three percentage points per level to 48%. A future 30% of base reserve per level gives sniper 100 at level five. These purchases remain outside this build.

## Task 005A rules

B opens the live store in the marked cabin zone. E prioritizes a reachable revive, then the store, then Ready. A store button also votes Ready. Buy up to one magazine of reserve per order, limited by missing capacity. Buy all missing health at 3 per HP or armor at 4 per point. A full slot costs nothing and cannot be purchased. Orders require sufficient funds. Living teammates may transfer positive whole amounts. No cash value or external purchases.

Everyone starts with 500. Walker, Runner, Brute, Toxic and Boss kills pay 50, 65, 180, 100 and 1000 respectively. Effective damage stops at remaining HP. A non-killer who contributed at least 10 HP earns one assist worth 30% of base, rounded down, even if subsequently downed or dead. Kill and assist credits resolve first. Every participant then earns 200 + 25 × completed wave on success. A wipe earns no wave bonus.

After the bonus, each downed or dead player pays floor(balance × 20 / 100) once and returns at 75% maximum HP and 30% maximum armor, rounded to the nearest point (75 and 15 initially), with full effective stamina, weapons, upgrades, grenades and remaining ammo intact. A player with 101 before the first bonus keeps 261. Surviving players retain current vitals and inventory. No wave refills or emergency rounds. Earnings count rewards credited this run, excluding the starting grant and transfers. Spending and penalties leave earnings unchanged. Each counter caps at 999,999,999.

Keep one-second spawn spacing configurable. Normal solo starts with eight Walkers. The 500 start cannot buy a primary alone, and supplies now cost money. Revisit later-wave pacing after playtesting.

## Task 005B rules

Prices remain provisional. The cabin offers five purchased levels per category. Level N costs round(initial price × 1.5^(N−1)). Bonuses add from the base. On Easy and Normal, Max Health adds 20 current HP and Max Armor adds 15 current armor up to the new limits. On Hard and Nightmare only the limits rise. Other capacity upgrades never refill supplies. Weapon bonuses follow both slots and future purchases. Round magazine size to the nearest whole round, with halves up. Reserve limits stay fixed. Divide base reload duration by the speed multiplier and round up to a simulation tick. Current timers finish on their original schedule.

| Category                 | Per level | Initial price |
| ------------------------ | --------: | ------------: |
| Firearm and melee damage |      +10% |           750 |
| Fire rate                |       +5% |           600 |
| Reload speed             |      +10% |           500 |
| Maximum HP               |       +20 |           600 |
| Maximum armor            |       +15 |           500 |
| Walk and sprint speed    |       +5% |           750 |
| Maximum stamina          |       +20 |           400 |
| Stamina recovery         |      +15% |           400 |
| Magazine capacity        |      +10% |           600 |
| Life steal               |       +1% |         1,000 |

Dodge distance stays fixed. Life steal counts only firearm and melee damage actually dealt, excludes overkill and carries fractional HP across hits up to the health cap. Area damage has no life steal or weapon scaling.

Start with zero grenades and frag selected. H cycles types in table order. Carry three per type. G spends one on a successful throw during an active wave, with a one-second cooldown. All three use a two-second fuse and a one-second low arc with range 14 × (0.6 + 0.4 × sin(pitch)) meters. Throws stop at the last clear position before ground cover, walls or the arena boundary. Doorways are open. Check horizontal radius and clear ground-level sight to each enemy at every impact or pulse. On Hard and Nightmare apply the same area rules to the other living player with armor absorption and protection. Ignore the thrower. Shock prevents movement, firing, purchases and rescues for three seconds with two seconds of stun immunity afterward. Teammate damage grants no credit, earnings, accuracy, life steal or assists.

| Type       | Price | Radius | Effect                                                                   |
| ---------- | ----: | -----: | ------------------------------------------------------------------------ |
| Frag       |   150 |    5 m | 250 damage at center, linear falloff to zero                             |
| Incendiary |   200 |  3.5 m | 40 damage each second for six seconds, first pulse after one second      |
| Shock      |   250 |    4 m | 60 damage, cancel wind-up and disable ordinary enemies for three seconds |

Bosses take shock damage and continue attacking. Stuns cannot refresh, and two seconds of stun immunity follow recovery. Each enemy takes at most one fire pulse per second. Oldest eligible fire wins ties. Attribution survives incapacitation. Reject throws at six live projectiles. Replace the oldest fire at eight zones. Both clear on wave completion or defeat.

One death roll yields ammo (8%), health (5%), money (5%) or nothing (82%). Up to 24 active drops survive through intermission until 45 simulation seconds have elapsed or the next wave starts. A living player within 1.2 m and clear sight collects automatically. The first eligible participant in join order receives one equipped magazine into reserve, up to 25 missing HP or 50 currency. Full recipients leave the item available. Excess drops are skipped at the cap.

Solo players can buy one self-revive at a time for 1,500. A lethal tick consumes it, restores half effective maximum HP and grants three seconds of protection. Co-op rescues restore half effective HP with two seconds of protection. Count deaths once at bleed-out, a wave return while still downed or final defeat. A successful rescue or self-revive avoids a death. Track self-revives separately. Accuracy is the rounded percentage of firearm rays that hit a living enemy, capped at 100%, or zero with no attempts. Each automatic round counts once, each shotgun pellet separately. Melee and grenades affect damage and rewards only.

## Task 006 rules

Choose **Singleplayer** to start a new run or continue the displayed save. The save card shows the difficulty, last clear, next wave and local save time. New Game asks before replacing an existing save. Continue restores the saved difficulty and starts a fresh 20-second shopping break with the completed wave already paid. Ready advances exactly once. Purchases, pickups and partial combat progress after that save disappear on a later Continue. The live reconnect window still preserves exact state. Each successful solo clear replaces the boundary. A completed defeat ends that run and removes its save.

**Statistics** shows only this profile's results. Select a mode and difficulty to see completed games, highest completed and attempted wave, totals and single-run highs. Gameplay time includes playable intermission and excludes pauses. Damage uses effective hundredths. Overall accuracy uses total hits divided by total firearm rays with the same rounding and zero-attempt rule as a single game. Single-run highs are independent per statistic, including the largest death count. The recent list filters the last 20 completed games across all categories. Older runs still contribute to records. Leaving or timing out before defeat is an abandonment in either mode, with no completed result. Co-op saves one shopping break per authenticated pair. The lobby host chooses Continue or confirms replacement after both join. Save Game in the pause menu captures the current break, including purchases and remaining break time in co-op. During combat the last successfully saved break is retained. Development commands exclude the run from future saves and results.

**Spectate** follows the solo player's camera target and live HUD. Drag to look around and use Escape for local options or departure. Watching never changes the horde size, readiness, rewards or results. Observers receive no credit. The owner's pause, reconnect and end-of-session transitions apply to the observed view.

A confirmed firing ray turns the model along the short arc in about 50 ms, independent of camera or hit timing. Each reloading character has an overhead indicator. Rolls use soft cloth, air and contact layers.

## Task 007A presentation

Each run starts in daylight. Sunset begins at 5 minutes, night at 7, dawn at 13 and the next day at 15. Use the same clock during combat and shopping. Stop the clock when the server pauses or reserves a disconnected seat. Resume the saved time on Continue. Lighting never changes enemy sight, spawns, movement or damage.

The cabin uses amber window lights against a cool forest. Doors are pinned open. Lit window panels remain solid. Teal floor markings identify the shop. Amber and red boss warnings keep their radius, pulsing edge and HUD countdown at all qualities. Green pools and orange fire retain their rims. Presets affect only local rendering.

## Task 007B sound

The forest changes from wind and bird calls to a darker drone and distant calls on the shared sky clock. The pulse recedes in the shop break. Boss waves add a faster rhythm and a warning. Listen for nearby movement, attack windups and impacts. Visual warnings remain available at zero volume. Music and effects are local preferences, including for observers.

## Provisional tuning

Keep all numerical gameplay values in configuration as their systems are introduced. Final balance follows playtesting. The mode capacities and feature boundaries above define V1 scope.

| Parameter                                 | Initial proposal                      |
| ----------------------------------------- | ------------------------------------- |
| Good Normal run                           | About 30–45 minutes                   |
| Playable area                             | About 60 × 60 meters                  |
| Starting health / armor / stamina / money | 100 / 50 / 100 / 500 in-game currency |
| Headshot multiplier                       | 1.5× to 3× by weapon                  |
| Levels per upgrade                        | 5                                     |
| Boss interval                             | Every 10 waves                        |
| Active enemies solo / co-op               | 40 / 60                               |
| Intermission                              | 20 seconds                            |
| Downed duration / revive interaction      | 60, 45, 30, 15 / 4 seconds            |
| Respawn penalty                           | 20% of current money                  |
| Solo self-revive price                    | 1,500 in-game currency                |
| Disconnected slot reservation             | 60 seconds                            |

## Performance targets, unverified

- At least 60 FPS at 1080p High on a representative Ryzen 5 7600X, RTX 4060 Ti and 32 GB DDR5 desktop. Aim for 60 FPS at 1440p High where practical.
- Initial authoritative simulation target of 30 Hz. Lightweight shared-VPS operation with application memory below 512 MB.
- Initial compressed asset/download target below 50 MB. These are goals and require later measurement.

## Beyond V1

Potential later work includes registration, login and logout, persistent registered accounts, account-linked statistics and saves, three- and four-player co-op, simultaneous rooms, more maps, weapons, enemies, upgrades and modes, and migration from JSON to a database. None are part of V1.
