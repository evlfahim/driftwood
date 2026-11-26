// Driftwood UI shell: renders GameState into the DOM. Thin layer over core.

import {
  GameState,
  computeRates,
  DIFFICULTIES,
  DIFFICULTY_TIERS,
  UPGRADES,
  CRAFT_RECIPES,
  SKILLS,
  UpgradeId,
  CraftId,
  SkillId,
  upgradeLevel,
  upgradeCost,
  isUpgradeUnlocked,
  isUpgradeMaxed,
  canUpgrade,
  isCraftUnlocked,
  canCraft,
  isBossWave,
  totalEnemies,
  upgradeMultipliers,
  isDefeated,
} from '../core';

const fmt = (n: number) => (n >= 100 ? Math.floor(n).toString() : n.toFixed(1));

function bar(value: number, max: number, cls: string): string {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return `<div class="bar ${cls}"><div class="bar-fill" style="width:${pct}%"></div></div>`;
}

export function renderResourceBar(state: GameState): string {
  const rates = computeRates(upgradeMultipliers(state));
  return `
    <section class="panel resource-bar">
      <div class="res"><span class="res-icon">⛏</span><span class="res-val">${fmt(state.resources.salvage)}</span><span class="res-rate">+${rates.salvage.toFixed(1)}/s</span></div>
      <div class="res"><span class="res-icon">🍖</span><span class="res-val">${fmt(state.resources.food)}</span><span class="res-rate">+${rates.food.toFixed(1)}/s</span></div>
      <div class="res"><span class="res-icon">⚙</span><span class="res-val">${fmt(state.resources.parts)}</span><span class="res-rate">+${rates.parts.toFixed(1)}/s</span></div>
    </section>`;
}

export function renderRaftPanel(state: GameState): string {
  const r = state.raft;
  return `
    <section class="panel raft-panel">
      <h2>Raft</h2>
      <div class="stat"><span>Hull</span><span>${Math.ceil(r.hull)}/${r.maxHull}</span></div>
      ${bar(r.hull, r.maxHull, 'hull')}
      <div class="stat"><span>Morale</span><span>${Math.round(r.morale)}%</span></div>
      ${bar(r.morale, 100, 'morale')}
      <div class="stat"><span>Stamina</span><span>${Math.round(r.stamina)}%</span></div>
      ${bar(r.stamina, 100, 'stamina')}
      <div class="stat small"><span>Best wave</span><span>${state.bestWave}</span></div>
      <div class="stat small"><span>Streak</span><span>${state.streak} (best ${state.bestStreak})</span></div>
      <div class="stat small"><span>Total salvage</span><span>${Math.floor(state.totalSalvage)}</span></div>
    </section>`;
}

export function renderDifficulty(state: GameState): string {
  const buttons = DIFFICULTY_TIERS.map((id) => {
    const def = DIFFICULTIES[id];
    const active = state.difficulty === id;
    const disabled = state.phase !== 'calm';
    return `<button class="diff-btn ${active ? 'active' : ''}" data-difficulty="${id}" ${disabled ? 'disabled' : ''} title="${def.description}">${def.name}</button>`;
  }).join('');
  return `<section class="panel difficulty"><h2>Difficulty</h2><div class="diff-row">${buttons}</div><p class="diff-desc">${DIFFICULTIES[state.difficulty].description}</p></section>`;
}

export function renderWaveBanner(state: GameState): string {
  if (state.phase === 'defeat') {
    return `<section class="wave-banner defeat"><h1>The raft is lost</h1><p>Wave ${state.wave} — the sea claims another.</p><button class="wave-btn" data-action="restart">Sail again</button></section>`;
  }
  if (state.phase === 'wave') {
    const boss = isBossWave(state.wave);
    return `<section class="wave-banner active ${boss ? 'boss' : ''}">
      <h1>Wave ${state.wave}${boss ? ' — BOSS' : ''}</h1>
      <p>${totalEnemies(state.wave, state.difficulty)} raiders closing in…</p>
    </section>`;
  }
  return `<section class="wave-banner calm">
    <h1>Calm waters</h1>
    <p>Wave ${state.wave + 1} approaches. Harvest, upgrade, prepare.</p>
    <button class="wave-btn" data-action="start-wave">Start Wave ${state.wave + 1}</button>
  </section>`;
}

export function renderSkills(state: GameState): string {
  const buttons = (Object.keys(SKILLS) as SkillId[]).map((id) => {
    const def = SKILLS[id];
    const cd = state.cooldowns[id] ?? 0;
    const disabled = cd > 0 || state.raft.stamina < def.staminaCost || isDefeated(state);
    return `<button class="skill" data-skill="${id}" ${disabled ? 'disabled' : ''}>
      <span class="skill-name">${def.name}</span>
      <span class="skill-desc">${def.description}</span>
      <span class="skill-meta">${def.staminaCost} stamina${cd > 0 ? ` · ${cd.toFixed(1)}s` : ''}</span>
    </button>`;
  }).join('');
  const flare = state.flareSeconds > 0 ? `<p class="flare-active">Flare active: ${state.flareSeconds.toFixed(1)}s</p>` : '';
  return `<section class="panel skills"><h2>Skills</h2><div class="skill-row">${buttons}</div>${flare}</section>`;
}

