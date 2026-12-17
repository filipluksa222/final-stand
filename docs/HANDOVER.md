# Tasks 007D.1, 007D.2, 007D.2.1, 007D.3 and 007D.3.1 · Cumulative owner acceptance

Use [project status](PROJECT_STATUS.md) for verified scope and [supply comparison](ECONOMY_007D1.md) for the model. The owner deferred physical checks. All hardware checklists remain pending. No deployment approval.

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
