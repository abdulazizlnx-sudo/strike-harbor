import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SRC, slice, evalSlice } from '../_extract';
import { describe, it, expect } from 'vitest';

// Fish Market revision (Tuan, 20 Dec 2026): Fish Market is ONLY for
// selling fish for coins at the agreed price (repo baseValue scaled by
// weight via fishCoinValue). No coin -> $/ETH exchange in this panel;
// that gets its own separate place later.
const here = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = fs.readFileSync(path.join(here, '../../src/template.html'), 'utf8');

// Species stub mirrors repo packages/shared baseValue + kg ranges.
const prelude = `const speciesOf=f=>{
  const T={bass:{key:'bass',coins:6,kg:[0.4,2.4]},
           tuna:{key:'tuna',coins:90,kg:[8,40]},
           boss:{key:'boss',coins:1700,kg:[80,160]}};
  return f&&T[f.key]?T[f.key]:null;};`;
const api = evalSlice(
  slice('const COINS_PER_USD', 'const BAIT_ATTRACT') +
  slice('function fishSellPrice', 'function renderMarket'),
  'fishSellPrice,sellFishAt,sellAllFish', prelude);

describe('fish market sell-only (real source)', () => {
  it('price = baseValue scaled by weight position (0.7x lightest, 1.6x heaviest)', () => {
    expect(api.fishSellPrice({ key: 'bass', kg: 0.4, coins: 999 })).toBe(4);   // 6*0.7=4.2
    expect(api.fishSellPrice({ key: 'bass', kg: 2.4, coins: 999 })).toBe(10);  // 6*1.6=9.6
    expect(api.fishSellPrice({ key: 'tuna', kg: 40, coins: 1 })).toBe(144);    // 90*1.6
    expect(api.fishSellPrice({ key: 'boss', kg: 160, coins: 1 })).toBe(2720);  // 1700*1.6
  });
  it('sell one removes exactly that fish and returns its price', () => {
    const list = [{ key: 'bass', kg: 2.4 }, { key: 'tuna', kg: 40 }];
    const r = api.sellFishAt(list, 0);
    expect(r.price).toBe(10);
    expect(list).toHaveLength(1);
    expect(list[0].key).toBe('tuna');
  });
  it('sell one with bad index changes nothing', () => {
    const list = [{ key: 'bass', kg: 2.4 }];
    expect(api.sellFishAt(list, 5)).toBeNull();
    expect(api.sellFishAt(list, -1)).toBeNull();
    expect(list).toHaveLength(1);
  });
  it('sell all empties inventory and totals every price', () => {
    const list = [{ key: 'bass', kg: 2.4 }, { key: 'tuna', kg: 40 }, { key: 'bass', kg: 0.4 }];
    const r = api.sellAllFish(list);
    expect(r.count).toBe(3);
    expect(r.total).toBe(10 + 144 + 4);
    expect(list).toHaveLength(0);
    expect(api.sellAllFish(list)).toEqual({ count: 0, total: 0 });
  });
  it('selling all fish does not wipe Fishdex discovery (persistent dex)', () => {
    const dexApi = evalSlice(slice('function ensureDex', 'function collectionInfo'),
      'ensureDex,dexRecord',
      `const save={caught:[{key:'bass',kg:2.4},{key:'tuna',kg:40}],dex:undefined};
       const speciesOf=f=>f&&f.key?{key:f.key}:null;`);
    // expose save through a second eval sharing the same prelude objects
    const saveRef = evalSlice(slice('function ensureDex', 'function collectionInfo'),
      'ensureDex,dexRecord,save',
      `const save={caught:[{key:'bass',kg:2.4},{key:'tuna',kg:40}],dex:undefined};
       const speciesOf=f=>f&&f.key?{key:f.key}:null;`);
    expect(Object.keys(saveRef.ensureDex()).sort()).toEqual(['bass', 'tuna']);
    saveRef.save.caught.length = 0; // Sell All
    expect(Object.keys(saveRef.ensureDex()).sort()).toEqual(['bass', 'tuna']);
    expect(saveRef.ensureDex().tuna.best).toBe(40);
    saveRef.dexRecord({ key: 'bass' }, 1.0);
    expect(saveRef.ensureDex().bass.count).toBe(2);
    expect(dexApi).toBeTruthy();
  });
  it('sell panel has no coin->$ / ETH exchange UI; exchange lives at Coral only', () => {
    const panel = slice('function renderMarket', '/* Coral Market ONLY');
    expect(panel).not.toContain('ETH');
    expect(panel).not.toContain('Simulate Exchange');
    expect(panel).not.toContain('USD');
    // Coral Market = exchange (simulation), prompt + sign say so
    expect(SRC).toContain("'exchange','Exchange · Coral Market'");
    expect(SRC).toContain("sign:'CORAL MARKET',sub:'coin exchange'");
    expect(SRC).not.toContain('Sell Fish · Coral Market');
    // other markets stay sell-only
    expect(SRC).toContain("'market','Sell Fish · Harbour Market'");
    expect(SRC).toContain("'market','Sell Fish · Gold Market'");
    expect(SRC).toContain("act:'market',label:'Sell Fish · Fish Market'");
    // exchange panel keeps mock simulation clearly labelled
    const ex = slice('function renderExchange', '/* leaderboard */');
    expect(ex).toContain('Coins → ETH');
    expect(ex).toContain('Simulation');
    expect(TEMPLATE).toContain('Fish Market');
    expect(TEMPLATE).toContain('Coral Market');
  });
});

describe('coin only from selling fish (Tuan option 1, 20 Dec 2026)', () => {
  const land = slice('function landCatch', "$('catchOk')");
  it('landCatch fish path does not add coins directly (chest loot exempt)', () => {
    const fishPath = land.slice(land.indexOf('const buffCoins'));
    expect(fishPath).not.toContain('save.coins+=');
    expect(fishPath).not.toContain('save.best+=');
    expect(land).toContain('save.coins+=loot'); // treasure chest still pays
  });
  it('catch stores sell value; sell price uses it, legacy fish use agreed base', () => {
    expect(land).toContain('sellValue');
    const api2 = evalSlice(
      slice('const COINS_PER_USD', 'const BAIT_ATTRACT') +
      slice('function fishSellPrice', 'function renderMarket'),
      'fishSellPrice,sellFishAt,sellAllFish', prelude);
    expect(api2.fishSellPrice({ key: 'bass', kg: 2.4, sellValue: 13 })).toBe(13);
    expect(api2.fishSellPrice({ key: 'bass', kg: 2.4 })).toBe(10);
  });
  it('catch card shows sell value, not +coins (chest exempt)', () => {
    const card = slice('function showCatchCard', '/* 3D-model thumbnails for lists');
    expect(card).toContain('Sell value');
    expect(card).toContain('Fish Market');
  });
  it('leaderboard best increases on sell, not on catch', () => {
    const sell = slice('function renderMarket', '/* Coral Market ONLY');
    expect(sell).toContain('save.best+=r.price');
    expect(sell).toContain('save.best+=r.total');
  });
});
