import { coreSmoke } from '../core';

const el = document.getElementById('app');
if (el) {
  const s = coreSmoke();
  el.textContent = `Driftwood core v${s.version} — ok: ${s.ok}`;
}
