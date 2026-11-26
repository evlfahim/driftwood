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

export type DifficultyTier = 'calm' | 'storm' | 'tempest';

export interface Stats {
  wavesSurvived: number;
  bossesDefeated: number;
  skillsUsed: number;
  upgradesBought: number;
  craftsMade: number;
  totalDamageTaken: number; // hull damage taken (lifetime)
}

export function createStats(): Stats {
  return { wavesSurvived: 0, bossesDefeated: 0, skillsUsed: 0, upgradesBought: 0, craftsMade: 0, totalDamageTaken: 0 };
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
  upgrades: Record<UpgradeId, number>;
  difficulty: DifficultyTier;
  streak: number;
  bestStreak: number;
  stats: Stats;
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
    upgrades: { hull: 0, sails: 0, lanterns: 0, weapons: 0, salvageYield: 0 },
    difficulty: 'calm',
    streak: 0,
    bestStreak: 0,
    stats: createStats(),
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
  | { type: 'setMaxHull'; maxHull: number }
  | { type: 'setDifficulty'; difficulty: DifficultyTier };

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
      const streak = phase === 'defeat' ? 0 : state.streak;
      const taken = Math.max(0, state.raft.hull - hull);
      const stats = { ...state.stats, totalDamageTaken: state.stats.totalDamageTaken + taken };
      return { ...state, raft: { ...state.raft, hull, morale }, phase, streak, stats };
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
      const streak = state.streak + 1;
      const bestStreak = Math.max(state.bestStreak, streak);
      const stats = {
        ...state.stats,
        wavesSurvived: state.stats.wavesSurvived + 1,
        bossesDefeated: state.stats.bossesDefeated + (isBossWave(state.wave) ? 1 : 0),
      };
      return { ...state, phase: 'calm', bestWave, streak, bestStreak, stats };
    }
    case 'setDifficulty': {
      if (state.phase !== 'calm') return state;
      if (!DIFFICULTIES[action.difficulty]) return state;
      return { ...state, difficulty: action.difficulty };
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

// Difficulty tiers -----------------------------------------------------------

export interface DifficultyDef {
  id: DifficultyTier;
  name: string;
  description: string;
  damageMultiplier: number;
  enemyMultiplier: number;
}

export const DIFFICULTIES: Record<DifficultyTier, DifficultyDef> = {
  calm: { id: 'calm', name: 'Calm', description: 'Gentle seas. Baseline waves.', damageMultiplier: 1, enemyMultiplier: 1 },
  storm: { id: 'storm', name: 'Storm', description: 'Rough seas. +40% damage, +25% enemies.', damageMultiplier: 1.4, enemyMultiplier: 1.25 },
  tempest: { id: 'tempest', name: 'Tempest', description: 'Violent seas. +100% damage, +50% enemies.', damageMultiplier: 2.0, enemyMultiplier: 1.5 },
};

export const DIFFICULTY_TIERS: DifficultyTier[] = ['calm', 'storm', 'tempest'];

export function difficultyDef(state: GameState): DifficultyDef {
  return DIFFICULTIES[state.difficulty] ?? DIFFICULTIES.calm;
}

export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % BOSS_EVERY === 0;
}

/** Escalating enemy composition for a given wave number and difficulty. */
export function waveComposition(wave: number, difficulty: DifficultyTier = 'calm'): EnemySpec[] {
  if (wave <= 0) return [];
  const mult = (DIFFICULTIES[difficulty] ?? DIFFICULTIES.calm).enemyMultiplier;
  const scale = (n: number) => Math.max(1, Math.round(n * mult));
  const specs: EnemySpec[] = [];
  if (isBossWave(wave)) {
    specs.push({ type: 'boss', count: 1 });
    specs.push({ type: 'raider', count: scale(2 + Math.floor(wave / 2)) });
  } else {
    specs.push({ type: 'raider', count: scale(3 + wave * 2) });
    if (wave >= 3) specs.push({ type: 'kraken', count: Math.max(1, Math.round(Math.floor(wave / 3) * mult)) });
  }
  return specs;
}

