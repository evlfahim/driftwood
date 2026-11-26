import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createInitialState,
  computeRates,
  idleTick,
  offlineProgress,
  BASE_RATES,
  OFFLINE_CAP_SECONDS,
} from '../src/core';

afterEach(() => vi.useRealTimers());

describe('computeRates', () => {
  it('returns base rates with no multipliers', () => {
    expect(computeRates()).toEqual(BASE_RATES);
  });
  it('applies multipliers per resource', () => {
    const r = computeRates({ salvage: 2, food: 4 });
    expect(r.salvage).toBe(2);
    expect(r.food).toBe(2);
    expect(r.parts).toBe(0.25);
  });
  it('clamps negative multipliers to zero', () => {
    expect(computeRates({ salvage: -5 }).salvage).toBe(0);
  });
});

describe('idleTick', () => {
  it('generates resources over time', () => {
    let s = createInitialState();
    s = idleTick(s, 10);
    expect(s.resources.salvage).toBeCloseTo(10);
    expect(s.resources.food).toBeCloseTo(5);
    expect(s.resources.parts).toBeCloseTo(2.5);
    expect(s.totalSalvage).toBeCloseTo(10);
  });
  it('is a no-op for non-positive seconds or defeated state', () => {
    const s = createInitialState();
    expect(idleTick(s, 0)).toBe(s);
    expect(idleTick(s, -1)).toBe(s);
    const defeated = { ...s, phase: 'defeat' as const };
    expect(idleTick(defeated, 10)).toBe(defeated);
  });
  it('respects multipliers', () => {
    const s = idleTick(createInitialState(), 10, { salvage: 3 });
    expect(s.resources.salvage).toBeCloseTo(30);
  });
});

describe('offlineProgress', () => {
  it('applies elapsed seconds when under the cap', () => {
    const r = offlineProgress(createInitialState(), 100, {}, OFFLINE_CAP_SECONDS);
    expect(r.secondsApplied).toBe(100);
    expect(r.resourcesGained.salvage).toBeCloseTo(100);
    expect(r.state.resources.salvage).toBeCloseTo(100);
  });
  it('caps catch-up at the cap', () => {
    const r = offlineProgress(createInitialState(), 99999);
    expect(r.secondsApplied).toBe(OFFLINE_CAP_SECONDS);
    expect(r.resourcesGained.salvage).toBeCloseTo(OFFLINE_CAP_SECONDS);
  });
  it('handles zero/negative elapsed', () => {
    const r = offlineProgress(createInitialState(), -5);
    expect(r.secondsApplied).toBe(0);
    expect(r.resourcesGained.salvage).toBe(0);
  });
});

describe('fake timers', () => {
  it('simulates a tick loop with vi.useFakeTimers', () => {
    vi.useFakeTimers();
    let s = createInitialState();
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(1000);
      s = idleTick(s, 1);
    }
    expect(s.resources.salvage).toBeCloseTo(5);
  });
});
