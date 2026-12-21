import { describe, it, expect } from 'vitest';
import { browserResult } from '../_browser';
// Executable via Playwright harness ~/workspace/game-tools/qa-browser-specs.mjs
// (one headless session; results keyed by build hash, stale = fail).
// Limits: swiftshader fps is NOT phone performance; driven mode in detail.
describe('character jump', () => {
  it('jumpBtn raises jumpY (player-driven button)', () => {
    const r = browserResult('jump');
    expect(r.pass, r.detail + ' [' + r.driven + ']').toBe(true);
  });
});
