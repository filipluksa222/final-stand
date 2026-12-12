# FINAL STAND · V1 game design

## Vision and current status

A lightweight, visually appealing browser-based 3D third-person horde survival shooter for two friends on desktop. Survival play draws inspiration from Killing Floor and the shoulder camera from Fortnite. Aim for quick launch, enjoyable repeat runs and easy maintenance. Use original or properly licensed content.

This document defines the **approved V1 destination**. Version 0.9.0 implements endless solo and co-op waves, five enemy types, four difficulties, rescues, intermissions, results, pause and reconnect. The Weapons & Economy milestone includes the firearm roster, melee, cabin purchases, transfers, upgrades, grenades, drops and solo self-revive. Anonymous profiles now retain solo wave boundaries and personal records. A second participant can observe solo play.

Eventually self-host on an existing Linux VPS with CloudPanel and NGINX. Keep infrastructure small. No paid services or assets, AI APIs, external databases, generative AI, LLM integrations, machine learning or external inference. Use ordinary programmed behaviors, state machines and navigation. The scenery and sound are procedural.

## Approved V1 scope

### Modes and access

- One active game session at a time, at most two participating users total. Solo survival has one active player without NPC teammates. A second user may only spectate a solo run. Co-op always starts a new session with two active players.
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

All players start equally with health, armor, stamina and currency. No permanent classes. Sprinting and dodging consume stamina. Firing while sprinting reduces accuracy. Arcade-style low recoil, extra headshot damage, automatic reload on empty and limited reserves. Friendly fire disabled.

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

Co-op players enter a timed downed state and can be revived through a timed interaction. Dead players spectate surviving teammates and respawn after a successful wave with a current-money penalty. Preserve purchased weapons and upgrades across respawns. End the game when nobody can continue or revive. Solo players may buy self-revive and carry at most one at a time.

Singleplayer supports true pause. Either co-op player may request a global pause and both confirm resume. Pause on disconnection and reserve the disconnected player's slot. Restore authoritative state on successful reconnect or end the cooperative session on timeout. A spectator cannot modify gameplay.

### Persistence and records

Issue a persistent anonymous profile identifier on the server. Keep player identity separate from socket connection identity. Without registered accounts, clearing local identity data or changing devices can make a profile unrecoverable. A display name is insufficient proof of ownership.

Automatically checkpoint solo play after each completed wave. Resume from that boundary with player stats, equipment, upgrades, currency, difficulty, inventory, wave and world time. Never persist partial rewards from unfinished waves. Delete the active checkpoint at game over and keep completed-game statistics. Initially use server-side JSON with versioned schemas and atomic file replacement. No database required.

Track highest wave, kills, headshots, damage dealt, accuracy, active playtime, money earned, revives and deaths where applicable. Keep separate records by mode and difficulty and show a final results screen.

### Presentation

Stylized low-poly 3D action with horror ambience, animated players and enemies, attractive lighting and shadows, abundant stylized blood and hit effects. Bound particle counts, decals and persistent effects. Show damage numbers, enemy health bars when aimed at or damaged, and a teammate marker. No minimap. Environmental audio and action music with configurable volume. Low, Medium and High graphics presets, fullscreen support and English and Croatian localization.

## Task 005A rules

All six weapons use 3× headshots, a tighter aimed spread and a sprint penalty. A primary comes fully loaded with a full reserve. Buying another immediately replaces it without resale. The pistol is permanent. Reloads start automatically on empty with reserves. Switching cancels an unfinished reload without transferring rounds. V strikes one visible enemy in the forward arc within 1.5 m for 35 damage and imposes a 0.8 s attack cooldown.

| Weapon        | Damage | Loaded / reserve | RPM | Trigger | Reload s | Range m | Price | Per round |
| ------------- | -----: | ---------------: | --: | ------- | -------: | ------: | ----: | --------: |
| Pistol        |     20 |          12 / 96 | 300 | Semi    |      1.5 |      65 |     0 |         1 |
| SMG           |     14 |         35 / 175 | 900 | Auto    |      1.8 |      48 |   750 |         2 |
| Shotgun       | 8 × 12 |           8 / 40 |  90 | Semi    |      2.6 |      30 |  1200 |         7 |
| Assault rifle |     30 |         30 / 150 | 600 | Auto    |      2.1 |      76 |  1500 |         3 |
| LMG           |     24 |        100 / 300 | 700 | Auto    |      3.8 |      70 |  2800 |         2 |
| Sniper        |    110 |           5 / 25 |  60 | Semi    |      2.9 |      90 |  3500 |        12 |

