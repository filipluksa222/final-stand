# Changelog

For every release update the bilingual player history in `src/client/ui/releases.ts` alongside this technical log. Keep the latest version first, match package and shared versions, check both menu languages, include player-visible changes only and verify narrow-screen navigation.

## 0.9.4.3 — Player locomotion and diagnostics

- Rework swing, ankle pitch and pelvis travel while preserving movement rules and gait progression. Expand the replay to project the visible boot geometry and joints. Physical acceptance remains pending.
- Add the [Player Movement Lab](MOVEMENT_007D413.md) to authorized local Developer Tools with live diagnostics, bounded sample exports and an isolated animation viewer. Correct the earlier movement table formatting.

## 0.9.4.2 — Movement, frame pacing and visual polish

- Stagger boot reversals and match planted travel to displayed displacement. Keep existing cadence, simulation and camera rules.
- Add a persistent, localized FPS limit and include the request in benchmark reports. Unlimited is the default.
- Center kill chains at 23% height and fade damage feedback over 500 ms. Preserve shared enemy geometry across presets. See [measurements and remaining checks](MOVEMENT_007D412.md).

## 0.9.4.1 — HUD and loot performance

- Check label fit before tracing cover. Limit the exact trace to solids touching the sightline’s horizontal bounds. Preserve the 18 m range, near-first placement and three offsets.
- Skip unchanged timer text, progress and chain formatting. Keep server timing, protocol 13 and schemas 1 / 3 / 2. See [measurements and limitations](HUD_007D31.md).

## 0.9.4 — Loot, power-ups and kill chains

