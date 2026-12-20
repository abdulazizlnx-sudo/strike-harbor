import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real gainXP + economy: level-up coin/energy rewards, conversion.
function loadXP(save:any){
  const code=slice('const BETA_MODE=','if(BETA_MODE)')+slice('const RODS=[','const RARITY_RANK=');
  const fn=new Function('save',`const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const persist=()=>{};const toast=()=>{};const sfx={coin(){},catch(){}};
    const document={getElementById:()=>({classList:{contains:()=>false},className:'',innerHTML:'',appendChild(){}})};
`+code+';return {gainXP,xpNeed,rodUnlocked,bestRodTier,BETA_MODE,RODS};');
  return fn(save);
}
describe('progression rewards (real source)', () => {
  it('level up grants 15*newLevel coins and +50 energy capped at 100', () => {
    const save={level:1,xp:0,totalXp:0,coins:40,energy:80,rod:1,ownedRods:[1],rodEquipped:false};
    const api=loadXP(save);
    const ups=api.gainXP(api.xpNeed(1),'test');
    expect(ups).toBe(1); expect(save.level).toBe(2);
    expect(save.coins).toBe(40+30); expect(save.energy).toBe(100);
    expect(save.xp).toBe(0); expect(save.totalXp).toBe(45);
  });
  it('non-positive XP is a no-op (negative test)', () => {
    const save={level:3,xp:10,totalXp:100,coins:40,energy:50,rod:1,ownedRods:[1]};
    const api=loadXP(save);
    expect(api.gainXP(0)).toBe(0); expect(api.gainXP(-50)).toBe(0);
    expect(save.level).toBe(3); expect(save.xp).toBe(10);
  });
  it('rod gates: reqLevels are the documented ladder', () => {
    const save={level:1,xp:0,totalXp:0,coins:0,energy:100,rod:1,ownedRods:[1]};
    const api=loadXP(save);
    expect(api.RODS.map((r:any)=>r.reqLevel)).toEqual([1,6,11,16,21]);
    // TEMPORARY (20 Dec Tuan): all rods unlocked to try one by one.
    // Ladder above must stay intact so reverting the flag restores gate.
    expect(api.BETA_MODE).toBe(true);
    expect(api.bestRodTier()).toBe(5); // TEMP unlock: level 1 -> all rods
    save.level=21; expect(api.bestRodTier()).toBe(5);
  });
  it('economy conversion stays 100,000 coins = $1', () => {
    const api=evalSlice(slice('const COINS_PER_USD','const BAIT_ATTRACT'),
      'COINS_PER_USD,fishUSDValue,formatUSD','const speciesOf=()=>null;');
    expect(api.fishUSDValue(null,null,100000)).toBe(1);
    expect(api.formatUSD(0)).toBe('$0.00');
    expect(api.formatUSD(-5)).toBe('$0.00'); // clamped, never negative money
  });
});
