# FINAL STAND

Local hosts can open **Pause → Admin Area → Developer Tools** for disposable enemy scenarios, live diagnostics and automatic benchmarks. Follow the [owner guide](docs/DEV_TOOLS_007D411.md) to protect existing saves, set up a private test and export results.

Browser-based 3D third-person horde survival shooter with singleplayer and online co-op.

**[v0.9.4.3 · Player locomotion and Movement Lab](docs/MOVEMENT_007D413.md)** revises the stride and adds local recording and animation inspection. Physical walking acceptance remains open. See also [frame pacing and combat presentation](docs/MOVEMENT_007D412.md). The game retains 14 labeled drops, seven personal power-ups and nine WARLORD chain calls recorded by VoiceBosch. Owner hardware testing and production approval are pending. The forest measures 73.5 × 73.5 m. Fight through a two-door cabin with a central hall and two side rooms. Late waves can sustain 80 enemies solo or 120 in CO-OP, bosses included. One server hosts one run at a time.

[Enemy rendering review · Task 007D.4.1](docs/ENEMY_RENDERING_007D41.md) covers the four animated Ordinary models, development-only Elite studio, videos and hardware checks for the next milestone.

Choose English or Croatian for the main menu, lobby and **Changelog**. Gameplay uses English, including pause, shop, spectating and Admin Area. Returning to the menu restores your choice. Adjust Camera shake in Settings or set it to zero. Listen for changes near the end of a magazine, when armor breaks and at low health. The last enemy gets a silhouette outline visible through cover once spawning finishes.

[Windows LAN setup and combined owner playtest](docs/PLAYTEST_007C2_007C3.md) · [Local performance and limitations](docs/PERFORMANCE_007C4.md) · [Hosting and backup prerequisites](docs/DEPLOYMENT.md)

![Co-op at sunset on wave thirty](docs/visuals/horde.jpg)

[Menu](docs/visuals/menu.jpg) · [Day](docs/visuals/day.jpg) · [Night](docs/visuals/night.jpg) · [Cabin store](docs/visuals/cabin.jpg) · [Boss warning](docs/visuals/boss.jpg)

These earlier Chromium captures predate the 0.9.3 lighting changes. They use the production client and an isolated scenario server with staged times and encounters.

| Control     | Prototype action                                                   |
| ----------- | ------------------------------------------------------------------ |
| WASD        | Face camera heading, strafe with A/D or backpedal with S           |
| Mouse       | Look around. If pointer lock fails, hold the left button and drag. |
| Left mouse  | Press to fire or hold with SMG, assault rifle or LMG               |
| Right mouse | Hold for a closer shoulder view and tighter spread                 |
| R           | Reload from the limited reserve                                    |
| Ctrl / C    | Hold either Ctrl or toggle with C. Either keeps you crouched.      |
| Shift       | Hold to sprint while moving and out of aim                         |
| Space       | Dodge in the movement direction or forward while stationary        |
| E           | Revive first, then store, then intermission Ready                  |
| Q / E       | Previous / next tab while shopping                                 |
| B           | Open or close the store inside the cabin zone                      |
| 1 / 2       | Switch to primary / pistol                                         |
| V           | Melee                                                              |
| G / H       | Throw the selected grenade / cycle frag, incendiary and shock      |
| Tab         | Hold for team statistics                                           |
| F           | Toggle flashlight                                                  |
| Escape      | Pause, change settings, resume or return to the menu               |

## Sound and performance

Click or press a key to enable audio. Settings has six volume sliders, Mute all and Reset audio. Zero silences a channel. Audio preferences follow the same browser profile as language and graphics. The camera determines left/right placement, including when spectating. Pause or disconnect stops the mix. If the browser suspends audio, interact with the page again. Play can continue without sound.

Six firearms use two local takes each and mechanical reload stages. The Interface slider controls Start, First Blood, Headshot, all nine chain calls from Double Kill to Final Stand, Round Winner and Game Over. A rising impact warns of boss waves. First Blood counts your first personal kill across waves and saves. Headshot requires a confirmed kill and has an eight-second cooldown during active play. Higher-priority calls interrupt lower ones. The game uses procedural effects while samples load or if a file fails. Keep [audio credits](public/audio/NOTICE.txt) with redistributed builds.

Choose **Settings → FPS limit** in the menu or during pause. Select 30, 60, 90, 120, 144, 165, 240 or Unlimited (default). The preference applies immediately and persists locally. The browser and display can limit actual FPS. Benchmarks keep this setting, so use Unlimited to compare throughput. Enable **Performance display** for rendered FPS, ping and mean frame time while playing. For the Windows setup, optional `?perf=1` measurements and V1 checks, see the [owner test guide](docs/QA.md).

