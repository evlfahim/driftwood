// Driftwood UI shell: thin controller over the core.
// Fixed-timestep loop; all game logic lives in src/core.

import {
  GameState,
  createInitialState,
  offlineProgress,
  upgradeMultipliers,
  idleTick,
  tickCooldowns,
  reduce,
  resolveWave,
  applySkill,
  applyUpgrade,
  craft,
  SkillId,
  UpgradeId,
  CraftId,
  DifficultyTier,
} from '../core';
import { createStorageAdapter } from '../core/save';
import { render, offlineToast } from './render';

const TICK_MS = 100;
const TICK_SECONDS = TICK_MS / 1000;
const WAVE_DURATION = 8; // seconds of combat before the wave resolves
const STAMINA_REGEN = 2.5; // per second
const AUTOSAVE_MS = 5000;

const app = document.getElementById('app');
if (!app) throw new Error('#app missing');

const storage = createStorageAdapter(window.localStorage);
const loaded = storage.load();
let state: GameState = loaded.ok ? loaded.state : createInitialState();

// Offline progress (capped) on load
let toastHtml = '';
let savedAt = 0;
try {
  const raw = window.localStorage.getItem('driftwood.save.v1');
  if (raw) savedAt = (JSON.parse(raw) as { savedAt?: number }).savedAt ?? 0;
} catch { savedAt = 0; }
if (loaded.ok && savedAt > 0 && state.phase !== 'defeat') {
  const elapsed = (Date.now() - savedAt) / 1000;
  if (elapsed > 30) {
    const res = offlineProgress(state, elapsed, upgradeMultipliers(state));
    state = res.state;
    if (res.secondsApplied > 0 && state.phase !== 'defeat') {
      toastHtml = offlineToast(res.secondsApplied, res.resourcesGained);
    }
  }
}

let waveElapsed = 0;

function paint() {
  app!.innerHTML = toastHtml + render(state);
  toastHtml = '';
  const dismiss = document.getElementById('toast-dismiss');
  if (dismiss) dismiss.addEventListener('click', () => { toastHtml = ''; paint(); });
}

function save() {
  storage.save(state);
}

function tick() {
  if (state.phase !== 'defeat') {
    state = idleTick(state, TICK_SECONDS, upgradeMultipliers(state));
    state = tickCooldowns(state, TICK_SECONDS);
    state = reduce(state, {
      type: 'setStamina',
      stamina: state.raft.stamina + STAMINA_REGEN * TICK_SECONDS,
    });
    if (state.phase === 'wave') {
      waveElapsed += TICK_SECONDS;
      if (waveElapsed >= WAVE_DURATION) {
        waveElapsed = 0;
        state = resolveWave(state);
      }
    }
  }
  paint();
}

app.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const skillBtn = target.closest('[data-skill]') as HTMLElement | null;
  const upgradeBtn = target.closest('[data-upgrade]') as HTMLElement | null;
  const craftBtn = target.closest('[data-craft]') as HTMLElement | null;
  const actionBtn = target.closest('[data-action]') as HTMLElement | null;
  const diffBtn = target.closest('[data-difficulty]') as HTMLElement | null;
  if (diffBtn) {
    state = reduce(state, { type: 'setDifficulty', difficulty: diffBtn.dataset.difficulty as DifficultyTier });
  } else if (skillBtn) {
    state = applySkill(state, skillBtn.dataset.skill as SkillId);
  } else if (upgradeBtn) {
    state = applyUpgrade(state, upgradeBtn.dataset.upgrade as UpgradeId);
  } else if (craftBtn) {
    state = craft(state, craftBtn.dataset.craft as CraftId);
  } else if (actionBtn) {
    if (actionBtn.dataset.action === 'start-wave') {
      state = reduce(state, { type: 'startWave' });
      waveElapsed = 0;
    } else if (actionBtn.dataset.action === 'restart') {
      state = createInitialState();
      waveElapsed = 0;
    } else {
      return;
    }
  } else {
    return;
  }
  save();
  paint();
});

paint();
setInterval(tick, TICK_MS);
setInterval(save, AUTOSAVE_MS);
