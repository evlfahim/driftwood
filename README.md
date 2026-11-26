# Driftwood

A browser idle/survival game: pilot a drifting raft, harvest salvage from the sea, and repel escalating waves of raiders — idle progression layered on a real-time survival pressure loop.

![Driftwood desktop](docs/screenshots/desktop.png)
![Driftwood mobile](docs/screenshots/mobile.png)

## Why Driftwood is different

| Alternative | What it lacks | What Driftwood adds |
| --- | --- | --- |
| Generic idle games | No active threat — idling is pure passive income | Survival pressure loop: waves, hull, stamina, morale — idling is risky |
| Base-defence idle games (e.g. idle-defender) | Horde-only, static wall | Idle raft-management between waves (salvage, upgrades, offline progress) plus a survival-focused raft |
| Unity-based idle survival projects | Heavy to run | Runs instantly in any browser with a lightweight TypeScript core |
| Idle games with weak save handling | Fragile saves | Validated localStorage saves, backup-code export/import, capped offline progress |

## Features

- **Idle raft loop** — salvage, food, and parts accrue per second (upgrade-scaled), with offline progress capped at 8 hours
- **Survival pressure loop** — waves of raiders attack the raft; hull, stamina, and morale degrade when ignored
- **Real-time wave combat** — auto-defense plus active skills: repair, rally, flare (cooldowns + stamina costs)
- **Upgrade tree** — hull, sails, lanterns, weapons, salvage yield
- **Salvage crafting** — planks, rope, lantern oil, rations
- **Difficulty tiers** — Calm / Storm / Tempest with escalating waves and a boss every 10th wave
- **Save/load** — localStorage via an injected adapter, backup-code export/import (`DW1…`), schema validation that rejects corrupt saves
- **Stats dashboard** — waves survived, salvage/sec, best streak, lifetime earnings, end-of-run summary
- **Plugin-friendly core** — pure game-logic module with zero DOM imports; the UI is a thin shell

## Install and run

Requirements: [Bun](https://bun.sh) (install/test/build); Node 22+ also works for Vite/Vitest.

```sh
bun install
bun run dev        # Vite dev server — opens the game in a browser
```

Production build:

```sh
bun run build      # tsc --noEmit && vite build → dist/
```

Serve `dist/` with any static host (see Docker below).

## Tests

```sh
bun test           # or: bun run test
bun run typecheck  # tsc --noEmit
```

## CI & Docker

- GitHub Actions (`.github/workflows/ci.yml`): install, typecheck, test, build on push/PR.
- Docker: `docker build -t driftwood . && docker run -p 8080:80 driftwood` — multi-stage build (Bun build → nginx static serve).

## Gameplay overview

- **Idle loop**: salvage/food/parts accrue per second (upgrade-scaled); offline progress is capped at 8 hours.
- **Survival loop**: start a wave; raiders attack for ~8s; hull/morale take damage (difficulty-scaled). Boss every 10th wave. Defeat when hull hits 0.
- **Skills**: repair (restore hull), rally (restore morale), flare (reduce incoming damage for 10s) — each with cooldown and stamina cost.
- **Upgrades**: hull, sails, lanterns, weapons, salvage yield.
- **Crafting**: planks, rope, lantern oil, rations from collected resources.
- **Difficulty tiers**: Calm / Storm / Tempest, with escalating waves and best-streak tracking.
- **Saves**: localStorage via an injected adapter; backup-code export/import (`DW1…`) with schema validation.

## Layout

- `src/core/` — pure game logic, zero DOM imports (state model, idle loop, waves, skills, upgrades, crafting, save schema)
- `src/ui/` — thin browser shell (render + controller)
- `tests/` — Vitest tests

## Becoming a plugin

The core engine (raft state, wave simulation, upgrades, save schema) lives in `src/core` with zero DOM imports. To wrap it as a plugin:

1. Expose `src/core` as an ES module / npm package.
2. Let the host app provide the clock and persistence (or use the built-in localStorage adapter).
3. Render via the host's UI, or run headless (e.g. a headless runner driving the pure core with a fixed timestep).

The core is framework-agnostic: no `window`, `document`, or `localStorage` references — persistence is injected, and base64 encode/decode is implemented in pure JS for headless/edge runtimes.