## Lighting and graphics

The forest cycles through five minutes of daylight, two of sunset, six of night and two of dawn. The shop break counts toward the cycle. Pausing and reconnecting freeze time. Continue restores the light at your last saved wave boundary. Spectators share the player's world time. Press F for a local forward beam at night. Look for the amber cabin lights to find the shop.

Choose **Low** for reduced resolution, fewer plants and contact shadows, **Medium** for directional shadows or **High** for native resolution up to 2× and denser vegetation. Medium is the default. Presets retain enemy counts, solid cover, paths and warning circles. All use the same enemy models, animation quality and contact shadows. Live preset changes update the scene and render resolution. Antialiasing changes on re-entry. All game art is generated locally. If the optional menu illustration fails to load, play remains available with WebGL 2.

## Survive the forest

Choose a difficulty inside Singleplayer for a new run or have the co-op host choose in the lobby. Easy, Normal, Hard and Nightmare change counts, health and damage. Solo applies its own count reduction.

Watch the perimeter. Walkers track the closest reachable survivor, wind up and strike for 10 base damage. Break contact or use cover before a strike lands. The pistol starts at 14 damage with a 1.75× head multiplier. Range, spread and ±10% variation affect results. Short bursts limit climb and bloom. See the [weapon tables](docs/GAME_DESIGN.md#movement-and-gunplay). Red marks headshots. Only Hard and Nightmare grenades can harm a teammate.

The pistol starts with 12 rounds loaded and 96 in reserve (132 on Hard, 216 on Nightmare). Moving slows reloads. The semi-automatic pistol allows 275 RPM. Stationary base reloads take one second and start automatically on empty with reserves remaining. Sprinting widens spread. Dodging and reloading block shots. When dry, use V for a 35-damage swing within 1.5 m. Look for blue ammunition boxes dropped by enemies.

Fast orange Runners join on wave 3, armored Brutes on wave 5 and green Toxics on wave 7. Step out of the green pools Toxics leave behind. Every tenth wave includes bosses, starting with one and adding one every other boss wave. Watch its health bar for the countdown, back away from the amber melee warning and leave the red circle before the slam lands.

On Normal the first wave has 8 Walkers solo or 12 in co-op. Remaining includes enemies still to spawn. Everyone earns €169 for the first clear. Check your earnings, kills, assists and damage during the 60-second break or vote Ready to start early. In CO-OP both players must vote. Ready closes your store. If the clock reaches zero while someone shops, the next wave waits for the last shopper to finish, then counts down three seconds. Reopening cancels that countdown. Supplies carry over. Dead and downed teammates return with 75% of maximum health and 30% of maximum armor, keeping weapons, ammunition, upgrades and grenades after losing 20% of their post-reward balance, rounded down.

In co-op you have 60, 45, 30 or 15 seconds on Easy, Normal, Hard or Nightmare respectively to reach a downed teammate and finish a rescue. Stay within 2.5 m with a clear path and hold **E** for four seconds. Keep holding through a pause or hold again before resuming after reconnect. A revive restores half maximum HP and grants two seconds of protection. If you bleed out, the camera follows the survivor. Solo death without self-revive or losing the last standing teammate ends the run. Then review the run results, return to the menu and choose a new run.

Start with €500. Check funds below the wave counter at top right. All euro amounts are fictional whole units, formatted in English during play. Kills, assists and clears pay separately. Press **B** on the striped cabin mat within 1.87 m of its center to browse weapons, ammo, Tier I, Tier II, equipment and supplies. Check unlock waves and exact quantities before buying. The SMG unlocks in the break before wave two. You may need to save longer. During combat the shop costs 25% more, Tier II closes and enemies can still attack. Transfer funds to a living teammate. Use Ready or press **E** outside the store zone to skip the break.

Keep your pistol and one selected primary. Choose any previously bought primary at the shop for free with its own remaining rounds and reserve upgrades. Buy multiple magazines or grenades, heal to full or buy up to 25 armor at a time. A new run resets equipment and money.

Buy up to five levels in each [upgrade category](docs/GAME_DESIGN.md#upgrades). On Easy and Normal a max HP or armor purchase adds only the new capacity to the current amount. On Hard and Nightmare it increases only the maximum. Each Tier II track requires its own Tier I at level five. Across 16 global tracks, six weapon reserves and nine Tier II tracks there are 155 levels to buy. Carry three grenades of each type initially. Press **H** to move the HUD selector and **G** to throw during combat. Grenades have a two-second fuse. Walls stop both throws and damage. All three grenades can hurt the other player on Hard and Nightmare. Shock also stuns. The thrower, firearms and melee keep their original friendly-fire rules. Solo self-revive costs €1,500 / €2,500 / €7,500 / €20,000 by difficulty before combat surcharge. After three seconds down, stand with half maximum health and three seconds of protection.

Walk within 1.2 m with clear sight to collect [supplies and power-ups](docs/GAME_DESIGN.md#equipment-and-loot). Look for crates, armor, grenades and €75–90 bundles. Gold bases mark personal power-ups. Timers freeze between waves. A repeat pickup refreshes the timer. Each boss drops €250 plus ammo or health. Either survivor can collect. Unused drops disappear after 45 seconds or at the next wave. Hold **Tab** to see run statistics.

With the mouse unlocked, click the arena to fire and request capture. Dragging only rotates the view. Losing pointer lock pauses play. Losing focus clears controls and also pauses solo play. Returning to the menu ends an active run for everyone. Open Controls in the pause menu for the key list. Settings remember menu language, shake, graphics quality, mouse sensitivity and vertical field of view locally when browser storage is available. Fullscreen requires browser support and a fresh user gesture.

## Run locally

Use Node.js 24 LTS with bundled npm 11 and a modern desktop browser. WebGL 2 is required for the preview and playable scene. The menu and server status remain available without it. From the repository root, run

```sh
nvm use  # optional, if using nvm
npm ci
npm run dev
```

Open http://127.0.0.1:3000/ and look for **Server online**. GET /health returns release and protocol information. Vite updates the client during development. Restart the command for server changes. Use Ctrl+C to stop.

No external services, accounts or environment file are required. To change the bind address or port, copy .env.example to .env and edit HOST and PORT. Shell variables take precedence. Keep the loopback binding for local use. Anyone who can reach the server can connect. Anyone with the URL can take an open seat. The URL can be shared or discovered. Names, the two-user limit and protocol checks offer no privacy or account authentication.

Chain your own kills within four seconds, or six after a sniper elimination. The [nine calls](docs/HANDOVER.md#094-checklist) start at two kills. The HUD shows the cumulative bonus and the latest payment. Ten kills earn €60 in total and each further kill adds €2.

## Saves, statistics and spectating

- Use matching protocol 13 clients and server. Use the same build on all devices. Version 0.9.0 checkpoints are preserved but cannot resume under these rules. Valid 0.9.1 solo and team saves retain inventory, upgrades and remaining reload work under the new balance. Confirm New Game only when ready to replace the old save.
- **Singleplayer** offers New Game and Continue Game. Wait for **Saved** after a wave. Continue restores the saved time left in the shopping break with that wave paid, your equipment, remaining power-up time and the original difficulty. After leaving or a restart, only progress through the latest successful save returns. Confirming a new run replaces the save when the admitted scene loads. Personal records remain.
- **Statistics** filters completed runs by mode and difficulty. Defeat records individual results and clears the matching save. Leaving or timing out before defeat earns no completion.
- **CO-OP** looks up one team save when both original browser profiles enter the lobby. Either player may host. Choose **Continue Game** to recover each saved seat or confirm **New Game** to start over. Both players must ready up. A fresh pair can simply ready up. Both wallets, inventories and stats save together after each clear.
- **Escape → Save Game** updates a shopping break. In combat the last completed-wave checkpoint stays unchanged. Before a first clear there is nothing to restore. Wait for **Saved** before exiting. A network reconnect preserves the actual frozen moment.
- **Spectate** lets a second connection watch a solo run. Drag to turn the camera. Escape opens local settings and leave controls. The player retains control and the observer earns no credit. Co-op uses both seats.
- A one-year HttpOnly cookie identifies your anonymous profile. Clearing cookies, using a different browser or losing the cookie can permanently remove access. Display names cannot recover a profile. Use separate browser profiles for two players.
- Local HTTP works by default. For HTTPS behind a trusted proxy set `NODE_ENV=production` or `HTTPS=1` for the compiled server. Forward the public Host and Origin. Keep the server private and never log cookies. Set `DATA_DIR` to an absolute private directory outside the web root, or use the Git-ignored local `data/`. One Node process owns the files. Back them up regularly. Windows syncs each file before atomic replacement but cannot guarantee the latest rename survives power loss. See the [Windows restart check](docs/QA.md#windows-storage-check-007b).
- If a save fails, the next clear attempts another save. A failed result retries once and remains pending in memory for the next admission or shutdown. Check disk space and permissions before stopping. An uncommitted result can be lost. For invalid or incompatible files, preserve the original and restore a compatible backup. See [storage and recovery](docs/ARCHITECTURE.md#task-006-profiles-and-persistence).

## Try two browsers locally

1. Open the same address in two independent browser windows, for example a normal and a private window. Wait for the online indicator and measured round-trip time in milliseconds. Use **CO-OP** in each window.
2. Edit each display name in the lobby and click outside the field to apply it. Names are remembered locally. The first player hosts and chooses Easy, Normal, Hard or Nightmare. Changes reset both ready states.
3. Both players click **Ready**. After both scenes load, the server counts down from three. Cancel readiness to stop the countdown. Leaving before play frees the seat and passes hosting to the remaining player.
4. Move in both windows and watch the named teammate. Shoot a Walker and check that both windows show its new health and damage. Reload and watch your teammate’s pistol pose. For a one-computer check, drag to look around without capturing the pointer. Press Escape in either window to pause. Both players must click **Resume**.
5. Interrupt the connection briefly and restore it without refreshing. The server freezes play on disconnect and reserves the seat for 60 seconds. The same tab can restore the player using its private session credential when session storage is available. Both players confirm resume again. On expiry the run ends. Explicitly return to the menu to free the session immediately while connected.

Singleplayer starts after loading without a teammate or countdown. It requires the server connection, uses the same reconnect window and needs one resume confirmation. An occupied mode blocks the other until the run ends.

For two devices, use the [Windows LAN procedure](docs/QA.md#two-device-windows-lan). For **Admin Area**, run `npm run build` then `npm start`, or use `npm run dev`. Open http://localhost:3000/ directly as the solo player or CO-OP host and press Escape during a run. No password or flags are needed. Opening the panel keeps the run clean. Applying a command excludes it from saves and records. Guests and LAN connections cannot administer it. Never proxy this local mode. Set `NODE_ENV=production` before any hosted start. See [hosting restrictions](docs/DEPLOYMENT.md).

## Build and smoke test locally

```sh
npm run build
npm start
```

Open the same address, confirm the status and switch languages. This serves compiled files from dist on the same origin as Socket.IO. Stop the development server first if using the same port. Rebuild after source changes.

## Checks

| Command           | Purpose                                                                 |
| ----------------- | ----------------------------------------------------------------------- |
| npm ci            | Clean installation from the committed lockfile                          |
| npm install       | Resolve dependencies when intentionally updating the lockfile           |
| npm run typecheck | Strict TypeScript checks across client, server, tests and tooling       |
| npm run lint      | Biome lint and formatting checks                                        |
| npm run format    | Apply formatting and safe fixes                                         |
| npm run test      | Vitest unit checks and real loopback server tests                       |
| npm run test:e2e  | Playwright checks the production build on a fresh local server per test |

For browser tests, run the following after installation. On Linux, add --with-deps to the install command if browser system libraries are missing.

```sh
npx playwright install --only-shell chromium
npm run build
npm run test:e2e
```

If the browser download is unavailable, an installed compatible Chromium can be selected on Linux with `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`. Tests use headless software WebGL. CI uses Playwright's own browser.

CI reuses one production build for Chromium and runs a separate native Windows storage job. New commits cancel superseded runs on the same PR. Keep checks focused while iterating and run the complete applicable suite before submission. See [AGENTS.md](AGENTS.md) for the efficiency policy.

After building, run `node tests/visual-benchmark.ts` to capture six JPEGs under `test-results/visuals` and inspect rendering and cleanup counters. This separate probe uses a temporary profile directory. See [visual measurements](docs/ARCHITECTURE.md#task-007a-rendering-probe) for the staging and timing limits.

See [007C.2 measurements](docs/QA.md#007c2-local-evidence) for walking, shop and opening balance probes. Run `node tests/persistence-benchmark.ts` for an isolated save/load and spectator comparison. For the seeded singleplayer and CO-OP matrix run `node --expose-gc tests/matrix.ts`. For an optional local two-client load check run `node tests/benchmark.ts`. It starts and closes its own loopback server and accelerates spawning to measure 60 active enemies across all five types with upgraded players, grenades and loot. Run `node --expose-gc tests/endurance.ts` separately for five simulated minutes of equipment churn. Run `node --expose-gc tests/repeat.ts` for repeated purchases, wave clears and deaths. See [measurements and limitations](docs/ARCHITECTURE.md#measurement-and-extension-points).

See [game design](docs/GAME_DESIGN.md), [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [changes](docs/CHANGELOG.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
