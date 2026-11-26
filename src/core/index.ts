// Driftwood core: pure game-logic module, zero DOM imports.

export const CORE_VERSION = '0.2.0';

export interface CoreSmoke {
  ok: boolean;
  version: string;
}

export function coreSmoke(): CoreSmoke {
  return { ok: true, version: CORE_VERSION };
}

// ---------------------------------------------------------------------------
// Core game state model
// ---------------------------------------------------------------------------

export interface Resources {
  salvage: number;
  food: number;
  parts: number;
}

export type GamePhase = 'calm' | 'wave' | 'defeat';

export interface RaftState {
  hull: number;
  maxHull: number;
  morale: number; // 0..100
  stamina: number; // 0..100
}

export interface GameState {
  resources: Resources;
  raft: RaftState;
  wave: number;
  phase: GamePhase;
  bestWave: number;
  totalSalvage: number;
  cooldowns: Record<SkillId, number>;
  flareSeconds: number;
}

export const MAX_MORALE = 100;
export const MAX_STAMINA = 100;

export function createInitialState(): GameState {
  return {
    resources: { salvage: 0, food: 0, parts: 0 },
    raft: { hull: 100, maxHull: 100, morale: 80, stamina: 100 },
    wave: 0,
    phase: 'calm',
    bestWave: 0,
    totalSalvage: 0,
    cooldowns: { repair: 0, rally: 0, flare: 0 },
    flareSeconds: 0,
  };
}

export type GameAction =
  | { type: 'addResources'; resources: Partial<Resources> }
  | { type: 'spendResources'; resources: Partial<Resources> }
  | { type: 'damage'; hull: number; morale: number }
  | { type: 'heal'; hull: number }
  | { type: 'setMorale'; morale: number }
  | { type: 'setStamina'; stamina: number }
  | { type: 'startWave' }
  | { type: 'completeWave' }
  | { type: 'setMaxHull'; maxHull: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function canAfford(state: GameState, cost: Partial<Resources>): boolean {
  return (Object.keys(cost) as (keyof Resources)[]).every(
    (k) => (state.resources[k] ?? 0) >= (cost[k] ?? 0),
  );
}

/** Pure reducer: returns a new state, never mutates. Invalid actions are no-ops. */
export function reduce(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'addResources': {
      const resources = { ...state.resources };
      let gainedSalvage = 0;
      for (const k of Object.keys(action.resources) as (keyof Resources)[]) {
        const amt = Math.max(0, action.resources[k] ?? 0);
        resources[k] += amt;
        if (k === 'salvage') gainedSalvage = amt;
      }
      return { ...state, resources, totalSalvage: state.totalSalvage + gainedSalvage };
    }
    case 'spendResources': {
      if (!canAfford(state, action.resources)) return state;
      const resources = { ...state.resources };
      for (const k of Object.keys(action.resources) as (keyof Resources)[]) {
        resources[k] -= Math.max(0, action.resources[k] ?? 0);
      }
      return { ...state, resources };
    }
    case 'damage': {
      const hull = clamp(state.raft.hull - Math.max(0, action.hull), 0, state.raft.maxHull);
      const morale = clamp(state.raft.morale - Math.max(0, action.morale), 0, MAX_MORALE);
      const phase: GamePhase = hull <= 0 ? 'defeat' : state.phase;
      return { ...state, raft: { ...state.raft, hull, morale }, phase };
    }
    case 'heal': {
      const hull = clamp(state.raft.hull + Math.max(0, action.hull), 0, state.raft.maxHull);
      return { ...state, raft: { ...state.raft, hull } };
    }
    case 'setMorale': {
      const morale = clamp(action.morale, 0, MAX_MORALE);
      return { ...state, raft: { ...state.raft, morale } };
    }
    case 'setStamina': {
      const stamina = clamp(action.stamina, 0, MAX_STAMINA);
      return { ...state, raft: { ...state.raft, stamina } };
    }
    case 'startWave': {
      if (state.phase === 'defeat' || state.phase === 'wave') return state;
      return { ...state, phase: 'wave', wave: state.wave + 1 };
    }
    case 'completeWave': {
      if (state.phase !== 'wave') return state;
      const bestWave = Math.max(state.bestWave, state.wave);
      return { ...state, phase: 'calm', bestWave };
    }
    case 'setMaxHull': {
      const maxHull = Math.max(1, Math.floor(action.maxHull));
      const hull = Math.min(state.raft.hull, maxHull);
      return { ...state, raft: { ...state.raft, maxHull, hull } };
    }
    default:
      return state;
  }
}

