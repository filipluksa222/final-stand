# Architecture · 0.4.0-alpha.2

## Process and transport

Node 24 runs one HTTP server per application instance. In development Vite is middleware with HMR. In production sirv serves dist/client. GET /health reports availability, application version and protocol. Socket.IO shares the origin, rejects mismatched browser origins and limits incoming messages to 8192 bytes. Nonbrowser clients may omit Origin. Protocol **4** requires a numeric match at handshake and a compatible welcome. A client times a Socket.IO acknowledgement every three seconds and clears the displayed RTT on timeout or disconnect.

- `src/shared/protocol.ts` defines the events. The server privately replies to join or restore with an admission ticket or a rejection. Reliable session events contain the public roster, phase, difficulty, countdown and a complete state frame. Only current members receive them. Ordinary movement frames use volatile Socket.IO delivery so a busy transport can skip old updates.
- `src/server/server.ts` binds events to the sending socket, applies per-connection rate limits and drives a monotonic clock. The timer starts on admission and stops on end. SIGINT and SIGTERM dispose of the session, timer, sockets, HTTP listener and development middleware.
- `src/server/sessions.ts` owns admission, state transitions and ownership. Each session has a UUID, a map keyed by player UUID and its own simulation. A participant has at most one live socket. There is one active session across both modes, with limits from shared configuration. Additional connections can stay on the menu. They cannot see gameplay or take an occupied seat.

## Lifecycle

1. **Lobby.** Solo accepts one player and starts on scene load. Co-op accepts two. The oldest member hosts. Display names are trimmed, limited to 20 UTF-16 code units, checked for control and formatting characters and rendered as text. Names need not be unique. Only the host can select a difficulty. Changing difficulty clears all readiness. Editing a name clears that player's readiness. Difficulty presets are preview-only and share one set of rules.
2. **Countdown.** Both clients must be connected, ready and have reported a first gameplay render. The server publishes 3, 2 and 1 against one three-second deadline. Becoming unready cancels the countdown. Lobby or countdown departure frees the seat, clears readiness and transfers host by insertion order. An empty lobby ends. Clients show GO only on the server's running transition.
3. **Running.** Spawn along the clear cabin approach, centered for solo and separated by 1.6 m in co-op. The server accepts movement and combat only from bound sockets during this phase.
4. **Paused.** Either player can pause. Stop simulation, clear held controls and release the pointer. Every player must explicitly resume. Starting or resuming opens a fresh input round, resets the clock and drops held samples. No paused time is simulated.
5. **Reconnecting.** On transport disconnect after start, freeze the whole session, clear confirmations and reserve each missing seat for 60 seconds from detection. A private ticket binds session ID and player ID to a server-generated 256-bit random value. The server requires all three, an unexpired reservation and no current binding. Rebinding retains state and acknowledgements, sends a full frame, resets client buffers and requires scene load and explicit resume. Stale sockets have no authority. The same rules cover solo.
6. **Ended.** An expired reservation or explicit in-game leave ends the run for everyone. If offline, the client can exit locally and send leave upon rejoining. Without a return the server expires the reservation. There are no saves.

## Movement and replication

`src/server/simulation.ts` calls the same platform-independent `src/shared/movement.ts` function as client prediction. The server accumulates 30 Hz steps with at most four catch-up ticks per update. Input events never advance time. A movement command has exactly eight fields, comprising the current round, increasing sequence (1 through 2³¹ − 1), two keyboard axes (−1, 0, 1), finite yaw within ±π and sprint, aim and dodge booleans. A socket may submit 90 combined movement and combat inputs and 30 control events per one-second window. Excess inputs are ignored and excess control traffic disconnects the sender.

A single pending sample per participant coalesces bursts. The server consumes at most one rising dodge edge and acknowledges the latest consumed sequence. After 200 ms without fresh input, neutral controls replace the held sample. The server owns facing, mode, aiming, stamina, exhaustion, roll counters and world collision. The shared world defines the flat 60 m arena, cabin doorways and seeded obstacles. Substeps resolve one axis at a time. Players can pass through each other.

JSON snapshots target 20 Hz and carry session ID, round, server tick and complete player states with acknowledgements keyed by ID. The client discards old ticks and mismatched sessions or rounds. Prediction replaces the full state and replays outstanding commands. History is capped at 90 commands. Overflow snaps to the next authoritative sample while retaining sequence ordering. Small corrections decay visually with world collision checks. Large corrections snap immediately. A separate remote buffer holds up to 12 samples per player, estimates server time from incoming ticks, interpolates positions and shortest-angle rotations about 100 ms behind, holds the newest state on starvation and resets after long gaps.

## Combat and input timing

