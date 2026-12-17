# Working on FINAL STAND

- Keep main stable. Work on a focused feature branch from the selected base. Use the existing checkout unless the owner requests a worktree. Submit reviewable commits and a pull request. Never merge or deploy without explicit owner approval.
- Stay within the assigned milestone. Use strict TypeScript and native HTML/CSS. Keep browser code in src/client, Node code in src/server and platform-independent contracts in src/shared. Keep balances configurable. Separate simulation, sessions, connections and storage.
- Use Node 24, npm ci and the committed lockfile. Minimize dependencies and explain additions. No paid dependencies, paid infrastructure, generative AI, machine learning or external inference integrations.
- Never commit secrets, private configuration, credentials, personal data, saves, node_modules or generated builds. Validate network data. Treat all client claims as untrusted.
- Update tests alongside behavior. Run npm run typecheck, npm run lint, npm run test and npm run build. Run npm run test:e2e after building for browser, server or integration changes. Never skip or weaken checks to hide defects.
- Use npm run format and review the diff. Maintain README and docs when architecture, design, commands or status change. Record dependency and asset sources and licenses in THIRD_PARTY_NOTICES.md.
- Report actual results. Distinguish implemented work, local verification, CI results, untested paths and blockers. Never describe targets as measurements or planned features as shipped.

## Execution and CI efficiency

- Explore only relevant files. Reuse existing architecture and dependencies. Avoid unrelated refactoring, dependency upgrades and repeated installs.
- During implementation, target the affected tests. Prefer cheap deterministic unit tests for simulation rules and browser tests for real browser behavior and critical end-to-end integration. Wait for observable conditions instead of sleeping.
- Reproduce failures and investigate their root cause. Rerun affected checks first, then broader checks when changes invalidate their results. Complete the applicable verification suite above before submission. Avoid redundant builds, test runs and formatting passes.
- Never weaken, disable or remove meaningful checks for speed. Keep CI simple and reuse the production build. Require measurements before adding caches, parallelization or sharding.
- Keep task reports concise and complete. Include actual test and CI durations where available.

## Collaboration

- Work sequentially. Check current main and the assigned branch before starting. Reuse verified work and coordinate ownership through docs/PROJECT_STATUS.md and docs/HANDOVER.md. No overlapping implementation or force-push.
- Push a small number of meaningful, recoverable checkpoints to the feature branch. Keep incomplete work out of main.
- Only use automatic squash merge with explicit owner authorization for that task, after required local checks, review and resolution of critical issues. Respect branch protections. Verify the merged tree matches the tested tree. Deployment needs separate approval.
- Codex must not poll or trigger CI. Report remote status as unknown when unobserved. Limit context and test iterations to affected paths, then complete applicable verification once.
