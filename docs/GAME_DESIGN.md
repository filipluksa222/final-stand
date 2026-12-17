# FINAL STAND · V1 game design

## Vision and current status

A lightweight, visually appealing browser-based 3D third-person horde survival shooter for two friends on desktop. Survival play draws inspiration from Killing Floor and the shoulder camera from Fortnite. Aim for quick launch, enjoyable repeat runs and easy maintenance. Use original or properly licensed content.

This document defines the **approved V1 destination**. Version 0.9.4.1 implements endless solo and co-op waves, five enemy types, four difficulties, rescues, intermissions, results, pause and reconnect. The Weapons & Economy milestone includes the firearm roster, melee, cabin purchases, transfers, upgrades, grenades, drops and solo self-revive. Anonymous profiles now retain solo and team wave boundaries and personal records. A second participant can observe solo play.

Eventually self-host on an existing Linux VPS with CloudPanel and NGINX. Keep infrastructure small. No paid services or assets, AI APIs, external databases, generative AI, LLM integrations, machine learning or external inference. Use ordinary programmed behaviors, state machines and navigation. The scenery is procedural. Sound combines synthesis with local recordings and offline speech.

## Approved V1 scope

### Modes and access

- One active game session at a time, at most two participating users total. Solo survival has one active player without NPC teammates. A second user may only spectate a solo run. Co-op starts a new or continued run with two active players.
- Endless waves without a final wave. Easy, Normal, Hard and Nightmare with separate singleplayer and co-op balancing.
- Main menu offers Singleplayer, CO-OP, Spectate, Statistics and Settings. Editable display names are remembered locally. No public matchmaking, registration or login UI. URL access provides no authentication or privacy guarantee, even with a two-user limit.
- Both cooperative players click Ready. Wait for both clients to load required assets before starting a synchronized 3, 2, 1 countdown.

### The Forest Cabin

One stylized low-poly forest clearing with trees, vegetation, rocks, simple static obstacles and multiple forest spawn locations. A single-story wooden cabin has two usable entrances and a physical upgrade shop inside. The cabin offers cover. Enemies can enter through open entrances and players remain vulnerable. Dynamic day/night cycle with atmospheric fog, moonlight and cabin lighting. No jumping, climbing, building or destructible structures.

The 73.5 m square has a nominal area of 5,402.25 m², up 50.0625% from 3,600 m² before subtracting solids. The seeded outer belt includes tall boulders and flanking lanes. The 14.4 × 11.2 m cabin has two 2.8 m entrances aligned through the hall. Go around either end of the interior partitions to reach the side rooms. The shop mat beside the west partition uses a 1.87 m interaction radius, down from 2.65 m (50.2% less area). There is no safe zone.

### Combat cues and provisional tuning

Each killer has an inclusive four-second window (120 combat ticks) after an elimination. A lethal sniper shot gives six seconds (180 ticks) instead. Weapon changes leave the deadline alone. Melee, grenades and bosses count. Assists, friendly downs and admin skips do not. Expiration, final death and wave boundaries reset the chain. Pauses and reconnect waits advance no ticks.

