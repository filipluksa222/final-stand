# FINAL STAND · Combined Windows LAN playtest

0.9.1 · Tasks 007C.2 and 007C.3 · **Owner test pending**

Use the [0.9.1 acceptance list](RELEASE_0.9.1.md) to guide one combined playtest after delivery. Leave untested boxes blank. For failures record wave, role, time, expected and actual behavior. [Automated measurements](PERFORMANCE_007C4.md) are separate. Complete ordinary saves and restarts **before** any admin changes. Continue existing saves before confirming a replacement.

## Update the host

Press Ctrl+C in the old server window and wait for shutdown. Use PowerShell with Node 24. Stop on any error or unexpected working tree change. Keep the same data directory. If the previous host overrode the QA path below, substitute its actual path before backup and startup. The copy stays outside the checkout and may contain private data.

```powershell
Set-Location 'C:\Users\FilipPC\Projects\final-stand'
git status --short --branch
if (git status --porcelain) { throw 'Review local changes before updating' }
$env:DATA_DIR = Join-Path $PWD 'data\qa'
if (Test-Path -LiteralPath $env:DATA_DIR) {
  $backup = Join-Path $env:LOCALAPPDATA ("FinalStand-QA-" + (Get-Date -Format yyyyMMdd-HHmmss))
  Copy-Item -LiteralPath $env:DATA_DIR -Destination $backup -Recurse -ErrorAction Stop
  Write-Output $backup
}
git fetch origin main
git switch main
$before = git rev-parse HEAD
git pull --ff-only origin main
git rev-parse HEAD
node --version
git diff $before HEAD -- package.json package-lock.json
```

If expecting saves and the folder is missing, find the previous DATA_DIR before proceeding. Reuse a working install for the version-only package changes from 007C.3. Run `npm.cmd ci` if node_modules is missing, dependencies are incomplete or dependency versions changed.

```powershell
if (!(Test-Path node_modules)) { npm.cmd ci }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
$env:HOST = '0.0.0.0'
$env:PORT = '3000'
$env:FINAL_STAND_DIAGNOSTICS = '1'
$env:FINAL_STAND_DEV_ADMIN = '0'
ipconfig
npm.cmd start
```

Keep the existing trusted private LAN firewall configuration. Do not expose port 3000 publicly. In a second host PowerShell window check for ok, 0.9.1 and protocol 12, then open the host browser.

```powershell
Invoke-RestMethod 'http://localhost:3000/health'
Start-Process 'http://localhost:3000/?perf=1'
```

On the guest, enter the host's active LAN IPv4 from ipconfig when prompted.

```powershell
$lanHost = Read-Host 'Host LAN IPv4 or previous server hostname'
Start-Process "http://${lanHost}:3000/?perf=1"
```

Use each person's original browser profile and exact server hostname for the ownership cookie. If different from the defaults above, open the previous address in that profile. Avoid private windows for real saves. Choose **CO-OP** on the host first, then the guest. Continue with the same pair or use disposable profiles for a new run. Both players click Ready. For restarts use Ctrl+C, wait and run `npm.cmd start` in the same shell.

## Evidence and known issues

- [ ] From idle hold W for one second, add Shift for 130 ms and keep W down until 2.2 s. Repeat immediately after spawn, pause and reconnect, in open ground, by trunks, walls and rocks. Compare feet, body displacement and camera motion in recordings from both devices. Note stalls before and after the tap, frame time, input gaps, acknowledgement age and whether a surface blocked movement. The original periodic stop remains unconfirmed.
- [ ] Hold E within 2.5 m and clear sight for four seconds. If either seat disconnects unexpectedly, capture both clocks, roles, wave, rescue progress, browser history below and matching sanitized server Connection lines before reloading. Let automatic recovery run within 60 seconds. Record seat, ammo and progress on return. The original disconnect cause remains unknown.
- [ ] In each active tab enable Performance display. Inspect these in DevTools during the issue. Keep only relevant timing and position fields. Remove IDs, names and network addresses. Never send cookies, tickets, headers, passwords or storage dumps.

```js
window.connectionHistory;
document.querySelector("#game canvas")?.metrics;
document.querySelector("#game canvas")?.snapshot;
```

Use the [QA sampling script](QA.md) for longer observations. Render pacing, sound balance, difficult waves and LAN behavior need physical measurements. A brief stall can hide transient cues. Look for crowd bunching at doors and record the slowest scene.

## Optional development Admin Menu after save checks

