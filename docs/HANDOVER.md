# FINAL STAND · Cumulative owner acceptance

## 007D.4.1.3 · Recheck walking on PR #30

[Movement Lab and test procedure](MOVEMENT_007D413.md) · Review 0.9.4.3 against the owner-tested `8a3d4f3`. Keep #29 above #28 and review #30 against #29. Do not merge or deploy.

- [ ] Repeat solo W on Windows Chrome, High, RTX 4060 Ti, 2560×1440 at 144 Hz. On 0.9.4.2 the owner saw catches at 30, 60, 90, 120 and Unlimited (~144 FPS), during active waves and intermission. Compare with the original videos and mark when each catch occurs.
- [ ] Capture 30 s each for straight travel, both diagonals, backward and Shift transitions. Export TXT and JSON before exiting. Compare overlay hidden and diagnostics disabled. Check for knee snaps, toe clearance, silhouette overlap, body bounce and sliding from gameplay and both side views.
- [ ] Repeat stops, turns, doorways, walls, crouch, exhaustion, aiming, firing and reload. Check pause, tab hiding, reconnect, preview teardown, ordinary saves and LAN guest exclusion. Retain all earlier hardware, gameplay, 42 skipped checks and benchmark items below.

## 007D.4.1.2 · Windows movement and pacing review

Compare `fix/movement-frame-pacing-polish` (0.9.4.2) with the owner-tested `1afa314` (0.9.4.1). PR #29 and its dependency #28 remain separate. Use the [isolated local setup](DEV_TOOLS_007D411.md) with a fresh private browser and data directory for each build. Preserve all prior unresolved checks, including the 42 skips. [The synthetic results](MOVEMENT_007D412.md) do not establish physical acceptance.

- [ ] On the same Chrome, RTX 4060 Ti, 2560×1440, 144 Hz, High setup, hold W from spawn without Shift. Watch seconds 1–3 closely, then repeat through both doors with turns for at least 30 s. Compare with the original recording. Check for pauses, snapping, foot sliding and camera jolts.
- [ ] Check diagonals, strafing, backing up, collisions, brief Shift, sprint exhaustion, crouch hold and toggle, ADS, firing, reload, pause, tab restore and reconnect. Repeat with a LAN peer.
- [ ] Compare Unlimited with each target. Verify the saved selection after reload, the live display, benchmark exports and Stop. Repeat Standard on Unlimited under matched conditions. Collect Extended separately.
- [ ] Confirm the chain and timer clear the character, wave and Boss HUD at normal and scaled sizes. Check isolated and repeated damage, armor and critical health. Change graphics during pause and check enemies remain readable in daylight and darkness.

## 007D.4.1.1 Developer Tools and benchmarks

Filip, use the [local checklist](DEV_TOOLS_007D411.md) with a fresh browser session and separate save directory. Confirm a 240-enemy crowd and four Bosses in separate scenarios, then collect Standard and Extended JSON, CSV and text on the Windows GPU. Check Stop, settings restoration, save exclusion and LAN guest restrictions. Compare the same camera, resolution and power settings. The cloud [review footage](visuals/developer/demo.mp4) uses SwiftShader. Physical GPU, two-device LAN and owner acceptance remain pending.

The tooling branch stacks on PR #28. Review both changes separately. Neither merge nor deployment is authorized.

Use [project status](PROJECT_STATUS.md) for verified scope and [supply comparison](ECONOMY_007D1.md) for the model. The owner deferred physical checks. All hardware checklists remain pending. No deployment approval.

## 007D.4.1 Windows GPU and LAN

Hardware review is pending, no earlier than December 19, 2026. Test the reviewed feature commit in a separate clean checkout before accepting it. Back up saves first. Use Node 24, `npm ci`, `npm run build` and `npm start`. Keep personal data and saves outside review evidence. Compare with [software measurements and previews](ENEMY_RENDERING_007D41.md).

