import { describe, it, expect } from 'vitest';
import { browserResult } from '../_browser';
// Executable via Playwright harness ~/workspace/game-tools/qa-browser-specs.mjs
// (one headless session; results keyed by build hash, stale = fail).
// Limits: swiftshader fps is NOT phone performance; driven mode in detail.
describe('boat disembark', () => {
  it('disembark leaves boat (hook)', () => {
    const r = browserResult('disembark');
    expect(r.pass, r.detail + ' [' + r.driven + ']').toBe(true);
  });
});
