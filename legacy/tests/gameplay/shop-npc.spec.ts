import { slice, evalSlice, SRC } from '../_extract';
import { describe, it, expect } from 'vitest';

// Shop NPCs (Tuan ACC sample 21 Dec): Bram rod, Luma bait, Kapten Mara
// boat, Dimas fish market, Nara Pearl coral market, Elias quest.
// Dialog on shop access: first visit full, later short rotating greeting,
// Lanjut/Lewati then panel. Coral exchange dialog locked below Lv.20.
const api = evalSlice(
  slice('/* SHOP_NPC_START */', '/* SHOP_NPC_END */'),
  'SHOP_NPCS,npcForAction,npcDialogLines,npcSeenInit,markNpcSeen',
  'const MARKET_UNLOCK_LEVEL=20;const marketUnlocked=sv=>(sv.level||1)>=20;');

describe('shop NPC roster (real source)', () => {
  it('six distinct NPCs mapped to shop actions', () => {
    expect(api.SHOP_NPCS.map((n: any) => n.name)).toEqual([
      'Bram “Tangan Besi”', 'Luma', 'Kapten Mara', 'Dimas', 'Nara Pearl', 'Pak Tua Elias']);
    expect(api.npcForAction('rodTent').key).toBe('rod');
    expect(api.npcForAction('baitTent').key).toBe('bait');
    expect(api.npcForAction('boatTent').key).toBe('boat');
    expect(api.npcForAction('market').key).toBe('fish');
    expect(api.npcForAction('exchange').key).toBe('coral');
    expect(api.npcForAction('questBoard').key).toBe('quest');
    expect(api.npcForAction('warung')).toBeNull();
    const looks = new Set(api.SHOP_NPCS.map((n: any) => n.look));
    expect(looks.size).toBe(6); // distinct appearance each
  });
  it('first visit full dialog, later short rotating greetings', () => {
    const sv: any = { level: 1 };
    const first = api.npcDialogLines(sv, 'rod');
    expect(first.length).toBeGreaterThanOrEqual(2);
    expect(first.join(' ')).toMatch(/Bram/);
    api.markNpcSeen(sv, 'rod');
    const g1 = api.npcDialogLines(sv, 'rod');
    const g2 = api.npcDialogLines(sv, 'rod');
    expect(g1.length).toBe(1); expect(g2.length).toBe(1);
    expect(g1[0]).not.toBe(g2[0]); // rotating
    expect(sv.npcSeen.rod).toBeGreaterThanOrEqual(3);
  });
  it('coral dialog locked below Lv20, open at Lv20', () => {
    const low = api.npcDialogLines({ level: 19 }, 'coral').join(' ');
    expect(low).toMatch(/Lv\.20/); expect(low).toMatch(/terkunci/i);
    const open = api.npcDialogLines({ level: 20 }, 'coral').join(' ');
    expect(open).toMatch(/Nara/); expect(open).not.toMatch(/terkunci/i);
  });
  it('every NPC has full + greeting lines, seen-state sanitized', () => {
    for (const n of api.SHOP_NPCS) {
      expect(n.full.length).toBeGreaterThanOrEqual(2);
      expect(n.greet.length).toBeGreaterThanOrEqual(2);
    }
    const sv: any = { npcSeen: 'corrupt' };
    api.npcSeenInit(sv); expect(sv.npcSeen).toEqual({});
  });
  it('dialog wired before panels in doInteract + template box', () => {
    expect(SRC).toContain('showNpcDialog');
    expect(SRC).toContain('Bicara · ');
    expect(SRC).toContain('keycapE'); // PC prompt shows E keycap
  });
});