export function isDefeated(state: GameState): boolean {
  return state.phase === 'defeat' || state.raft.hull <= 0;
}

// -------------------------------------------------------------------------------
// Idle salvage loop
// -------------------------------------------------------------------------------

export interface IdleRates {
  salvage: number;
  food: number;
  parts: number;
}

/** Base per-second generation rates (before upgrade multipliers). */
export const BASE_RATES: IdleRates = { salvage: 1, food: 0.5, parts: 0.25 };

/** Offline progress is capped at this many seconds of catch-up. */
export const OFFLINE_CAP_SECONDS = 8 * 3600;

export type IdleMultipliers = Partial<IdleRates>;

/** Compute effective per-second rates from base rates and multipliers. */
export function computeRates(multipliers: IdleMultipliers = {}): IdleRates {
  return {
    salvage: BASE_RATES.salvage * Math.max(0, multipliers.salvage ?? 1),
    food: BASE_RATES.food * Math.max(0, multipliers.food ?? 1),
    parts: BASE_RATES.parts * Math.max(0, multipliers.parts ?? 1),
  };
}

/** Apply `seconds` of idle generation. Returns a new state (never mutates). */
export function idleTick(
  state: GameState,
  seconds: number,
  multipliers: IdleMultipliers = {},
): GameState {
  if (seconds <= 0 || state.phase === 'defeat') return state;
  const rates = computeRates(multipliers);
  return reduce(state, {
    type: 'addResources',
    resources: {
      salvage: rates.salvage * seconds,
      food: rates.food * seconds,
      parts: rates.parts * seconds,
    },
  });
}

export interface OfflineResult {
  state: GameState;
  secondsApplied: number;
  resourcesGained: IdleRates;
}

/**
 * Compute offline progress for `elapsedSeconds`, capped at OFFLINE_CAP_SECONDS.
 * Returns the new state plus the applied seconds and resources gained.
 */
export function offlineProgress(
  state: GameState,
  elapsedSeconds: number,
  multipliers: IdleMultipliers = {},
  capSeconds: number = OFFLINE_CAP_SECONDS,
): OfflineResult {
  const secondsApplied = Math.max(0, Math.min(elapsedSeconds, capSeconds));
  const rates = computeRates(multipliers);
  const resourcesGained: IdleRates = {
    salvage: rates.salvage * secondsApplied,
    food: rates.food * secondsApplied,
    parts: rates.parts * secondsApplied,
  };
  const newState = idleTick(state, secondsApplied, multipliers);
  return { state: newState, secondsApplied, resourcesGained };
}

// -------------------------------------------------------------------------------
// Wave system
// -------------------------------------------------------------------------------

export type EnemyType = 'raider' | 'kraken' | 'boss';

export interface EnemySpec {
  type: EnemyType;
  count: number;
}

export const BOSS_EVERY = 10;

export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % BOSS_EVERY === 0;
}

/** Escalating enemy composition for a given wave number. */
export function waveComposition(wave: number): EnemySpec[] {
  if (wave <= 0) return [];
  const specs: EnemySpec[] = [];
  if (isBossWave(wave)) {
    specs.push({ type: 'boss', count: 1 });
    specs.push({ type: 'raider', count: 2 + Math.floor(wave / 2) });
  } else {
    specs.push({ type: 'raider', count: 3 + wave * 2 });
    if (wave >= 3) specs.push({ type: 'kraken', count: Math.floor(wave / 3) });
  }
  return specs;
}

export function totalEnemies(wave: number): number {
  return waveComposition(wave).reduce((sum, s) => sum + s.count, 0);
}

