import { slice, evalSlice, SRC } from '../_extract';
import { describe, it, expect } from 'vitest';
// Rod system v2 (Tuan ACC 20 Dec): stronger stat ladder + rarity specialist.
function loadRods(){ return evalSlice(slice('const RODS=[','/* ===== level system'),'RODS').RODS; }
function loadDiff(){
  const code=slice('const SAFE_LO=','function phaseLabel()');
  return evalSlice(code,'catchDifficulty,rarityRank',
   'const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const save={rod:1};');
}
describe('rod specialist system (real source)', () => {
  it('stat ladder + specialist exact per design, prices unchanged draft', () => {
    const r=loadRods();
    expect(r.map((x:any)=>[x.tier,x.reqLevel,x.power,x.reel,x.luck,x.price,x.spec,x.specBonus])).toEqual([
      [1,1,1,1,0,0,'Common',.15],
      [2,6,1.25,1.2,.05,50,'Uncommon',.2],
      [3,11,1.55,1.45,.1,150,'Rare',.25],
      [4,16,1.9,1.75,.16,400,'Epic',.3],
      [5,21,2.4,2.2,.25,1000,'Legendary',.4],
    ]);
  });
  it('matched specialist: lighter tension, faster landing than baseline', () => {
    const a=loadDiff();
    for(const [rar,rt] of [['Common',1],['Uncommon',2],['Rare',3],['Epic',4],['Legendary',5]] as const){
      const d=a.catchDifficulty({rarity:rar},rt);
      expect(d.gap).toBe(0); expect(d.specialist).toBe(true);
      expect(d.tensionMul).toBeLessThan(1); expect(d.progressMul).toBeGreaterThan(1);
      expect(d.escapeMul).toBeLessThan(1);
    }
    expect(a.catchDifficulty({boss:true,rarity:'Legendary'},5).specialist).toBe(true);
  });
  it('under-rodded: heavier tension, slower landing, faster escape', () => {
    const a=loadDiff();
    const under=a.catchDifficulty({rarity:'Legendary'},1);
    const matched=a.catchDifficulty({rarity:'Legendary'},5);
    expect(under.specialist).toBe(false);
    expect(under.tensionMul).toBeGreaterThan(1.2);
    expect(under.progressMul).toBeLessThan(.8);
    expect(under.escapeMul).toBeGreaterThan(1.15);
    expect(under.score).toBeGreaterThan(matched.score*1.8);
  });
  it('over-rodded small fish: fast landing, no specialist flag', () => {
    const a=loadDiff();
    const over=a.catchDifficulty({rarity:'Common'},5);
    const matched=a.catchDifficulty({rarity:'Common'},1);
    expect(over.specialist).toBe(false);
    expect(over.progressMul).toBeGreaterThan(1.3);
    expect(over.tensionMul).toBeLessThan(matched.tensionMul);
  });
  it('roll + labels wired to specialist fields in source', () => {
    expect(SRC).toContain('sp.rarity===rod.spec');
    expect(SRC).toContain('1+rod.specBonus');
    expect(SRC).toContain('Specialist: ');
    expect(SRC).toContain('specialist +');
  });
});
