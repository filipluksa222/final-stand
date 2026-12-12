# FINAL STAND

Browser-based 3D third-person horde survival shooter with singleplayer and online co-op.

**v0.4.0-alpha.2 · Horde Gameplay** brings endless Walker waves to the Forest Cabin. Play solo or survive with a teammate in a 60 × 60 m clearing. The server hosts one run at a time. Both cabin entrances work for players and enemies.

![Walkers closing in during a solo wave in Chromium](docs/horde.png)

| Control     | Prototype action                                                   |
| ----------- | ------------------------------------------------------------------ |
| WASD        | Walk relative to the camera                                        |
| Mouse       | Look around. If pointer lock fails, hold the left button and drag. |
| Left mouse  | Fire once per press                                                |
| Right mouse | Hold for a closer shoulder view and tighter spread                 |
| R           | Reload from the limited reserve                                    |
| Shift       | Hold to sprint while moving and out of aim                         |
| Space       | Dodge in the movement direction or forward while stationary        |
| E           | Ready for the next wave during intermission                        |
| F           | Toggle flashlight                                                  |
| Escape      | Pause, change settings, resume or return to the menu               |

## Survive the forest

Watch the perimeter. Walkers track the closest reachable survivor, wind up and strike for 10 damage. Break contact or use cover before a strike lands. The server confirms body hits for 20 and headshots for 60. The gold marker distinguishes headshots. Friendly fire is disabled.

The pistol starts with 12 rounds loaded and 96 in reserve. Reloads take 1.5 seconds and start automatically on empty with reserves remaining. Sprinting widens spread. Dodging and reloading block shots. Three seconds completely dry grants a single 12-round emergency reload.

The first wave has 8 Walkers solo or 12 in co-op. Remaining includes enemies still to spawn. Clear the wave to restore 100 HP, 50 armor and starting ammo. Move during the 20-second break or press **E** to start early once everyone confirms. A dead teammate can look around and returns for free at wave clear. When everyone dies, review the run results, return to the menu and choose a new run.

These supplies and respawns are temporary. The difficulty selector previews future options. All presets currently use the same scaling. Special enemies, revives, shops, saves, spectating and persistent statistics remain in development.

With the mouse unlocked, click the arena to fire and request capture. Dragging only rotates the view. Losing pointer lock pauses play. Losing focus clears controls and also pauses solo play. Returning to the menu ends an active run for everyone. Settings remember English or Croatian, mouse sensitivity and vertical field of view locally when browser storage is available. Fullscreen requires browser support and a fresh user gesture.

## Run locally

Use Node.js 24 LTS with its bundled npm and a modern desktop browser. WebGL 2 is required for the preview and playable scene. The menu and server status remain available without it. From the repository root, run

```sh
nvm use  # optional, if using nvm
npm ci
npm run dev
```

Open http://127.0.0.1:3000/ and look for **Server online**. GET /health returns release and protocol information. Vite updates the client during development. Restart the command for server changes. Use Ctrl+C to stop.

No external services, accounts or environment file are required. To change the bind address or port, copy .env.example to .env and edit HOST and PORT. Shell variables take precedence. Keep the loopback binding for local use. Anyone who can reach the server can connect. Anyone with the URL can take an open seat. The URL can be shared or discovered. Names, the two-user limit and protocol checks offer no privacy or account authentication.

## Try two browsers locally

1. Open the same address in two independent browser windows, for example a normal and a private window. Wait for the online indicator and measured round-trip time in milliseconds. Use **Co-op Survival** in each window.
2. Edit each display name in the lobby and click outside the field to apply it. Names are remembered locally. The first player hosts and chooses Easy, Normal, Hard or Nightmare. Changes reset both ready states. Difficulty is configuration only.
3. Both players click **Ready**. After both scenes load, the server counts down from three. Cancel readiness to stop the countdown. Leaving before play frees the seat and passes hosting to the remaining player.
4. Move in both windows and watch the named teammate. Shoot a Walker and check that both windows show its new health and damage. Reload and watch your teammate’s pistol pose. For a one-computer check, drag to look around without capturing the pointer. Press Escape in either window to pause. Both players must click **Resume**.
5. Reload one active tab to test reconnection. The server freezes play on disconnect and reserves the seat for 60 seconds. The same tab can restore the player using its private session credential when session storage is available. Both players confirm resume again. On expiry the run ends. Explicitly return to the menu to free the session immediately while connected.

Singleplayer starts after loading without a teammate or countdown. It requires the server connection, uses the same reconnect window and needs one resume confirmation. An occupied mode blocks the other until the run ends.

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

CI uses one job and one production build for the Chromium checks. New commits cancel superseded runs on the same PR. Keep checks focused while iterating and run the complete applicable suite before submission. See [AGENTS.md](AGENTS.md) for the efficiency policy.

For an optional local two-client load check run `node tests/benchmark.ts`. It starts and closes its own loopback server and accelerates spawning to measure 60 active Walkers. See [measurements and limitations](docs/ARCHITECTURE.md#measurement-and-extension-points).

See [game design](docs/GAME_DESIGN.md), [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [changes](docs/CHANGELOG.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
