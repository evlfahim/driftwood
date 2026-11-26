// Driftwood core: pure game logic, zero DOM imports.
export const CORE_VERSION = '0.1.0';

export interface CoreSmoke {
  ok: boolean;
  version: string;
}

export function coreSmoke(): CoreSmoke {
  return { ok: true, version: CORE_VERSION };
}
