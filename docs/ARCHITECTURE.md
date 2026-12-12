# Architecture

## Implemented in 0.2.0

One npm project runs on Node 24. Both entry points use src/server/server.ts to construct a fresh HTTP server with Socket.IO attached. In development Vite runs as middleware with HMR on the same HTTP server, so no separate port, proxy or CORS exception is required. Production uses TypeScript output and sirv for Vite's dist/client directory. The working directory is the project root. SIGINT and SIGTERM close the transport, HTTP listener and any development middleware.

- GET /health responds with status, application version and protocol number. It indicates service availability only.
- Each Socket.IO connection sends an auth object with a numeric protocol field. This is version negotiation despite the field name. The server compares it with the shared constant and rejects incompatible clients before connection. Compatible connections receive a welcome event carrying the server protocol. The menu requires a compatible reply to show online and tracks disconnects and errors. Socket.IO can retry transport failures. No gameplay state is sent over the socket.
- The transport limits incoming messages to 8192 bytes and checks browser origins against the request host. Nonbrowser clients may omit Origin. Neither this check nor protocol negotiation authenticates a person. There are no gameplay messages or trusted client identity fields.
- src/shared/config.ts holds version, language, capacity and tick targets. The local simulation uses the configured 30 Hz rate. Capacity remains a design input. There is no server admission logic, game session or storage.
- The DOM menu uses local English and Croatian strings with English fallback. The Three.js module loads separately. Seeded geometry is merged for static surfaces, with a cached shadow map, ambient hemisphere light, moonlight and porch light. Rendering caps pixel ratio at 1.5, tracks viewport size and respects reduced motion. Context loss or initialization failure leaves localized instructions and an independent connection indicator. Page disposal releases resources.

## Local character prototype

- The menu keeps its Socket.IO connection across scene changes. Singleplayer disposes the preview and starts a fresh client session. Pause stops the animation loop, clears keys and releases the pointer. Resume resets the clock and requests lock from a button click. A rejected request leaves drag controls available. Returning aborts session listeners, stops rendering and releases scene resources before rebuilding the preview.
- The client samples camera-relative axes, view yaw, sprint and aim. Space queues a single dodge press for the next tick. Mouse deltas update yaw and clamped pitch independently of the simulation rate. The render loop accumulates fixed ticks, caps catch-up at 250 ms after a stall and interpolates position and facing between the last two states.
- `src/shared/movement.ts` advances one player state by one command. It imports no browser or rendering APIs. Walk and sprint speeds are 4 and 6.5 m/s. Sprint spends 15 stamina/s. Exhaustion stops sprint until release or recovery to 25. A dodge locks direction for 10 ticks, moves up to 3 m and spends 25. Regeneration starts after 24 inactive ticks and restores 20/s up to 100. These values are provisional.
- `src/shared/world.ts` describes the flat arena, spawn and seeded solid boxes used by both collision and rendering. The square footprint moves one axis at a time in bounded substeps to slide along walls and prevent tunneling. Two door gaps admit the player. There is no vertical movement. The camera sweeps a padded segment from the player to the shoulder view, retracts at obstructions and eases back. At very short distances it hides the character to avoid looking through the model.
- The procedural character reads simulation state and can be replaced independently. The menu and arena share a static geometry batching helper. Static shadows are cached. The prototype uses simple box approximations for rocks, trunks and overhead geometry. Equipment and limb poses are visual only. Health and armor are placeholders.
- Preferences are browser-local. Fullscreen and pointer lock depend on current browser permissions. No identity or game progress is stored.

## Intended design for V1 and beyond

A session manager should own admission and lifecycle, with one active session in V1. Each session should own its own authoritative simulation. Clients provide validated inputs, while the server decides outcomes and publishes state. Start testing at the configured 30 Hz. Keep timing, rules and balance data separate from rendering and transport.

A future server can validate and sequence input commands per participant, run the same fixed-step function against its own map and acknowledge the last processed command with each snapshot. That would let the local client reconcile predictions by replaying outstanding inputs and interpolate remote states. The current tick counter is local only. No gameplay protocol or prediction is implemented.

Use a collection keyed by stable PlayerId within a SessionId. A persistent ProfileId identifies a profile across runs. Socket IDs identify transient connections only. Rebinding after disconnect must validate the returning participant before restoring state. Spectators receive read-only state. Apply participant and mode capacities centrally. Avoid global mutable game state, numbered player variables and assumptions that block future rooms.

V1 plans server-issued anonymous profiles. A browser losing local identity data or switching devices may lose access to progress without account recovery. A shared URL can be forwarded, logged or discovered. Anyone who can reach it could occupy a slot. Two users do not make a session private. Do not expose this development server as a private service.

When persistence arrives, introduce a storage interface outside simulation for versioned JSON checkpoints and statistics with atomic replacement. Keep data outside the web root and Git. Later implementations could link profiles to accounts or switch to a database. New maps, enemies, weapons, upgrades and difficulty presets should be data-driven. Future room counts and three- or four-player modes should reuse session boundaries and configurable limits. None of those systems ship in this milestone.
