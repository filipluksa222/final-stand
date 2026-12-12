# Architecture · 0.5.0

## Process and transport

Node 24 runs one HTTP server per application instance. In development Vite is middleware with HMR. In production sirv serves dist/client. GET /health reports availability, application version and protocol. Socket.IO shares the origin, rejects mismatched browser origins and limits incoming messages to 8192 bytes. Nonbrowser clients may omit Origin. Protocol **7** requires a numeric match at handshake and a compatible welcome. A client times a Socket.IO acknowledgement every three seconds and clears the displayed RTT on timeout or disconnect.

- `src/shared/protocol.ts` defines the events. The server privately replies to join or restore with an admission ticket or a rejection. Reliable session events contain the public roster, phase, difficulty, countdown and a complete state frame. Only current members receive them. Ordinary movement frames use volatile Socket.IO delivery so a busy transport can skip old updates.
- `src/server/server.ts` binds events to the sending socket, applies per-connection rate limits and drives a monotonic clock. The timer starts on admission and stops on end. SIGINT and SIGTERM dispose of the session, timer, sockets, HTTP listener and development middleware.
- `src/server/sessions.ts` owns admission, state transitions and ownership. Each session has a UUID, a map keyed by player UUID and its own simulation. A participant has at most one live socket. There is one active session across both modes, with limits from shared configuration. Additional connections can stay on the menu. They cannot see gameplay or take an occupied seat.

## Lifecycle

1. **Lobby.** Solo accepts one player and starts on scene load. Co-op accepts two. The oldest member hosts. Display names are trimmed, limited to 20 UTF-16 code units, checked for control and formatting characters and rendered as text. Names need not be unique. Only the host can select a difficulty. Changing difficulty clears all readiness. Editing a name clears that player's readiness. Solo supplies its preset at admission. Only a recognized value overrides Normal. The selected preset is locked when the simulation starts.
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

Both modes advance combat once per 30 Hz movement tick. The server equips the starter pistol and owns player vitals, ammunition, timers and enemy health. Combat events cover fire, hold, release, reload, primary, pistol, melee, grenade selection and throws. Its seven fields are the session ID, input round, strictly increasing per-round sequence, last observed server tick, action, yaw and pitch. The server verifies membership and phase, rejects extra fields, requires a positive 31-bit sequence, finite yaw within ±π and pitch in [−1.12, 0.95] radians. Future ticks and samples more than eight ticks old are ignored, except that an old release can always stop fire. One pending press of each kind survives movement coalescing. The next step processes them in arrival order, dropping expired presses after 200 ms. Blocked presses are consumed. Blur, hidden tabs and opening the store release the local trigger. Pause, disconnect, incapacitation, new rounds and run end clear held and pending actions. No input advances time.

A press fires once and arms a held trigger for automatic weapons. A 75 ms client timer refreshes aim independently of rendering. Hold events can only maintain an existing trigger. The simulation owns cadence, advancing once per tick with no banked shots. Without fresh trigger input for 200 ms firing stops. A shot schedules ceil((180000 − credit) / hundredths-of-RPM) ticks and carries the integer excess back to the next eligible tick. Idling past that tick or switching drops the excess. This yields 70 LMG shots in 180 ticks. A shared attack cooldown survives switches and purchases. The active slot and optional stowed slot retain independent magazines and reserves. Switching discards partial reload progress. Only completing a reload transfers rounds. Empty slots start reloading on equip or resupply when possible.

Melee selects the nearest visible living enemy within a 60° half-angle of the validated yaw. Each shotgun press spends one shell on eight independent casts. Damage is capped at remaining HP for contributions and scoring. One combined confirmation shows total effective damage at the first impact. Only a positive-to-zero transition credits a kill.

Shared math in `aim.ts` reconstructs the shoulder camera from authoritative position and aim mode. A camera ray selects the nearest intended point. A second check covers the reach from torso to muzzle, then a ray from the muzzle resolves the closest obstruction or hit within the configured range. Shared axis-aligned arena boxes approximate walls, roofs, trees and rocks. Type-specific boxes distinguish body (base damage) and head (3×). Player bodies are excluded. The renderer eases ADS and camera return and predicts movement. These can briefly disagree with the canonical instantaneous view near cover or during transitions. There is no hitbox rewind.

