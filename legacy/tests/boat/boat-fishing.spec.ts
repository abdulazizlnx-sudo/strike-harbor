import { describe, it, expect } from 'vitest';
import { browserResult } from '../_browser';
// Executable via Playwright harness ~/workspace/game-tools/qa-browser-specs.mjs
describe('boat boat-fishing', () => {
  it('cast from deck reaches wait', () => {
    const r = browserResult('boat-fishing');
    expect(r.pass, r.detail + ' [' + r.driven + ']').toBe(true);
  });
  it('fishing blocked while driving (negative)', () => {
    const r = browserResult('boat-fishing-blocked');
    expect(r.pass, r.detail + ' [' + r.driven + ']').toBe(true);
  });
});
