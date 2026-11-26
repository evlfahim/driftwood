import { describe, it, expect } from 'vitest';
import {
  createInitialState,
  reduce,
  isDefeated,
  MAX_MORALE,
  MAX_STAMINA,
} from '../src/core';

describe('createInitialState', () => {
  it('starts calm with full hull and zero waves', () => {
    const s = createInitialState();
    expect(s.phase).toBe('calm');
    expect(s.wave).toBe(0);
    expect(s.raft.hull).toBe(s.raft.maxHull);
    expect(s.resources).toEqual({ salvage: 0, food: 0, parts: 0 });
  });
});

describe('reduce: resources', () => {
  it('adds resources and tracks lifetime salvage', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'addResources', resources: { salvage: 5, food: 2 } });
    s = reduce(s, { type: 'addResources', resources: { salvage: 3 } });
    expect(s.resources.salvage).toBe(8);
    expect(s.resources.food).toBe(2);
    expect(s.totalSalvage).toBe(8);
  });

  it('spends resources when affordable, no-ops otherwise', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'addResources', resources: { salvage: 10 } });
    s = reduce(s, { type: 'spendResources', resources: { salvage: 4 } });
    expect(s.resources.salvage).toBe(6);
    const before = s;
    s = reduce(s, { type: 'spendResources', resources: { salvage: 100 } });
    expect(s).toBe(before);
  });

  it('does not mutate the input state', () => {
    const s = createInitialState();
    const snapshot = JSON.parse(JSON.stringify(s));
    reduce(s, { type: 'addResources', resources: { salvage: 5 } });
    expect(s).toEqual(snapshot);
  });
});

describe('reduce: damage and healing', () => {
  it('damages hull and morale, clamps at zero', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'damage', hull: 30, morale: 200 });
    expect(s.raft.hull).toBe(70);
    expect(s.raft.morale).toBe(0);
  });

  it('heals hull up to maxHull', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'damage', hull: 50, morale: 0 });
    s = reduce(s, { type: 'heal', hull: 999 });
    expect(s.raft.hull).toBe(s.raft.maxHull);
  });

  it('enters defeat phase when hull hits zero', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'damage', hull: 100, morale: 0 });
    expect(s.phase).toBe('defeat');
    expect(isDefeated(s)).toBe(true);
  });
});

describe('reduce: wave lifecycle', () => {
  it('startWave increments wave and sets phase', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    expect(s.wave).toBe(1);
    expect(s.phase).toBe('wave');
  });

  it('startWave is a no-op during a wave or defeat', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    const during = reduce(s, { type: 'startWave' });
    expect(during).toBe(s);
    s = reduce(s, { type: 'damage', hull: 100, morale: 0 });
    const afterDefeat = reduce(s, { type: 'startWave' });
    expect(afterDefeat).toBe(s);
  });

  it('completeWave returns to calm and records bestWave', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    s = reduce(s, { type: 'completeWave' });
    expect(s.phase).toBe('calm');
    expect(s.bestWave).toBe(1);
    s = reduce(s, { type: 'startWave' });
    s = reduce(s, { type: 'completeWave' });
    expect(s.bestWave).toBe(2);
  });

  it('completeWave is a no-op outside a wave', () => {
    const s = createInitialState();
    expect(reduce(s, { type: 'completeWave' })).toBe(s);
  });
});

describe('reduce: misc', () => {
  it('clamps morale and stamina', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setMorale', morale: 500 });
    expect(s.raft.morale).toBe(MAX_MORALE);
    s = reduce(s, { type: 'setStamina', stamina: -5 });
    expect(s.raft.stamina).toBe(0);
    s = reduce(s, { type: 'setStamina', stamina: 500 });
    expect(s.raft.stamina).toBe(MAX_STAMINA);
  });

  it('setMaxHull clamps current hull and floors the value', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setMaxHull', maxHull: 150.9 });
    expect(s.raft.maxHull).toBe(150);
    expect(s.raft.hull).toBe(100);
    s = reduce(s, { type: 'setMaxHull', maxHull: 50 });
    expect(s.raft.maxHull).toBe(50);
    expect(s.raft.hull).toBe(50);
  });
});
