# FINAL STAND 0.9.1 · Technical release candidate

Protocol 12, profile 1, solo checkpoint 3 and team checkpoint 2 are unchanged. Solo v2 and team v1 remain readable. Solo v1 is recognized but cannot Continue. Invalid files fail closed. Keep both players' existing browsers, site addresses and server data. This build corrects an immediate manual save after a shop order, rejects storage aliases into static files and reduces average horde update time. No balance or cap changes.

Review [local checks and open issues](QA.md), [performance](PERFORMANCE_007C4.md), [wave budgets](ECONOMY_007C4.md) and [hosting prerequisites](DEPLOYMENT.md). Owner acceptance, physical GPU and LAN measurements, listening and balance review, production verification and public release approval remain open. Check CI independently, including Windows storage.

## Owner acceptance · all pending

Use the [combined checklist](PLAYTEST_007C2_007C3.md) for PowerShell, backup, evidence and individual cases. Keep ordinary runs separate from optional admin stress tests. Leave unknown outcomes unchecked.

- [ ] Back up while stopped. Continue existing solo and team saves, compare both inventories, buy and immediately pause and save. Restart and verify both seats, including a transfer.
- [ ] Check uninterrupted W before and after a brief Shift tap, including after spawn and Resume.
- [ ] Compare body and camera movement near both cabin doors, trees, rocks and corners.
- [ ] Check lateral, reverse and diagonal speeds, Ctrl hold, C toggle and loss of focus.
- [ ] Check aim, shots, recoil, switching, reloads and melee.
- [ ] Rescue normally on the LAN, then interrupt each connection deliberately and verify frozen state, recovery and Resume.
- [ ] Play openings on all difficulties. Record first primary, first empty reserve and refill affordability.
- [ ] Compare owned and locked firearms, magazine and reserve after switching and rebuy attempts.
- [ ] Exercise Tier I caps, Tier II prerequisites and stacking with a stored weapon.
- [ ] Compare wave 10 and multiple bosses from wave 30, rewards and next-wave state.
- [ ] Listen for distinct shots, low rounds and armor loss. Check hit cues, shake, mute and recovery.
- [ ] Walk the expanded perimeter and every cabin room. Watch for blocked approaches or stuck spawns.
- [ ] Sample frame times and ping at 80 solo and 120 paired, including clustered effects.
- [ ] Run a long session with repeated pause, rejoin and menu cycles. Compare early and late memory, audio and responsiveness.
- [ ] Switch menu language, enter English gameplay and confirm the preference on return.
- [ ] Scroll both changelogs through 0.9.1 at small and large sizes. Inspect Croatian accents.

For a W interruption record both views with clocks, location, frame time, acknowledgement age, input gaps and tap timing. For a rescue disconnect record roles, wave, E progress, both connection histories and matching sanitized server lines before reload. Note recovery within 60 seconds and compare wallets, ammo and timers. Include build, GPU, resolution, quality and browser. Remove identities, addresses and secrets. Never share cookies, headers, tickets, credentials or save files.
