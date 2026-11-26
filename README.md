# Driftwood

Browser idle/survival game: pilot a drifting raft, harvest salvage, repel waves.

## Layout
- `src/core/` — pure game logic (no DOM imports)
- `src/ui/` — thin browser shell
- `tests/` — Vitest tests

## Commands
- `bun install` — install deps
- `bun test` / `bun run test` — run tests
- `bun run dev` — dev server
- `bun run build` — typecheck + production build

## CI & Docker
- GitHub Actions (`.github/workflows/ci.yml`): typecheck, tests, build on push/PR.
- Docker: `docker build -t driftwood . && docker run -p 8080:80 driftwood` — multi-stage build (Bun build → nginx static serve). The static `dist/` output can also be served by any static host.