- Replace ordinary drops with [14 weighted outcomes](GAME_DESIGN.md#equipment-and-loot), server pickup receipts, labels and seven personal effects with combat clocks. Keep guaranteed boss loot separate.
- Extend personal chains to four seconds or six after a sniper kill. Pay incremental bonuses immediately. Enable six more recorded calls through FINAL STAND with one priority slot.
- Allow a full minute to shop. Hold at zero while shopping, restart after three seconds and support Q/E wrapping. Opening the shop withdraws a vote. Ready closes that seat's shop.
- Require protocol 13. Validate optional remaining effects in solo v3 and team v2. Retain profile v1 and legacy timers. See [measurements and limitations](PROBES_007D3.md).

## 0.9.3.1 — WARLORD announcer

- Replace all eleven Flite clips with eight active and twelve reserved [VoiceBosch recordings](../THIRD_PARTY_NOTICES.md). Keep reserved audio outside the runtime bank. Rename the Multi Kill HUD call to Elimination.
- Gate Start on fresh admission, First Blood on a personal elimination and cumulative score, and Headshot on confirmed head kills eight active seconds apart. Round Winner and Game Over follow confirmed phase transitions.
- Share one priority slot with a 2.26-second procedural boss impact and rising warning. Keep the visual warning, music timing, voice limits, chain rules, protocol and saves unchanged.

## 0.9.3 — Audio & Horror Atmosphere

- Serve 27 [licensed clips](../THIRD_PARTY_NOTICES.md) locally. Predict the first eligible shot, match its acknowledgement and play remote reports with spatial attenuation. Tie mechanical cuts to reload progress and confirmed transfers.
- Prioritize four spoken cues, show BOSS WAVE and mix a heavy warning into the boss opening. Rework hit feedback, infected calls, forest seams and music transitions.
- Reduce night fill and moonlight, aim the F beam against world solids and test a dormant darkness override. No Blackout event or chain changes. Protocol 12 and schemas 1 / 3 / 2 remain unchanged.

## 0.9.2 — Core Gameplay & Movement Fix

- Base footwork on displayed travel and blend transitions. Physical high-refresh acceptance remains open.
- Enable Admin Area for direct local hosts in pause. Keep modified runs out of saves and results.
- Reduce enemy HP, separate damage growth, raise Hard and Nightmare damage, and set pistol cadence to 275 RPM with one-second base reloads. Preserve old in-progress reloads and protocol 12 with schemas 1 / 3 / 2.
- Animate final solo defeat before results, increase damage feedback and outline the last enemy through cover. See [verification](PROJECT_STATUS.md).

## 0.9.1 — Integrated QA and technical release candidate

- Preserve same-tick purchases and transfers on manual intermission saves. Keep protocol 12 and schemas 1 / 3 / 2 for profile, solo and team.
- Reject data directories resolving into static content before cleanup and persistence. Verify production admin isolation.
- Reuse A* work arrays and approach goals and skip distant separation candidates. Average seeded update time fell 16% solo and 19% paired. Solo tail times rose in these samples. See [measurements](PERFORMANCE_007C4.md).
- Add [wave budgets](ECONOMY_007C4.md), [owner acceptance](RELEASE_0.9.1.md) and [deployment prerequisites](DEPLOYMENT.md). No gameplay tuning or deployment.

## 0.9.1-alpha.3 — World, Audio, Combat Polish & Player Experience

- Expanded the shared arena by 50.06%, rebuilt the cabin and reduced the interaction circle by about half. Added safe restore placement for obstructed saved positions. Profile 1, solo 3 and team 2 remain current.
- Raised simultaneous limits to 80 solo and 120 CO-OP, including bosses. Updated navigation, collision queries, shoulder camera clearance, instancing and effect limits. Preserved wave totals, progression and reward rules.
- Protocol 12 synchronizes the new map and confirmed hit, magazine and elimination details. Added streak cues, tracers, short falls, blood, health and armor warnings, adjustable shake and a last-enemy marker.
- Redesigned procedural weapons, movement, ambience, phase music and menu sounds. Kept Croatian for pre-game screens, added bilingual player history and standardized gameplay on English.
- See [measurements and remaining risks](PERFORMANCE_007C3.md) and the [combined owner checklist](PLAYTEST_007C2_007C3.md).

## 0.9.1-alpha.2 — Economy, Progression & Movement Refinement

- Added strafing, backward movement, directional animations, C toggle alongside Ctrl, 100 ms firing turns, animated reload labels, red headshot markers and localized euro amounts.
- Added a six-tab shop with wave locks, live combat prices, stored primaries, magazine and grenade quantities, partial armor packs and 155 upgrade purchases. Reduced rewards and ordinary loot. See [prices and rules](GAME_DESIGN.md#cabin-economy).
- Added linear enemy scaling, multi-boss waves with independent warnings and guaranteed loot, larger frag and shock radii, delayed solo self-revive and a 30-second break with a wave summary.
- Protocol 11 requires matching builds. Solo v3 and team v2 checkpoints preserve all weapons, upgrades and time left. Compatible solo v2 and team v1 saves remain readable. Profile format stays at v1.
- Added [movement, balance and performance evidence](QA.md#007c2-local-evidence). Owner hardware and the spontaneous LAN disconnect still need field evidence.

## 0.9.1-alpha.1.1 — CO-OP Playtest Refinement & Stability

- Added one atomic checkpoint per two-profile team, Continue, manual intermission saves and localized feedback. Protocol 10 requires matching builds. Solo checkpoint schema 2 remains supported.
- Added bounded seat recovery, sanitized diagnostics, revive edge filtering, shared spectator interpolation, smoother correction and firing turns, overhead reload labels and softer roll audio.
- Reduced angular recoil by 20% for SMG and 33% for AR and LMG. Shotgun now deals 8 × 16 base damage. Added grenade teammate damage on Hard and Nightmare, capacity-delta refills on Easy and Normal, and bleed-out timers of 60 / 45 / 30 / 15 seconds.
- Added an opt-in development host menu. Modified runs cannot write saves or results. See [LAN QA](QA.md#two-device-windows-lan).

## 0.9.1-alpha.1 — Movement & Gunplay (unreleased)

- Smoothed local presentation after prediction corrections. Added hold-to-crouch, difficulty-based stamina recovery and an optional localized FPS, ping and frame-time display.
- Added server-controlled recoil, bloom, falloff, variable damage, individual head multipliers, impact reactions and sniper instant kills. Updated [weapon tuning](GAME_DESIGN.md#movement-and-gunplay), reload and switch times, LMG handling, life steal and starting reserves.
- Protocol 9 requires matching builds. Checkpoint v2 preserves fractional reload and equip progress. Profile v1 remains valid. A 0.9.0 save stays intact until a confirmed fresh solo start. No automatic migration.
- Added [reproducible probes and owner checks](QA.md). No new dependencies, rate changes or enemy cap changes.

## 0.9.0 — Audio, Optimization & QA (unreleased)

- PR #15 isolates the browser visit across the checkpoint server restart while retaining the profile cookie.
- Hotfix 007B fixes Windows profile creation and updates while retaining Linux directory sync. Existing profile documents require no migration.
- Added original synthesized sounds, spatial effects, day/night ambience, adaptive music and persistent English and Croatian audio controls.
- Batched cabin lights and reduced enemy pose work and HUD mutations. Added optional local performance sampling, resource probes and a [Windows test guide](QA.md).
- Includes the automatic-fire recovery fix from main. Retains protocol 8, schema 1, all presets, gameplay tuning and the existing dependency set.

## 0.9.0-alpha.1 — Visual Overhaul (unreleased)

- Reworked the forest, cabin and station with local procedural geometry. Added a tick-driven day, sunset, night and dawn cycle.
- Updated character poses, all five horde silhouettes, equipment, pickups, bounded combat effects and warning cues.
- Added Low, Medium and High graphics preferences, localized loading feedback and a more compact HUD. Find the control list under Pause.
- Added Chromium captures, an optional rendering probe and tests for quality settings, lighting, geometry and resource limits. Retained protocol 8, existing saves, server rates and dependencies.

## 0.6.0 — Singleplayer & Persistence (unreleased)

- Added anonymous HttpOnly profile credentials and protocol 8. Reconnecting binds the live ticket to the verified owner.
- Save solo progress after each wave reward. Continue with the same difficulty and inventory, or confirm a fresh start. Show localized save feedback and recovery errors.
- Store validated, atomic JSON documents with private records by mode and difficulty and 20 recent completed results. Co-op saves results only.
- Added read-only solo observation, local camera controls, bilingual menus, isolated restart and failure tests and optional performance probes. No dependency or CI topology changes.

## 0.5.0 — Upgrades & Equipment (unreleased)

- Completed Weapons & Economy with ten five-level upgrades, grenades, proximity drops and solo self-revive.
- Extended the English and Croatian cabin store, HUD and results. Added firearm accuracy, death and self-revive counters.
- Protocol 7 restores run equipment, active throws, fire and loot. Damage sources share kill and assist processing. Movement prediction replays with confirmed levels.
- Extended deterministic, Socket.IO and Chromium checks and optional load probes. No dependency or CI topology changes. Persistence remains in Task 006.

## 0.5.0-alpha.1 — Weapons & Economy Foundation (unreleased)

- Added five replaceable primaries, independent ammo, held fire, pellet hits, melee and procedural character equipment.
- Added the bilingual cabin store, purchases, transfers, assist and wave credits, funds HUD and Tab statistics.
- Replaced automatic refills and free respawns with paid supplies and a post-reward respawn penalty.
- Protocol 6 includes equipment, earnings, transactions and trigger updates. No dependency changes.

## 0.4.0 — Complete Horde Survival (unreleased)

- Added Runners, Brutes, Toxics and recurring Bosses, with shared navigation, procedural models, attack warnings and temporary toxic pools.
- Enabled four server-owned difficulties in both modes and slowed the temporary spawn cadence to one per second.
- Added co-op downing, hold-to-revive, bleed-out, survivor observation, free wave-clear returns and bilingual status and result updates.
- Protocol 5 includes the solo preset, rescue input and state, boss timing and hazards. Reconnecting restores the complete simulation.
- Extended deterministic, Socket.IO and real Chromium coverage and the optional mixed-horde benchmark. Dependencies and CI topology are unchanged.

## 0.4.0-alpha.2 — Horde Gameplay (unreleased)

- Replaced practice stations with server-owned Walkers, bounded A* navigation, attacks and authoritative kill attribution.
- Added endless solo and co-op waves, 20-second intermissions, separate Ready votes, prototype supplies, player deaths, wave-clear respawns and run-local results.
- Added original instanced Walker animation, blood effects and English and Croatian survival UI.
- Protocol 4 carries living enemies and run state. Phase changes and confirmed hits use reliable delivery. Combat observation age now allows one snapshot interval for sampling.
- Extended deterministic, Socket.IO and isolated Chromium checks and added an optional 60-Walker loopback benchmark. No new dependencies or CI jobs.

## 0.4.0-alpha.1 — Combat Foundation (unreleased)

- Added the server-owned starter pistol, hitscan, finite ammunition, manual and automatic reload and independent armor damage rules for both modes.
- Added three temporary training targets, shared hit results, procedural pistol animations, effects and a bilingual combat HUD.
- Bumped the protocol to 3. Combat state survives pauses and reconnects. One-shot events stay out of recovery frames.
- Extended simulation, real socket and Chromium coverage without new dependencies. Tasks 004B and 004C cover horde gameplay and milestone completion.

## 0.3.0 — Multiplayer Foundation (unreleased)

- Enabled bilingual two-player lobbies, remembered names, host difficulty, readiness, scene loading and a synchronized countdown.
- Moved solo and co-op onto the same authoritative 30 Hz server simulation. Protocol 2 adds sequenced inputs, acknowledgements and disposable snapshots.
- Added local prediction, remote interpolation, teammate markers, distinct character colors and measured round-trip time.
- Added global pause, coordinated resume, 60-second slot recovery and explicit session exit.
- Added deterministic lifecycle and synchronization checks, real socket coverage and a two-context Chromium workflow. No new dependencies.

## 0.2.0 — Playable Character (unreleased)

- Enabled a local Singleplayer prototype with an animated character, forest obstacles, a two-entrance cabin, a shoulder camera and a flashlight.
- Added shared fixed-step movement, collision, stamina, sprint and dodge rules.
- Added a bilingual HUD, pause and resume controls, camera settings, fullscreen and local preferences.
- Added deterministic movement tests, production Chromium coverage and cancellation of outdated CI runs for the same PR.
- Kept combat and networked movement outside the prototype.

## 0.1.0 — Project Foundation (unreleased)

- Added an English and Croatian desktop menu, live connection state and clearly disabled future options.
- Added a procedural Forest Cabin preview with WebGL fallback.
- Added a Node HTTP health endpoint, protocol negotiation over Socket.IO and shared configuration.
- Added reproducible installation, local builds, unit, integration and browser tests, GitHub Actions configuration and design documentation.