Leave NODE_ENV unset for this local development option. Use only on a trusted isolated LAN, directly connected to the local HTTP server. HTTP traffic is unencrypted. Never reuse a personal password. Keep this off public servers. Stop the previous process and run these commands in the same host PowerShell window. Enter a temporary development password at the masked prompt. No password goes into a tracked file or shell command.

```powershell
$env:FINAL_STAND_DEV_ADMIN = "1"
$env:FINAL_STAND_DEV_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "Development password" -AsSecureString)).Password
try {
  npm.cmd start
} finally {
  Remove-Item Env:FINAL_STAND_DEV_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:FINAL_STAND_DEV_ADMIN -ErrorAction SilentlyContinue
}
```

The host opens Escape → Admin Menu at bottom right. Authenticate, select a player, add 1–100,000 currency, restore HP or armor, refill every owned weapon or toggle God Mode. Skip advances an active wave without rewards. Set Wave accepts 1–100. The first successful change disables future saves and records for the run. Confirm guests and observers have no entry and reconnect requires reauthentication. Five attempts per minute are allowed. Stop with Ctrl+C and restart normally for ordinary play.

## CHECKLIST A — 007C.2 Economy & Progression

### Movement

Expect continuous steps unless blocked, sprint while eligible, unchanged facing on strafes and smooth remote and spectator tracking.

- [ ] Hold W continuously from idle.
- [ ] Briefly tap Shift while holding W.
- [ ] Check whether walking interruptions remain.
- [ ] Compare character movement and camera movement.
- [ ] Check movement near trees and rocks.
- [ ] Check movement inside the cabin.
- [ ] Check forward walking.
- [ ] Check backward walking.
- [ ] Check left/right strafing.
- [ ] Check diagonal movement.
- [ ] Check backward sprinting.
- [ ] Check lateral sprinting.
- [ ] Check Ctrl hold crouch.
- [ ] Check C toggle crouch.
- [ ] Check dodge.
- [ ] Check remote player movement.
- [ ] Check spectator movement smoothness.

### Combat

Use short bursts and compare aimed, moving and crouched handling. Both reload labels should follow progress and disappear on cancel.

- [ ] Test the 100 ms firing turn.
- [ ] Test all six firearms.
- [ ] Test SMG recoil.
- [ ] Test Assault Rifle recoil.
- [ ] Test LMG recoil.
- [ ] Test shotgun damage.
- [ ] Test red headshot hitmarker.
- [ ] Test animated RELOADING indicators.
- [ ] Test dynamic reload penalties.
- [ ] Test weapon switching.
- [ ] Test overhead teammate reload indicators.

### Economy

Start a fresh run per difficulty. Compare the [price and reward tables](GAME_DESIGN.md) with receipts. Expect a 25% combat premium and balanced transfer totals.

- [ ] Confirm 500 starting funds.
- [ ] Confirm euro formatting.
- [ ] Check upper-right Funds display.
- [ ] Test Easy opening economy.
- [ ] Test Normal opening economy.
- [ ] Test Hard opening economy.
- [ ] Test Nightmare opening economy.
- [ ] Evaluate pistol ammunition pressure.
- [ ] Evaluate practical SMG purchase timing.
- [ ] Evaluate weapon magazine prices.
- [ ] Verify weapon unlock requirements.
- [ ] Verify difficulty pricing.
- [ ] Verify active-wave surcharge.
- [ ] Verify kill rewards.
- [ ] Verify wave rewards.
- [ ] Verify loot frequency.
- [ ] Verify player money transfers.

### Shop and progression

Photograph counts before swapping away and back. Expect exact ammo, no free refill and Tier II only in the break after the matching fifth Tier I level.

- [ ] Test all six shop tabs.
- [ ] Purchase multiple primary weapons.
- [ ] Switch between previously owned weapons.
- [ ] Verify independent magazine ammunition.
- [ ] Verify independent reserve ammunition.
- [ ] Verify no free ammo from switching.
- [ ] Test bulk ammunition purchase.
- [ ] Test bulk grenade purchase.
- [ ] Test partial armor packs.
- [ ] Test health purchases.
- [ ] Test Tier I upgrades.
- [ ] Test weapon-specific reserve upgrades.
- [ ] Test Tier II prerequisite unlocks.
- [ ] Test Tier II intermission restrictions.
- [ ] Test upgrade effect stacking.
- [ ] Test Easy/Normal HP and armor refill.
- [ ] Test Hard/Nightmare capacity-only upgrades.

### Waves and enemies

Expect one boss on waves 10 and 20, two on 30 and three on 50. Only Hard and Nightmare allow grenade damage to a teammate.

