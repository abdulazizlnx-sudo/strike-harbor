import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real SPECIES table integrity (fishdex/storage data).
const api=evalSlice(slice('const SPECIES=[','/* ===== fish dollar value'),
  'SPECIES,BOSS_SPECIES,ALL_FISH,CHEST','const save={caught:[]};');
describe('inventory storage / species table (real source)', () => {
  it('40 fish total: 38 species + 2 bosses, unique keys', () => {
    expect(api.SPECIES).toHaveLength(38);
    expect(api.ALL_FISH()).toHaveLength(40);
    const keys=api.ALL_FISH().map((s:any)=>s.key);
    expect(new Set(keys).size).toBe(40);
  });
  it('every species: valid rarity, kg range, positive weight/coins', () => {
    for(const s of api.SPECIES){
      expect(['Common','Uncommon','Rare','Epic','Legendary']).toContain(s.rarity);
      expect(s.kg[0]).toBeGreaterThan(0); expect(s.kg[1]).toBeGreaterThan(s.kg[0]);
      expect(s.w).toBeGreaterThan(0); expect(s.coins).toBeGreaterThan(0);
      expect(s.model).toBeTruthy();
    }
  });
  it('rarity ladder present and bosses are Legendary with w=0 (event only)', () => {
    const rar=new Set(api.SPECIES.map((s:any)=>s.rarity));
    expect(rar.size).toBe(5);
    for(const b of api.BOSS_SPECIES){expect(b.rarity).toBe('Legendary');expect(b.w).toBe(0);expect(b.boss).toBe(true);}
  });
  it('bait attract lists only reference real species/boss keys', () => {
    const attract=evalSlice(slice('const BAIT_ATTRACT=','/* Wyven-style'),'BAIT_ATTRACT');
    const keys=new Set(api.ALL_FISH().map((s:any)=>s.key));
    for(const list of Object.values(attract.BAIT_ATTRACT) as string[][])
      for(const k of list) expect(keys.has(k),`unknown attract key ${k}`).toBe(true);
  });
});
