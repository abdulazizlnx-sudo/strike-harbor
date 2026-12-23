import { slice, evalSlice, SRC } from '../_extract';
import { describe, it, expect } from 'vitest';

// Tutorial (Tuan ACC poster 21 Dec) + daily reward.
// Poster steps: rod, bait, boat, catch, sell, Lv5 Coral, Lv20 market, exchange.
const api = evalSlice(
  slice('/* TUTORIAL_DAILY_START */', '/* TUTORIAL_DAILY_END */'),
  'TUTORIAL_STEPS,DAILY_REWARDS,tutorialInit,tutorialAdvance,marketUnlocked,wibDateKey,dailyInit,dailyState,claimDaily,mergeTutorialDaily');

const fresh = () => ({ level: 1, coins: 40, total: 0, casts: 0 });

describe('tutorial 8 tahap poster (real source)', () => {
  it('steps in poster order with place + reward each', () => {
    expect(api.TUTORIAL_STEPS.map((s: any) => s.key)).toEqual(
      ['rod', 'bait', 'boat', 'catch', 'sell', 'lv5', 'lv20', 'exchange']);
    for (const s of api.TUTORIAL_STEPS) {
      expect(s.place.length).toBeGreaterThan(2);
      expect(s.reward).toBeGreaterThan(0);
      expect(isFinite(s.x) && isFinite(s.z)).toBe(true);
    }
  });
  it('new player starts step 0, old player does not repeat', () => {
    const a: any = fresh(); api.tutorialInit(a, false);
    expect(a.tutorial.step).toBe(0); expect(a.tutorial.done).toBe(false);
    const b: any = { ...fresh(), level: 9, total: 50 }; api.tutorialInit(b, true);
    expect(b.tutorial.done).toBe(true);
    // existing in-progress tutorial is preserved
    const c: any = { ...fresh(), tutorial: { step: 3, skipped: false, done: false } };
    api.tutorialInit(c, true); expect(c.tutorial.step).toBe(3);
  });
  it('each event advances exactly one matching step, wrong event does not', () => {
    const s: any = fresh(); api.tutorialInit(s, false);
    expect(api.tutorialAdvance(s, 'sell')).toBeNull(); expect(s.tutorial.step).toBe(0);
    for (const ev of ['rod', 'bait', 'boat', 'catch', 'sell']) {
      const before = s.coins;
      const done = api.tutorialAdvance(s, ev);
      expect(done.key).toBe(ev); expect(s.coins).toBe(before + done.reward);
    }
    expect(s.tutorial.step).toBe(5);
  });
  it('Lv5 step completes at Lv5, market stays locked until Lv20', () => {
    const s: any = { ...fresh(), tutorial: { step: 5, skipped: false, done: false } };
    s.level = 4; expect(api.tutorialAdvance(s, 'level')).toBeNull();
    s.level = 5; expect(api.tutorialAdvance(s, 'level').key).toBe('lv5');
    expect(api.marketUnlocked(s)).toBe(false);
    s.level = 19; expect(api.tutorialAdvance(s, 'level')).toBeNull();
    expect(api.marketUnlocked(s)).toBe(false);
    s.level = 20; expect(api.tutorialAdvance(s, 'level').key).toBe('lv20');
    expect(api.marketUnlocked(s)).toBe(true);
    expect(api.tutorialAdvance(s, 'exchange').key).toBe('exchange');
    expect(s.tutorial.done).toBe(true);
    expect(api.tutorialAdvance(s, 'exchange')).toBeNull(); // no double reward
  });
  it('skip stops tutorial without reward farming', () => {
    const s: any = fresh(); api.tutorialInit(s, false);
    s.tutorial.skipped = true;
    expect(api.tutorialAdvance(s, 'rod')).toBeNull();
  });
  it('exchange gate wired in renderExchange + HUD/skip in template source', () => {
    expect(SRC).toContain('marketUnlocked(save)');
    expect(SRC).toContain('Lv.20');
  });
});

describe('daily reward WIB streak (real source)', () => {
  const day = (d: number) => Date.UTC(2026, 11, d, 5, 0, 0); // 12:00 WIB
  it('WIB date key rolls at midnight WIB, not UTC', () => {
    expect(api.wibDateKey(Date.UTC(2026, 11, 21, 16, 59))).toBe('2026-12-21');
    expect(api.wibDateKey(Date.UTC(2026, 11, 21, 17, 0))).toBe('2026-12-22');
  });
  it('claim once, double claim same WIB day rejected', () => {
    const s: any = fresh();
    const r1 = api.claimDaily(s, day(21));
    expect(r1.ok).toBe(true); expect(r1.streak).toBe(1);
    expect(s.coins).toBe(40 + r1.reward.coins);
    const coins = s.coins;
    const r2 = api.claimDaily(s, day(21) + 3600e3);
    expect(r2.ok).toBe(false); expect(s.coins).toBe(coins);
    expect(api.dailyState(s, day(21)).canClaim).toBe(false);
  });
  it('streak grows consecutive days, reward rises, missed day resets', () => {
    const s: any = fresh();
    let last: any = null;
    for (let d = 21; d <= 27; d++) { last = api.claimDaily(s, day(d)); expect(last.ok).toBe(true); }
    expect(last.streak).toBe(7);
    expect(api.DAILY_REWARDS[6].coins).toBeGreaterThan(api.DAILY_REWARDS[0].coins);
    expect(api.DAILY_REWARDS).toHaveLength(7);
    for (const r of api.DAILY_REWARDS) {
      expect(r.coins).toBeGreaterThan(0); expect(r.xp).toBeGreaterThan(0);
      expect(r.bait.n).toBeGreaterThan(0);
    }
    const s2: any = fresh();
    api.claimDaily(s2, day(21));
    const r = api.claimDaily(s2, day(23)); // skipped 22nd
    expect(r.streak).toBe(1);
  });
});

describe('review fixes F1 F2',()=>{
 it('future last date cannot claim (clock farming blocked)',()=>{
  const sv:any={coins:0};api.dailyInit(sv);
  const d1=Date.UTC(2026,11,21,5,0); // 12:00 WIB 21 Dec
  expect(api.claimDaily(sv,d1).ok).toBe(true);
  expect(api.claimDaily(sv,d1+86400000).ok).toBe(true); // streak2
  expect(api.claimDaily(sv,d1).ok).toBe(false); // clock back: last in future
  expect(api.dailyState(sv,d1).canClaim).toBe(false);
 });
 it('server save merge never regresses tutorial/daily',()=>{
  const sv:any={tutorial:{step:2,done:false,skipped:false},daily:{last:'2026-12-20',streak:1,total:1}};
  api.mergeTutorialDaily(sv,{step:5,done:false,skipped:false},{last:'2026-12-21',streak:2,total:2});
  expect(sv.tutorial.step).toBe(5);expect(sv.daily.last).toBe('2026-12-21');expect(sv.daily.streak).toBe(2);
  const sv2:any={};
  api.mergeTutorialDaily(sv2,{step:8,done:true,skipped:false},{last:'2026-12-21',streak:3,total:3});
  expect(sv2.tutorial.done).toBe(true);expect(sv2.daily.total).toBe(3);
 });
});
