# Architecture

## Implemented in 0.1.0

One npm project runs on Node 24. Both entry points use src/server/server.ts to construct a fresh HTTP server with Socket.IO attached. In development Vite runs as middleware with HMR on the same HTTP server, so no separate port, proxy or CORS exception is required. Production uses TypeScript output and sirv for Vite's dist/client directory. The working directory is the project root. SIGINT and SIGTERM close the transport, HTTP listener and any development middleware.

- GET /health responds with status, application version and protocol number. It indicates service availability only.
- Each Socket.IO connection sends an auth object with a numeric protocol field. This is version negotiation despite the field name. The server compares it with the shared constant and rejects incompatible clients before connection. Compatible connections receive a welcome event carrying the server protocol. The menu requires a compatible reply to show online and tracks disconnects and errors. Socket.IO can retry transport failures. No gameplay state exists to restore.
- The transport limits incoming messages to 8192 bytes and checks browser origins against the request host. Nonbrowser clients may omit Origin. Neither this check nor protocol negotiation authenticates a person. There are no gameplay messages or trusted client identity fields.
- src/shared/config.ts holds version, language, capacity and tick targets. Capacity and frequency are design inputs only. There is no participant admission logic, session, storage or simulation loop.
- The DOM menu uses local English and Croatian strings with English fallback. The Three.js module loads separately. Seeded geometry is merged for static surfaces, with a cached shadow map, ambient hemisphere light, moonlight and porch light. Rendering caps pixel ratio at 1.5, tracks viewport size and respects reduced motion. Context loss or initialization failure leaves localized instructions and an independent connection indicator. Page disposal releases resources.

## Intended design for V1 and beyond

A session manager should own admission and lifecycle, with one active session in V1. Each session should own its own authoritative simulation. Clients provide validated inputs, while the server decides outcomes and publishes state. Start testing at the configured 30 Hz. Keep timing, rules and balance data separate from rendering and transport.

Use a collection keyed by stable PlayerId within a SessionId. A persistent ProfileId identifies a profile across runs. Socket IDs identify transient connections only. Rebinding after disconnect must validate the returning participant before restoring state. Spectators receive read-only state. Apply participant and mode capacities centrally. Avoid global mutable game state, numbered player variables and assumptions that block future rooms.

V1 plans server-issued anonymous profiles. A browser losing local identity data or switching devices may lose access to progress without account recovery. A shared URL can be forwarded, logged or discovered. Anyone who can reach it could occupy a slot. Two users do not make a session private. Do not expose this development server as a private service.

When persistence arrives, introduce a storage interface outside simulation for versioned JSON checkpoints and statistics with atomic replacement. Keep data outside the web root and Git. Later implementations could link profiles to accounts or switch to a database. New maps, enemies, weapons, upgrades and difficulty presets should be data-driven. Future room counts and three- or four-player modes should reuse session boundaries and configurable limits. None of those systems ship in this milestone.
