// Rod visual (20 Dec Tuan phone report: rod cuma garis, Lv4/Lv5 sama)
// + island gate level-only + destination marker HUD.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SRC, slice, evalSlice } from '../_extract';

const TEMPLATE = fs.readFileSync(
  path.join(__dirname, '../../src/template.html'), 'utf8');

describe('Histatu lore rods in game (Tuan ACC 20 Dec)', () => {
  it('rod names are the five Histatu tiers', () => {
    for (const name of ['Driftwood Rod', 'Emberbark Rod', 'Marshstalker Rod',
      'Coralspine Rod', 'Duskweaver Rod']) {
      expect(SRC).toContain(`name:'${name}'`);
    }
  });

  it('each tier builder carries its sample theme + extra details', () => {
    // tier 1 Driftwood: moss, rope grip, shell pendant
    expect(SRC).toContain('histMossClumps');
    expect(SRC).toContain('histShellPendant');
    // tier 2 Emberbark: smoke, falling embers, flame carving
    expect(SRC).toContain('histSmokeAndEmbers');
    // tier 3 Marshstalker: frog, dew, hanging roots
    expect(SRC).toContain('histFrogDewRoots');
    // tier 4 Coralspine: crab, extra pearls, second starfish
    expect(SRC).toContain('histCrabPearlsStar');
    // tier 5 Duskweaver: crescent moon, comet, purple crystals
    expect(SRC).toContain('histMoonCometCrystals');
    for (let t = 1; t <= 5; t++) {
      expect(SRC).toContain(`function histRod${t}()`);
    }
    // procedural textures from the approved sample, not flat colour
    for (const tex of ['histWoodTex', 'histBarkTex', 'histEmberTex', 'histMossTex',
      'histBoneTex', 'histNebulaTex', 'histRopeTex', 'histLeatherTex']) {
      expect(SRC).toContain(tex);
    }
  });

  it('plain tube rod is gone, no stacking over the Histatu model', () => {
    expect(SRC).not.toContain('rodBlankTube');
    expect(SRC).not.toContain('rodGripTube');
    expect(SRC).not.toContain('ROD_VISUAL');
    expect(SRC).not.toContain('rodAccentBand');
  });

  it('makeRodModel builds Histatu for hand and shop preview alike', () => {
    const fn = slice('function histRodModel(tier){', '/* rod held in both hands');
    expect(fn).toContain('histRodModel');
    expect(fn).toContain('reelSpin');
    // shop thumbnail uses the same model builder
    expect(SRC).toContain("if(kind==='rod'){model=makeRodModel(id);");
  });
});

describe('rod visibility default cameras night after cast (21 Dec)', () => {
  it('wait/bite rod settles diagonally clear of the head silhouette', () => {
    // root cause: lat -.09 aligns blank with behind-character camera
    // axis -> foreshortened thin line occluded by head in far+third
    expect(SRC).toContain('const ROD_WAIT_LAT=-.68;');
    expect(SRC).toContain('const ROD_WAIT_PITCH=.52;');
    expect(SRC).toContain(
      "const waiting=state==='wait'||state==='bite';");
    expect(SRC).toContain('const latTarget=waiting?ROD_WAIT_LAT:ROD_BASE.z;');
    expect(SRC).toContain('const pitchTarget=waiting?ROD_WAIT_PITCH:ROD_BASE.x;');
    // smoothed settle, grip attach unchanged (fore-grip on right hand)
    expect(SRC).toContain('rodLatCur+=(latTarget-rodLatCur)*ease;');
    expect(SRC).toContain('_rp.set(0,.44*ROD_SCALE*rodGroup.scale.y,0)');
  });

  it('cast swing cannot leak into wait on low-FPS phones', () => {
    expect(SRC).toContain("const swing=state==='cast'&&castAnim<.85");
    expect(SRC).not.toContain('const swing=castAnim<.85');
  });
});

describe('island gate level-only (20 Dec Tuan)', () => {
  it('unlock depends on level only, never boat tier', () => {
    expect(SRC).toContain(
      'function islandUnlocked(isl){return save.level>=isl.level;}');
    expect(SRC).not.toContain('save.boat>=isl.boatTier');
    expect(SRC).not.toContain('Boat tier ');
    expect(SRC).not.toContain('+ Boat tier');
  });
});

describe('destination marker HUD (20 Dec Tuan)', () => {
  it('template has marker arrow, name/distance and cancel', () => {
    expect(TEMPLATE).toContain('id="destMarker"');
    expect(TEMPLATE).toContain('id="destArrow"');
    expect(TEMPLATE).toContain('id="destText"');
    expect(TEMPLATE).toContain('id="destCancel"');
  });

  it('marker bearing/distance use real dock coords and player heading', () => {
    const code = slice('function destMarkerState()', 'function updateDestMarker()');
    expect(code).toContain('mapTarget');
    expect(code).toMatch(/Math\.atan2\(dx,dz\)/);
    expect(code).toMatch(/Math\.hypot\(dx,dz\)/);
    expect(code).toContain('boatDrive.heading');
    expect(code).toContain('charHeading');
    // arrival clears the marker
    expect(SRC).toContain('clearDestMarker');
    // locked island can be marked but shows level requirement
    expect(code).toContain('islandUnlocked');
  });

  it('arrow sign: Coral (+x,+z) from spawn heading north points screen-left', () => {
    // screen-right is -x when facing +z in this world, so a target at
    // +x is on the LEFT of the screen: CSS rotation must be negative.
    const code = slice('function destMarkerState()', 'function clearDestMarker');
    const prelude = `
      let mapTarget={x:90.5,z:124}, mapSelected='coral';
      const MAP_ISLANDS=[{key:'coral',name:'Coral Island',level:5,dockX:90.5,dockZ:124}];
      const charGroup={position:{x:-3.6,z:0.8}};
      const boatDrive={on:false,heading:0}; let charHeading=0;
      const islandByKey=k=>({key:k,level:5});
      const islandUnlocked=()=>false;
      const compassDir=()=>'NE';`;
    const { destMarkerState } = evalSlice(code, 'destMarkerState', prelude);
    const st = destMarkerState();
    expect(st.dist).toBe(155);
    expect(st.relDeg).toBe(37);
    expect(st.arrowDeg).toBe(-37);
  });

  it('jump landing cannot bypass the island gate', () => {
    const jump = slice('const _jumpBlocked=(x,z)=>{', 'if(!_jumpBlocked(_jx,_jz))');
    expect(jump).toContain('islandUnlocked');
    expect(jump).toContain('onIslandLand');
    const land = slice('function landJump(){', 'function updateJump(dt){');
    expect(land).toContain('islandUnlocked');
    expect(SRC).not.toContain('upgrade your boat');
    const eff = slice('function effectiveSpot(){', 'function pickSpecies(){');
    expect(eff).toContain('islandUnlocked(islE)');
  });
});