- [ ] Evaluate ordinary enemy HP scaling.
- [ ] Evaluate ordinary enemy damage scaling.
- [ ] Test 30-second intermission.
- [ ] Test intermission skip.
- [ ] Test wave summary.
- [ ] Test wave 10 boss.
- [ ] Test wave 20 boss.
- [ ] Test wave 30 multiple bosses.
- [ ] Test wave 50 boss progression.
- [ ] Evaluate boss damage.
- [ ] Evaluate boss ammunition pressure.
- [ ] Evaluate boss headshot resistance.
- [ ] Verify guaranteed boss loot.
- [ ] Test frag damage and radius.
- [ ] Test shock grenade radius.
- [ ] Test difficulty-based grenade friendly fire.
- [ ] Test solo three-second self-revive.

### Persistence

Record both inventories and balances in the break. Continue after restart, compare by player and confirm one payout. Active combat rolls back to the saved boundary.

- [ ] Save singleplayer progress.
- [ ] Restart server and Continue.
- [ ] Verify complete owned weapon inventory.
- [ ] Verify exact weapon ammunition.
- [ ] Verify upgrade levels.
- [ ] Verify wallet and grenade inventory.
- [ ] Save CO-OP progress.
- [ ] Verify autosave after a completed wave.
- [ ] Verify manual save during intermission.
- [ ] Immediately after Continue, buy supplies and pause to save. Repeat with a team transfer. After restart compare quantities and both balances.
- [ ] Verify active-combat save explanation.
- [ ] Restart server.
- [ ] Continue with the same two players.
- [ ] Test reversed joining order.
- [ ] Verify both players' saved inventories.
- [ ] Verify no duplicate wave rewards.

## CHECKLIST B — 007C.3 World & Combat Polish

### World

Cross both doors and side rooms, draw enemies through and approach the kiosk from different angles. Expect clear routes, solid rocks and shop access within 1.87 m of the mat center.

- [ ] Inspect expanded forest arena.
- [ ] Evaluate map size.
- [ ] Evaluate open combat spaces.
- [ ] Evaluate tree placement.
- [ ] Evaluate large rock formations.
- [ ] Inspect redesigned cabin.
- [ ] Inspect all interior rooms.
- [ ] Test both cabin entrances.
- [ ] Test movement through interior corridors.
- [ ] Check enemy navigation inside the house.
- [ ] Check camera behavior inside the house.
- [ ] Check camera behavior near obstacles.
- [ ] Check reduced shop interaction area.
- [ ] Check shop accessibility during combat.
- [ ] Check restored player spawn safety.

### Audio

Compare near and distant fire, last 15% of each magazine, canceled reloads and phase changes. Expect distinct cues without repeated clicks or music stacking. Pause, mute and reconnect should silence old voices.

- [ ] Evaluate pistol firing sound.
- [ ] Evaluate SMG firing sound.
- [ ] Evaluate shotgun firing sound.
- [ ] Evaluate Assault Rifle firing sound.
- [ ] Evaluate LMG firing sound.
- [ ] Evaluate sniper firing sound.
- [ ] Evaluate melee sound.
- [ ] Evaluate reload sounds.
- [ ] Evaluate weapon switching sounds.
- [ ] Evaluate low-ammunition firing sound.
- [ ] Evaluate dodge sound.
- [ ] Evaluate footsteps.
- [ ] Evaluate headshot sound.
- [ ] Evaluate elimination sound.
- [ ] Evaluate multi-kill announcements.
- [ ] Evaluate armor-break sound.
- [ ] Evaluate low-health heartbeat.
- [ ] Evaluate wave-start cue.
- [ ] Evaluate menu click sound.
- [ ] Evaluate daytime forest ambience.
- [ ] Evaluate nighttime horror ambience.
- [ ] Evaluate intermission music.
- [ ] Evaluate active-wave music.
- [ ] Evaluate boss music.
- [ ] Check audio volume controls.
- [ ] Check mute behavior.

### Combat feedback

Chain kills at gaps of at most three seconds, then wait longer to reset. Expect 2 / 3 / 4+ labels and unchanged rewards. Isolated stains should disappear at 30 s. The last enemy uses a through-cover ring and edge marker only when spawns are exhausted. Set shake to zero to disable it.