B opens the live store in the marked cabin zone. E prioritizes a reachable revive, then the store, then Ready. A store button also votes Ready. Buy up to one magazine of reserve per order, limited by missing capacity. Buy all missing health at 3 per HP or armor at 4 per point. A full slot costs nothing and cannot be purchased. Orders require sufficient funds. Living teammates may transfer positive whole amounts. No cash value or external purchases.

Everyone starts with 500. Walker, Runner, Brute, Toxic and Boss kills pay 50, 65, 180, 100 and 1000 respectively. Effective damage stops at remaining HP. A non-killer who contributed at least 10 HP earns one assist worth 30% of base, rounded down, even if subsequently downed or dead. Kill and assist credits resolve first. Every participant then earns 200 + 25 × completed wave on success. A wipe earns no wave bonus.

After the bonus, each downed or dead player pays floor(balance × 20 / 100) once and returns at 75% maximum HP and 30% maximum armor, rounded to the nearest point (75 and 15 initially), with full effective stamina, weapons, upgrades, grenades and remaining ammo intact. A player with 101 before the first bonus keeps 261. Surviving players retain current vitals and inventory. No wave refills or emergency rounds. Earnings count rewards credited this run, excluding the starting grant and transfers. Spending and penalties leave earnings unchanged. Each counter caps at 999,999,999.

Keep one-second spawn spacing configurable. A Normal solo player needs 40 pistol body hits to clear the first eight Walkers, including three reloads. The 500 start cannot buy a primary alone, and supplies now cost money. Revisit later-wave pacing after playtesting.

## Task 005B rules

All values below are provisional. The cabin offers five purchased levels per category. Level N costs round(initial price × 1.5^(N−1)). Bonuses add from the base. Increasing a maximum leaves current amounts unchanged. Weapon bonuses follow both slots and future purchases. Round magazine size to the nearest whole round, with halves up. Reserve limits stay fixed. Divide base reload duration by the speed multiplier and round up to a simulation tick. Current timers finish on their original schedule.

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
| Life steal               |       +2% |         1,000 |

Dodge distance stays fixed. Life steal counts only firearm and melee damage actually dealt, excludes overkill and carries fractional HP across hits up to the health cap. Area damage has no life steal or weapon scaling.

Start with zero grenades and frag selected. H cycles types in table order. Carry three per type. G spends one on a successful throw during an active wave, with a one-second cooldown. All three use a two-second fuse and a one-second low arc with range 14 × (0.6 + 0.4 × sin(pitch)) meters. Throws stop at the last clear position before ground cover, walls or the arena boundary. Doorways are open. Check horizontal radius and clear ground-level sight to each enemy at every impact or pulse. No player takes grenade damage.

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

**Statistics** shows only this profile's results. Select a mode and difficulty to see completed games, highest completed and attempted wave, totals and single-run highs. Gameplay time includes playable intermission and excludes pauses. Damage uses effective hundredths. Overall accuracy uses total hits divided by total firearm rays with the same rounding and zero-attempt rule as a single game. Single-run highs are independent per statistic, including the largest death count. The recent list filters the last 20 completed games across all categories. Older runs still contribute to records. Leaving or timing out before defeat is an abandonment in either mode, with no completed result. Co-op always starts fresh.

**Spectate** follows the solo player's camera target and live HUD. Drag to look around and use Escape for local options or departure. Watching never changes the horde size, readiness, rewards or results. Observers receive no credit. The owner's pause, reconnect and end-of-session transitions apply to the observed view.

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
| Headshot multiplier                       | 3×                                    |
| Levels per upgrade                        | 5                                     |
| Boss interval                             | Every 10 waves                        |
| Active enemies solo / co-op               | 40 / 60                               |
| Intermission                              | 20 seconds                            |
| Downed duration / revive interaction      | 30 / 4 seconds                        |
| Respawn penalty                           | 20% of current money                  |
| Solo self-revive price                    | 1,500 in-game currency                |
| Disconnected slot reservation             | 60 seconds                            |

## Performance targets, unverified

- At least 60 FPS at 1080p High on a representative Ryzen 5 7600X, RTX 4060 Ti and 32 GB DDR5 desktop. Aim for 60 FPS at 1440p High where practical.
- Initial authoritative simulation target of 30 Hz. Lightweight shared-VPS operation with application memory below 512 MB.
- Initial compressed asset/download target below 50 MB. These are goals and require later measurement.

## Beyond V1

Potential later work includes registration, login and logout, persistent registered accounts, account-linked statistics and saves, three- and four-player co-op, simultaneous rooms, more maps, weapons, enemies, upgrades and modes, and migration from JSON to a database. None are part of V1.
