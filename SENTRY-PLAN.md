# Driftwood

> A browser idle/survival game where you pilot a drifting raft, harvest salvage from the sea, and repel escalating waves of raiders — combining idle progression with a real-time survival pressure loop.

Task: Driftwood: browser idle/survival game where you manage a drifting raft, collecting salvage and repelling waves; better than generic idle games by adding a survival pressure loop. #game #web _(idea from Jarvis)_

## Why it is better than what exists
- Generic idle games with no active threat: Driftwood adds a survival pressure loop (waves, stamina, hull integrity) so idling is risky, not just passive income
- Base-defence games like idle-defender that are horde-only: Driftwood adds idle raft-management between waves (salvage, upgrades, offline progress) plus a survival-focused raft rather than a static wall
- Unity-based idle survival projects that are heavy to run: Driftwood runs instantly in any browser with a lightweight TypeScript core
- Idle games with weak save handling: Driftwood includes validated local saves, backup codes, and offline progress with capped catch-up

## Features
- Idle raft loop: auto-collect salvage, food, and parts over time with offline progress (capped)
- Survival pressure loop: waves of raiders/creatures attack the raft; hull, stamina, and morale degrade when ignored
- Real-time wave combat with auto-defense plus active skills (repair, rally, flare)
- Upgrade tree: hull, sails, lanterns, weapons, and salvage yield
- Salvage crafting: planks, rope, lantern oil, rations from collected resources
- Difficulty tiers (Calm, Storm, Tempest) with escalating waves and boss every 10th wave
- Save/load via localStorage with backup-code export/import and schema validation
- Stats dashboard: waves survived, salvage/sec, best streak, lifetime earnings
- Plugin-friendly core: pure game-logic module with no DOM dependencies, UI as a thin shell

## Stack
TypeScript + Vite + plain HTML/CSS (no paid services); core logic in a framework-agnostic TS module, UI in a thin shell; Bun for install/test/build; Vitest for tests

## Becoming a plugin
Core engine (raft state, wave simulation, upgrades, save schema) lives in src/core with zero DOM imports; the browser UI is a thin shell over it. To wrap as a plugin: expose the core as an ES module/npm package, let the host app provide the clock and persistence (or use the built-in localStorage adapter), and render via the host's UI or a headless headless-mode runner.

## Steps
- [x] 1. Set up Vite + TypeScript project with Bun, Vitest, and a src/core vs src/ui split; add a smoke test and run bun test
- [x] 2. Implement core game state model (raft, resources, hull, morale, wave counter) with pure reducer functions and unit tests
- [x] 3. Implement idle salvage loop: per-second resource generation, upgrade multipliers, and offline progress with a cap; test with fake timers
- [x] 4. Implement wave system: escalating enemy composition, boss every 10th wave, hull/morale damage, and win/loss resolution; test wave outcomes
- [x] 5. Implement auto-defense and active skills (repair, rally, flare) with cooldowns; test skill effects and cooldown gating
- [x] 6. Implement upgrade tree and crafting recipes; test unlock conditions and resource costs
- [x] 7. Implement save/load: localStorage adapter, backup-code export/import, schema validation rejecting corrupt saves; test round-trip and rejection
- [x] 8. Build the browser UI shell: raft status panel, wave banner, resource bar, upgrade/craft panels, and offline-progress toast
- [x] 9. Wire the UI to the core via a thin controller with a fixed-timestep loop; verify the game runs in dev mode
- [x] 10. Add difficulty tiers (Calm/Storm/Tempest), difficulty-scaled waves, and best-streak tracking; test scaling
- [x] 11. Add stats dashboard and end-of-run summary; test stat accumulation
- [x] 12. Add GitHub Actions CI (typecheck, test, build) and a Docker/static-serve path; verify the build
- [x] 13. Write README with how to run locally, how to test, and how to turn the core into a plugin
- [x] 14. Pass difficulty into totalEnemies in renderWaveBanner (and any other UI callers) so banner counts match the active tier
- [x] 15. Suppress the offline-progress toast when loaded state is in 'defeat' phase (or when secondsApplied is 0)
- [x] 16. Import SAVE_KEY from core/save.ts in main.ts instead of hardcoding 'driftwood.save.v1'
- [x] 17. Replace btoa/atob with a pure-base64 fallback in core/save.ts for headless/edge runtimes