/** Raw damage a wave deals to hull and morale (before auto-defense/skills). */
export function waveDamage(wave: number): { hull: number; morale: number } {
  if (wave <= 0) return { hull: 0, morale: 0 };
  const boss = isBossWave(wave);
  const hull = (8 + wave * 4) * (boss ? 2.5 : 1);
  const morale = (5 + wave * 2) * (boss ? 1.5 : 1);
  return { hull: Math.round(hull), morale: Math.round(morale) };
}

/**
 * Resolve a wave: apply its damage to the raft. Returns a new state.
 * If hull reaches 0 the phase becomes 'defeat'; otherwise the wave is
 * completed (phase 'calm', bestWave updated). No-op if not in 'wave' phase.
 */
export function resolveWave(state: GameState): GameState {
  if (state.phase !== 'wave') return state;
  const dmg = waveDamage(state.wave);
  const reduction = totalHullReduction(state);
  const hull = Math.round(dmg.hull * (1 - reduction));
  const damaged = reduce(state, { type: 'damage', hull, morale: dmg.morale });
  if (damaged.phase === 'defeat') return damaged;
  return reduce(damaged, { type: 'completeWave' });
}

// -------------------------------------------------------------------------------
// Auto-defense and active skills
// -------------------------------------------------------------------------------

export type SkillId = 'repair' | 'rally' | 'flare';

export interface SkillDef {
  id: SkillId;
  name: string;
  cooldown: number; // seconds
  staminaCost: number;
  description: string;
}

export const SKILLS: Record<SkillId, SkillDef> = {
  repair: { id: 'repair', name: 'Repair', cooldown: 15, staminaCost: 20, description: 'Restore 30 hull' },
  rally: { id: 'rally', name: 'Rally', cooldown: 20, staminaCost: 15, description: 'Restore 25 morale' },
  flare: { id: 'flare', name: 'Flare', cooldown: 30, staminaCost: 10, description: '40% damage reduction for 10s' },
};

export const REPAIR_AMOUNT = 30;
export const RALLY_AMOUNT = 25;
export const FLARE_REDUCTION = 0.4;
export const FLARE_DURATION = 10;

/** Auto-defense hull-damage reduction, scales with wave, capped at 50%. */
export function autoDefenseReduction(state: GameState): number {
  return Math.min(0.5, 0.1 + 0.02 * state.wave);
}

/** Total hull-damage reduction including an active flare. */
export function totalHullReduction(state: GameState): number {
  const flare = state.flareSeconds > 0 ? FLARE_REDUCTION : 0;
  return Math.min(0.8, autoDefenseReduction(state) + flare);
}

/** Decrement cooldowns and flare timer by `seconds`. */
export function tickCooldowns(state: GameState, seconds: number): GameState {
  if (seconds <= 0) return state;
  const cooldowns = { ...state.cooldowns };
  let changed = false;
  for (const id of Object.keys(cooldowns) as SkillId[]) {
    const next = Math.max(0, cooldowns[id] - seconds);
    if (next !== cooldowns[id]) { cooldowns[id] = next; changed = true; }
  }
  const flareSeconds = Math.max(0, state.flareSeconds - seconds);
  if (flareSeconds !== state.flareSeconds) changed = true;
  if (!changed) return state;
  return { ...state, cooldowns, flareSeconds };
}

/** Apply an active skill. No-op if on cooldown, insufficient stamina, or defeated. */
export function applySkill(state: GameState, id: SkillId): GameState {
  if (state.phase === 'defeat') return state;
  const def = SKILLS[id];
  if (!def) return state;
  if (state.cooldowns[id] > 0) return state;
  if (state.raft.stamina < def.staminaCost) return state;

  let next: GameState = {
    ...state,
    raft: { ...state.raft, stamina: state.raft.stamina - def.staminaCost },
    cooldowns: { ...state.cooldowns, [id]: def.cooldown },
  };

  if (id === 'repair') {
    next = reduce(next, { type: 'heal', hull: REPAIR_AMOUNT });
  } else if (id === 'rally') {
    next = reduce(next, { type: 'setMorale', morale: next.raft.morale + RALLY_AMOUNT });
  } else if (id === 'flare') {
    next = { ...next, flareSeconds: FLARE_DURATION };
  }
  return next;
}