[WARLORD thresholds](HANDOVER.md#094-checklist) pay only the increase in the cumulative award. Kills 2–7 add €5 each, kills 8–10 add €10 each and every later kill adds €2. The total above ten is 60 + 2 × (kills − 10), giving €70, €80, €140 and €240 at 15, 20, 50 and 100. The HUD distinguishes actual total and last credits and shows the remaining window. Wallet and earnings caps still apply. The highest threshold in a burst wins. The voice stops at ten while FINAL STAND xN continues.

Only one living enemy with zero pending spawns during active combat gets the animated through-cover outline and an edge cue when off screen.

White ordinary hits, cyan criticals and red headshot markers with gold numbers use confirmed damage. Staggered numbers, heavier lethal impacts, brief directional falls and short tracers support rapid fire. Ground stains last up to 30 seconds, shrink over the final two and recycle oldest first at 24/48/80 on Low/Medium/High. A positive-to-zero armor transition gives a break cue. Confirmed health or armor loss strengthens the red edge flash by 40% up to 0.86 opacity. The central 35% stays clear. A vignette and heartbeat build at or below 25% of current maximum HP. Camera shake is local, adjustable from 0 to 100% and defaults to 50%. The final 15% of effective magazine capacity changes shot pitch. These are provisional presentation choices for the combined hardware test.

Menu, lobby and release history support English and Croatian. Gameplay, observation, results, store, in-run settings, pause and admin use English. Restore the saved language on return.

### Camera and controls

Third-person over-the-shoulder view with free 360-degree mouse rotation, aim-down-sights camera adjustment and camera collision near trees and walls. Adjustable sensitivity and field of view.

| Input              | Planned action                      |
| ------------------ | ----------------------------------- |
| WASD               | Move                                |
| Mouse              | Camera and aim                      |
| Left / right mouse | Fire / aim                          |
| Ctrl / C           | Hold / toggle crouch                |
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

Apply standard HP and damage growth linearly from wave one. Multiply difficulty-adjusted base by 1 + rate × (wave − 1). Easy, Normal, Hard and Nightmare respectively add 1/1.5/2/2.5% HP and 1/2/3/4% damage per wave, including damage from toxic pools. Keep the existing speed curve and spawn spacing. The simultaneous limits of 80 solo and 120 CO-OP include bosses. Clamp growth calculations at wave 1,000,000.

Every tenth wave substitutes ceil(wave / 20) bosses with 5,000 + 1,250 × (wave / 10 − 1) HP each before difficulty. Apply difficulty alone to boss health and attacks. Normal waves 10–70 have 1/1/2/2/3/3/4 bosses of 5,000/6,250/7,500/8,750/10,000/11,250/12,500 HP. Provisional melee and slam deal 60 and 65 with unchanged 0.8 s and 1.4 s warnings. Halve the head multiplier bonus above 1×. Bosses ignore instant kills, stagger and knockback.

Every clear starts a 60-second break. The timer runs during shopping and holds at zero until all living shoppers finish. The last close then starts a three-second countdown. Reopening during it restores the hold. Ready closes only your store. Both players must vote in CO-OP. Opening a store withdraws that seat’s vote. The physical shop stays accessible during play and never pauses combat.

### Death, revival and continuity

Co-op bleed-out lasts 60 seconds on Easy, 45 on Normal, 30 on Hard and 15 on Nightmare. Hold E for four active seconds with line of sight within 2.5 m. Pause and disconnect freeze both timers. Dead players spectate surviving teammates and respawn after a successful wave with a current-money penalty. Preserve purchased weapons and upgrades across respawns. End the game when nobody can continue or revive. Solo players may buy self-revive and carry at most one at a time.

Singleplayer supports true pause. Either co-op player may request a global pause and both confirm resume. Pause on disconnection and reserve the disconnected player's slot. Restore authoritative state on successful reconnect or end the cooperative session on timeout. A spectator cannot modify gameplay.

### Persistence and records

Issue a persistent anonymous profile identifier on the server. Keep player identity separate from socket connection identity. Without registered accounts, clearing local identity data or changing devices can make a profile unrecoverable. A display name is insufficient proof of ownership.

Automatically checkpoint solo and cooperative play after each completed wave. Resume from that boundary with player stats, equipment, upgrades, currency, difficulty, inventory, wave and world time. Never persist partial rewards from unfinished waves. Delete the active checkpoint at game over and keep completed-game statistics. Initially use server-side JSON with versioned schemas and atomic file replacement. No database required.

Track highest wave, kills, headshots, damage dealt, accuracy, active playtime, money earned, revives and deaths where applicable. Keep separate records by mode and difficulty and show a final results screen.

### Presentation

Stylized low-poly 3D action with horror ambience, animated players and enemies, attractive lighting and shadows, abundant stylized blood and hit effects. Bound particle counts, decals and persistent effects. Show damage numbers, enemy health bars when aimed at or damaged, and a teammate marker. No minimap. Environmental audio and action music with configurable volume. Low, Medium and High graphics presets, fullscreen support and English and Croatian menus with English gameplay.

## Movement and gunplay

### Approved rules

Either held Ctrl or a latched C crouches. Only a fresh C press toggles. Focus loss and session resets clear both. Dodge overrides stance. Crouch and aiming each prevent sprint. Normalize input first, multiply lateral by 0.90 and reverse by 0.70, then rotate into camera space without normalizing again. Face the view heading while moving. Forward, lateral and backward walk at 4 / 3.6 / 2.8 m/s and sprint at 6.5 / 5.85 / 4.55 m/s before equipment and level modifiers. Sprint costs 15 stamina/s and dodge costs 25 for 3 m in 10 ticks. Exhaustion blocks sprint until 25 stamina. Every sprint or dodge resets the 90-tick recovery delay. After three seconds recover 15/12/10/8 per second on Easy/Normal/Hard/Nightmare. Multiply by 1.25 in crouch and by 1 + 0.15 per recovery level. Each maximum stamina level adds 20 to the base 100.

The pistol keeps its base reload and the LMG takes 25% longer. At reload start, divide the base duration by 1 + 0.10 per Reload Speed level and round up to ticks at 30 Hz. Subtract 1 / current movement multiplier each tick after equip. Use 1 when stationary, including crouch. Walking costs 1.20/1.30/1.40/1.50 and sprinting costs 1.60/1.90/2.20/2.50 in difficulty order. Moving crouch counts as walking and dodge as sprinting. Changing pace preserves progress. An empty magazine automatically reloads with available reserves.

An incoming weapon determines the entire switch, including the holster motion. Round up to ticks. Selection interrupts reload without transfer, clears held fire and cadence credit, preserves shared cooldown and accumulated recoil, and locks attacks until ready. The first purchase equips a full primary. A displaced primary remains owned in the cabin. Selecting it again costs zero and returns exactly the stored rounds. The pistol is permanent. Each slot keeps its own ammunition. V strikes one visible enemy in the forward arc within 1.5 m for 35 damage with a 0.8 s cooldown.

Each firearm hit uses base damage × damage upgrade factor × interpolated retention at validated distance × independent server variation (0.90–1.10) × zone multiplier. A valid non-boss sniper head hit has a separate 33% chance to take exactly remaining HP. Round to hundredths and cap at remaining HP for contributions, statistics, healing and feedback. Each pellet resolves independently. The lethal pellet determines headshot kill credit. No firearm or melee friendly fire. Life steal now grants 1% per level up to 5%. Sniper reserve starts at 40.

### Initial design targets and provisional timings

These are the proposed damage, head, RPM and retention values under test. Other than the approved pistol and LMG reload rules, base reload increases and all switch durations remain provisional. SMG, shotgun, rifle and sniper reload increases are 16.7%, 15.4%, 14.3% and 13.8%. LMG reload rounds up to 143 stationary ticks. Switch columns show configured seconds and actual ticks.

| Weapon        | Damage | Head × | RPM | Trigger | Loaded / refill limit | Reload s | Switch s / ticks | Range m | € / base magazine € |
| ------------- | -----: | -----: | --: | ------- | --------------------: | -------: | ---------------: | ------: | ------------------: |
| Pistol        |     14 |   1.75 | 275 | Semi    |               12 / 96 |      1.0 |         0.20 / 6 |      65 |               0 / 6 |
| SMG           |     13 |    1.5 | 900 | Auto    |              35 / 175 |      2.1 |         0.30 / 9 |      48 |           1000 / 21 |
| Shotgun       | 8 × 16 |      2 |  90 | Semi    |                8 / 40 |      3.0 |        0.45 / 14 |      30 |           2000 / 56 |
| Assault rifle |     34 |      2 | 600 | Auto    |              30 / 150 |      2.4 |        0.35 / 11 |      76 |           3500 / 90 |
| LMG           |     24 |    1.5 | 700 | Auto    |             100 / 300 |     4.75 |        0.65 / 20 |      70 |          6500 / 200 |
| Sniper        |    150 |      3 |  40 | Semi    |                5 / 40 |      3.3 |        0.50 / 15 |      90 |           5000 / 60 |

Pistol opening reserve is provisionally 96/96/132/216 by difficulty in either mode. The Hard and Nightmare grants cover the [estimated first-wave demand](QA.md#007c2-local-evidence). The excess is spent once. Shop orders and pickups refill to the upgraded limit, initially 96. Starting money remains 500.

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
## Cabin economy

B opens the live shop within 1.87 m of (−1.05, 0). E prioritizes a reachable revive, then the store, then Ready. Inside the store Q/E cycle backward/forward with wrap, including all six tabs. Escape or B closes it. A store button also votes Ready. The six tabs separate weapons, ammunition, two upgrade tiers, equipment, and health and armor. The new wave unlocks apply during the preceding break. The catalog always shows all weapons.

| Weapon        | Easy | Normal | Hard | Nightmare |
| ------------- | ---: | -----: | ---: | --------: |
| Pistol        |    1 |      1 |    1 |         1 |
| SMG           |    2 |      2 |    2 |         2 |
| Shotgun       |    3 |      3 |    4 |         4 |
| Assault rifle |    4 |      5 |    6 |         7 |
| Sniper        |    5 |      7 |    8 |         9 |
| LMG           |    7 |      8 |    9 |        10 |

Multiply ordinary base prices by 0.85 / 1 / 1.25 / 1.50 in difficulty order and additionally by 1.25 during active waves. Round the order once to the nearest whole euro, halves up. Self-revive already includes difficulty. Display whole fictional euros using en-IE or hr-HR conventions without exchange rates. For ammo request 1–20 effective magazines, stop at missing reserve and charge the provisional base-magazine price above × granted rounds / base size, minimum €1 for a positive order. Grenade orders have the same request bound and stop at carry capacity. Offer affordable bulk quantities, reject overdrafts and empty grants. Restore all missing HP at €3 per point or up to 25 armor at €4 per point. Equipment and health prices are base amounts.

Start with €500. Walker, Runner, Brute, Toxic and Boss kills pay €30, €39, €108, €60 and €600. Each other participant dealing at least 10 effective HP earns floor(30% of base), even if later downed. Award round(0.75 × (200 + 25 × completed wave)) per participant on a clear. Wipes and admin skips grant no completion bonus. During the 60-second break show that wave's credited earnings, kills, assists and damage. Living teammates may transfer positive whole amounts. Starting grants and transfers do not count as earnings. Spending and penalties leave earnings unchanged. Wallet and earnings each cap at €999,999,999.

After rewards, charge each downed or dead player floor(20% of balance) once. Restore 75% maximum HP, 30% maximum armor (nearest point) and full stamina. Keep equipment, upgrades and remaining ammo. Surviving players retain current vitals. There are no free wave refills.

## Upgrades

All categories have five levels. Apply 1.5^currentLevel to the listed base before shop modifiers and rounding. Tier I is available in combat. Each Tier II requires only its own prerequisite at V and an intermission. Listed Tier II prices include the approved reduction. Movement has no second tier. There are 17 Tier I categories (16 global plus six individual reserve tracks) and nine Tier II categories, totaling 80 + 30 + 45 = 155 purchases. The last seven Tier I base prices are provisional.

On Easy and Normal, Max Health adds 20 current HP and Max Armor adds 15 current armor up to the new limits. On Hard and Nightmare only limits rise. Other capacity upgrades never refill supplies. Global modifiers apply to current, stored and future weapons. Add per-level increments against the base. Round magazine and reserve to whole rounds, halves up. Magazine Capacity and Extended Magazine add to at most 2× base. Reserve reaches 2.5× base, including 100 for sniper.

| Category                 |        Per level | Initial price |
| ------------------------ | ---------------: | ------------: |
| Firearm and melee damage |             +10% |           750 |
| Fire rate                |              +5% |           600 |
| Reload speed             |             +10% |           500 |
| Maximum HP               |              +20 |           600 |
| Maximum armor            |              +15 |           500 |
| Walk and sprint speed    |              +5% |           750 |
| Maximum stamina          |              +20 |           400 |
| Stamina recovery         |             +15% |           400 |
| Magazine capacity        |             +10% |           600 |
| Life steal               |              +1% |         1,000 |
| Reserve per owned weapon |             +30% |           400 |
| Recoil Control           |         −8% kick |           650 |
| Precision                |       −6% spread |           650 |
| Damage Resistance        |     −4% incoming |           850 |
| Grenade Capacity         |      +1 per type |           500 |
| Quick Draw               | +10% equip speed |           450 |
| Critical Damage          |  +5% head damage |           800 |

| Tier II           | Tier I at V       | Per level                                                          | Base € |
| ----------------- | ----------------- | ------------------------------------------------------------------ | -----: |
| Overkill          | Damage            | +4 percentage points body crit chance, up to 20%                   |   4500 |
| Tactical Reload   | Reload Speed      | +8% stationary progress, up to +40%                                |   2625 |
| Second Wind       | Maximum HP        | −5% low-HP incoming damage, up to −25%                             |   3750 |
| Reinforced Armor  | Maximum Armor     | +4 percentage points absorbed, up to 80% total                     |   3375 |
| Endurance         | Maximum Stamina   | −5% sprint and dodge cost, up to −25%                              |   2625 |
| Extended Magazine | Magazine Capacity | +10% of base, up to +50% extra                                     |   3000 |
| Stabilizer        | Recoil Control    | −5% heat growth term, up to −25%                                   |   3375 |
| Bloodlust         | Life steal        | +2 HP per kill, up to 10                                           |   5625 |
| Deadeye           | Critical Damage   | +3 percentage points non-boss sniper head instant kill, 33% to 48% |   6000 |

- Quick Draw divides the incoming weapon's base switch time by 1 + speed bonus, rounded up to ticks. Shared cooldown survives. Tactical Reload multiplies stationary progress after the initial reload duration is calculated. Dodge distance stays fixed.
- Multiply kick by Recoil Control after scaling the heat growth term by Stabilizer. Precision scales the whole cone including bloom. Roll Overkill independently per firearm body hit or pellet for a provisional 1.5×. Multiply head damage by Critical Damage after boss resistance. Instant kills take remaining HP.
- At or below a provisional 25% of maximum HP before impact, multiply incoming damage by Second Wind after Resistance (minimum combined factor 0.60). Round once to whole points with at least one for a positive hit. Absorb floor(damage × protection), capped by remaining armor. Base protection is 60%.
- Life steal counts only effective firearm and melee damage, accumulating fractional HP until full. Area damage has no life steal or weapon scaling. Bloodlust separately heals a living killer once per elimination including area kills, capped at effective maximum HP.

## Equipment and loot

Start with zero grenades and frag selected. H cycles types in table order. Carry three per type before upgrades. G spends one on a successful throw during an active wave, with a one-second cooldown. All three use a two-second fuse and a one-second low arc with range 14 × (0.6 + 0.4 × sin(pitch)) meters. Throws stop at the last clear position before ground cover, walls or the arena boundary. Doorways are open. Check horizontal radius and clear ground-level sight to each enemy at every impact or pulse. On Hard and Nightmare apply the same area rules to the other living player with armor absorption and protection. Ignore the thrower. Shock prevents movement, firing, purchases and rescues for three seconds with two seconds of stun immunity afterward. Teammate damage grants no credit, earnings, accuracy, life steal or assists.

| Type       | Price | Radius | Effect                                                                   |
| ---------- | ----: | -----: | ------------------------------------------------------------------------ |
| Frag       |   150 |    6 m | 332.5 damage at center before rounding, linear falloff to zero           |
| Incendiary |   200 |  3.5 m | 40 damage each second for six seconds, first pulse after one second      |
| Shock      |   250 |    5 m | 60 damage, cancel wind-up and disable ordinary enemies for three seconds |

The frag +20% and shock +25% area changes increase radius. Bosses take shock damage and continue attacking. Stuns cannot refresh, and two seconds of stun immunity follow recovery. Each enemy takes at most one fire pulse per second. Oldest eligible fire wins ties. Attribution survives incapacitation. Reject throws at six live projectiles. Replace the oldest fire at eight zones. Both clear on wave completion or defeat.

One exclusive roll per ordinary death uses 1,000 equal slots. The total drop probability is 15.9%. No drop occupies 841 slots (84.1%). Difficulty does not affect the roll.

| Drop             | Chance | Grant or effect                                                                | Combat duration  |
| ---------------- | -----: | ------------------------------------------------------------------------------ | ---------------- |
| Ammo             |   4.8% | One equipped magazine into reserve                                             | —                |
| Health           |   3.0% | Up to 25 HP                                                                    | —                |
| Money            |   3.0% | Uniform integer €75–90                                                         | —                |
| Armor Pack       |   1.0% | Up to 25 armor                                                                 | —                |
| Grenade Pack     |   1.5% | One random eligible frag, incendiary or shock                                  | —                |
| Large Ammo Crate |   0.2% | Three equipped magazines into reserve                                          | —                |
| Medical Crate    |   0.2% | Up to 50 HP                                                                    | —                |
| Adrenaline       |   0.7% | Free sprint and dodge even when exhausted. Normal speed and dodge restrictions | 10 s / 300 ticks |
| Double Cash      |   0.1% | Twice the ordinary kill credit only                                            | 15 s / 450 ticks |
| Rapid Fire       |   0.2% | Upgraded RPM × 1.35, unchanged trigger type                                    | 15 s / 450 ticks |
| Unlimited Ammo   |   0.4% | Shoot even at zero rounds without spending ammunition                          | 10 s / 300 ticks |
| Instant Reload   |   0.2% | Complete valid reloads immediately from reserve                                | 15 s / 450 ticks |
| Damage Boost     |   0.5% | Enemy damage × 1.50                                                            | 15 s / 450 ticks |
| Instant Kill     |   0.1% | One damaging hit kills an ordinary enemy                                       | 8 s / 240 ticks  |

Up to 24 active drops survive through intermission until 45 simulation seconds have elapsed or the next wave starts. A living player within 1.2 m and clear sight collects automatically. The first eligible participant in join order receives the grant, limited by upgraded capacities. Full recipients leave the item available. A grenade pack needs room for at least one type. Skip ordinary excess. Each boss guarantees €250 and a separate 50/50 ammo or health drop. Evict oldest ordinary loot first, then stack identical boss grants when saturated. Use the spawn approach if a boss drop has no reachable placement.

Power-ups belong to the collector. Different effects coexist. Repeats reset only their own duration. The pickup tick counts when active. Intermissions, pause and disconnect suspension spend no time. A downed player cannot act or apply modifiers to lingering attacks. Combat continues to consume ticks until rescue or self-revive. Final death, including a forced wave respawn, clears effects. Live reconnect retains them. Continue restores the remaining combat ticks from the saved break.

Rapid Fire leaves the outstanding cooldown in place. Changing rates clears only fractional cadence credit. Unlimited Ammo leaves a pending reload in progress. That reload still blocks shots and transfers real rounds on completion. Instant Reload completes it once, after any switch lock. Manual reloads still transfer real ammunition. Grenades are always spent. The infinity symbol covers only the temporary magazine display.

Resolve Damage Boost once on each eligible hit after firearm upgrades, falloff, variation, critical or head multipliers and boss head resistance. It also applies to melee and each grenade impact or incendiary tick using the living owner's effects at resolution. Round to hundredths and cap at remaining HP. Instant Kill requires positive rounded damage, preserves collision and attack validation, and never executes a boss or teammate. Friendly fire retains its existing rules. Only ordinary base kill credit can double. Assists, chain bonuses, all boss rewards, wave payments, pickups, transfers and admin grants retain their amounts.

Solo players may hold one self-revive at €1,500 / €2,500 / €7,500 / €20,000. Combat adds 25% once (€1,875 / €3,125 / €9,375 / €25,000). A lethal tick consumes it. Spend 90 active ticks down without actions or targeting. Stand with half effective maximum HP, a short cue and 90 ticks of protection. Targeting resumes. Co-op rescues restore half effective HP with two seconds of protection. Count deaths once at bleed-out, a wave return while still downed or final defeat. A successful rescue or self-revive avoids a death. Track self-revives separately. Accuracy is the rounded percentage of firearm rays that hit a living enemy, capped at 100%, or zero with no attempts. Each automatic round counts once, each shotgun pellet separately. Melee and grenades affect damage and rewards only.

## Task 006 rules

Choose **Singleplayer** to start a new run or continue the displayed save. The save card shows the difficulty, last clear, next wave and local save time. New Game asks before replacing an existing save. Continue restores the saved difficulty and resumes the saved shopping break (60 seconds for new automatic saves, 30 for legacy solo v2) with the completed wave already paid. Ready advances exactly once. Purchases, pickups and partial combat progress after that save disappear on a later Continue. The live reconnect window still preserves exact state. Each successful solo clear replaces the boundary. A completed defeat ends that run and removes its save.

**Statistics** shows only this profile's results. Select a mode and difficulty to see completed games, highest completed and attempted wave, totals and single-run highs. Gameplay time includes playable intermission and excludes pauses. Damage uses effective hundredths. Overall accuracy uses total hits divided by total firearm rays with the same rounding and zero-attempt rule as a single game. Single-run highs are independent per statistic, including the largest death count. The recent list filters the last 20 completed games across all categories. Older runs still contribute to records. Leaving or timing out before defeat is an abandonment in either mode, with no completed result. Co-op saves one shopping break per authenticated pair. The lobby host chooses Continue or confirms replacement after both join. Save Game in the pause menu captures the current break, including purchases and remaining break time in both modes. During combat the last successfully saved break is retained. Development commands exclude the run from future saves and results.

**Spectate** follows the solo player's camera target and live HUD. Drag to look around and use Escape for local options or departure. Watching never changes the horde size, readiness, rewards or results. Observers receive no credit. The owner's pause, reconnect and end-of-session transitions apply to the observed view.

A confirmed firing ray turns the model along the short arc in 100 ms, independent of camera or hit timing. Each overhead RELOADING label cycles zero through three dots every 300 ms while authoritative reload is active. Red identifies headshot markers. Funds sit below the wave at top right. Rolls use soft cloth, air and contact layers.

## Task 007A presentation

Each run starts in daylight. Sunset begins at 5 minutes, night at 7, dawn at 13 and the next day at 15. Use the same clock during combat and shopping. Stop the clock when the server pauses or reserves a disconnected seat. Resume the saved time on Continue. Lighting never changes enemy sight, spawns, movement or damage.

The cabin uses amber window lights against a cool forest. Doors are pinned open. Lit window panels remain solid. Teal floor markings identify the shop. Amber and red boss warnings keep their radius, pulsing edge and HUD countdown at all qualities. Green pools and orange fire retain their rims. Presets affect only local rendering.

## Task 007B sound

The forest changes from wind and bird calls to a darker drone and distant calls on the shared sky clock. The pulse recedes in the shop break. Boss waves add a faster rhythm and a warning. Listen for nearby movement, attack windups and impacts. Visual warnings remain available at zero volume. Music and effects are local preferences, including for observers.

## Task 007D.2 presentation

Moonlight preserves silhouettes and the cabin remains a warm landmark. F toggles a local beam without batteries. The darkness override is a rendering fixture only. Weapon reports vary across shots, reload stages follow remaining work and a confirmed transfer ends the sequence. Armor break takes priority over ordinary injury. A nearby pursuing Walker, Runner, Brute, Toxic or Boss can call out between attacks.

English WARLORD calls share one priority slot. First Blood, Headshot, Round Winner, Start and Game Over remain active alongside the nine chain calls. A boss start adds BOSS WAVE and a non-verbal warning over the changing score.

## Provisional tuning

The [wave 1–50 budget model](ECONOMY_007C4.md) flags Nightmare resupply and boss costs, a Hard damage-first advantage and late Easy and Normal surpluses. Verify these in play before tuning. The [0.9.2 comparison](PROJECT_STATUS.md) uses the same prices and rewards.

Keep all numerical gameplay values in configuration as their systems are introduced. Final balance follows playtesting. The mode capacities and feature boundaries above define V1 scope.

| Parameter                                 | Initial proposal                      |
| ----------------------------------------- | ------------------------------------- |
| Good Normal run                           | About 30–45 minutes                   |
| Playable area                             | 73.5 × 73.5 meters                    |
| Starting health / armor / stamina / money | 100 / 50 / 100 / 500 in-game currency |
| Headshot multiplier                       | 1.5× to 3× by weapon                  |
| Levels per upgrade                        | 5                                     |
| Boss interval                             | Every 10 waves                        |
| Active enemies solo / co-op               | 80 / 120                              |
| Intermission                              | 60 seconds                            |
| Downed duration / revive interaction      | 60, 45, 30, 15 / 4 seconds            |
| Respawn penalty                           | 20% of current money                  |
| Solo self-revive price                    | €1,500 / 2,500 / 7,500 / 20,000       |
| Disconnected slot reservation             | 60 seconds                            |

## Performance targets, unverified

- At least 60 FPS at 1080p High on a representative Ryzen 5 7600X, RTX 4060 Ti and 32 GB DDR5 desktop. Aim for 60 FPS at 1440p High where practical.
- Initial authoritative simulation target of 30 Hz. Lightweight shared-VPS operation with application memory below 512 MB.
- Initial compressed asset/download target below 50 MB. These are goals and require later measurement.

## Beyond V1

Potential later work includes registration, login and logout, persistent registered accounts, account-linked statistics and saves, three- and four-player co-op, simultaneous rooms, more maps, weapons, enemies, upgrades and modes, and migration from JSON to a database. None are part of V1.
