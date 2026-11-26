// Driftwood save/load: pure serialization, validation, backup codes.
// No DOM imports — storage is injected by the caller.

import {
  GameState,
  Stats,
  createStats,
  Resources,
  RaftState,
  GamePhase,
  SkillId,
  UpgradeId,
  DifficultyTier,
  SKILLS,
  UPGRADES,
  DIFFICULTIES,
} from './index';

export const SAVE_VERSION = 1;
export const BACKUP_CODE_PREFIX = 'DW1';

export interface SaveEnvelope {
  version: number;
  savedAt: number; // epoch ms
  state: GameState;
}

export type ValidationResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string };

// --- helpers ---------------------------------------------------------------

const isFiniteNumber = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n);

const isNonNegative = (n: unknown): n is number => isFiniteNumber(n) && n >= 0;

function validateResources(r: unknown): r is Resources {
  if (typeof r !== 'object' || r === null) return false;
  const o = r as Record<string, unknown>;
  return isNonNegative(o.salvage) && isNonNegative(o.food) && isNonNegative(o.parts);
}

function validateRaft(r: unknown): r is RaftState {
  if (typeof r !== 'object' || r === null) return false;
  const o = r as Record<string, unknown>;
  return (
    isNonNegative(o.hull) &&
    isNonNegative(o.maxHull) &&
    isFiniteNumber(o.morale) && o.morale >= 0 && o.morale <= 100 &&
    isFiniteNumber(o.stamina) && o.stamina >= 0 && o.stamina <= 100
  );
}

const PHASES: GamePhase[] = ['calm', 'wave', 'defeat'];

function validateCooldowns(c: unknown): c is Record<SkillId, number> {
  if (typeof c !== 'object' || c === null) return false;
  const o = c as Record<string, unknown>;
  return (Object.keys(SKILLS) as SkillId[]).every((id) => isNonNegative(o[id]));
}

function validateUpgrades(u: unknown): u is Record<UpgradeId, number> {
  if (typeof u !== 'object' || u === null) return false;
  const o = u as Record<string, unknown>;
  return (Object.keys(UPGRADES) as UpgradeId[]).every(
    (id) => isFiniteNumber(o[id]) && o[id] >= 0 && Number.isInteger(o[id]),
  );
}

function validateStats(v: unknown): { ok: true; stats: Stats } | { ok: false } {
  if (v === undefined) return { ok: true, stats: createStats() };
  if (typeof v !== 'object' || v === null) return { ok: false };
  const o = v as Record<string, unknown>;
  const keys: (keyof Stats)[] = ['wavesSurvived','bossesDefeated','skillsUsed','upgradesBought','craftsMade','totalDamageTaken'];
  if (!keys.every((k) => isNonNegative(o[k]))) return { ok: false };
  return { ok: true, stats: {
    wavesSurvived: Math.floor(o.wavesSurvived as number),
    bossesDefeated: Math.floor(o.bossesDefeated as number),
    skillsUsed: Math.floor(o.skillsUsed as number),
    upgradesBought: Math.floor(o.upgradesBought as number),
    craftsMade: Math.floor(o.craftsMade as number),
    totalDamageTaken: o.totalDamageTaken as number,
  } };
}

/** Validate an unknown value as a GameState. Returns a fresh, sanitized copy. */
export function validateState(data: unknown): ValidationResult {
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'not an object' };
  const o = data as Record<string, unknown>;

  if (!validateResources(o.resources)) return { ok: false, error: 'invalid resources' };
  if (!validateRaft(o.raft)) return { ok: false, error: 'invalid raft' };
  if (!isFiniteNumber(o.wave) || o.wave < 0) return { ok: false, error: 'invalid wave' };
  if (typeof o.phase !== 'string' || !PHASES.includes(o.phase as GamePhase))
    return { ok: false, error: 'invalid phase' };
  if (!isFiniteNumber(o.bestWave) || o.bestWave < 0) return { ok: false, error: 'invalid bestWave' };
  if (!isFiniteNumber(o.totalSalvage) || o.totalSalvage < 0)
    return { ok: false, error: 'invalid totalSalvage' };
  if (!validateCooldowns(o.cooldowns)) return { ok: false, error: 'invalid cooldowns' };
  if (!isNonNegative(o.flareSeconds)) return { ok: false, error: 'invalid flareSeconds' };
  if (!validateUpgrades(o.upgrades)) return { ok: false, error: 'invalid upgrades' };
  // Difficulty/streaks default for older saves (pre-difficulty schema).
  const difficulty = o.difficulty === undefined ? 'calm' : o.difficulty;
  if (typeof difficulty !== 'string' || !(difficulty in DIFFICULTIES))
    return { ok: false, error: 'invalid difficulty' };
  const stats = validateStats(o.stats);
  if (!stats.ok) return { ok: false, error: 'invalid stats' };
  const streak = o.streak === undefined ? 0 : o.streak;
  const bestStreak = o.bestStreak === undefined ? 0 : o.bestStreak;
  if (!isFiniteNumber(streak) || streak < 0) return { ok: false, error: 'invalid streak' };
  if (!isFiniteNumber(bestStreak) || bestStreak < 0) return { ok: false, error: 'invalid bestStreak' };

  // Sanitize: clamp hull to maxHull, morale/stamina to range, drop unknown keys.
  const raft: RaftState = {
    hull: Math.min(o.raft.hull, o.raft.maxHull),
    maxHull: o.raft.maxHull,
    morale: Math.min(100, Math.max(0, o.raft.morale)),
    stamina: Math.min(100, Math.max(0, o.raft.stamina)),
  };
  const state: GameState = {
    resources: { salvage: o.resources.salvage, food: o.resources.food, parts: o.resources.parts },
    raft,
    wave: Math.floor(o.wave),
    phase: o.phase as GamePhase,
    bestWave: Math.floor(o.bestWave),
    totalSalvage: o.totalSalvage,
    cooldowns: { ...o.cooldowns },
    flareSeconds: o.flareSeconds,
    upgrades: { ...o.upgrades },
    difficulty: difficulty as DifficultyTier,
    streak: Math.floor(streak),
    bestStreak: Math.floor(bestStreak),
    stats: stats.stats,
  };
  return { ok: true, state };
}

