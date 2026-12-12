# FINAL STAND

Browser-based 3D third-person horde survival shooter with singleplayer and online co-op.

**v0.2.0 · Playable Character** adds a local movement prototype. Choose **Singleplayer** to enter a 60 × 60 m clearing. Follow the path through the front door and out the other side of the cabin. Co-op, spectating and statistics are locked. Survival, combat, enemies, saves and networked movement are still in development.

| Control     | Prototype action                                                   |
| ----------- | ------------------------------------------------------------------ |
| WASD        | Walk relative to the camera                                        |
| Mouse       | Look around. If pointer lock fails, hold the left button and drag. |
| Right mouse | Hold for a closer shoulder view                                    |
| Shift       | Hold to sprint while moving and out of aim                         |
| Space       | Dodge in the movement direction or forward while stationary        |
| F           | Toggle flashlight                                                  |
| Escape      | Pause, change settings, resume or return to the menu               |

The HUD tracks stamina. HP and armor are fixed. Losing focus or pointer lock pauses play and clears input. Click **Resume** to recapture the mouse. Returning to the menu discards the run. Settings remember English or Croatian, mouse sensitivity and vertical field of view locally when browser storage is available. Fullscreen requires browser support and a fresh user gesture.

## Run locally

Use Node.js 24 LTS with its bundled npm and a modern desktop browser. WebGL 2 is required for the preview and playable scene. The menu and server status remain available without it. From the repository root, run

```sh
nvm use  # optional, if using nvm
npm ci
npm run dev
```

Open http://127.0.0.1:3000/ and look for **Server online**. GET /health returns release and protocol information. Vite updates the client during development. Restart the command for server changes. Use Ctrl+C to stop.

No external services, accounts or environment file are required. To change the bind address or port, copy .env.example to .env and edit HOST and PORT. Shell variables take precedence. Keep the loopback binding for local use. Anyone who can reach the server can connect. A URL or a future user limit provides no authentication.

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
| npm run test:e2e  | Playwright starts and checks the production build on loopback port 4179 |

For browser tests, run the following after installation. On Linux, add --with-deps to the install command if browser system libraries are missing.

```sh
npx playwright install --only-shell chromium
npm run build
npm run test:e2e
```

If the browser download is unavailable, an installed compatible Chromium can be selected on Linux with `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`. Tests use headless software WebGL. CI uses Playwright's own browser.

CI uses one job and one production build for the Chromium checks. New commits cancel superseded runs on the same PR. Keep checks focused while iterating and run the complete applicable suite before submission. See [AGENTS.md](AGENTS.md) for the efficiency policy.

See [game design](docs/GAME_DESIGN.md), [architecture](docs/ARCHITECTURE.md), [roadmap](docs/ROADMAP.md), [changes](docs/CHANGELOG.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
