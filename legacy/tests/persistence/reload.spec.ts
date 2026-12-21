import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Reload round-trip through the real save loader (browser reload itself:
// qa-save.mjs PASS 4/4, save survives reload).
function loadSave(stored:any){
  const code=slice('let save={','const _hasProgress=');
  const fn=new Function('stored',`const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const localStorage={getItem:()=>stored,setItem:()=>{}};`+code+';return save;');
  return fn(stored);
}
describe('persistence reload (real source)', () => {
  it('serialized progress survives a reload round-trip', () => {
    const before={econV:2,coins:261,level:7,xp:30,totalXp:900,total:12,rod:3,boat:2,
      caught:[{key:'stingray',name:'Manta Ray',rarity:'Epic',kg:11.55,coins:191}],
      characterCreated:true,character:{name:'Tuan'}};
    const s=loadSave(JSON.stringify(before));
    expect(s.coins).toBe(261); expect(s.level).toBe(7); expect(s.total).toBe(12);
    expect(s.caught[0].name).toBe('Manta Ray'); expect(s.character.name).toBe('Tuan');
  });
  it('non-object stored JSON falls back to defaults (negative test)', () => {
    for(const bad of ['[1,2]','"text"','42','{broken']) {
      const s=loadSave(bad); expect(s.coins).toBe(40); expect(s.level).toBe(1);
    }
  });
});