export function renderUpgrades(state: GameState): string {
  const rows = (Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
    const def = UPGRADES[id];
    const level = upgradeLevel(state, id);
    const unlocked = isUpgradeUnlocked(state, id);
    const maxed = isUpgradeMaxed(state, id);
    const cost = upgradeCost(state, id);
    const costStr = Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ');
    const disabled = !unlocked || maxed || !canUpgrade(state, id);
    const status = !unlocked ? `unlocks at wave ${def.unlockWave}` : maxed ? 'MAX' : costStr;
    return `<div class="upgrade-row">
      <div class="upgrade-info">
        <strong>${def.name}</strong> <span class="lvl">Lv ${level}/${def.maxLevel}</span>
        <p>${def.description}</p>
      </div>
      <button class="upgrade-btn" data-upgrade="${id}" ${disabled ? 'disabled' : ''}>${status}</button>
    </div>`;
  }).join('');
  return `<section class="panel upgrades"><h2>Upgrades</h2>${rows}</section>`;
}

export function renderCraft(state: GameState): string {
  const rows = (Object.keys(CRAFT_RECIPES) as CraftId[]).map((id) => {
    const def = CRAFT_RECIPES[id];
    const unlocked = isCraftUnlocked(state, id);
    const costStr = Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(', ');
    const disabled = !unlocked || !canCraft(state, id);
    const status = !unlocked ? `unlocks at wave ${def.unlockWave}` : costStr;
    return `<div class="craft-row">
      <div class="craft-info"><strong>${def.name}</strong><p>${def.description}</p></div>
      <button class="craft-btn" data-craft="${id}" ${disabled ? 'disabled' : ''}>${status}</button>
    </div>`;
  }).join('');
  return `<section class="panel craft"><h2>Craft</h2>${rows}</section>`;
}

export function renderStats(state: GameState): string {
  const rates = computeRates(upgradeMultipliers(state));
  const st = state.stats;
  return `
    <section class="panel stats">
      <h2>Stats</h2>
      <div class="stat"><span>Salvage / sec</span><span>${rates.salvage.toFixed(1)}</span></div>
      <div class="stat"><span>Waves survived</span><span>${st.wavesSurvived}</span></div>
      <div class="stat"><span>Bosses defeated</span><span>${st.bossesDefeated}</span></div>
      <div class="stat"><span>Best streak</span><span>${state.bestStreak}</span></div>
      <div class="stat"><span>Lifetime salvage</span><span>${Math.floor(state.totalSalvage)}</span></div>
      <div class="stat"><span>Skills used</span><span>${st.skillsUsed}</span></div>
      <div class="stat"><span>Upgrades bought</span><span>${st.upgradesBought}</span></div>
      <div class="stat"><span>Crafts made</span><span>${st.craftsMade}</span></div>
      <div class="stat"><span>Damage taken</span><span>${Math.floor(st.totalDamageTaken)}</span></div>
    </section>`;
}

export function renderSummary(state: GameState): string {
  if (state.phase !== 'defeat') return '';
  const st = state.stats;
  return `
    <section class="panel summary">
      <h2>End of run</h2>
      <div class="stat"><span>Waves survived</span><span>${st.wavesSurvived}</span></div>
      <div class="stat"><span>Best wave</span><span>${state.bestWave}</span></div>
      <div class="stat"><span>Best streak</span><span>${state.bestStreak}</span></div>
      <div class="stat"><span>Bosses defeated</span><span>${st.bossesDefeated}</span></div>
      <div class="stat"><span>Lifetime salvage</span><span>${Math.floor(state.totalSalvage)}</span></div>
      <div class="stat"><span>Damage taken</span><span>${Math.floor(st.totalDamageTaken)}</span></div>
    </section>`;
}

export function render(state: GameState): string {
  return `
    ${renderWaveBanner(state)}
    ${renderResourceBar(state)}
    <div class="grid">
      ${renderRaftPanel(state)}
      ${renderSkills(state)}
    </div>
    ${renderDifficulty(state)}
    <div class="grid">
      ${renderUpgrades(state)}
      ${renderCraft(state)}
    </div>
    <div class="grid">
      ${renderStats(state)}
      ${renderSummary(state)}
    </div>`;
}

export function offlineToast(secondsApplied: number, resourcesGained: { salvage: number; food: number; parts: number }): string {
  if (secondsApplied <= 0) return '';
  const h = Math.floor(secondsApplied / 3600);
  const m = Math.floor((secondsApplied % 3600) / 60);
  const dur = h > 0 ? `${h}h ${m}m` : `${m}m`;
  return `<div class="toast" id="offline-toast">
    <strong>Welcome back!</strong>
    <span>The raft drifted ${dur}. Gained ${fmt(resourcesGained.salvage)} salvage, ${fmt(resourcesGained.food)} food, ${fmt(resourcesGained.parts)} parts.</span>
    <button id="toast-dismiss">Dismiss</button>
  </div>`;
}