The independent player damage function rounds incoming damage to whole points, floors 60% for absorption and caps it at available armor. Remaining damage reduces health. Clamp against the participant’s effective limits, initially 50 armor and 100 HP.

The client stamps a press with the latest observed server tick. A controlled sweep sent one fresh press at each millisecond offset over a second, with symmetric 200 ms round-trip time, 30 Hz ticks and 20 Hz samples. Six ticks accepted 510 of 1,000 because the most recent snapshot could already be nearly 50 ms old. Allowing one sampling period, rounded up to eight ticks, accepted all 1,000. Server queue expiry stays at 200 ms. There is no client-supplied damage, rewind or clock adjustment. Greater latency, congestion or dropped samples can still cause rejection.

## Horde navigation and combat

The Walker definition in `shared/enemies.ts` sets 100 HP, 1.8 m/s base speed, a 0.34 m collision radius, separate axis-aligned head and body boxes, 1.15 m reach, 0.4 s wind-up, 10 damage and 1.2 s post-strike cooldown. The server selects the nearest reachable living player by straight-line distance with a 0.8 m preference for the current target. It rechecks every 15–19 ticks and immediately after target loss. A strike requires clear reach through the wind-up. Breaking contact or changing targets cancels it. Health reaches zero once. Shots resolve in participant order before attacks, skip depleted enemies and credit only remaining HP as damage. Player hitboxes are excluded.

At startup the server builds a four-neighbor 0.5 m grid for each distinct clearance radius from expanded ground solids. Walker and Toxic share a grid. If a large enemy cannot occupy a valid player location near cover, it seeks a nearby clear melee position within reach. Ground-level line of sight gates impacts and rescues. It also checks edges, leaving raised lintels and roofs clear. Connected components filter inaccessible targets. Clear segments bypass search. Otherwise Manhattan A* uses integer priority buckets, at most two searches per simulation tick and 4,096 expanded cells per search. Each enemy holds one route, skips visible corners and replans after 23–35 ticks or when blocked. A missing path waits for another opportunity. There is no deferred search queue. Short-range pairwise repulsion steers moving enemies apart, and shared axis collision handles the actual steps. Dense crowds can bunch at narrow passages.

All five types share target selection, pursuit, navigation budget, separation and melee. Sizes fit both cabin doors. Base values precede wave speed and difficulty adjustments.

| Type   | First wave |   HP | m/s | Damage | Radius in m |
| ------ | ---------: | ---: | --: | -----: | ----------: |
| Walker |          1 |  100 | 1.8 |     10 |        0.34 |
| Runner |          3 |   70 | 4.5 |     15 |        0.29 |
| Brute  |          5 |  500 | 1.5 |     35 |        0.49 |
| Toxic  |          7 |  160 | 2.2 |     20 |        0.34 |
| Boss   |         10 | 3500 | 2.5 |     50 |        0.60 |

A Boss warns for 0.8 seconds before a 1.85 m melee strike. When available, its 4 m slam takes priority, locks its center for 1.4 seconds and checks each survivor at impact. The slam has a six-second cooldown and 1.2 seconds of recovery. Toxic deaths create 2.4 m pools for six seconds, dealing eight base damage each second starting one second after death. The oldest pool yields at the limit of 12. All pools clear at intermission or defeat.

## Runs and replication

Each simulation owns its wave controller, enemy collection and increasing numeric IDs scoped to the session UUID. The run goes from preparing to active, then alternates between active and intermission until all players die. Pause and reconnect stop the simulation clock, including spawn delays, combat and intermission. The server preserves counters, routes, votes and timers through a new input round.

