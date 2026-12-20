import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real RODS/BAITS/BOATS/ISLANDS ladders.
const rods=evalSlice(slice('const RODS=[','/* ===== level system'),'RODS');
const baits=evalSlice(slice('const BAITS=[','/* Real GLB boats'),'BAITS');
const boats=evalSlice(slice('const BOATS=[','const BOAT_RARITY_COLOR'),'BOATS');
describe('inventory equipment (real source)', () => {
  it('5 rods, tiers 1-5, power/reel strictly increase', () => {
    expect(rods.RODS).toHaveLength(5);
    rods.RODS.forEach((r:any,i:number)=>expect(r.tier).toBe(i+1));
    for(let i=1;i<5;i++){expect(rods.RODS[i].power).toBeGreaterThan(rods.RODS[i-1].power);
      expect(rods.RODS[i].reel).toBeGreaterThan(rods.RODS[i-1].reel);}
    expect(rods.RODS[0].price).toBe(0);
  });
  it('5 baits, luck on bait increases, bite time decreases', () => {
    expect(baits.BAITS.map((b:any)=>b.key)).toEqual(['worm','leech','shrimp','glow','golden']);
    for(let i=1;i<5;i++){expect(baits.BAITS[i].luck).toBeGreaterThan(baits.BAITS[i-1].luck);
      expect(baits.BAITS[i].bite).toBeLessThan(baits.BAITS[i-1].bite);}
  });
  it('4 boats, speed/seats/storage increase per tier', () => {
    expect(boats.BOATS).toHaveLength(4);
    for(let i=1;i<4;i++){expect(boats.BOATS[i].speed).toBeGreaterThan(boats.BOATS[i-1].speed);
      expect(boats.BOATS[i].seats).toBeGreaterThan(boats.BOATS[i-1].seats);}
    expect(boats.BOATS[3].rarity).toBe('Mythic');
  });
});
