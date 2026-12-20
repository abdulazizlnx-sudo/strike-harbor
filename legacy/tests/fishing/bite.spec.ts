import { describe, it, expect } from 'vitest';
import { browserResult } from '../_browser';
// Executable via Playwright harness ~/workspace/game-tools/qa-browser-specs.mjs
// (one headless session; results keyed by build hash, stale = fail).
// Limits: swiftshader fps is NOT phone performance; driven mode in detail.
describe('fishing bite', () => {
  it('bite state entered (forceBite hook; natural bite proven qa-mobile)', () => {
    const r = browserResult('bite');
    expect(r.pass, r.detail + ' [' + r.driven + ']').toBe(true);
  });
});
