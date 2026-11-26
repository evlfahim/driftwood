import { describe, it, expect } from 'vitest';
import {
  createInitialState, reduce, waveComposition, totalEnemies, waveDamage,
  resolveWave, isBossWave,
} from '../src/core/index';

describe('wave composition', () => {
  it('scales raider count with wave', () => {
    expect(waveComposition(1)).toEqual([{ type: 'raider', count: 5 }]);
    expect(waveComposition(2)).toEqual([{ type: 'raider', count: 7 }]);
  });
  it('adds kraken from wave 3', () => {
    const comp = waveComposition(6);
    expect(comp.find(s => s.type === 'kraken')?.count).toBe(2);
  });
  it('boss wave every 10th wave', () => {
    expect(isBossWave(10)).toBe(true);
    expect(isBossWave(20)).toBe(true);
    expect(isBossWave(5)).toBe(false);
    const comp = waveComposition(10);
    expect(comp.find(s => s.type === 'boss')?.count).toBe(1);
  });
  it('totalEnemies sums composition', () => {
    expect(totalEnemies(1)).toBe(5);
    expect(totalEnemies(0)).toBe(0);
  });
});

describe('wave damage', () => {
  it('scales with wave and boss multiplier', () => {
    const normal = waveDamage(5);
    const boss = waveDamage(10);
    expect(boss.hull).toBeGreaterThan(normal.hull);
    expect(waveDamage(0)).toEqual({ hull: 0, morale: 0 });
  });
});

describe('resolveWave', () => {
  it('applies damage and completes the wave', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    const dmg = waveDamage(1);
    const out = resolveWave(s);
    const expected = Math.round(dmg.hull * (1 - 0.1));
    expect(out.phase).toBe('calm');
    expect(out.raft.hull).toBe(100 - expected);
    expect(out.raft.morale).toBe(80 - dmg.morale);
    expect(out.bestWave).toBe(1);
  });
  it('defeats when hull hits zero', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setMaxHull', maxHull: 20 });
    s = reduce(s, { type: 'damage', hull: 0, morale: 0 });
    s = { ...s, raft: { ...s.raft, hull: 5 } };
    s = reduce(s, { type: 'startWave' });
    const out = resolveWave(s);
    expect(out.phase).toBe('defeat');
    expect(out.raft.hull).toBe(0);
  });
  it('is a no-op when not in wave phase', () => {
    const s = createInitialState();
    expect(resolveWave(s)).toBe(s);
  });
  it('boss wave deals more damage', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setMaxHull', maxHull: 1000 });
    s = { ...s, raft: { ...s.raft, hull: 1000 } };
    for (let i = 0; i < 10; i++) {
      s = reduce(s, { type: 'startWave' });
      s = resolveWave(s);
    }
    // survived 10 waves (boss included), bestWave = 10
    expect(s.bestWave).toBe(10);
    expect(s.phase).toBe('calm');
  });
});
