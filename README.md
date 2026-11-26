# Driftwood

A browser idle/survival game: pilot a drifting raft, harvest salvage from the sea, and repel escalating waves of raiders. Idle progression (salvage, food, parts) is layered on top of a real-time survival pressure loop (hull, stamina, morale) so idling is risky, not just passive income.

## Layout

- `src/core/` — pure game logic, zero DOM imports (state model, idle loop, waves, skills, upgrades, crafting, save schema)
- `src/ui/` — thin browser shell (render + controller)
- `tests/` — Vitest tests

## Requirements

- [Bun](https://bun.sh) (install/test/build) — Node 22+ also works for Vite/Vitest

## Run locally

```sh
bun install
bun run dev        # Vite dev server (opens the game in a browser)
```

Production build:

```sh
bun run build      # tsc --noEmit && vite build → dist/
```

Serve `dist/` with any static host (see Docker below).

## Test

```sh
bun test           # or: bun run test
bun run typecheck  # tsc --noEmit
```

## CI & Docker

- GitHub Actions (`.github/workflows/ci.yml`): install, typecheck, test, build on push/PR.
- Docker: `docker build -t driftwood . && docker run -p 8080:80 driftwood` — multi-stage build (Bun build → nginx static serve). The static `dist/` output can also be served by any static host.

## Gameplay overview

- **Idle loop**: salvage/food/parts accrue per second (upgrade-scaled); offline progress is capped at 8 hours.
- **Survival loop**: start a wave; raiders attack for ~8s; hull/morale take damage (difficulty-scaled). Boss every 10th wave. Defeat when hull hits 0.
- **Skills**: repair (restore hull), rally (restore morale), flare (reduce incoming damage for 10s) — each with cooldown and stamina cost.
- **Upgrades**: hull, sails, lanterns, weapons, salvage yield.
- **Crafting**: planks, rope, lantern oil, rations from collected resources.
- **Difficulty tiers**: Calm / Storm / Tempest, with escalating waves and best-streak tracking.
- **Saves**: localStorage via an injected adapter; backup-code export/import (`DW1…`) with schema validation.

## Using the core as a plugin

The core in `src/core/` is framework-agnostic and DOM-free. To embed it in another app:

1. **Import the module** — `src/core/index.ts` (and `src/core/save.ts`) export the full API: `createInitialState`, `reduce`, `idleTick`, `offlineProgress`, `waveComposition`, `resolveWave`, `applySkill`, `applyUpgrade`, `craft`, `computeRates`, `upgradeMultipliers`, `DIFFICULTIES`, `SKILLS`, `UPGRADES`, `CRAFT_RECIPES`, plus the save helpers (`serializeSave`, `deserializeSave`, `exportBackupCode`, `importBackupCode`, `validateState`, `createStorageAdapter`).
2. **Provide the clock** — the core is pure; the host drives time. Call `idleTick(state, seconds)` for idle generation, `tickCooldowns(state, seconds)` for cooldown/flare decay, and `resolveWave(state)` when the wave timer ends.
3. **Provide persistence** — either use the built-in adapter with `localStorage` (`createStorageAdapter(window.localStorage)`), or inject any `KeyValueStorage` (`{ getItem, setItem, removeItem }`). For headless/server use, pass an in-memory or database-backed adapter.
4. **Render via your own UI** — the core returns plain serializable `GameState`; render it however you like. The bundled `src/ui/` shell is one example, not a dependency.
5. **Backup codes** — `exportBackupCode(state)` produces a `DW1…` string the player can copy; `importBackupCode(code)` validates and returns a `ValidationResult`.

### Example (headless)

```ts
import {
  createInitialState, reduce, idleTick, offlineProgress, resolveWave,
  tickCooldowns,
} from './src/core';
import { createStorageAdapter } from './src/core/save';

const storage = createStorageAdapter(myKeyValueStorage);
const loaded = storage.load();
let state = loaded.ok ? loaded.state : createInitialState();

// on app start: capped offline catch-up
const { state: caughtUp, secondsApplied } = offlineProgress(state, (Date.now() - savedAt) / 1000);
state = caughtUp; // secondsApplied is the capped seconds actually applied

// each tick (e.g. every 100ms)
state = idleTick(state, dt);
state = tickCooldowns(state, dt);

// start a wave via the reducer
state = reduce(state, { type: 'startWave' });

// when the wave timer elapses
state = resolveWave(state);

storage.save(state);
```

### Packaging

The core has no runtime dependencies beyond TypeScript types. To publish as a plugin/package:

- keep `src/core/` dependency-free (no DOM, no Node APIs),
- export it as an ES module (e.g. via `tsup`/`vite build` with a library entry, or ship the `.ts` sources with `"types"`),
- let the host app provide the clock and persistence, or ship the localStorage adapter as an optional convenience.

## Project structure

```
src/core/index.ts   # state model, reducer, idle loop, waves, skills, upgrades, crafting
src/core/save.ts    # save schema, validation, backup codes, storage adapter
src/ui/main.ts      # controller: fixed-timestep loop, click delegation, autosave
src/ui/render.ts    # pure render functions
src/ui/style.css    # styles
tests/              # Vitest suites (state, idle, waves, skills, upgrades, save, difficulty, stats)
```
