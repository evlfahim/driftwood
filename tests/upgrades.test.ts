import { describe, it, expect } from 'vitest';
import {
  createInitialState, reduce, applyUpgrade, upgradeCost, isUpgradeUnlocked,
  isUpgradeMaxed, canUpgrade, upgradeMultipliers, weaponsBonus,
  craft, canCraft, isCraftUnlocked, UPGRADES,
} from '../src/core/index';

function stateWith(bestWave: number, resources = { salvage: 100, food: 50, parts: 50 }) {
  let s = createInitialState();
  s = { ...s, bestWave, resources: { ...resources } };
  return s;
}

describe('upgrades', () => {
  it('unlocks only after required bestWave', () => {
    expect(isUpgradeUnlocked(stateWith(0), 'hull')).toBe(false);
    expect(isUpgradeUnlocked(stateWith(1), 'hull')).toBe(true);
    expect(isUpgradeUnlocked(stateWith(1), 'sails')).toBe(false);
    expect(isUpgradeUnlocked(stateWith(2), 'sails')).toBe(true);
  });

  it('scales cost with level', () => {
    const s = stateWith(10);
    const c0 = upgradeCost(s, 'hull');
    const s1 = applyUpgrade(s, 'hull');
    const c1 = upgradeCost(s1, 'hull');
    expect(c0.salvage).toBe(20);
    expect(c1.salvage!).toBeGreaterThan(c0.salvage!);
  });

  it('applies hull upgrade and deducts cost', () => {
    const s = stateWith(10);
    const next = applyUpgrade(s, 'hull');
    expect(next.upgrades.hull).toBe(1);
    expect(next.raft.maxHull).toBe(125);
    expect(next.resources.salvage).toBe(80);
  });

  it('rejects unaffordable or locked upgrades', () => {
    const poor = stateWith(10, { salvage: 0, food: 0, parts: 0 });
    expect(canUpgrade(poor, 'hull')).toBe(false);
    expect(applyUpgrade(poor, 'hull')).toBe(poor);
    const locked = stateWith(0);
    expect(canUpgrade(locked, 'hull')).toBe(false);
  });

  it('maxes out', () => {
    let s = stateWith(10, { salvage: 100000, food: 0, parts: 100000 });
    for (let i = 0; i < UPGRADES.hull.maxLevel; i++) s = applyUpgrade(s, 'hull');
    expect(isUpgradeMaxed(s, 'hull')).toBe(true);
    expect(canUpgrade(s, 'hull')).toBe(false);
  });

  it('computes multipliers and weapons bonus', () => {
    let s = stateWith(10, { salvage: 10000, food: 0, parts: 10000 });
    s = applyUpgrade(s, 'sails');
    s = applyUpgrade(s, 'salvageYield');
    s = applyUpgrade(s, 'lanterns');
    s = applyUpgrade(s, 'weapons');
    const m = upgradeMultipliers(s);
    expect(m.salvage).toBeCloseTo(1 + 0.15 + 0.20);
    expect(m.food).toBeCloseTo(1.10);
    expect(weaponsBonus(s)).toBeCloseTo(0.05);
  });
});

describe('crafting', () => {
  it('unlocks by bestWave', () => {
    expect(isCraftUnlocked(stateWith(0), 'planks')).toBe(false);
    expect(isCraftUnlocked(stateWith(1), 'planks')).toBe(true);
    expect(isCraftUnlocked(stateWith(2), 'rope')).toBe(true);
  });

  it('crafts planks: deducts cost and heals', () => {
    let s = stateWith(5);
    s = reduce(s, { type: 'damage', hull: 50, morale: 0 });
    const hullBefore = s.raft.hull;
    const next = craft(s, 'planks');
    expect(next.resources.salvage).toBe(97);
    expect(next.raft.hull).toBe(Math.min(next.raft.maxHull, hullBefore + 20));
  });

  it('crafts rope: increases max hull', () => {
    const s = stateWith(5);
    const next = craft(s, 'rope');
    expect(next.raft.maxHull).toBe(110);
  });

  it('crafts rations: restores stamina', () => {
    let s = stateWith(5);
    s = reduce(s, { type: 'setStamina', stamina: 10 });
    const next = craft(s, 'rations');
    expect(next.raft.stamina).toBe(40);
    expect(next.resources.food).toBe(47);
  });

  it('rejects unaffordable crafts', () => {
    const s = stateWith(5, { salvage: 0, food: 0, parts: 0 });
    expect(canCraft(s, 'planks')).toBe(false);
    expect(craft(s, 'planks')).toBe(s);
  });

  it('crafts lanternOil: restores morale', () => {
    let s = stateWith(5);
    s = reduce(s, { type: 'setMorale', morale: 20 });
    const next = craft(s, 'lanternOil');
    expect(next.raft.morale).toBe(35);
  });
});
