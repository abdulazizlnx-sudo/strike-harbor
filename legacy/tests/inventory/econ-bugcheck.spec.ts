import { SRC, slice, evalSlice } from '../_extract';
import { describe, it, expect } from 'vitest';

// Bug check 20 Dec 2026 (Tuan: cek lagi ada bug lain), area ekonomi baru.
describe('econ bugcheck (real source)', () => {
  it('Coral exchange: fractional coins cannot mint mock ETH for free', () => {
    const api = evalSlice(
      slice('function marketQuote()', 'function renderExchange()'),
      'marketQuote,set:(d,a)=>{marketDir=d;marketAmt=a;}',
      `const COINS_PER_USD=100000,ETH_USD_MOCK=3000;
       let marketDir='coins2eth',marketAmt='0.9';
       const save={coins:100,mockETH:1};`,
    );
    // 0.9 coins: handler deducts Math.floor(amt)=0 but credits ETH -> faucet
    expect(api.marketQuote().ok).toBe(false);
    api.set('coins2eth', '1.9');
    const q = api.marketQuote();
    expect(q.ok).toBe(true);
    expect(q.amt).toBe(1); // normalized to whole coins actually deducted
    api.set('eth2coins', '0.000000001'); // yields <1 coin
    expect(api.marketQuote().ok).toBe(false);
  });

  it('econV migration also scales sellValue (not just coins)', () => {
    expect(SRC).toMatch(/f\.sellValue=Math\.max\(1,Math\.round\(f\.sellValue\/3\)\)/);
  });

  it('mockETH sanitized on load (corrupt value cannot crash Coral panel)', () => {
    expect(SRC).toMatch(/save\.mockETH=num\(save\.mockETH,0,0,/);
  });

  it('caught fish USD/value display uses locked sellValue, not bare base', () => {
    const api = evalSlice(
      slice('function fishCoinValue(', 'function formatUSD('),
      'fishCoinValue',
      `const speciesOf=()=>({coins:10,kg:[1,5]});`,
    );
    // caught tuna with bonus sellValue 200 vs base-scaled ~19
    expect(api.fishCoinValue({ key: 'tuna', kg: 5, coins: 200, sellValue: 200 })).toBe(200);
  });
});
