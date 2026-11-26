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
