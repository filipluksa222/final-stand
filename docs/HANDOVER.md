# Tasks 007D.1 and 007D.2 · Cumulative owner acceptance

Use [project status](PROJECT_STATUS.md) for verified scope and [supply comparison](ECONOMY_007D1.md) for the model. The owner deferred physical checks. Both sets remain pending. No deployment approval.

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
- [ ] Listen across several forest loops and a sky transition. Check nearby infected, radio intelligibility, English kill calls and one boss opening through pause, spectating and recovery. Try channel sliders and mute.
- [ ] Compare night silhouettes, F on/off at cover and the cabin shop on native Low and High. Repeat a busy wave over LAN and note GPU, frame time, latency and any audio interruption.
