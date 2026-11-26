import { describe, it, expect } from 'vitest';
import {
  createInitialState, reduce, applySkill, tickCooldowns, autoDefenseReduction,
  totalHullReduction, resolveWave, SKILLS, REPAIR_AMOUNT,
  FLARE_DURATION, FLARE_REDUCTION,
} from '../src/core/index';

describe('auto-defense', () => {
  it('scales with wave, capped at 50%', () => {
    let s = createInitialState();
    expect(autoDefenseReduction(s)).toBeCloseTo(0.1);
    s = { ...s, wave: 20 };
    expect(autoDefenseReduction(s)).toBeCloseTo(0.5);
  });
  it('flare adds reduction', () => {
    let s = createInitialState();
    s = { ...s, flareSeconds: 5 };
    expect(totalHullReduction(s)).toBeCloseTo(0.1 + FLARE_REDUCTION);
  });
});

describe('applySkill', () => {
  it('repair restores hull and sets cooldown', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'damage', hull: 50, morale: 0 });
    const out = applySkill(s, 'repair');
    expect(out.raft.hull).toBe(s.raft.hull + REPAIR_AMOUNT);
    expect(out.cooldowns.repair).toBe(SKILLS.repair.cooldown);
    expect(out.raft.stamina).toBe(100 - SKILLS.repair.staminaCost);
  });
  it('rally restores morale', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setMorale', morale: 40 });
    const out = applySkill(s, 'rally');
    expect(out.raft.morale).toBe(65);
  });
  it('flare sets flare timer', () => {
    const out = applySkill(createInitialState(), 'flare');
    expect(out.flareSeconds).toBe(FLARE_DURATION);
  });
  it('blocked while on cooldown', () => {
    let s = applySkill(createInitialState(), 'repair');
    const out = applySkill(s, 'repair');
    expect(out).toBe(s);
  });
  it('blocked with insufficient stamina', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'setStamina', stamina: 5 });
    const out = applySkill(s, 'repair');
    expect(out).toBe(s);
  });
  it('blocked when defeated', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'damage', hull: 100, morale: 0 });
    expect(applySkill(s, 'repair')).toBe(s);
  });
});

describe('tickCooldowns', () => {
  it('decrements cooldowns and flare timer', () => {
    let s = applySkill(createInitialState(), 'flare');
    const out = tickCooldowns(s, 5);
    expect(out.cooldowns.flare).toBe(SKILLS.flare.cooldown - 5);
    expect(out.flareSeconds).toBe(FLARE_DURATION - 5);
  });
  it('clamps at zero', () => {
    let s = applySkill(createInitialState(), 'repair');
    const out = tickCooldowns(s, 999);
    expect(out.cooldowns.repair).toBe(0);
  });
});

describe('resolveWave with auto-defense', () => {
  it('reduces hull damage', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    const out = resolveWave(s);
    const raw = 8 + 1 * 4;
    const expected = Math.round(raw * (1 - autoDefenseReduction(s)));
    expect(out.raft.hull).toBe(100 - expected);
  });
  it('flare reduces damage further', () => {
    let s = createInitialState();
    s = reduce(s, { type: 'startWave' });
    s = { ...s, flareSeconds: 5 };
    const out = resolveWave(s);
    const raw = 12;
    const expected = Math.round(raw * (1 - totalHullReduction(s)));
    expect(out.raft.hull).toBe(100 - expected);
  });
});
