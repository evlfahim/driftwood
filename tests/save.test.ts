import { describe, it, expect } from 'vitest';
import { createInitialState, GameState } from '../src/core/index';
import {
  serializeSave,
  deserializeSave,
  validateState,
  validateSave,
  exportBackupCode,
  importBackupCode,
  createStorageAdapter,
  SAVE_KEY,
  KeyValueStorage,
} from '../src/core/save';

function sampleState(): GameState {
  const s = createInitialState();
  return {
    ...s,
    resources: { salvage: 42.5, food: 10, parts: 3 },
    raft: { hull: 70, maxHull: 120, morale: 65, stamina: 90 },
    wave: 7,
    phase: 'wave',
    bestWave: 6,
    totalSalvage: 500,
    cooldowns: { repair: 2, rally: 0, flare: 5 },
    flareSeconds: 4,
    upgrades: { hull: 2, sails: 1, lanterns: 0, weapons: 3, salvageYield: 1 },
  };
}

function memStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k)! : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('save serialization round-trip', () => {
  it('round-trips a full state', () => {
    const s = sampleState();
    const json = serializeSave(s, 1234);
    const res = deserializeSave(json);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state).toEqual(s);
  });

  it('rejects invalid JSON', () => {
    expect(deserializeSave('not json{').ok).toBe(false);
  });

  it('rejects wrong version', () => {
    const json = JSON.stringify({ version: 999, savedAt: 1, state: sampleState() });
    expect(deserializeSave(json).ok).toBe(false);
  });
});

describe('schema validation', () => {
  it('rejects corrupt resources', () => {
    const s = sampleState() as any;
    s.resources = { salvage: -1, food: 0, parts: 0 };
    expect(validateState(s).ok).toBe(false);
  });

  it('rejects out-of-range morale', () => {
    const s = sampleState() as any;
    s.raft = { ...s.raft, morale: 150 };
    expect(validateState(s).ok).toBe(false);
  });

  it('rejects invalid phase', () => {
    const s = sampleState() as any;
    s.phase = 'exploded';
    expect(validateState(s).ok).toBe(false);
  });

  it('rejects non-integer upgrade levels', () => {
    const s = sampleState() as any;
    s.upgrades = { ...s.upgrades, hull: 1.5 };
    expect(validateState(s).ok).toBe(false);
  });

  it('rejects missing cooldowns', () => {
    const s = sampleState() as any;
    delete s.cooldowns.flare;
    expect(validateState(s).ok).toBe(false);
  });

  it('sanitizes hull above maxHull', () => {
    const s = sampleState() as any;
    s.raft = { ...s.raft, hull: 999 };
    const res = validateState(s);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state.raft.hull).toBe(120);
  });

  it('rejects non-object input', () => {
    expect(validateState(null).ok).toBe(false);
    expect(validateState('x').ok).toBe(false);
  });
});

describe('backup codes', () => {
  it('exports and imports a code round-trip', () => {
    const s = sampleState();
    const code = exportBackupCode(s, 1234);
    expect(code.startsWith('DW1-')).toBe(true);
    const res = importBackupCode(code);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state).toEqual(s);
  });

  it('rejects tampered payload', () => {
    const code = exportBackupCode(sampleState(), 1234);
    const parts = code.split('-');
    parts[1] = parts[1].slice(0, -2) + 'xx';
    expect(importBackupCode(parts.join('-')).ok).toBe(false);
  });

  it('rejects malformed codes', () => {
    expect(importBackupCode('garbage').ok).toBe(false);
    expect(importBackupCode('XX1-abc-def').ok).toBe(false);
  });
});

describe('storage adapter', () => {
  it('saves and loads via injected storage', () => {
    const storage = memStorage();
    const adapter = createStorageAdapter(storage);
    const s = sampleState();
    adapter.save(s, 1234);
    expect(storage.data.has(SAVE_KEY)).toBe(true);
    const res = adapter.load();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state).toEqual(s);
  });

  it('returns error when no save exists', () => {
    const adapter = createStorageAdapter(memStorage());
    expect(adapter.load().ok).toBe(false);
  });

  it('clear removes the save', () => {
    const storage = memStorage();
    const adapter = createStorageAdapter(storage);
    adapter.save(sampleState());
    adapter.clear();
    expect(adapter.load().ok).toBe(false);
  });

  it('rejects corrupt stored data', () => {
    const storage = memStorage();
    storage.setItem(SAVE_KEY, '{"version":1,"savedAt":1,"state":{"resources":{"salvage":"bad"}}}');
    const adapter = createStorageAdapter(storage);
    expect(adapter.load().ok).toBe(false);
  });
});

describe('stats in saves', () => {
  it('round-trips stats', () => {
    let s = createInitialState();
    s = { ...s, stats: { wavesSurvived: 3, bossesDefeated: 1, skillsUsed: 2, upgradesBought: 1, craftsMade: 1, totalDamageTaken: 42 } };
    const env = JSON.parse(serializeSave(s));
    const res = validateSave(env);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state.stats.wavesSurvived).toBe(3);
  });

  it('rejects invalid stats', () => {
    const s = createInitialState();
    const env = JSON.parse(serializeSave(s));
    const bad = JSON.parse(JSON.stringify(env));
    bad.state.stats = { wavesSurvived: -1 };
    expect(validateSave(bad).ok).toBe(false);
  });

  it('defaults missing stats for older saves', () => {
    const s = createInitialState();
    const env = JSON.parse(serializeSave(s));
    const old = JSON.parse(JSON.stringify(env));
    delete old.state.stats;
    const res = validateSave(old);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state.stats.wavesSurvived).toBe(0);
  });
});
