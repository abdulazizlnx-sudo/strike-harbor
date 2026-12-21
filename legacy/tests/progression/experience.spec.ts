import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real xpNeed/catchXP/gainXP from source; stubs only for UI side effects.
function load(save:any){
  const code = slice('const BETA_MODE=','if(BETA_MODE)')+slice('const RODS=[','const RARITY_RANK=');
  return evalSlice(code,'xpNeed,gainXP,levelInfo,RODS,rodUnlocked,bestRodTier,BETA_MODE',
   `const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const save=${JSON.stringify(save)};
    const persist=()=>{};const toast=()=>{};const sfx={coin(){},catch(){}};
    const document={getElementById:()=>({classList:{contains:()=>false}})};
`);
}
// catchXP lives after RARITY_RANK; load separately
function catchXPOf(){ return evalSlice(slice('const RARITY_RANK=','const SPECIES=['),'catchXP,RARITY_RANK'); }
describe('progression experience (real source)', () => {
  it('xpNeed grows monotonically', () => {
    const {xpNeed}=load({level:1,xp:0,totalXp:0,coins:0,energy:100,rod:1,ownedRods:[1]});
    expect(xpNeed(1)).toBe(45); expect(xpNeed(2)).toBeGreaterThan(xpNeed(1));
    expect(xpNeed(21)).toBeGreaterThan(xpNeed(11));
    expect(xpNeed(0)).toBe(xpNeed(1)); // clamped, never 0/negative need
  });
  it('catchXP scales with rarity and caps weight bonus', () => {
    const {catchXP}=catchXPOf();
    expect(catchXP({rarity:'Common'},1)).toBe(20);
    expect(catchXP({rarity:'Legendary'},1)).toBe(182);
    expect(catchXP({rarity:'Common'},1000)).toBe(78); // +60 cap
    expect(catchXP({rarity:'Nope'},0)).toBe(18); // unknown rarity falls back
  });
  // gainXP level-up behavior: progression/rewards.spec.ts (live save object)
});
