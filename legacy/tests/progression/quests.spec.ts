import { slice, evalSlice } from '../_extract';

import { describe, it, expect } from 'vitest';
// Real MISSION_POOL / ISLAND_MISSIONS / ensureMissions / missionProgress.
function load(save:any, spot='beach'){
  const code=slice('const MISSION_POOL=[','/* Base85 payload decode');
  const fn=new Function('save',`const RARITY_RANK={Common:0,Uncommon:1,Rare:2,Epic:3,Legendary:4};
    const persist=()=>{};const toast=()=>{};const fmtCoins=n=>String(n);
    const todayKey=()=>'2026-12-18';const effectiveSpot=()=>'${spot}';
    const isNight=()=>false;const isRainy=()=>false;const islandByKey=k=>({name:k});`
    +code+';return {MISSION_POOL,ISLAND_MISSIONS,ensureMissions,missionProgress,islandMissionState};');
  return fn(save);
}
describe('progression quests (real source)', () => {
  it('mission pool: unique ids, positive goal/reward', () => {
    const {MISSION_POOL}=load({missions:null});
    const ids=MISSION_POOL.map((m:any)=>m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for(const m of MISSION_POOL){expect(m.goal).toBeGreaterThan(0);expect(m.reward).toBeGreaterThan(0);}
  });
  it('ensureMissions picks exactly 3 deterministic daily missions', () => {
    const save:any={missions:null}; const api=load(save);
    const a=api.ensureMissions(); expect(a.ids).toHaveLength(3);
    const save2:any={missions:null}; const b=load(save2).ensureMissions();
    expect(b.ids).toEqual(a.ids); // same date -> same picks
  });
  it('corrupt mission ids are filtered and re-rolled', () => {
    const save:any={missions:{date:'2026-12-18',ids:['nope','alsono','x'],prog:{},claimed:{}}};
    const m=load(save).ensureMissions();
    expect(m.ids).toHaveLength(3);
    expect(m.ids).not.toContain('nope');
  });
  it('island missions: 3 stages each, rewards escalate', () => {
    const {ISLAND_MISSIONS}=load({missions:null});
    for(const k of ['coral','deep','golden']){
      const st=ISLAND_MISSIONS[k]; expect(st).toHaveLength(3);
      expect(st[2].reward).toBeGreaterThan(st[0].reward);
    }
    expect(ISLAND_MISSIONS.golden[2].boss).toBe(true);
  });
});
