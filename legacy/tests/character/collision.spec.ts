import { describe, it, expect } from 'vitest';
import { browserResult } from '../_browser';
// Executable via Playwright harness ~/workspace/game-tools/qa-browser-specs.mjs
// (one headless session; results keyed by build hash, stale = fail).
// Limits: swiftshader fps is NOT phone performance; driven mode in detail.
describe('character collision', () => {
  it('ground grid finite, solids registered, feet not sunk', () => {
    const r = browserResult('collision');
    expect(r.pass, r.detail + ' [' + r.driven + ']').toBe(true);
  });
});
