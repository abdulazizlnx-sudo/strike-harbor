import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real migrations: econV2 coin scaling, bait rename, pet removal.
function loadSave(stored:any){
  const code=slice('let save={','const _hasProgress=');
  const fn=new Function('stored',`const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const localStorage={getItem:()=>stored,setItem:()=>{}};`+code+';return save;');
  return fn(JSON.stringify(stored));
}
describe('persistence migration (real source)', () => {
  it('pre-econV2 save: coins/best/caught divided by 3 once', () => {
    const s=loadSave({econV:1,coins:300,best:90,caught:[{name:'Bass',coins:60}]});
    expect(s.coins).toBe(100); expect(s.best).toBe(30);
    expect(s.caught[0].coins).toBe(20); expect(s.econV).toBe(2);
  });
  it('econV2 save is NOT scaled again (idempotent)', () => {
    const s=loadSave({econV:2,coins:300});
    expect(s.coins).toBe(300);
  });
  it('old bait keys migrate crab->leech, squid->glow, diamond->golden', () => {
    const s=loadSave({bait:{worm:5,crab:7,squid:3,diamond:2},baitEquipped:'crab'});
    expect(s.bait.leech).toBe(7); expect(s.bait.glow).toBe(3); expect(s.bait.golden).toBe(2);
    expect(s.bait.crab).toBeUndefined(); expect(s.baitEquipped).toBe('leech');
  });
  it('invalid equipped bait falls back to worm; pet forced none', () => {
    const s=loadSave({baitEquipped:'rocket',pet:'cat'});
    expect(s.baitEquipped).toBe('worm'); expect(s.pet).toBe('none');
  });
});