- The base schedule starts at 12, 18, 25, 33, 42, 52, 63, 75, 88 and 100 enemies, then adds 13 per wave. Multiply by difficulty and independently by 0.65 in solo, rounding once to the nearest whole enemy, minimum one. Count, health and damage factors are respectively Easy (0.75, 0.75, 0.65), Normal (1, 1, 1), Hard (1.2, 1.3, 1.4) and Nightmare (1.5, 1.7, 1.8). Speed increases 2.5% of base per wave up to 135%.
- A repeating ten-slot pattern in `server/waves.ts` schedules six Walkers, two Runners, one Brute and one Toxic. Walkers fill locked slots. Every tenth wave replaces the first slot with one Boss. The schedule uses the spawn index, so a failed placement leaves the same type pending without growing a queue.
- The first spawn is immediate. Further attempts occur every 30 ticks with caps of 40 solo and 60 co-op. One-second spacing remains configurable while players learn the paid supply loop. A randomized perimeter scan skips blocked or unreachable sites, positions less than 8 m from a player and positions within 1 m or the combined enemy radii of an active enemy. New arrivals wait nine ticks before pursuing.
- Only an empty active list, no pending spawns and the scheduled kill count complete a wave. The 600-tick intermission permits movement. Each living player can vote once with an explicit session, round and wave. Unanimity starts the next wave on a simulation tick. Lobby and pause votes use separate state.
- After all toxic and melee impacts, the simulation spends an available solo self-revive before the wave controller counts living players. Otherwise zero HP ends solo. In co-op a downed participant cannot move, shoot or vote. The server counts 900 simulation ticks to bleed-out. A living teammate within 2.5 m holds E for 120 consecutive ticks, with visibility checked after movement and damage. Reliable E press and release actions carry the session, round, wave and a boolean. They are independent of volatile movement and render cadence. Release, loss of access or incapacitation cancels progress. Bleed-out wins a tie. Resume preserves progress for up to the input freshness window while awaiting a new sample and credits no idle time. Success restores half maximum HP and 60 ticks of protection. Outside the store zone a fresh E press in intermission votes Ready. After bleed-out the camera follows the survivor. A surviving teammate can finish the wave to respawn them after a penalty on the clear cabin approach. With nobody alive the server removes enemies, stops gameplay and retains the final state until departure or session expiry. Clients keep the results dialog until dismissed. Run time includes playable intermission and excludes pauses, disconnects and time on the results screen. Per-player revives, kills, headshot kills and effective damage sum to team totals. The attempted wave and last completed wave are distinct. Nothing persists across sessions.

Complete frames carry player scores, life, rescue eligibility, bleed-out, revive and protection counters, difficulty, boss wave flag and wind-up, live pool positions and lifetimes, wave counters, remaining intermission ticks, votes and living enemy tuples (ID, type, centimeter X and Z, milliradian yaw, HP, behavior). Rounding only affects transmission. Session, round and increasing tick checks reject stale frames. Transitions and hit-bearing frames use reliable Socket.IO delivery. The next complete state also restores authoritative outcomes if a cosmetic event is missed. Per shooter, consecutive misses coalesce and the transient buffer holds at most four shots to cover catch-up ticks. Recovery never replays shots. Navigation, animation and particles stay off the wire.

## Economy and inventory

