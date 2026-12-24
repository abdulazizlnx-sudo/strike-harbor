import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../../src/game.js',import.meta.url),'utf8');
describe('rod visibility (Bedul screenshot 24 Dec 2026)',()=>{
 it('server save load repaints rod model (hotbar tier == model in hand)',()=>{
  const assigns=src.match(/Object\.assign\(save,(s|sv)\.save\)[^;]*;[^}]*?paintRod\(\)/g)||[];
  expect(assigns.length).toBe(2);
 });
 it('rod scale and cross-section stay readable at gameplay camera',()=>{
  expect(src).toContain('const ROD_SCALE=.74');
  expect(src).toContain('inner.scale.set(s,s*2.3,s*2.3)');
 });
 it('every Histatu tier blank tip is thick, none tapers to a line',()=>{
  const tips=[...src.matchAll(/histBlank\(\w+,\.(\d+),\.(\d+),/g)].map(m=>+('0.'+m[2]));
  expect(tips.length).toBe(5);
  tips.forEach(t=>expect(t).toBeGreaterThanOrEqual(0.078));
 });
 it('idle pose leans diagonal clear of head/torso silhouette',()=>{
  expect(src).toContain('const ROD_BASE={x:.68,z:-.4}');
 });
});