- [ ] Check ordinary hit feedback.
- [ ] Check critical hit feedback.
- [ ] Check headshot feedback.
- [ ] Check headshot elimination feedback.
- [ ] Check damage number readability.
- [ ] Check Double Kill.
- [ ] Check Triple Kill.
- [ ] Check Multi Kill.
- [ ] Verify no extra multi-kill money.
- [ ] Check increased blood effects.
- [ ] Check ground blood decals.
- [ ] Verify decal expiration.
- [ ] Check enemy death animations.
- [ ] Check bullet tracers.
- [ ] Check environment impacts.
- [ ] Check red incoming-damage effect.
- [ ] Check critical-health vignette.
- [ ] Check armor-break notification.
- [ ] Check grenade selection highlight.
- [ ] Check adjustable camera shake.
- [ ] Check last enemy location marker.
- [ ] Check last enemy outline.

### Horde performance

Use a separate admin run for late waves. Let spawns accumulate to 80 solo or 120 together including bosses. Compare presets and watch paths, timing and cleanup after exit.

- [ ] Test high enemy counts in singleplayer.
- [ ] Test high enemy counts in CO-OP.
- [ ] Test multiple bosses.
- [ ] Test simultaneous grenade effects.
- [ ] Observe large-wave frame pacing.
- [ ] Observe navigation behavior.
- [ ] Observe enemy crowd movement.
- [ ] Check for enemy pathfinding failures.
- [ ] Check for visible rendering issues.

### Language and menus

Switch languages, open and scroll the history from 0.1.0 to 0.9.1, play and return. Expect č ć đ š ž and uppercase equivalents, English in every live screen and restored menu language.

- [ ] Test English main menu.
- [ ] Test Croatian main menu.
- [ ] Check Croatian characters.
- [ ] Check Made by LuXa signature.
- [ ] Check visible current version.
- [ ] Open English player changelog.
- [ ] Open Croatian player changelog.
- [ ] Check historical release entries.
- [ ] Check latest release entry.
- [ ] Check changelog navigation.
- [ ] Start gameplay from English main menu.
- [ ] Verify English-only in-game interface.
- [ ] Start gameplay from Croatian main menu.
- [ ] Verify English-only in-game interface.
- [ ] Verify English-only shop.
- [ ] Verify English-only pause menu.
- [ ] Verify English-only Admin Menu.
- [ ] Return to Croatian main menu.
- [ ] Verify stored language preference.

## CHECKLIST C — Combined Regression Checks

Expect half HP and two seconds of protection after a completed rescue. Release or cover must interrupt progress. Reconnect preserves the seat. A successful admin change must block later saves and records for that run.

- [ ] Complete an ordinary CO-OP revive.
- [ ] Check for unexpected revive disconnect.
- [ ] Interrupt a revive.
- [ ] Test automatic reconnect without F5.
- [ ] Verify original player seat restoration.
- [ ] Test spectator after player death.
- [ ] Test singleplayer Save and Continue.
- [ ] Test CO-OP Save and Continue.
- [ ] Verify no lost owned weapons.
- [ ] Verify no lost upgrades.
- [ ] Verify no duplicated rewards.
- [ ] Verify Admin Menu authentication.
- [ ] Test admin funds.
- [ ] Test admin health and armor.
- [ ] Test admin ammunition.
- [ ] Test God Mode.
- [ ] Test Skip Wave.
- [ ] Test Set Wave.
- [ ] Verify cheated run isolation.
- [ ] Verify ordinary saves remain unaffected.
- [ ] Verify restart and shutdown behavior.

## CHECKLIST D — Hardware Observations

Record host and guest separately for each preset and resolution.

- [ ] Host computer specification __________
- [ ] Guest computer specification __________
- [ ] Graphics preset __________
- [ ] Display resolution __________
- [ ] FPS cap __________
- [ ] Typical FPS __________
- [ ] Lowest observed FPS __________
- [ ] Typical frame time __________
- [ ] LAN ping __________
- [ ] Active enemy count __________
- [ ] Current wave __________
- [ ] Current difficulty __________
- [ ] Movement glitches __________
- [ ] Camera glitches __________
- [ ] Audio issues __________
- [ ] Multiplayer disconnects __________
- [ ] Save issues __________
- [ ] Other notable gameplay problems __________

### Owner ratings from 1 to 10

- [ ] Movement smoothness \_\_\_\_ / 10
- [ ] Gunplay \_\_\_\_ / 10
- [ ] Weapon sounds \_\_\_\_ / 10
- [ ] Combat satisfaction \_\_\_\_ / 10
- [ ] Enemy difficulty \_\_\_\_ / 10
- [ ] Economy balance \_\_\_\_ / 10
- [ ] Upgrade progression \_\_\_\_ / 10
- [ ] Map design \_\_\_\_ / 10
- [ ] Audio atmosphere \_\_\_\_ / 10
- [ ] Multiplayer stability \_\_\_\_ / 10
- [ ] Overall replayability \_\_\_\_ / 10
