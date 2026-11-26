// Driftwood UI shell: thin controller over the core.

import {
  GameState,
  createInitialState,
  offlineProgress,
  upgradeMultipliers,
  applySkill,
  applyUpgrade,
  craft,
  SkillId,
  UpgradeId,
  CraftId,
} from '../core';
import { createStorageAdapter } from '../core/save';
import { render, offlineToast } from './render';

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
if (loaded.ok && savedAt > 0) {
  const elapsed = (Date.now() - savedAt) / 1000;
  if (elapsed > 30) {
    const res = offlineProgress(state, elapsed, upgradeMultipliers(state));
    state = res.state;
    toastHtml = offlineToast(res.secondsApplied, res.resourcesGained);
  }
}

function paint() {
  app!.innerHTML = toastHtml + render(state);
  toastHtml = '';
  const dismiss = document.getElementById('toast-dismiss');
  if (dismiss) dismiss.addEventListener('click', () => { toastHtml = ''; paint(); });
}

function save() {
  storage.save(state);
}

app.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const skillBtn = target.closest('[data-skill]') as HTMLElement | null;
  const upgradeBtn = target.closest('[data-upgrade]') as HTMLElement | null;
  const craftBtn = target.closest('[data-craft]') as HTMLElement | null;
  if (skillBtn) {
    state = applySkill(state, skillBtn.dataset.skill as SkillId);
  } else if (upgradeBtn) {
    state = applyUpgrade(state, upgradeBtn.dataset.upgrade as UpgradeId);
  } else if (craftBtn) {
    state = craft(state, craftBtn.dataset.craft as CraftId);
  } else {
    return;
  }
  save();
  paint();
});

paint();
setInterval(save, 5000);
