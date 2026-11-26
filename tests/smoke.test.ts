import { describe, it, expect } from 'vitest';
import { coreSmoke, CORE_VERSION } from '../src/core';

describe('core smoke', () => {
  it('reports ok with a version', () => {
    const s = coreSmoke();
    expect(s.ok).toBe(true);
    expect(s.version).toBe(CORE_VERSION);
  });
});
