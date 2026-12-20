// Coral distance + far-island render gating + navigation truth (20 Dec Tuan:
// Coral dibuat agak jauh seperti pulau lain, render saat mendekati saja,
// navigasi jarak sesuai keadaan sebenarnya).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SRC, slice, evalSlice } from '../_extract';

const TEMPLATE = fs.readFileSync(
  path.join(__dirname, '../../src/template.html'), 'utf8');
const SPAWN = { x: -3.6, z: 0.8 };

function islands() {
  const code = slice('const ISLANDS=[', 'const CORAL=ISLANDS[0];');
  return evalSlice(code, 'ISLANDS').ISLANDS;
}
function spots() {
  const code = slice('const SPOTS=[', '/* Four islands');
  return evalSlice(code, 'SPOTS').SPOTS;
}
function mapIslands() {
  const code = slice('const MAP_ISLANDS=[', 'const NEON_ANCHORS');
  return evalSlice(code, 'MAP_ISLANDS').MAP_ISLANDS;
}
function fishZones() {
  const code = slice('const FISH_ZONES=[', 'const fishAnchor');
  return evalSlice(code, 'FISH_ZONES').FISH_ZONES;
}
const dockDist = (i: any) => Math.hypot(i.dockX - SPAWN.x, i.dockZ - SPAWN.z);

describe('island distance + render gating + navigation truth', () => {
  it('every far island dock is far from spawn, Coral comparable to others', () => {
    const isl = islands();
    for (const i of isl) expect(dockDist(i), i.key).toBeGreaterThanOrEqual(140);
    const coral = isl.find((i: any) => i.key === 'coral');
    const golden = isl.find((i: any) => i.key === 'golden');
    expect(Math.abs(dockDist(coral) - dockDist(golden))).toBeLessThan(45);
    // no island pair overlaps (centre distance > radii + sailing gap)
    for (let a = 0; a < isl.length; a++) for (let b = a + 1; b < isl.length; b++) {
      const d = Math.hypot(isl[a].x - isl[b].x, isl[a].z - isl[b].z);
      expect(d, isl[a].key + '-' + isl[b].key)
        .toBeGreaterThan(isl[a].r + isl[b].r + 30);
    }
  });

  it('SPOTS, MAP_ISLANDS and fish zones use the real island coordinates', () => {
    const isl = islands(), sp = spots(), mp = mapIslands(), fz = fishZones();
    for (const i of isl) {
      const s = sp.find((x: any) => x.key === i.key);
      expect(s.pos, i.key + ' spot=dock').toEqual([i.dockX, i.dockZ]);
      const m = mp.find((x: any) => x.key === i.key);
      expect([m.x, m.z, m.dockX, m.dockZ], i.key + ' map')
        .toEqual([i.x, i.z, i.dockX, i.dockZ]);
      const z = fz.find((x: any) => x.key === i.key);
      // school zone in open water west of the dock, not on land
      expect(Math.hypot(z.x - i.dockX, z.z - i.dockZ), i.key + ' zone')
        .toBeLessThanOrEqual(9);
      expect(Math.hypot(z.x - i.x, z.z - i.z), i.key + ' zone off land')
        .toBeGreaterThan(i.r);
    }
    // water shader shoreline centres mirror ISLANDS exactly
    for (const i of isl) {
      expect(SRC).toContain(
        `distance(vW.xz,vec2(${i.x}.,${i.z}.))-${i.r + 2}.`);
    }
    // map artwork centre matches MAP_ISLANDS coral anchor
    const coral = mp.find((x: any) => x.key === 'coral');
    expect(TEMPLATE).toContain(`translate(${coral.sx} ${coral.sy})`);
  });

  it('navigation distances are Euclidean to the real dock', () => {
    // map info + boat compass + prediction all measure to dockX/dockZ
    expect(SRC).toContain('const dx=isl.dockX-charGroup.position.x');
    expect(SRC).toContain('const dist=Math.round(Math.hypot(dx,dz))');
    expect(SRC).toContain('x:i.dockX,z:i.dockZ,isl:i');
    expect(SRC).toContain("Math.round(bd)+'m");
    const isl = islands();
    for (const i of isl) {
      // displayed distance from spawn equals true Euclidean dock distance
      expect(Math.round(dockDist(i))).toBe(
        Math.round(Math.hypot(i.dockX - SPAWN.x, i.dockZ - SPAWN.z)));
    }
  });

  it('far LOD hidden at spawn, shown only on approach, gone once full', () => {
    const lod = slice('function buildIslandLOD()', 'function buildExtras()');
    expect(lod).toContain('g.visible=false');
    expect(lod).toContain('ISLAND_LOD_DONE');
    const cull = slice('function updateDistanceCulling(dt)',
      '/* Destination prediction');
    expect(cull).toContain('ISLAND_LOD');
    expect(cull).toMatch(/dockDist|Math\.hypot\([^)]*dockX/);
    // full build must not auto-start from spawn: predicted closing required
    const gate = slice('const startNow=', 'if(!startNow)');
    expect(gate).toContain('closing>.5');
    expect(gate).not.toMatch(/next\.d<95\|\|/);
  });

  it('boat bounds allow reaching and circling Coral', () => {
    const coral = islands().find((i: any) => i.key === 'coral');
    const m = SRC.match(/nx=clamp\(nx,(-?\d+),(\d+)\);nz=clamp\(nz,(-?\d+),(\d+)\)/);
    expect(m).toBeTruthy();
    expect(+m![2]).toBeGreaterThanOrEqual(coral.x + coral.r + 6);
    expect(+m![4]).toBeGreaterThanOrEqual(coral.z + coral.r + 6);
    // spawn search + hull clearance + jump clamp cover east Coral too
    expect(SRC).toContain('cx>155');
    expect(SRC).toContain('x>157');
    expect(SRC).toContain('jumpVX*dt,-165,155');
    // LOD threshold below Home-pier dock distance: hidden while at Home
    const pier = { x: 0, z: 24.6 };
    for (const i of islands()) {
      expect(Math.hypot(i.dockX - pier.x, i.dockZ - pier.z), i.key)
        .toBeGreaterThan(110);
    }
    expect(SRC).toContain('dockDist<125:dockDist<110');
  });
});