The server owns a wallet and score per combatant. Each active enemy tracks effective contributions by participant ID, bounded by the two seats. Death credits the killer and any eligible assistant before the wave controller removes the enemy. At successful wave completion the single transition callback credits everyone, then charges each non-survivor once and restores only their configured vitals and spawn. This includes lethal damage on the clearing tick. A wipe skips this callback. See [eligibility and rounding](GAME_DESIGN.md#task-005a-rules).

The reliable transact event carries session ID, input round, an increasing 31-bit transaction sequence and either a catalog item ID or a recipient ID and amount. A per-player high-water mark prevents replays without request history. New rounds invalidate old requests. Session binding and running phase gate all orders. Only living players may transact. Transfers check both seats, safe integer amount, solvency and recipient headroom before synchronously changing both balances. The sender UI is in the cabin. Transfers require no recipient proximity.

For purchases, the server verifies the current player position against a 2.65 m circle at (−2.3, 0), computes the offer from shared static definitions and current inventory, and rejects unaffordable, full, unowned or invalid items. No client quote is accepted. A reliable receipt reports the outcome to the sender. Both peers receive balances, inventory and scores in complete frames, without repeating catalog data. Current equipment, timers, score and balance are plain snapshot data suitable for a later wave-boundary checkpoint. Input buffers, transient effects and transport state stay outside durable equipment. Each new session constructs fresh state.

### Task 005B simulation

- `shared/equipment.ts` defines levels, prices and equipment tuning. A client submits an item ID. The server quotes the next level from its own state and checks the cap and wallet. The active and stowed slots store only weapon IDs and ammunition. Pure helpers derive capacities and rates from the base catalog. Movement, stamina and replay use the same confirmed levels. No movement or combat input accepts modifiers.
- `Combat.damage` records hundredths of effective damage per target and shooter, clamps overkill, and runs rewards and a single loot roll on the positive-to-zero transition. Direct hits retain a remainder below 10,000 ten-thousandths of one HP. A full heal clears it. Firearm rays attempted and hit, deaths and self-revives join the run score. See [accounting and balance](GAME_DESIGN.md#task-005b-rules).
- `server/field.ts` belongs to one simulation. Throw and cycle share validated combat sequences, action limits and the pending input queue. A throw uses the post-movement position, validated yaw and pitch, checks active wave, dodge, inventory and cooldown, then decrements inventory and creates one projectile. The arc stays below the lintels. Every horizontal step uses the existing 0.5 m visibility ray to block low obstacles and wall crossings. Explosion, fire and pickup visibility use the same ray.
- Each tick advances existing loot, fire and projectiles before player actions. The field stores owner IDs separately from visible effects. Downing does not break attribution. Each enemy holds fixed burn, stun and immunity counters. After player actions, waves resolve toxic pools and enemy attacks, then invoke the life check before deciding a wipe or clear. Protection decreases after incoming damage. Paused and reconnecting sessions run no ticks.
- Drops reuse the Brute grid, which clears the player radius. A death near an obstacle uses a visible clear cell within pickup reach. The cell must connect to the starting approach. Stable increasing IDs, fixed caps, map iteration in seat order and synchronous collection prevent duplicate awards. Loot remains collectible during the break and clears at the next wave. Fire and flights end at intermission. Defeat clears all three.
- Complete frames carry copied level and inventory records, cooldowns, selection, self-revive, stats, projectile positions and fuse ticks, fire and loot positions and remaining ticks. Clients reconstruct effective stats, local models and effects. The session retains precise positions, velocity, attribution and enemy timers through recovery. No storage is implemented.

## Rendering and preferences

Three.js loads separately from the native English and Croatian UI. The menu and game batch static geometry and cache shadows. Context failure leaves a localized fallback. The game has a single animation loop, one procedural model per player ID and projected teammate labels. Remote poses use replicated movement, aim, facing and dodge state. Characters share geometry across six procedural weapon silhouettes. Replicated equipment and shot events drive swap, reload, recoil and melee poses. The cabin kiosk uses the static world batch. Vertical camera pitch stays local between combat commands. The flashlight is local. Enemies reuse the remote interpolation buffer, five instanced torso silhouettes and two shared limb batches. Two instanced ground layers display toxic pools, fire and attack warnings. A shared instance buffer draws pickups, grenades, stun markers, 16 flames per fire and up to six 16-spark bursts. Simulation ticks drive the visuals. Recovery clears bursts and primes the previous projectile sample. The scene loop drives walking, attack poses, hit reactions and up to 12 collapsing corpses lasting 1.3 seconds. Eight shot effect slots each have six blood fragments. Only the shooter gets the confirmed hitmarker. The shoulder camera sweeps against padded obstacles, retracts at obstructions and eases back. Pointer capture requires a gesture. A rejected request leaves drag controls available. Session disposal removes markers, event listeners, scene resources and the loop.

Local storage holds language, sensitivity, FOV and display name. The private ticket lives in memory and, for active games, tab session storage when available. Clearing it or closing the tab can forfeit recovery. Never share the ticket. Origin checks, protocol negotiation, seat limits and URL access provide no account authentication or privacy guarantee. Anyone with access can take an open seat. Use trusted local access. There is no matchmaking, database or production deployment.

## Measurement and extension points

### Task 005B mixed-horde loopback benchmark

Run `node tests/benchmark.ts` outside CI. Two real WebSocket clients on Normal wave ten start with 10,000 each, visit the shop and buy an AR or LMG, one level each of damage, capacity, fire rate and movement, and all three grenades. They strafe, aim, hold fire and throw all three types. The fixture accelerates spawns to one per tick and places six initial drops. The measured interval requires both players alive and 60 enemies throughout. The starting mix was 35 Walkers, 12 Runners, six Brutes, six Toxics and a Boss.

| Metric                | Linux, Node 24.22.3, AMD EPYC 9V74                                    |
| --------------------- | --------------------------------------------------------------------- |
| 181 ticks in 6.015 s  | 1.363 ms mean, 2.482 ms p95, 9.426 ms max                             |
| Navigation            | 362 searches, 337,038 expanded cells, at most two searches per update |
| 241 delivered frames  | 5,248 bytes mean, 5,494 max, 230 shot deliveries including 36 hits    |
| Peak field counts     | 6 pickups, 4 projectiles, 2 fires                                     |
| Aggregate JSON        | 210.27 kB/s outbound, 8.78 kB/s inbound                               |
| Combined Node process | 45.95 to 39.81 MB sampled heap, 126.53 MiB peak RSS                   |

Timings exclude transport and serialization. JSON sizes exclude event envelopes, transport headers and setup. Hardware, random paths and workload differ from the prior run. Larger snapshots include the field and equipment. These synthetic checks do not measure a production VPS, internet traffic or target-PC FPS.

For a separate accelerated check, `node --expose-gc tests/endurance.ts` runs 9,000 ticks with seeded randomness, boosted funding, accelerated spawns, incoming damage disabled, continuous purchases, shots, grenade throws and injected drops. The simulation recorded 697 kills and 8,664 full-horde samples. Peak loot, flights and fires were 24, 4 and 4. Post-collection heap samples at one-minute intervals were 24.26, 24.34, 24.40, 24.43 and 24.44 MiB. Peak RSS was 155.23 MiB. This checks five simulated minutes of churn in one process without sockets. It cannot rule out longer-term growth.

### Task 005A mixed-horde loopback benchmark

In the previous isolated process two real Socket.IO clients start Normal wave ten with 4,000 each, walk into the store, buy an AR and LMG, then strafe, aim and hold fire. Spawning accelerates to one per tick. The measured interval starts after both purchases with 35 Walkers, 12 Runners, six Brutes, six Toxics and a Boss. It requires two living players and 60 active enemies throughout.

| Metric                | Linux, Node 24.22.3, AMD EPYC 9V45                                                     |
| --------------------- | -------------------------------------------------------------------------------------- |
| 181 ticks in 6.043 s  | 1.036 ms mean, 1.880 ms p95, 4.528 ms max                                              |
| Navigation            | 362 searches, 343,906 expanded cells, at most two searches per update                  |
| 243 delivered frames  | 4,045 bytes mean, 4,283 max, 222 shot deliveries including 42 hits across both clients |
| Aggregate JSON        | 162.66 kB/s outbound, 8.56 kB/s inbound                                                |
| Combined Node process | 33.55 to 48.93 MB sampled heap, 126.33 MiB peak RSS                                    |

Simulation timings divide update time across catch-up ticks and exclude serialization and transport. JSON excludes event envelopes and network overhead. Both clients share the server process. The short sample includes allocations between collections. The previous probe used different hardware, positioning, navigation load and fire rates. Neither establishes sustained memory use, VPS capacity or desktop FPS.

### Task 004C mixed-horde loopback benchmark

The previous benchmark ran outside CI. Two real WebSocket Socket.IO clients strafe, aim and fire. The server starts at wave ten on Normal, accelerating spawning to one per tick. The full-load sample starts with 35 Walkers, 12 Runners, six Brutes, six Toxics and one Boss. The probe checks for 60 active enemies and both players alive throughout the six-second window. An earlier ten-second attempt lost full load. The shorter window isolates sustained two-client combat. Spawn locations vary.

| Metric                         | Observed on Node 24.22.3, Linux, Intel Xeon Platinum 8573C                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| 181 ticks in 6.037 s           | 0.867 ms mean, 1.460 ms p95, 19.822 ms maximum                                                  |
| A*                             | 346 searches, 25,467 cells expanded, at most two searches per update, longest route 117 points  |
| 243 frames across both clients | 3,712 bytes mean, 4,093 maximum, 68 delivered shots and 56 hit events including both recipients |
| Aggregate JSON payload         | 149.40 kB/s outbound, 6.57 kB/s inbound                                                         |
| Combined Node process          | 41.8 MB initial heap, 38.0 MB final heap, 119.6 MiB peak RSS                                    |

Simulation timing excludes serialization and network handling. JSON sizes exclude event names and transport overhead. The clients and server share a process. Hardware, mix and sample duration differ from Task 004B. These short probes do not establish long-term memory, rendering performance or VPS capacity.

### Task 004B loopback benchmark

The earlier benchmark ran outside CI. Two real WebSocket Socket.IO clients strafe, aim and fire on a local server. A synthetic 100-enemy schedule spawns up to one per tick to fill and maintain 60 active Walkers. The following sample used Node 24.22.3 on a Linux x86-64 KVM guest reporting AMD EPYC 9V45 with a two-CPU quota. The sample began at the cap and lasted 10.05 seconds.

| Metric                                   | Observed                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| 301 simulation ticks                     | 0.448 ms mean, 1.209 ms p95, 4.666 ms maximum                                 |
| A*                                       | 539 searches, 42,903 cells expanded, at most two searches per measured update |
| Longest retained route                   | 115 points                                                                    |
| 403 delivered frames across both clients | 3,532 bytes mean, 3,849 maximum                                               |
| JSON payload across both clients         | 141.65 kB/s outbound, 6.63 kB/s inbound                                       |
| Combined Node process                    | 22.7 to 34.2 MB sampled heap, 108.2 MiB peak RSS                              |

Timing covers simulation updates, dividing catch-up updates across their ticks. It excludes socket processing and serialization. Payloads exclude event names, transport overhead and lobby traffic. Clients and server share a process. Heap samples include allocations between collections. The short probe checks the cap and closes timers, clients and server. Automated tests separately check wave cleanup and fresh sessions. These measurements establish neither long-term memory behavior nor VPS capacity or target-PC frame rates.

### Historical measurements

In a five-second v0.3.0 Socket.IO probe with two synthetic moving clients, the server advanced 150 ticks and each client received 100 snapshots averaging 629 bytes of JSON. This implies about 25.2 kB/s outbound total before protocol overhead. A separate 600-second simulated clock run with varying movement, sprint and dodge produced 18,000 ticks and 12,000 frames averaging 696 bytes, with approximately 6.6 kB/s aggregate input payload. Sizes depend on numeric values and sequence lengths. These checks do not establish internet behavior, desktop FPS or VPS capacity.

A five-second v0.4.0-alpha.1 loopback probe used two stationary Socket.IO clients sending aim samples at about 30 Hz and pressing fire about three times per second each. Across 198 delivered frames, snapshots averaged 833 bytes excluding shots. Each shot averaged 160 bytes, with 24 shots and 19 hits delivered to both peers. Total JSON payload was about 34.6 kB/s outbound and 6.6 kB/s inbound, 41.3 kB/s combined. This excludes event names, transport overhead and lobby traffic. Outbound traffic rose about 9.4 kB/s over the earlier moving-client sample. Scenarios differ, so the comparison is approximate.

Keep future profile or account IDs independent of session membership and socket routing. Persistent saves would use a separate storage interface. More rooms could index sessions by session ID. Larger groups would need revised capacities, spawn validation, visual accents and UI testing. Neither extension changes the approved V1 scope.
