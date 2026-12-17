# Hosting prerequisites · planning only

No VPS access or deployment has been performed. Confirm the actual Linux distribution, CloudPanel configuration, domain, TLS certificate, process manager, disk space and capacity with the operator before rollout.

## Process and origin

- Build the reviewed revision with Node 24, `npm ci` including development tools and `npm run build`. Run the compiled app via `npm start` from the checkout with one dedicated unprivileged service account. Keep code read-only and use a private, persistent, absolute DATA_DIR outside the checkout, web roots and their aliases. Use mode 0700 on the directory and 0600 on files. Restrict changes to parent directories and links.
- Set HOST=127.0.0.1, PORT=3000 (or the chosen private port) and NODE_ENV=production. This enables secure cookies behind TLS. HTTPS=1 can also select secure mode. Always set `NODE_ENV=production` for hosting and keep diagnostics disabled. Production and secure serving reject Admin Area. A normal local start automatically enables it for a paused direct loopback host. Never expose a development process through a proxy, tunnel or port forward. A relay that removes forwarding metadata and rewrites Host and Origin to loopback can look local. Forwarded headers are grounds for rejection, never proof of identity. Use one process and one writer per data set. Configure bounded restart backoff, no overlapping upgrades and a stop timeout long enough to finish pending writes.
- Terminate HTTPS at NGINX. Redirect plain HTTP, allow only the configured public host, reject unknown hosts and firewall the upstream port. Preserve the validated public Host including any nondefault port, and pass the original Origin unchanged. Replace client-supplied forwarding headers at the trusted edge. The application uses configured secure mode and Host, without relying on forwarded client claims.
- Proxy the whole origin including /profile, /health and /socket.io/ to loopback. Support HTTP/1.1 polling and WSS. Pass Upgrade and map Connection to upgrade when Upgrade is present. Disable buffering for realtime traffic, set timeouts above the heartbeat interval plus timeout and test both transports. Do not cache personalized responses or Set-Cookie. Serve no data or repository paths.
- POST /profile requires exact HTTPS origin and X-Final-Stand: profile. The one-year __Host-fs-profile cookie has Secure, HttpOnly, SameSite=Strict and Path=/. Socket.IO checks supplied browser origins and protocol 12. A nonbrowser client may omit Origin. Authorization still depends on the cookie, membership and reconnect ticket. Changing from local HTTP to a secure domain does not transfer browser ownership.

## Operational checks

Keep edge body and header limits small, allowing polling framing for the 8,192-byte Socket.IO message limit. Rate-limit profile creation, connections and repeated handshake failures at the edge, allowing paired clients behind one address. Application event limits do not bound total anonymous profiles, concurrent idle sockets or disk usage. Monitor free space, inodes, failed writes, process memory, tick latency and restart counts. Rotate restricted logs, omit headers, cookies, tokens, query strings and bodies, and sanitize diagnostics.

Check GET /health for ok, 0.9.2 and protocol 12 locally and over TLS. This checks liveness only. Before accepting traffic test secure cookie persistence, denial of foreign origins, WSS reconnect, admin denial and a disposable save and restart on the target filesystem. Test realistic load separately. Retain the prior build and matching data backup for rollback.

## Consistent backup and recovery

1. Ask players to save at a supported boundary and verify success. Drain traffic, stop the service with SIGTERM and wait for listener shutdown and storage finalization. A process restart ends live sessions. Never depend on in-wave recovery.
2. With the writer stopped, copy the complete DATA_DIR including anonymous profiles, their solo checkpoints, records and histories, and the separate team documents. Save the matching revision and protected service and proxy configuration separately. Protect, date and verify copies, restrict access, encrypt backups and set a retention policy.
3. Restore a copy to an isolated private directory. Verify file contents, owner and permissions. Point an isolated compatible build at that directory and check profile, solo and both team seats using disposable test credentials for rehearsals. Do not overwrite the source or run two writers. For real recovery keep the damaged directory apart, restore the matched set while stopped, then verify health and controlled Continue before reopening.
4. The server stores hashed identifiers. A backup cannot recreate a lost browser cookie or prove ownership from a name. Keep the original site and browser profile. Never collect player cookies for backups.

The [local rehearsal](PERFORMANCE_007C4.md#disk-and-restart) used generated documents only. Remote proxy behavior, filesystem durability and actual operator recovery remain unverified.
