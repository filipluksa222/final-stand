# Working on FINAL STAND

- Keep main stable. Work on a focused feature branch from the selected base. Use the existing checkout unless the owner requests a worktree. Submit reviewable commits and a pull request. Never merge or deploy without explicit owner approval.
- Stay within the assigned milestone. Use strict TypeScript and native HTML/CSS. Keep browser code in src/client, Node code in src/server and platform-independent contracts in src/shared. Keep balances configurable. Separate simulation, sessions, connections and storage.
- Use Node 24, npm ci and the committed lockfile. Minimize dependencies and explain additions. No paid dependencies, paid infrastructure, generative AI, machine learning or external inference integrations.
- Never commit secrets, private configuration, credentials, personal data, saves, node_modules or generated builds. Validate network data. Treat all client claims as untrusted.
- Update tests alongside behavior. Run npm run typecheck, npm run lint, npm run test and npm run build. Run npm run test:e2e after building for browser, server or integration changes. Never skip or weaken checks to hide defects.
- Use npm run format and review the diff. Maintain README and docs when architecture, design, commands or status change. Record dependency and asset sources and licenses in THIRD_PARTY_NOTICES.md.
- Report actual results. Distinguish implemented work, local verification, CI results, untested paths and blockers. Never describe targets as measurements or planned features as shipped.
