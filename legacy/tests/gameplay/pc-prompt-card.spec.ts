import { slice, evalSlice, SRC } from '../_extract';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const TEMPLATE = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/template.html'), 'utf8');

// PC interact prompt card (Tuan 24 Dec, Roblox reference): dark rounded
// card below center, white-bordered E keycap left, small grey place/NPC
// line over bold white action line. Not a clickable button; HP tap
// prompt unchanged.
const api = evalSlice(
  slice('/* PC_PROMPT_CARD_START */', '/* PC_PROMPT_CARD_END */'),
  'pcPromptCard');

describe('pc prompt card mapping (real source)', () => {
  it('shop NPCs: name · place title, talk/open action', () => {
    expect(api.pcPromptCard('rodTent', 'Rod Shop', { short: 'Bram' }))
      .toEqual({ title: 'Bram · Rod Shop', action: 'Bicara / Buka Toko' });
    expect(api.pcPromptCard('rodTent', 'Coral Dive · Rod Shop', { short: 'Bram' }).title)
      .toBe('Bram · Rod Shop');
    expect(api.pcPromptCard('baitTent', 'Bait & Lures', { short: 'Luma' }))
      .toEqual({ title: 'Luma · Bait & Lures', action: 'Bicara / Buka Toko' });
    expect(api.pcPromptCard('boatTent', 'Boat Yard', { short: 'Kapten Mara' }).title)
      .toBe('Kapten Mara · Boat Yard');
  });
  it('market/exchange/quest actions differ per context', () => {
    expect(api.pcPromptCard('market', 'Sell Fish · Fish Market', { short: 'Dimas' }))
      .toEqual({ title: 'Dimas · Fish Market', action: 'Bicara / Jual Ikan' });
    expect(api.pcPromptCard('exchange', 'Exchange · Coral Market', { short: 'Nara Pearl' }))
      .toEqual({ title: 'Nara Pearl · Coral Market', action: 'Bicara / Tukar Koin' });
    expect(api.pcPromptCard('questBoard', 'Talk to Pak Tua', { short: 'Pak Tua Elias' }))
      .toEqual({ title: 'Pak Tua Elias · Daily Missions', action: 'Bicara / Lihat Misi' });
  });
  it('non-NPC interactables: warung, gallery, windmill (+cooldown)', () => {
    expect(api.pcPromptCard('warung', 'Eat at Fish Market', null))
      .toEqual({ title: 'Fish Market', action: 'Makan / Pulihkan Energi' });
    expect(api.pcPromptCard('pearlGallery', 'Pearl Gallery · Fishdex', null).action)
      .toBe('Lihat Koleksi Ikan');
    expect(api.pcPromptCard('enter', 'Rest at Windmill · refill energy to 100%', null))
      .toEqual({ title: 'Windmill Rest', action: 'Istirahat / Isi Energi 100%' });
    expect(api.pcPromptCard('enter', 'Windmill Rest · ready in 1:23', null).action)
      .toBe('ready in 1:23');
  });
  it('card wired in updateInteract; E/click prompt anchored at shop mesh', () => {
    expect(SRC).toContain('pcPromptCard(action,promptLabel||label,promptNpc)');
    expect(SRC).toContain("btn.textContent=label"); // locked-island label path
    expect(SRC).toContain('placeInteractPrompt();');
    expect(SRC).toContain("_promptV.set(_interactPoi.x");
    expect(TEMPLATE).not.toContain('pointer-events:none!important;cursor:default');
    expect(TEMPLATE).toContain('top:57%;');
    expect(TEMPLATE).toContain('.pcPromptTitle');
    expect(TEMPLATE).toContain('.pcPromptAction');
  });
});