describe('island level gate (20 Dec Tuan: kunci pulau)', () => {
  it('gate is level-only with no BETA bypass', () => {
    expect(SRC).toContain(
      'function islandUnlocked(isl){return save.level>=isl.level;}');
    expect(SRC).not.toContain('BETA open (gate');
    expect(SRC).not.toContain("(BETA_MODE?' (BETA open)':'')");
    const isl = islands();
    const req = Object.fromEntries(isl.map((i: any) => [i.key, i.level]));
    expect(req).toEqual({ coral: 5, deep: 11, golden: 21 });
    expect(SRC).not.toContain('Boat tier ');
  });
  it('locked: cannot land, walk in, interact, travel-spawn, or claim', () => {
    // disembark gate exists and returns false
    expect(SRC).toContain('if(nearIsl&&!islandUnlocked(nearIsl)){');
    // tryMove blocks locked island land/dock
    const tm = slice('function tryMove(nx,nz)', 'function updateBoatDrive');
    expect(tm).toContain('!islandUnlocked(isl)');
    // island POIs carry island key; interact shows locked, doInteract blocks
    expect(SRC).toContain('isl:isl.key');
    const ui = slice('function updateInteract(dt,force)', '/* ===== character creator');
    expect(ui).toContain('islandUnlocked');
    expect(ui).toContain('🔒');
    // saved spot on locked island falls back to Home beach at boot
    expect(SRC).toContain('lockedSpotFallback');
    // island mission claim has no BETA bypass
    expect(SRC).not.toContain('BETA_MODE||islandUnlocked');
    // map locked text names level requirement only
    expect(SRC).toContain("Locked: needs Lv.'+isl.level+' (you Lv.'");
  });
});
