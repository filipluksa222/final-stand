# Architecture · 0.3.0

## Process and transport

Node 24 runs one HTTP server per application instance. In development Vite is middleware with HMR. In production sirv serves dist/client. GET /health reports availability, application version and protocol. Socket.IO shares the origin, rejects mismatched browser origins and limits incoming messages to 8192 bytes. Nonbrowser clients may omit Origin. Protocol **2** requires a numeric match at handshake and a compatible welcome. A client times a Socket.IO acknowledgement every three seconds and clears the displayed RTT on timeout or disconnect.

- `src/shared/protocol.ts` defines the events. The server privately replies to join or restore with an admission ticket or a rejection. Reliable session events contain the public roster, phase, difficulty, countdown and a complete state frame. Only current members receive them. Regular frames use volatile Socket.IO delivery so a busy transport can skip old updates.
- `src/server/server.ts` binds events to the sending socket, applies per-connection rate limits and drives a monotonic clock. The timer starts on admission and stops on end. SIGINT and SIGTERM dispose of the session, timer, sockets, HTTP listener and development middleware.
- `src/server/sessions.ts` owns admission, state transitions and ownership. Each session has a UUID, a map keyed by player UUID and its own simulation. A participant has at most one live socket. There is one active session across both modes, with limits from shared configuration. Additional connections can stay on the menu. They cannot see gameplay or take an occupied seat.

## Lifecycle

1. **Lobby.** Solo accepts one player and starts on scene load. Co-op accepts two. The oldest member hosts. Display names are trimmed, limited to 20 UTF-16 code units, checked for control and formatting characters and rendered as text. Names need not be unique. Only the host can select a difficulty. Changing difficulty clears all readiness. Editing a name clears that player's readiness. Difficulty has no movement effect.
2. **Countdown.** Both clients must be connected, ready and have reported a first gameplay render. The server publishes 3, 2 and 1 against one three-second deadline. Becoming unready cancels the countdown. Lobby or countdown departure frees the seat, clears readiness and transfers host by insertion order. An empty lobby ends. Clients show GO only on the server's running transition.
3. **Running.** Spawn along the clear cabin approach, centered for solo and separated by 1.6 m in co-op. The server accepts movement only from bound sockets during this phase.
4. **Paused.** Either player can pause. Stop simulation, clear held controls and release the pointer. Every player must explicitly resume. Starting or resuming opens a fresh input round, resets the clock and drops held samples. No paused time is simulated.
5. **Reconnecting.** On transport disconnect after start, freeze the whole session, clear confirmations and reserve each missing seat for 60 seconds from detection. A private ticket binds session ID and player ID to a server-generated 256-bit random value. The server requires all three, an unexpired reservation and no current binding. Rebinding retains state and acknowledgements, sends a full frame, resets client buffers and requires scene load and explicit resume. Stale sockets have no authority. The same rules cover solo.
6. **Ended.** An expired reservation or explicit in-game leave ends the run for everyone. If offline, the client can exit locally and send leave upon rejoining. Without a return the server expires the reservation. There are no saves.

## Movement and replication

`src/server/simulation.ts` calls the same platform-independent `src/shared/movement.ts` function as client prediction. The server accumulates 30 Hz steps with at most four catch-up ticks per update. Input events never advance time. A command has exactly eight fields, comprising the current round, increasing sequence (1 through 2³¹ − 1), two keyboard axes (−1, 0, 1), finite yaw within ±π and sprint, aim and dodge booleans. A socket may submit 90 inputs and 30 control events per one-second window. Excess inputs are ignored and excess control traffic disconnects the sender.

A single pending sample per participant coalesces bursts. The server consumes at most one rising dodge edge and acknowledges the latest consumed sequence. After 200 ms without fresh input, neutral controls replace the held sample. The server owns facing, mode, aiming, stamina, exhaustion, roll counters and world collision. The shared world defines the flat 60 m arena, cabin doorways and seeded obstacles. Substeps resolve one axis at a time. Players can pass through each other.

JSON snapshots target 20 Hz and carry session ID, round, server tick and complete player states with acknowledgements keyed by ID. The client discards old ticks and mismatched sessions or rounds. Prediction replaces the full state and replays outstanding commands. History is capped at 90 commands. Overflow snaps to the next authoritative sample while retaining sequence ordering. Small corrections decay visually with world collision checks. Large corrections snap immediately. A separate remote buffer holds up to 12 samples per player, estimates server time from incoming ticks, interpolates positions and shortest-angle rotations about 100 ms behind, holds the newest state on starvation and resets after long gaps.

## Rendering and preferences

Three.js loads separately from the native English and Croatian UI. The menu and game batch static geometry and cache shadows. Context failure leaves a localized fallback. The game has a single animation loop, one procedural model per player ID and projected teammate labels. Remote poses use replicated movement, aim, facing and dodge state. Vertical camera pitch and flashlight are local. The shoulder camera sweeps against padded obstacles, retracts at obstructions and eases back. Pointer capture requires a gesture. A rejected request leaves drag controls available. Session disposal removes markers, event listeners, scene resources and the loop.

Local storage holds language, sensitivity, FOV and display name. The private ticket lives in memory and, for active games, tab session storage when available. Clearing it or closing the tab can forfeit recovery. Never share the ticket. Origin checks, protocol negotiation, seat limits and URL access provide no account authentication or privacy guarantee. Anyone with access can take an open seat. Use trusted local access. There is no matchmaking, database or production deployment.

## Measurement and extension points

In a local five-second Socket.IO probe with two synthetic moving clients, the server advanced 150 ticks and each client received 100 snapshots averaging 629 bytes of JSON. This implies about 25.2 kB/s outbound total before protocol overhead. A separate 600-second simulated clock run with varying movement, sprint and dodge produced 18,000 ticks and 12,000 frames averaging 696 bytes, with approximately 6.6 kB/s aggregate input payload. Sizes depend on numeric values and sequence lengths. These checks do not establish internet behavior, desktop FPS or VPS capacity.

Keep future profile or account IDs independent of session membership and socket routing. Persistent saves would use a separate storage interface. More rooms could index sessions by session ID. Larger groups would need revised capacities, spawn validation, visual accents and UI testing. Neither extension changes the approved V1 scope.
