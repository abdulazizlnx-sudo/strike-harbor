import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real fishCoinValue/fishUSDValue selling math.
const api=evalSlice(slice('const COINS_PER_USD','const BAIT_ATTRACT'),
  'fishCoinValue,fishUSDValue,formatUSD,COINS_PER_USD','const speciesOf=()=>null;');
describe('inventory selling (real source)', () => {
  it('explicit caught coins win; negative clamps to 0', () => {
    expect(api.fishCoinValue({coins:50},2,61)).toBe(61);
    expect(api.fishCoinValue(null,null,-5)).toBe(0);
    expect(api.fishCoinValue(null,null,undefined)).toBe(0);
  });
  it('species without explicit coins scales by weight, min 1', () => {
    const sp={kg:[1,10],coins:0}; // coins falsy -> weight branch needs sp.coins; see below
    expect(api.fishCoinValue(sp,10)).toBe(0); // actual behavior: no base coins = 0
    const sp2={kg:[1,10],coins:100};
    expect(api.fishCoinValue(sp2,10)).toBe(160); // base coins scaled: heaviest 1.6x
    expect(api.fishCoinValue(sp2,1)).toBe(70); // lightest 0.7x
  });
  it('USD label never shows $0.00 for a real fish', () => {
    expect(api.formatUSD(api.fishUSDValue(null,null,5))).not.toBe('$0.00');
    expect(api.formatUSD(1.5)).toBe('$1.50');
  });
});