Both modes advance combat once per 30 Hz movement tick. The server equips the starter pistol and owns player vitals, ammunition, timers and Walker health. The client sends a separate combat event on each fire or reload press. Its seven fields are the session ID, input round, strictly increasing per-round sequence, last observed server tick, action, yaw and pitch. The server verifies membership and phase, rejects extra fields, requires a positive 31-bit sequence, finite yaw within ±π and pitch in [−1.12, 0.95] radians. Future ticks and samples more than eight ticks old are ignored. One pending press of each kind survives movement coalescing. The next step processes them in arrival order, dropping expired presses after 200 ms. Blocked presses are consumed. Pause, disconnect and new rounds clear pending actions. No input advances time.

The provisional pistol fires once per press with a six-tick interval (300 RPM), 12 loaded, 96 reserve and a 45-tick reload. Only missing rounds transfer. The last round starts a reload if possible. Server spread per axis is up to 0.008 radians normally, 0.0015 while aiming and 0.045 while sprinting. Dodge prevents firing.

Shared math in `aim.ts` reconstructs the shoulder camera from authoritative position and aim mode. A camera ray selects the nearest intended point. A second check covers the reach from torso to muzzle, then a ray from the muzzle resolves the closest obstruction or hit within 65 m. Shared axis-aligned arena boxes approximate walls, roofs, trees and rocks. Walker boxes distinguish body (20) and head (3×). Player bodies are excluded. The renderer eases ADS and camera return and predicts movement. These can briefly disagree with the canonical instantaneous view near cover or during transitions. There is no hitbox rewind.

The independent player damage function rounds incoming damage to whole points, floors 60% for absorption and caps it at available armor. Remaining damage reduces health. Values stay within 0–50 armor and 0–100 HP.

The client stamps a press with the latest observed server tick. A controlled sweep sent one fresh press at each millisecond offset over a second, with symmetric 200 ms round-trip time, 30 Hz ticks and 20 Hz samples. Six ticks accepted 510 of 1,000 because the most recent snapshot could already be nearly 50 ms old. Allowing one sampling period, rounded up to eight ticks, accepted all 1,000. Server queue expiry stays at 200 ms. There is no client-supplied damage, rewind or clock adjustment. Greater latency, congestion or dropped samples can still cause rejection.

## Walker navigation and combat

The definition in `shared/enemies.ts` sets 100 HP, 1.8 m/s base speed, a 0.34 m collision radius, separate axis-aligned head and body boxes, 1.15 m reach, 0.4 s wind-up, 10 damage and 1.2 s post-strike cooldown. The server selects the nearest reachable living player by straight-line distance with a 0.8 m preference for the current target. It rechecks every 15–19 ticks and immediately after target loss. A strike requires clear reach through the wind-up. Breaking contact or changing targets cancels it. Health reaches zero once. Shots resolve in participant order before attacks, skip depleted enemies and credit only remaining HP as damage. Player hitboxes are excluded.

The server builds one four-neighbor 0.5 m grid from radius-expanded ground solids. It also checks edges, leaving raised lintels and roofs clear. Connected components filter inaccessible targets. Clear segments bypass search. Otherwise Manhattan A* uses integer priority buckets, at most two searches per simulation tick and 4,096 expanded cells per search. Each Walker holds one route, skips visible corners and replans after 23–35 ticks or when blocked. A missing path waits for another opportunity. There is no deferred search queue. Short-range pairwise repulsion steers moving Walkers apart, and shared axis collision handles the actual steps. Dense crowds can bunch at narrow passages.

## Runs and replication

Each simulation owns its wave controller, Walker collection and increasing numeric IDs scoped to the session UUID. The run goes from preparing to active, then alternates between active and intermission until all players die. Pause and reconnect stop the simulation clock, including spawn delays, combat, emergency supplies and intermission. The server preserves counters, routes, votes and timers through a new input round.

- Co-op schedules 12, 18, 25, 33, 42, 52, 63, 75, 88 and 100 Walkers, then adds 13 per wave. Solo rounds 65% to the nearest whole enemy. Speed increases 2.5% of base per wave up to 135%. All presets share these provisional values.
- The first spawn is immediate. Further attempts occur at 18-tick intervals with caps of 40 solo and 60 co-op. A randomized perimeter scan skips blocked or unreachable sites, positions less than 8 m from a player and sites within 1 m of another Walker. Failed scans leave pending counts intact. Newly spawned Walkers wait nine ticks before pursuing.
- Only an empty active list, no pending spawns and the scheduled kill count complete a wave. The 600-tick intermission permits movement. Each living player can vote once with an explicit session, round and wave. Unanimity starts the next wave on a simulation tick. Lobby and pause votes use separate state.
- Prototype supplies in `server/supplies.ts` restore starting vitals and pistol loadout at wave clear. A living player continuously out of both loaded and reserve ammunition for 90 ticks gets 12 reserve rounds and starts a normal reload. Further grants require another dry interval.
- Dead players cannot move or use weapons. Their local camera can still look around. A surviving teammate can finish the wave to respawn them for free on the clear cabin approach. With nobody alive the server removes enemies, stops gameplay and retains the final state until departure or session expiry. Clients keep the results dialog until dismissed. Run time includes playable intermission and excludes pauses, disconnects and time on the results screen. Per-player kills, headshot kills and effective damage sum to team totals. The attempted wave and last completed wave are distinct. Nothing persists across sessions.