export function totalEnemies(wave: number, difficulty: DifficultyTier = 'calm'): number {
  return waveComposition(wave, difficulty).reduce((sum, s) => sum + s.count, 0);
}

/** Raw damage a wave deals to hull and morale (before auto-defense/skills). */
export function waveDamage(wave: number, difficulty: DifficultyTier = 'calm'): { hull: number; morale: number } {
  if (wave <= 0) return { hull: 0, morale: 0 };
  const mult = (DIFFICULTIES[difficulty] ?? DIFFICULTIES.calm).damageMultiplier;
  const boss = isBossWave(wave);
  const hull = (8 + wave * 4) * (boss ? 2.5 : 1) * mult;
  const morale = (5 + wave * 2) * (boss ? 1.5 : 1) * mult;
  return { hull: Math.round(hull), morale: Math.round(morale) };
}

/**
 * Resolve a wave: apply its damage to the raft. Returns a new state.
 * If hull reaches 0 the phase becomes 'defeat'; otherwise the wave is
 * completed (phase 'calm', bestWave updated). No-op if not in 'wave' phase.
 */
export function resolveWave(state: GameState): GameState {
  if (state.phase !== 'wave') return state;
  const dmg = waveDamage(state.wave, state.difficulty);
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
  const weapons = weaponsBonus(state);
  return Math.min(0.8, autoDefenseReduction(state) + weapons + flare);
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
    stats: { ...state.stats, skillsUsed: state.stats.skillsUsed + 1 },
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

// -------------------------------------------------------------------------------
// Upgrade tree
// -------------------------------------------------------------------------------

export type UpgradeId = 'hull' | 'sails' | 'lanterns' | 'weapons' | 'salvageYield';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: Partial<Resources>;
  costGrowth: number; // multiplier per level
  unlockWave: number; // requires bestWave >= this
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  hull: { id: 'hull', name: 'Hull Plating', description: '+25 max hull per level', maxLevel: 10, baseCost: { salvage: 20 }, costGrowth: 1.6, unlockWave: 1 },
  sails: { id: 'sails', name: 'Sails', description: '+15% salvage rate per level', maxLevel: 10, baseCost: { salvage: 30 }, costGrowth: 1.6, unlockWave: 2 },
  lanterns: { id: 'lanterns', name: 'Lanterns', description: '+10% food rate per level', maxLevel: 10, baseCost: { salvage: 25, parts: 5 }, costGrowth: 1.5, unlockWave: 3 },
  weapons: { id: 'weapons', name: 'Weapons', description: '+5% auto-defense per level', maxLevel: 10, baseCost: { parts: 10 }, costGrowth: 1.7, unlockWave: 4 },
  salvageYield: { id: 'salvageYield', name: 'Salvage Yield', description: '+20% salvage rate per level', maxLevel: 10, baseCost: { salvage: 40 }, costGrowth: 1.5, unlockWave: 5 },
};

export function upgradeLevel(state: GameState, id: UpgradeId): number {
  return state.upgrades?.[id] ?? 0;
}

export function upgradeCost(state: GameState, id: UpgradeId): Partial<Resources> {
  const def = UPGRADES[id];
  const level = upgradeLevel(state, id);
  if (!def || level >= def.maxLevel) return {};
  const mult = Math.pow(def.costGrowth, level);
  const cost: Partial<Resources> = {};
  for (const k of Object.keys(def.baseCost) as (keyof Resources)[]) {
    cost[k] = Math.ceil((def.baseCost[k] ?? 0) * mult);
  }
  return cost;
}

export function isUpgradeUnlocked(state: GameState, id: UpgradeId): boolean {
  const def = UPGRADES[id];
  if (!def) return false;
  return state.bestWave >= def.unlockWave;
}

export function isUpgradeMaxed(state: GameState, id: UpgradeId): boolean {
  const def = UPGRADES[id];
  return !def || upgradeLevel(state, id) >= def.maxLevel;
}

