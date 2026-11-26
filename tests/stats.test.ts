import { describe, it, expect } from 'vitest';
import {
  createInitialState, reduce, resolveWave, applySkill, applyUpgrade, craft,
  isBossWave,
} from '../src/core/index';

describe('stats accumulation', () => {
  it('starts with zeroed stats', () => {
    const s = createInitialState();
    expect(s.stats).toEqual({ wavesSurvived: 0, bossesDefeated: 0, skillsUsed: 0, upgradesBought: 0, craftsMade: 0, totalDamageTaken: 0 });
  });

  it('counts waves survived and bosses defeated', () => {
    let s = createInitialState();
    // force wave 10 boss by setting wave
    s = { ...s, wave: 9 };
    s = reduce(s, { type: 'startWave' }); // wave 10
    expect(isBossWave(s.wave)).toBe(true);
    s = resolveWave(s);
    expect(s.stats.wavesSurvived).toBe(1);
    expect(s.stats.bossesDefeated).toBe(1);
  });

  it('counts skills used', () => {
    let s = createInitialState();
    s = applySkill(s, 'rally');
    expect(s.stats.skillsUsed).toBe(1);
  });

  it('counts upgrades bought and crafts made', () => {
    let s = createInitialState();
    s = { ...s, bestWave: 10, resources: { salvage: 500, food: 50, parts: 50 } };
    s = applyUpgrade(s, 'hull');
    expect(s.stats.upgradesBought).toBe(1);
    s = craft(s, 'planks');
    expect(s.stats.craftsMade).toBe(1);
  });

  it('tracks total damage taken across waves', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    const before = s.raft.hull;
    s = resolveWave(s);
    expect(s.stats.totalDamageTaken).toBeCloseTo(before - s.raft.hull, 5);
  });

  it('does not count defeated wave as survived', () => {
    let s = createInitialState();
    s = { ...s, raft: { ...s.raft, hull: 1 } };
    s = reduce(s, { type: 'startWave' });
    s = resolveWave(s);
    expect(s.phase).toBe('defeat');
    expect(s.stats.wavesSurvived).toBe(0);
  });
});
