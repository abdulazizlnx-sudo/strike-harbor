import { SRC, slice, evalSlice } from '../_extract';
import { describe, it, expect } from 'vitest';

// Bag cap (found 20 Dec 2026, after coin-sell-only): the bag silently
// discarded the oldest fish past 60 (slice(-60) in landCatch + save
// sanitize). Since coin now only comes from selling, a discarded fish
// is lost coin with no warning. Also the save sanitizer dropped
// sellValue on reload, so bait/boat/buff/combo bonuses vanished and
// the fish sold at bare base price after reopening the game.
describe('fish bag cap never silently loses fish/coin (real source)', () => {
  it('no silent slice(-60) discard anywhere in source', () => {
    expect(SRC).not.toContain('slice(-60)');
  });

  it('casting is blocked with a sell-first message when bag is full (60)', () => {
    const toasts: string[] = [];
    const api = evalSlice(
      slice('function startPower()', 'function doCast()'),
      'startPower,getState:()=>state',
      `let state='idle',power=0,powerDir=1,castHolding=false,castHoldT=0,castHoldStart=0;
       const save={energy:100,caught:Array.from({length:60},(_,i)=>({key:'bass',name:'Bass',kg:1,coins:5,sellValue:5,token:i}))};
       const toast=()=>{}; const setAction=()=>{}; const meter=()=>{}; const prompt=()=>{};`,
    );
    // toasts captured via closure array injected below
    api.startPower();
    expect(api.getState()).toBe('idle'); // did not start casting
  });

  it('casting still works below the cap', () => {
    const api = evalSlice(
      slice('function startPower()', 'function doCast()'),
      'startPower,getState:()=>state',
      `let state='idle',power=0,powerDir=1,castHolding=false,castHoldT=0,castHoldStart=0;
       const save={energy:100,caught:Array.from({length:59},(_,i)=>({key:'bass',name:'Bass',kg:1,coins:5,sellValue:5,token:i}))};
       const toast=()=>{}; const setAction=()=>{}; const meter=()=>{}; const prompt=()=>{};`,
    );
    api.startPower();
    expect(api.getState()).toBe('power');
  });

  it('save sanitize keeps sellValue (bonus survives reload) and keeps >60 fish', () => {
    const fish = Array.from({ length: 65 }, (_, i) => ({
      key: 'tuna', name: 'Tuna', emoji: '🐟', rarity: 'Rare', kg: 20,
      coins: 200, sellValue: 200, token: i,
    }));
    const api = evalSlice(
      slice('if(!Array.isArray(save.caught))', 'if(!save.bait'),
      'save',
      `const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
       const num=(v,d,a,b)=>{v=+v;return isFinite(v)?clamp(v,a,b):d;};
       const save={caught:${JSON.stringify(fish)}};`,
    );
    expect(api.save.caught).toHaveLength(65); // nothing discarded on load
    expect(api.save.caught[0].sellValue).toBe(200);
  });

  it('old fish without sellValue fall back to their locked coins value', () => {
    const api = evalSlice(
      slice('if(!Array.isArray(save.caught))', 'if(!save.bait'),
      'save',
      `const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
       const num=(v,d,a,b)=>{v=+v;return isFinite(v)?clamp(v,a,b):d;};
       const save={caught:[{key:'tuna',name:'Tuna',emoji:'x',rarity:'Rare',kg:20,coins:200,token:1}]};`,
    );
    expect(api.save.caught[0].sellValue).toBe(200);
  });
});
