# Changelog

## 0.1.0

Initial release.

- Idle raft loop: salvage/food/parts accrue per second with upgrade multipliers; offline progress capped at 8 hours
- Survival pressure loop: escalating waves, boss every 10th wave, hull/morale/stamina degradation, defeat at 0 hull
- Real-time wave combat with auto-defense and active skills (repair, rally, flare) with cooldowns and stamina costs
- Upgrade tree: hull, sails, lanterns, weapons, salvage yield
- Salvage crafting: planks, rope, lantern oil, rations
- Difficulty tiers (Calm / Storm / Tempest) with difficulty-scaled waves and best-streak tracking
- Save/load via localStorage with schema validation, backup-code export/import (`DW1…`), and pure-JS base64 for headless runtimes
- Stats dashboard: waves survived, salvage/sec, best streak, lifetime earnings, end-of-run summary
- Plugin-friendly core: pure TypeScript module with zero DOM imports; thin browser UI shell
- Vitest test suite, GitHub Actions CI (typecheck, test, build), Docker/nginx static-serve path