/** Validate a full save envelope (version + savedAt + state). */
export function validateSave(data: unknown): ValidationResult {
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'not an object' };
  const o = data as Record<string, unknown>;
  if (o.version !== SAVE_VERSION) return { ok: false, error: `unsupported version: ${String(o.version)}` };
  if (!isFiniteNumber(o.savedAt) || o.savedAt < 0) return { ok: false, error: 'invalid savedAt' };
  return validateState(o.state);
}

// --- serialization ----------------------------------------------------------

export function serializeSave(state: GameState, savedAt: number = Date.now()): string {
  const envelope: SaveEnvelope = { version: SAVE_VERSION, savedAt, state };
  return JSON.stringify(envelope);
}

export function deserializeSave(json: string): ValidationResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, error: 'invalid JSON' };
  }
  return validateSave(data);
}

// --- backup codes ------------------------------------------------------------

function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_REV: Record<string, number> = (() => {
  const rev: Record<string, number> = {};
  for (let i = 0; i < B64_CHARS.length; i++) rev[B64_CHARS[i]] = i;
  return rev;
})();

function b64encode(str: string): string {
  // Pure base64 (no btoa dependency) — UTF-8 safe.
  const bytes = new TextEncoder().encode(str);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : B64_CHARS[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : B64_CHARS[b2 & 0x3f];
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64decode(b64: string): string {
  const b64url = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64url + '='.repeat((4 - (b64url.length % 4)) % 4);
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c0 = B64_REV[padded[i]];
    const c1 = B64_REV[padded[i + 1]];
    const c2 = padded[i + 2] === '=' ? undefined : B64_REV[padded[i + 2]];
    const c3 = padded[i + 3] === '=' ? undefined : B64_REV[padded[i + 3]];
    if (c0 === undefined || c1 === undefined) throw new Error('invalid base64');
    if (padded[i + 2] !== '=' && c2 === undefined) throw new Error('invalid base64');
    if (padded[i + 3] !== '=' && c3 === undefined) throw new Error('invalid base64');
    bytes.push((c0 << 2) | (c1 >> 4));
    if (c2 !== undefined) bytes.push(((c1 & 0x0f) << 4) | (c2 >> 2));
    if (c3 !== undefined) bytes.push(((c2! & 0x03) << 6) | c3);
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export function exportBackupCode(state: GameState, savedAt: number = Date.now()): string {
  const payload = b64encode(serializeSave(state, savedAt));
  return `${BACKUP_CODE_PREFIX}-${payload}-${fnv1a(payload)}`;
}

export function importBackupCode(code: string): ValidationResult {
  const trimmed = code.trim();
  const parts = trimmed.split('-');
  if (parts.length !== 3 || parts[0] !== BACKUP_CODE_PREFIX)
    return { ok: false, error: 'malformed backup code' };
  const [, payload, checksum] = parts;
  if (fnv1a(payload) !== checksum) return { ok: false, error: 'checksum mismatch' };
  let json: string;
  try {
    json = b64decode(payload);
  } catch {
    return { ok: false, error: 'invalid base64 payload' };
  }
  return deserializeSave(json);
}

// --- storage adapter ---------------------------------------------------------

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = 'driftwood.save.v1';

export function createStorageAdapter(storage: KeyValueStorage, key: string = SAVE_KEY) {
  return {
    save(state: GameState, savedAt?: number): void {
      storage.setItem(key, serializeSave(state, savedAt));
    },
    load(): ValidationResult {
      const raw = storage.getItem(key);
      if (raw === null) return { ok: false, error: 'no save found' };
      return deserializeSave(raw);
    },
    clear(): void {
      storage.removeItem(key);
    },
  };
}