Complete frames carry player scores and life state, wave counters, remaining intermission ticks, votes and living enemy tuples (ID, type, centimeter X and Z, milliradian yaw, HP, behavior). Rounding only affects transmission. Session, round and increasing tick checks reject stale frames. Transitions and hit-bearing frames use reliable Socket.IO delivery. The next complete state also restores authoritative outcomes if a cosmetic event is missed. At most one shot per shooter is included per frame. Recovery never replays shots. Navigation, animation and particles stay off the wire.

## Rendering and preferences

Three.js loads separately from the native English and Croatian UI. The menu and game batch static geometry and cache shadows. Context failure leaves a localized fallback. The game has a single animation loop, one procedural model per player ID and projected teammate labels. Remote poses use replicated movement, aim, facing and dodge state. Vertical camera pitch stays local between combat commands. The flashlight is local. Walkers reuse the remote interpolation buffer and three instanced meshes for bodies, legs and arms. The scene loop drives walking, attack poses, hit reactions and up to 12 collapsing corpses lasting 1.3 seconds. Eight shot effect slots each have six blood fragments. Only the shooter gets the confirmed hitmarker. The shoulder camera sweeps against padded obstacles, retracts at obstructions and eases back. Pointer capture requires a gesture. A rejected request leaves drag controls available. Session disposal removes markers, event listeners, scene resources and the loop.

Local storage holds language, sensitivity, FOV and display name. The private ticket lives in memory and, for active games, tab session storage when available. Clearing it or closing the tab can forfeit recovery. Never share the ticket. Origin checks, protocol negotiation, seat limits and URL access provide no account authentication or privacy guarantee. Anyone with access can take an open seat. Use trusted local access. There is no matchmaking, database or production deployment.

## Measurement and extension points

### Task 004B loopback benchmark

`node tests/benchmark.ts` runs outside CI. Two real WebSocket Socket.IO clients strafe, aim and fire on a local server. A synthetic 100-enemy schedule spawns up to one per tick to fill and maintain 60 active Walkers. The following sample used Node 24.22.3 on a Linux x86-64 KVM guest reporting AMD EPYC 9V45 with a two-CPU quota. The sample began at the cap and lasted 10.05 seconds.

| Metric | Observed |
| --- | --- |
| 301 simulation ticks | 0.448 ms mean, 1.209 ms p95, 4.666 ms maximum |
| A* | 539 searches, 42,903 cells expanded, at most two searches per measured update |
| Longest retained route | 115 points |
| 403 delivered frames across both clients | 3,532 bytes mean, 3,849 maximum |
| JSON payload across both clients | 141.65 kB/s outbound, 6.63 kB/s inbound |
| Combined Node process | 22.7 to 34.2 MB sampled heap, 108.2 MiB peak RSS |

Timing covers simulation updates, dividing catch-up updates across their ticks. It excludes socket processing and serialization. Payloads exclude event names, transport overhead and lobby traffic. Clients and server share a process. Heap samples include allocations between collections. The short probe checks the cap and closes timers, clients and server. Automated tests separately check wave cleanup and fresh sessions. These measurements establish neither long-term memory behavior nor VPS capacity or target-PC frame rates.

### Historical measurements

In a five-second v0.3.0 Socket.IO probe with two synthetic moving clients, the server advanced 150 ticks and each client received 100 snapshots averaging 629 bytes of JSON. This implies about 25.2 kB/s outbound total before protocol overhead. A separate 600-second simulated clock run with varying movement, sprint and dodge produced 18,000 ticks and 12,000 frames averaging 696 bytes, with approximately 6.6 kB/s aggregate input payload. Sizes depend on numeric values and sequence lengths. These checks do not establish internet behavior, desktop FPS or VPS capacity.

A five-second v0.4.0-alpha.1 loopback probe used two stationary Socket.IO clients sending aim samples at about 30 Hz and pressing fire about three times per second each. Across 198 delivered frames, snapshots averaged 833 bytes excluding shots. Each shot averaged 160 bytes, with 24 shots and 19 hits delivered to both peers. Total JSON payload was about 34.6 kB/s outbound and 6.6 kB/s inbound, 41.3 kB/s combined. This excludes event names, transport overhead and lobby traffic. Outbound traffic rose about 9.4 kB/s over the earlier moving-client sample. Scenarios differ, so the comparison is approximate.

Keep future profile or account IDs independent of session membership and socket routing. Persistent saves would use a separate storage interface. More rooms could index sessions by session ID. Larger groups would need revised capacities, spawn validation, visual accents and UI testing. Neither extension changes the approved V1 scope.
