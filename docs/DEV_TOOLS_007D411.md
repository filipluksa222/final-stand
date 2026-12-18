# Developer Tools · 007D.4.1.1

Permanent local tooling for the paused host. The server binds the extension only through the existing Admin Area direct loopback WebSocket gate. Every operation requires the current session and round. It rejects pending solo or pair writes and marks the session ineligible before applying a change. Manual, automatic and final writes use the same irreversible session flag. Reconnection preserves it. Opening the panel is read-only.

Start with a separate absolute DATA_DIR outside static files and a fresh browser profile. New Game in a normal profile can replace a checkpoint **before** the first pause. Never choose Replace to test tools on a valued save. Use Continue and pause immediately if inspecting an existing run. Changes cannot undo legitimate writes that finished before testing.
