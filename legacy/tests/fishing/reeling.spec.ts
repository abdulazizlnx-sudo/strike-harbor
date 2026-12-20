import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real catchDifficulty/rarityRank: rod-tier match model (17 Dec).
function load(){
  const code=slice('const SAFE_LO=','function phaseLabel()');
  return evalSlice(code,'catchDifficulty,rarityRank,SAFE_LO,SAFE_HI,SWEET_LO,SWEET_HI',
   'const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const save={rod:1};');
}
describe('fishing reeling difficulty (real source)', () => {
  it('safe tension zone and perfect-cast sweet spot are sane', () => {
    const a=load(); expect(a.SAFE_LO).toBeLessThan(a.SAFE_HI);
    expect(a.SWEET_LO).toBeGreaterThan(0); expect(a.SWEET_HI).toBeLessThanOrEqual(1);
    expect(a.SWEET_LO).toBeLessThan(a.SWEET_HI);
  });
  it('matched rod is easier than underpowered rod for same fish', () => {
    const a=load(); const leg={rarity:'Legendary'};
    const matched=a.catchDifficulty(leg,5), under=a.catchDifficulty(leg,2);
    expect(matched.gap).toBe(0); expect(under.gap).toBe(3);
    expect(under.score).toBeGreaterThan(matched.score);
    expect(under.label).toContain('underpowered');
  });
  it('higher rarity is harder at matched rod; boss counts tier 5', () => {
    const a=load();
    expect(a.catchDifficulty({rarity:'Legendary'},5).score)
      .toBeGreaterThan(a.catchDifficulty({rarity:'Common'},1).score);
    expect(a.rarityRank({boss:true,rarity:'Legendary'})).toBe(5);
    expect(a.catchDifficulty({boss:true,rarity:'Legendary'},5).fishTier).toBe(5);
    expect(a.rarityRank(null)).toBe(0);
  });
  it('rod tier clamps to 1..5 (negative test)', () => {
    const a=load();
    expect(a.catchDifficulty({rarity:'Common'},99).rodTier).toBe(5);
    expect(a.catchDifficulty({rarity:'Common'},0).rodTier).toBe(1);
  });
});
