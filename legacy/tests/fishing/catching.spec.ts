import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Catch reward chain from real tables: species -> coins -> XP.
// Full reel-to-catch browser proof: proactivity catch-e2e (100% reel,
// Pier Grouper in save) + qa-save.mjs. NOT a substitute for phone test.
const sp=evalSlice(slice('const SPECIES=[','/* ===== fish dollar value'),'SPECIES,BOSS_SPECIES','const save={caught:[]};');
const econ=evalSlice(slice('const COINS_PER_USD','const BAIT_ATTRACT'),'fishCoinValue','const speciesOf=()=>null;');
const xp=evalSlice(slice('const RARITY_RANK=','const SPECIES=['),'catchXP');
describe('fishing catching rewards (real source)', () => {
  it('every species yields positive coins and XP on catch', () => {
    for(const s of sp.SPECIES){
      expect(econ.fishCoinValue(s,s.kg[1])).toBeGreaterThan(0);
      expect(xp.catchXP(s,s.kg[1])).toBeGreaterThan(0);
    }
  });
  it('boss rewards dwarf common rewards', () => {
    const common=Math.max(...sp.SPECIES.filter((s:any)=>s.rarity==='Common').map((s:any)=>s.coins));
    for(const b of sp.BOSS_SPECIES) expect(b.coins).toBeGreaterThan(common*10);
  });
});