Compare **0.9.4.1 main at `a7f2240`** with the feature commit on the same PCs, browser, resolution, settings, wave, route and camera direction. Build each checkout separately and run one server at a time. Use the [two-device setup](QA.md#two-device-windows-lan). Record the commit and any difference in active or visible counts alongside the result.

- [ ] Record Windows, CPU, GPU, driver, browser, native resolution and refresh rate. Enable Settings → Performance display. Log FPS, mean frame time, visible hitches and ping. Use Task Manager or a GPU overlay for CPU and GPU utilization and dedicated GPU memory where available.
- [ ] Start with a cold browser cache. Check the first wave, textures and first attack for stalls. Restart after defeat, return to menu and re-enter with a warm cache. Watch for repeated transfers, missing enemies or lingering bodies.
- [ ] Before using admin commands, continue compatible solo and team saves. Verify inventory, progression, wave and absence of replayed hits or deaths. Disconnect and rejoin a guest, pause and resume, spectate and check host departure. Repeat across two physical devices on private LAN.
- [ ] Try Low, Medium and High in daylight and darkness. Toggle the flashlight with F. Check each gait and foot contact at stops, turns and doorways. Turn away and back mid-attack and mid-fall. Check for popping, frozen poses and missing models at screen edges and in the distance.
- [ ] Check attack anticipation, impact and recovery. Approach and retreat near Brute 1.55 m (1.54 vs 1.56) and Runner 1.10 m (1.09 vs 1.11). Compare apparent hand contact with actual health loss. Treat manual distances as approximate. The [automated Brute check](../tests/enemy-rendering.test.ts) controls separation exactly.
- [ ] Shoot bodies and heads. Check readable Hit reactions, rapid fire, grenades and Stunned under shock. Check critical feedback, last-target outline through walls, loot and chains. Watch simultaneous deaths and the Toxic abdomen contract before collapse. Check the hazard timing, pause during a fall and confirm no fall loops. Compare both clients during attacks, stun and death.
- [ ] In a disposable local run, use `http://localhost:3000/` as solo player or host, then Escape → Admin Area → Set wave. Try wave 10 for Boss warnings, slam and Ordinary coexistence. Applying a command excludes that run from saves and records. Keep the guest on the LAN address. Never proxy local admin.
- [ ] For stress, use Normal wave 15 on each build. It schedules more than either cap. Use the existing Toggle God Mode for each player if needed and let spawns accumulate without shooting. Check 80 active in Singleplayer and 120 active in two-player CO-OP. Look across the crowd and turn slowly. On the game canvas, `snapshot.confirmed.enemies.length` counts active enemies and `snapshot.renderedEnemies` counts submitted bodies, including falls. Record actual peaks even if the caps or full visibility cannot be reached.
- [ ] Sustain busy waves and repeat scene exit, restart, preset changes and reconnect. Record frame pacing, worst stalls, CPU and GPU load, persistent memory growth, context loss and LAN instability on both machines. Record duration and reproduction steps for each regression.
- [ ] Stop the built server and use `npm run dev` locally. Visit `/tests/enemies.html` for all eight variants. Inspect each Elite's crimson eyes at night with and without the beam. Review all seven clips. Elites are fixture-only. Return to the built server for gameplay.

## Windows update

After merge, stop the server. Keep a backup of the private data directory. In a clean checkout with Node 24, use PowerShell.

```powershell
git switch main
git pull --ff-only origin main
npm ci
npm run build
npm start
```

Open http://localhost:3000/ in the original browser profile. Use the same hostname as the original save. For loopback IP saves use http://127.0.0.1:3000/. For LAN testing use the earlier [LAN instructions](QA.md#two-device-windows-lan) with a private network and the host playing through loopback. Skip the historical password setup. Never proxy a local build. Hosted service requires [production mode](DEPLOYMENT.md).

## 0.9.4.1 checklist

- [ ] Compare native Low and High on a busy wave, solo and over LAN. Record GPU, resolution, refresh rate, frame time and ping while strafing, turning quickly and collecting drops. Check doorway occlusion, darkness, nearby label priority and crosshair clearance.
- [ ] Check simultaneous effects, chain totals and countdowns through refresh, pause, recovery and teammate follow. Compare with the [software measurements](HUD_007D31.md).

## 0.9.2 checklist

- [ ] Continue an existing solo save and a two-player save. Check owner, timer, funds, weapons, upgrades and ammunition before and after reload. Purchase, pause immediately, save and restore.
- [ ] Hold W for ten seconds at the highest native refresh rate. Look at both feet after the first metre. Repeat with brief Shift and Ctrl taps, then A, D, S, diagonals, C toggle and held Ctrl. Try aiming, shooting, reloading, sliding along cover, pause, reconnect and watching a teammate.
- [ ] If the glitch returns, record a short full-body clip, keys, mode, browser, refresh rate, preset, FPS, frame time and ping. Compare a capped rate on the same path.
- [ ] Check semi-auto presses and one-second standing reload. Compare a moving reload, upgrades, remaining ammo, label and completion sound.
- [ ] Check red edges, clear crosshair, armor break, low health and the animated final outline through the cabin. Turn away for the cue and eliminate the target.
- [ ] Confirm solo self-revive before testing final death. Check immediate loss of control, visible fall, fixed camera, delayed results and one record. Verify CO-OP rescue and spectating separately.
- [ ] Open Escape → Admin Area on localhost in solo and hosted CO-OP. Confirm guests cannot access it. Opening alone must allow normal saves. Use a disposable run for commands and confirm modified runs cannot save or record results.
- [ ] Check ordinary health and damage on all four difficulties. Compare Normal bosses on waves 10, 20 and 50 at 5,000, 6,250 and 10,000 HP. Watch Nightmare resupply around wave 10 and late cash balances.

## 0.9.3 checklist

- [ ] Compare all six weapons, rapid fire from two players, reload speed while moving, interruptions and low magazines. Check armor, head hits and incoming damage at a safe listening level.
- [ ] Listen across several forest loops and a sky transition. Check nearby infected, announcer intelligibility, English kill calls and one boss opening through pause, spectating and recovery. Try channel sliders and mute.
- [ ] Compare night silhouettes, F on/off at cover and the cabin shop on native Low and High. Repeat a busy wave over LAN and note GPU, frame time, latency and any audio interruption.

## 0.9.3.1 checklist

- [ ] Judge VoiceBosch delivery and clarity against rapid fire and music on speakers and headphones. Compare Interface volume and mute. Check the non-verbal boss transition against the visual warning.
- [ ] Test solo and CO-OP starts, personal First Blood, headshot spacing, rapid chain interruptions and Round Winner. Check Continue, pause, reconnect and spectating for repeats. Confirm Game Over only on final defeat after rescue or self-revive opportunities.

## 0.9.4 checklist

- [ ] Compare labels in daylight and darkness at every preset. Check full packs, two-player races, actual credits, seven simultaneous timers and spectator readability.
- [ ] Try exhausted dodge, empty and reloading guns, upgraded automatic fire, grenade burns and bosses. Check pause, rescue, death, reconnect and disk Continue.
- [ ] Listen for ascending calls through ten. Check 4 and 6 second deadlines, x15, total versus last increment and the non-verbal boss warning.
- [ ] Let both solo and LAN breaks expire while shopping. Reopen during restart, vote separately, cycle Q/E and try mouse, Escape and B. Note late-wave funds and refill shortages for 0.9.9.

| Kills | Call         | Cumulative bonus (EUR) |
| ----: | ------------ | ---------------------: |
|     2 | DOUBLE KILL  |                      5 |
|     3 | TRIPLE KILL  |                     10 |
|     4 | ELIMINATION  |                     15 |
|     5 | DOMINATING   |                     20 |
|     6 | RAMPAGE      |                     25 |
|     7 | UNSTOPPABLE  |                     30 |
|     8 | ANNIHILATION |                     40 |
|     9 | ERADICATION  |                     50 |
|    10 | FINAL STAND  |                     60 |

Each additional kill after ten adds 2 EUR. Target Locked, Last Man Standing, Objective Completed, Mission Failed, Mission Accomplished and Target Secured remain reserved for future wave events, challenges, bounty, supply and CO-OP mechanics. No triggers are assigned.
