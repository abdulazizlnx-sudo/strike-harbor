import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real save defaults + sanitizer, evaluated with a localStorage stub.
function loadSave(stored:any){
  const code=slice('let save={','const _hasProgress=');
  const fn=new Function('stored',`const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const localStorage={getItem:()=>stored,setItem:()=>{}};`+code+';return save;');
  return fn(stored==null?null:JSON.stringify(stored));
}
describe('persistence save (real source)', () => {
  it('fresh save defaults', () => {
    const s=loadSave(null);
    expect(s.coins).toBe(40); expect(s.level).toBe(1); expect(s.rod).toBe(1);
    expect(s.econV).toBe(2); expect(s.pet).toBe('none'); expect(s.caught).toEqual([]);
  });
  it('corrupt fields are sanitized, not crashed (negative test)', () => {
    const s=loadSave({coins:'banyak',level:-9,rod:99,boat:0,energy:5000,caught:'x',camMode:'nope',gfx:'ultra'});
    expect(s.coins).toBe(40); expect(s.level).toBe(1); expect(s.rod).toBe(5);
    expect(s.boat).toBe(1); expect(s.energy).toBe(100); expect(s.caught).toEqual([]);
    expect(s.camMode).toBe('far'); expect(s.gfx).toBe('auto');
  });
  it('caught entries filtered to valid fish objects', () => {
    const s=loadSave({caught:[{name:'Bass',rarity:'Mythic',kg:-1,coins:-3},{nope:1},null,'x']});
    expect(s.caught).toHaveLength(1);
    expect(s.caught[0].rarity).toBe('Common'); // invalid rarity -> Common
    expect(s.caught[0].kg).toBeGreaterThan(0); expect(s.caught[0].coins).toBeGreaterThanOrEqual(0);
  });
});