export function canUpgrade(state: GameState, id: UpgradeId): boolean {
  if (!isUpgradeUnlocked(state, id) || isUpgradeMaxed(state, id)) return false;
  return canAfford(state, upgradeCost(state, id));
}

/** Apply an upgrade: deduct cost, increment level, apply hull bonus. No-op if invalid. */
export function applyUpgrade(state: GameState, id: UpgradeId): GameState {
  if (!canUpgrade(state, id)) return state;
  const cost = upgradeCost(state, id);
  let next = reduce(state, { type: 'spendResources', resources: cost });
  const level = upgradeLevel(next, id) + 1;
  next = { ...next, upgrades: { ...next.upgrades, [id]: level }, stats: { ...next.stats, upgradesBought: next.stats.upgradesBought + 1 } };
  if (id === 'hull') {
    next = reduce(next, { type: 'setMaxHull', maxHull: next.raft.maxHull + 25 });
  }
  return next;
}

/** Idle multipliers from upgrades (salvage/food/parts). */
export function upgradeMultipliers(state: GameState): IdleMultipliers {
  const salvage = 1 + 0.15 * upgradeLevel(state, 'sails') + 0.20 * upgradeLevel(state, 'salvageYield');
  const food = 1 + 0.10 * upgradeLevel(state, 'lanterns');
  return { salvage, food, parts: 1 };
}

/** Weapons bonus added to auto-defense reduction. */
export function weaponsBonus(state: GameState): number {
  return 0.05 * upgradeLevel(state, 'weapons');
}

// -------------------------------------------------------------------------------
// Crafting recipes
// -------------------------------------------------------------------------------

export type CraftId = 'planks' | 'rope' | 'lanternOil' | 'rations';

export interface CraftDef {
  id: CraftId;
  name: string;
  description: string;
  cost: Partial<Resources>;
  unlockWave: number;
}

export const CRAFT_RECIPES: Record<CraftId, CraftDef> = {
  planks: { id: 'planks', name: 'Planks', description: 'Restore 20 hull', cost: { salvage: 3 }, unlockWave: 1 },
  rope: { id: 'rope', name: 'Rope', description: '+10 max hull', cost: { salvage: 2, parts: 1 }, unlockWave: 2 },
  lanternOil: { id: 'lanternOil', name: 'Lantern Oil', description: '+15 morale', cost: { salvage: 2, food: 1 }, unlockWave: 3 },
  rations: { id: 'rations', name: 'Rations', description: '+30 stamina', cost: { food: 3 }, unlockWave: 1 },
};

export function isCraftUnlocked(state: GameState, id: CraftId): boolean {
  const def = CRAFT_RECIPES[id];
  return !!def && state.bestWave >= def.unlockWave;
}

export function canCraft(state: GameState, id: CraftId): boolean {
  const def = CRAFT_RECIPES[id];
  if (!def || !isCraftUnlocked(state, id)) return false;
  return canAfford(state, def.cost);
}

/** Craft an item: deduct cost and apply effect. No-op if invalid. */
export function craft(state: GameState, id: CraftId): GameState {
  if (!canCraft(state, id)) return state;
  const def = CRAFT_RECIPES[id];
  let next = reduce(state, { type: 'spendResources', resources: def.cost });
  next = { ...next, stats: { ...next.stats, craftsMade: next.stats.craftsMade + 1 } };
  if (id === 'planks') {
    next = reduce(next, { type: 'heal', hull: 20 });
  } else if (id === 'rope') {
    next = reduce(next, { type: 'setMaxHull', maxHull: next.raft.maxHull + 10 });
  } else if (id === 'lanternOil') {
    next = reduce(next, { type: 'setMorale', morale: next.raft.morale + 15 });
  } else if (id === 'rations') {
    next = reduce(next, { type: 'setStamina', stamina: next.raft.stamina + 30 });
  }
  return next;
}
