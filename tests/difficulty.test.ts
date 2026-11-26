import { describe, it, expect } from 'vitest';
import {
  createInitialState, reduce, waveDamage, waveComposition, totalEnemies,
  resolveWave, DIFFICULTIES, DIFFICULTY_TIERS,
} from '../src/core/index';

describe('difficulty tiers', () => {
  it('defines calm, storm, tempest with escalating multipliers', () => {
    expect(DIFFICULTY_TIERS).toEqual(['calm', 'storm', 'tempest']);
    expect(DIFFICULTIES.calm.damageMultiplier).toBe(1);
    expect(DIFFICULTIES.storm.damageMultiplier).toBeGreaterThan(1);
    expect(DIFFICULTIES.tempest.damageMultiplier).toBeGreaterThan(DIFFICULTIES.storm.damageMultiplier);
  });

  it('scales wave damage by tier', () => {
    const calm = waveDamage(5, 'calm');
    const storm = waveDamage(5, 'storm');
    const tempest = waveDamage(5, 'tempest');
    expect(storm.hull).toBeGreaterThan(calm.hull);
    expect(tempest.hull).toBeGreaterThan(storm.hull);
    expect(tempest.morale).toBeGreaterThan(calm.morale);
  });

  it('scales enemy counts by tier', () => {
    expect(totalEnemies(4, 'storm')).toBeGreaterThan(totalEnemies(4, 'calm'));
    expect(totalEnemies(4, 'tempest')).toBeGreaterThan(totalEnemies(4, 'storm'));
    expect(waveComposition(1, 'tempest')[0].count).toBeGreaterThanOrEqual(1);
  });

  it('setDifficulty only works in calm phase', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setDifficulty', difficulty: 'storm' });
    expect(s.difficulty).toBe('storm');
    s = reduce(s, { type: 'startWave' });
    s = reduce(s, { type: 'setDifficulty', difficulty: 'tempest' });
    expect(s.difficulty).toBe('storm');
  });

  it('resolveWave applies difficulty-scaled damage', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setDifficulty', difficulty: 'tempest' });
    s = reduce(s, { type: 'startWave' });
    const hullBefore = s.raft.hull;
    const out = resolveWave(s);
    const calm = resolveWave(reduce(createInitialState(), { type: 'startWave' }));
    expect(hullBefore - out.raft.hull).toBeGreaterThan(100 - calm.raft.hull);
  });

  it('tracks streak and bestStreak across completed waves', () => {
    let s = createInitialState();
    for (let i = 0; i < 3; i++) {
      s = reduce(s, { type: 'startWave' });
      s = reduce(s, { type: 'completeWave' });
    }
    expect(s.streak).toBe(3);
    expect(s.bestStreak).toBe(3);
  });

  it('resets streak on defeat but keeps bestStreak', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    s = reduce(s, { type: 'completeWave' });
    s = reduce(s, { type: 'startWave' });
    s = reduce(s, { type: 'damage', hull: 999, morale: 0 });
    expect(s.phase).toBe('defeat');
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(1);
  });
});
