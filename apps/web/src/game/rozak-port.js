/* Rozak PR#5/#6 port to live apps/web client (dul ACC 24 Dec 2026).
   Source of truth: legacy/src/game.js (tutorial, daily reward, shop NPC).
   The live bundle is minified, so this module hooks window.__game.save()
   (same object reference the bundle persists) and window.__rozakNpc,
   which the bundle's interact dispatcher calls before opening a shop.
   Prices/economy/wallet untouched; rewards are Rozak's legacy design. */

const TUTORIAL_STEPS=[
 {key:'rod',title:'Get a Rod',desc:'Go to the Rod Shop and equip the Driftwood Rod',place:'Rod Shop',x:-12.8,z:-7.5,reward:25},
 {key:'bait',title:'Get Bait',desc:'Go to Bait & Lures and equip Earthworm',place:'Bait & Lures',x:-7.2,z:-10.1,reward:25},
 {key:'boat',title:'Get a Boat',desc:'Go to the Boat Yard and spawn your boat at sea',place:'Boat Yard',x:12.8,z:-7.5,reward:50},
 {key:'catch',title:'Catch a Fish',desc:'Go to the pier, HOLD CAST, HOOK when it BITES',place:'Long Pier',x:0,z:24.6,reward:25},
 {key:'sell',title:'Sell Fish',desc:'Go to the Fish Market and sell fish for coins',place:'Fish Market',x:6.3,z:-10.1,reward:50},
 {key:'lv5',title:'Reach Lv.5 — Coral Opens',desc:'Catch fish and do quests until Lv.5',place:'Coral Island',x:90.5,z:124,reward:100,needLevel:5},
 {key:'lv20',title:'Reach Lv.20 — Market Unlock',desc:'Keep fishing and questing until Lv.20',place:'Coral Market',x:122.1,z:132.9,reward:200,needLevel:20},
 {key:'exchange',title:'Exchange Coins for ETH',desc:'Sail to Coral Market and exchange coins (SIMULATION)',place:'Coral Market',x:122.1,z:132.9,reward:50}];
const DAILY_REWARDS=[
 {coins:50,xp:20,bait:{key:'worm',name:'Earthworm',n:10}},
 {coins:75,xp:30,bait:{key:'worm',name:'Earthworm',n:15}},
 {coins:100,xp:40,bait:{key:'leech',name:'Leech',n:5}},
 {coins:150,xp:60,bait:{key:'leech',name:'Leech',n:10}},
 {coins:200,xp:80,bait:{key:'shrimp',name:'Fresh Shrimp',n:5}},
 {coins:300,xp:110,bait:{key:'shrimp',name:'Fresh Shrimp',n:10}},
 {coins:500,xp:160,bait:{key:'glow',name:'Glow Lure',n:5}}];
const SHOP_NPCS=[
 {key:'rod',act:'rodTent',name:'Bram “Ironhand”',role:'Rod Maker',color:'#b45309',
  full:['Hey, kid. Bram “Ironhand” here — a good rod is half your catch.','Every rod specializes in one rarity. Match your rod to the fish you are after and reeling feels way lighter.'],
  greet:['Is your rod still sharp? Check my stock, kid.','Big fish need a proper rod. Come on in.','Iron hands, friendly prices. Take a look around.']},
 {key:'bait',act:'baitTent',name:'Luma',role:'Bait Seller',color:'#0f766e',
  full:['Hi! I am Luma. Fresh bait every morning, from Earthworm to Glow Lure.','The biggest luck boost comes from bait, you know. The right bait also attracts certain species three times more often.'],
  greet:['Fresh bait today — which one do you want?','Glow Lure is selling fast for night fish!','Do not fish empty-handed, okay?']},
 {key:'boat',act:'boatTent',name:'Captain Mara',role:'Shipwright',color:'#1d4ed8',
  full:['Captain Mara, shipwright of this harbor. I built all four boat tiers with my own hands.','A bigger boat means more speed, more luck, and sharks think twice. Pick the one that fits your route.'],
  greet:['The sea is calm — good day for sailing.','Need a boat upgrade? I am ready.','Check your hull before heading far out, okay?']},
 {key:'fish',act:'market',name:'Dimas',role:'Fish Merchant',color:'#be123c',
  full:['Dimas at the Fish Market! Here I trade your fish for coins, priced by weight and rarity.','Remember: coins only come from selling fish. Fishing earns XP; selling here earns coins.'],
  greet:['Got any fresh catch for me?','Fish prices are good today!','Sell everything at once and free up your bag.']},
 {key:'quest',act:'questBoard',name:'Old Elias',role:'Harbor Elder',color:'#92400e',
  full:['Ah, a new face. Old Elias, elder of this harbor. The quest board beside me is full of work.','Finish daily quests for XP and coins. Take it slow — the sea is not going anywhere.'],
  greet:['Have you seen today’s quests?','The sea rewards the patient, kid.','I have news from the island across the water for you.']}];

const svgIcon=paths=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+paths+'</svg>';
const GIFT_SVG=svgIcon('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8c-2.2 0-4-1.1-4-2.6C8 3.9 9.2 3 10.3 3 12 3 12 5 12 8z"/><path d="M12 8c2.2 0 4-1.1 4-2.6C16 3.9 14.8 3 13.7 3 12 3 12 5 12 8z"/>');
const NPC_ICONS={
 rod:svgIcon('<path d="M4 20L17 3"/><path d="M17 3v8"/><path d="M17 11c0 2.4-1.6 3.4-3.2 3.4-1.4 0-2.3-.9-2.3-2"/><circle cx="17" cy="3" r="1" fill="currentColor"/>'),
 bait:svgIcon('<path d="M5 18c4-1 3-5 7-6 3-.8 5-3.4 4.6-6.4"/><path d="M8.5 15.5c.8 1.6 2.4 2.6 4.4 2.7"/><path d="M12 11.4c1.2 1.2 3 1.7 4.8 1.3"/><circle cx="16.4" cy="5.4" r="1" fill="currentColor"/>'),
 boat:svgIcon('<path d="M12 3v12"/><path d="M12 4l6 9h-6"/><path d="M12 7L7 13h5"/><path d="M4 16h16l-2.2 4H6.2z"/>'),
 fish:svgIcon('<path d="M3 12c3-4.2 7-6.5 11-6.5 3 0 5.4 2.6 7 6.5-1.6 3.9-4 6.5-7 6.5C10 18.5 6 16.2 3 12z"/><circle cx="16.5" cy="10.5" r="1" fill="currentColor"/><path d="M7 8.5c1.4 2.2 1.4 4.8 0 7"/>'),
 quest:svgIcon('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/><circle cx="12" cy="12" r="0.8" fill="currentColor"/>')};
const $=id=>document.getElementById(id);
const save=()=>window.__game&&window.__game.save&&window.__game.save();
function persist(){const s=save();if(s)try{localStorage.setItem('fishingBattleV1',JSON.stringify(s));}catch(e){}}
function toast(msg){let el=$('rozakToast');if(!el){el=document.createElement('div');el.id='rozakToast';document.body.appendChild(el);}
 el.textContent=msg;el.classList.add('on');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('on'),3400);}

/* ---------- tutorial ---------- */
function tutorialInit(s){
 if(s.tutorial&&isFinite(s.tutorial.step)){s.tutorial.step=Math.max(0,Math.min(8,Math.round(s.tutorial.step)));
  s.tutorial.done=!!s.tutorial.done||s.tutorial.step>=8;s.tutorial.skipped=!!s.tutorial.skipped;return s.tutorial;}
 const hasProgress=s.total>0||s.casts>0||s.level>1||s.totalXp>0||(Array.isArray(s.caught)&&s.caught.length>0);
 s.tutorial=hasProgress?{step:8,skipped:false,done:true}:{step:0,skipped:false,done:false};return s.tutorial;}
function tutorialEvent(event){const s=save();if(!s)return;const t=tutorialInit(s);
 let guard=0;while(guard++<4&&!t.done&&!t.skipped&&t.step<8){const step=TUTORIAL_STEPS[t.step];
  const match=step.needLevel?(event==='level'&&s.level>=step.needLevel):event===step.key;
  if(!match)break;t.step++;if(t.step>=8)t.done=true;s.coins=(s.coins||0)+step.reward;
  toast('Tutorial: '+step.title+' complete · +'+step.reward+' coins'+(t.done?' · Tutorial finished!':''));}
 persist();renderTutorialHud();}

/* ---------- daily reward (WIB) ---------- */
function wibDateKey(ts){const d=new Date((ts==null?Date.now():ts)+7*3600e3);
 return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');}
function dailyInit(s){if(!s.daily||typeof s.daily!=='object')s.daily={last:'',streak:0,total:0};return s.daily;}
function dailyState(s){const d=dailyInit(s),today=wibDateKey(),yesterday=wibDateKey(Date.now()-86400e3);
 const canClaim=d.last!==today&&!(d.last>today);
 const nextStreak=!canClaim?d.streak:(d.last===yesterday?d.streak+1:1);
 return{canClaim,today,streak:d.streak,nextStreak,reward:DAILY_REWARDS[(Math.max(1,nextStreak)-1)%7],total:d.total};}
function claimDaily(){const s=save();if(!s)return;const st=dailyState(s);
 if(!st.canClaim){toast('Daily reward already claimed today — come back tomorrow (resets 00:00 WIB)');renderDaily();return;}
 const d=dailyInit(s);d.last=st.today;d.streak=st.nextStreak;d.total++;
 s.coins=(s.coins||0)+st.reward.coins;s.xp=(s.xp||0)+st.reward.xp;s.totalXp=(s.totalXp||0)+st.reward.xp;
 if(!s.bait)s.bait={};s.bait[st.reward.bait.key]=(s.bait[st.reward.bait.key]||0)+st.reward.bait.n;
 persist();renderDaily();
 toast('Daily Reward Day '+((d.streak-1)%7+1)+' · +'+st.reward.coins+' coins · +'+st.reward.xp+' XP · '+st.reward.bait.name+' x'+st.reward.bait.n);}

/* ---------- NPC dialog ---------- */
let npcState=null;
window.__rozakNpc=function(act,openFn){
 if(window.__rozakBypass){window.__rozakBypass=0;return false;}
 const npc=SHOP_NPCS.find(n=>n.act===act);if(!npc)return false;
 const s=save();if(!s)return false;
 if(!s.npcSeen||typeof s.npcSeen!=='object')s.npcSeen={};
 const count=s.npcSeen[npc.key]||0;s.npcSeen[npc.key]=count+1;persist();
 const lines=count===0?npc.full.slice():[npc.greet[(count-1)%npc.greet.length]];
 npcState={npc,lines,idx:0,openFn};renderNpc();return true;};
function renderNpc(){const d=$('npcDialog');if(!d||!npcState)return;
 $('npcPortrait').innerHTML=NPC_ICONS[npcState.npc.key]||'';
 $('npcPortrait').style.background=npcState.npc.color;
 $('npcName').textContent=npcState.npc.name;$('npcRole').textContent=npcState.npc.role;
 $('npcText').textContent=npcState.lines[npcState.idx];
 $('npcNext').textContent=npcState.idx>=npcState.lines.length-1?'Open Shop':'Next';
 $('npcDots').textContent=npcState.lines.map((_,i)=>i===npcState.idx?'●':'○').join(' ');
 d.classList.add('on');}
function npcNext(){if(!npcState)return;
 if(npcState.idx>=npcState.lines.length-1){const f=npcState.openFn;npcState=null;$('npcDialog').classList.remove('on');f();}
 else{npcState.idx++;renderNpc();}}
window.addEventListener('keydown',e=>{if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))return;if(npcState&&['KeyE','Enter','Space'].includes(e.code)){e.preventDefault();e.stopPropagation();npcNext();}},true);

/* ---------- DOM + CSS (from legacy template) ---------- */
function injectDom(){
 if($('npcDialog'))return;
 const style=document.createElement('style');style.textContent=`
#tutorialHud{display:none;position:fixed;left:calc(12px + env(safe-area-inset-left));top:calc(150px + env(safe-area-inset-top));z-index:24;align-items:center;gap:8px;padding:8px 8px 8px 12px;border-radius:16px;background:rgba(5,28,44,.95);border:1px solid rgba(140,220,255,.32);color:#f4fbff;font-weight:800;font-size:12.5px;line-height:1.35;max-width:min(320px,72vw);box-shadow:0 8px 24px rgba(2,12,22,.36)}
body.playing #tutorialHud.on{display:flex}#tutorialHud small{display:block;font-weight:650;color:#c4e3f2}
#tutSkip{flex:none;min-height:44px;border:1px solid rgba(140,220,255,.3);border-radius:12px;padding:10px 12px;font-weight:900;background:rgba(255,255,255,.08);color:#f4fbff;cursor:pointer}
#dailyBtn{display:none;position:fixed;right:calc(12px + env(safe-area-inset-right));top:calc(118px + env(safe-area-inset-top));z-index:24;width:48px;height:48px;border-radius:14px;border:1px solid rgba(140,220,255,.32);background:rgba(6,32,50,.95);color:#f5b84c;cursor:pointer;box-shadow:0 8px 24px rgba(2,12,22,.34)}
body.playing #dailyBtn{display:flex;align-items:center;justify-content:center}
#dailyBtn svg{width:22px;height:22px;pointer-events:none}
.dailyCard h3{display:flex;align-items:center;gap:8px;font-size:20px;color:#f4fbff}.dailyCard h3 svg{width:20px;height:20px;color:#f5b84c}
#npcPortrait svg{width:34px;height:34px}
#dailyBtn.hasReward::after{content:'';position:absolute;top:2px;right:2px;width:10px;height:10px;border-radius:50%;background:#ef4444;border:2px solid #062032}
#dailyModal{display:none;position:fixed;inset:0;z-index:40;align-items:center;justify-content:center;padding:12px;background:rgba(2,18,30,.74)}
#dailyModal.on{display:flex}.dailyCard{width:min(560px,94vw);max-height:94dvh;overflow-y:auto;padding:18px;border-radius:20px;background:rgba(6,34,52,.98);border:1px solid rgba(140,220,255,.28);color:#f4fbff;box-shadow:0 18px 44px rgba(0,0,0,.44)}
.dailyGrid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:12px 0}
.dailyDay{text-align:center;padding:9px 2px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(140,220,255,.16);font-size:11px;line-height:1.4}
.dailyDay b{display:flex;align-items:center;justify-content:center;width:30px;height:30px;margin:0 auto 4px;border-radius:50%;background:#0a3a56;color:#f4fbff}
.dailyDay small{display:block;color:#c4e3f2}.dailyDay.today{border-color:#f5b84c;box-shadow:inset 0 0 0 1px #f5b84c;background:rgba(245,184,76,.14)}.dailyDay.claimed{opacity:.6}
#dailyClaimBtn{width:100%;min-height:52px;padding:13px;border:1px solid rgba(255,255,255,.45);border-radius:14px;font-weight:900;background:#f2b04a;color:#2b1a02;cursor:pointer}
#dailyClaimBtn:disabled{background:rgba(255,255,255,.1);border-color:rgba(140,220,255,.24);color:#c4e3f2;cursor:not-allowed}
#dailyClose{width:100%;margin-top:8px;min-height:48px;padding:11px;border:1px solid rgba(140,220,255,.3);border-radius:14px;font-weight:900;background:rgba(255,255,255,.08);color:#f4fbff;cursor:pointer}
#dailyList p{color:#c4e3f2;line-height:1.45}
@media(max-width:520px){.dailyGrid{grid-template-columns:repeat(4,1fr)}}
@media(orientation:landscape) and (max-height:520px){#tutorialHud{top:calc(126px + env(safe-area-inset-top))}#dailyBtn{top:calc(66px + env(safe-area-inset-top))}.dailyCard{padding:12px 16px}.dailyGrid{margin:8px 0}.dailyDay{padding:6px 2px}.dailyDay b{width:24px;height:24px}#dailyList p{margin:6px 0}#dailyClaimBtn{min-height:48px;padding:10px}#dailyClose{min-height:44px;padding:8px}}
#npcDialog{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(118px + env(safe-area-inset-bottom));z-index:26;display:none;gap:12px;align-items:stretch;width:min(560px,94vw);padding:14px;border-radius:20px;background:rgba(6,34,52,.98);border:1px solid rgba(140,220,255,.3);color:#f4fbff;box-shadow:0 18px 44px rgba(0,0,0,.44)}
#npcDialog.on{display:flex}#npcPortrait{flex:none;width:64px;border-radius:14px;border:1px solid rgba(140,220,255,.24);display:flex;align-items:center;justify-content:center;color:#f4fbff}
#npcBody{flex:1;min-width:0}#npcName{font-weight:900;font-size:16px}#npcRole{font-size:11.5px;color:#c4e3f2;font-weight:700}#npcText{margin:7px 0 10px;min-height:40px;line-height:1.5;color:#eaf6fd}
#npcNext,#npcSkip{min-height:48px;border-radius:12px;padding:11px 18px;font-weight:900;cursor:pointer;font:inherit}
#npcNext{background:#f2b04a;border:1px solid rgba(255,255,255,.45);color:#2b1a02}#npcSkip{background:rgba(255,255,255,.08);border:1px solid rgba(140,220,255,.3);color:#f4fbff;margin-left:6px}
#npcDots{color:#f5b84c;letter-spacing:.2em;margin-left:8px}
#rozakToast{position:fixed;left:50%;transform:translateX(-50%);top:calc(108px + env(safe-area-inset-top));z-index:50;padding:11px 16px;border-radius:14px;background:rgba(5,28,44,.96);border:1px solid rgba(140,220,255,.32);color:#f4fbff;font-weight:800;line-height:1.4;opacity:0;pointer-events:none;transition:opacity .25s;max-width:min(560px,92vw);text-align:center;box-shadow:0 8px 24px rgba(2,12,22,.36)}
#tutSkip:focus-visible,#dailyBtn:focus-visible,#dailyClaimBtn:focus-visible,#dailyClose:focus-visible,#npcNext:focus-visible,#npcSkip:focus-visible{outline:2px solid #f5b84c;outline-offset:2px}
@media(orientation:landscape) and (max-height:520px){#npcDialog{bottom:calc(84px + env(safe-area-inset-bottom));padding:10px 12px}#npcText{min-height:0}#rozakToast{top:calc(104px + env(safe-area-inset-top))}}
@media(prefers-reduced-motion:reduce){#rozakToast{transition:none}}
#rozakToast.on{opacity:1}`;
 document.head.appendChild(style);
 const wrap=document.createElement('div');wrap.innerHTML=`
<div id="tutorialHud" role="status"><span id="tutText"></span><button id="tutSkip">SKIP</button></div>
<button id="dailyBtn" title="Daily Reward" aria-label="Daily Reward">${GIFT_SVG}</button>
<div id="dailyModal"><div class="dailyCard"><h3 style="margin:0">${GIFT_SVG} Daily Reward</h3><div id="dailyList"></div>
<button id="dailyClose">Close</button></div></div>
<div id="npcDialog" role="dialog" aria-label="NPC dialog"><div id="npcPortrait"></div><div id="npcBody">
<div id="npcName"></div><div id="npcRole"></div><div id="npcText"></div>
<button id="npcNext">Next</button><button id="npcSkip">Skip</button> <span id="npcDots"></span></div></div>`;
 document.body.appendChild(wrap);
 $('tutSkip').addEventListener('click',e=>{e.stopPropagation();const s=save();if(s){tutorialInit(s).skipped=true;persist();renderTutorialHud();toast('Tutorial skipped — play freely, your progress is saved');}});
 $('dailyBtn').addEventListener('click',()=>{renderDaily();$('dailyModal').classList.add('on');});
 $('dailyClose').addEventListener('click',()=>$('dailyModal').classList.remove('on'));
 $('dailyModal').addEventListener('click',e=>{if(e.target.id==='dailyModal')e.target.classList.remove('on');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')$('dailyModal').classList.remove('on');});
 $('npcNext').addEventListener('click',npcNext);
 $('npcSkip').addEventListener('click',()=>{if(npcState){const f=npcState.openFn;npcState=null;$('npcDialog').classList.remove('on');f();}});
}
let tutHtml='';
function renderTutorialHud(){const el=$('tutorialHud');if(!el)return;const s=save();if(!s)return;
 const t=tutorialInit(s);const step=TUTORIAL_STEPS[t.step];
 if(t.done||t.skipped||!step||!document.body.classList.contains('playing')){el.classList.remove('on');tutHtml='';return;}
 el.classList.add('on');
 const html='Tutorial '+(t.step+1)+'/8 · '+step.title+'<small>'+step.desc+' · '+step.place+' · reward '+step.reward+' coins</small>';
 if(html!==tutHtml){tutHtml=html;$('tutText').innerHTML=html;}}
function renderDaily(){const s=save();if(!s||!$('dailyList'))return;const st=dailyState(s);
 $('dailyBtn').classList.toggle('hasReward',st.canClaim);
 $('dailyList').innerHTML='<p style="text-align:center">Streak: <b>'+st.streak+(st.streak===1?' day':' days')+'</b> · total claims '+st.total+
  (st.canClaim?' · today <b>Day '+((st.nextStreak-1)%7+1)+'</b> is ready to claim':' · already claimed today, come back tomorrow')+'</p>'+
  '<div class="dailyGrid">'+DAILY_REWARDS.map((r,i)=>{const dayNum=i+1,cycleDay=(Math.max(1,st.nextStreak)-1)%7+1;
   const cls=st.canClaim&&dayNum===cycleDay?' today':(!st.canClaim&&dayNum===((Math.max(1,st.streak)-1)%7+1)?' claimed':'');
   return '<div class="dailyDay'+cls+'"><b>'+dayNum+'</b>Day '+dayNum+'<small>'+r.coins+' coins</small><small>+'+r.xp+' XP</small><small>'+r.bait.name+' x'+r.bait.n+'</small>'+
    (cls===' claimed'?'<small>Claimed</small>':cls===' today'?'<small>TODAY</small>':'')+'</div>';}).join('')+'</div>'+
  '<button id="dailyClaimBtn" '+(st.canClaim?'':'disabled')+'>'+
  (st.canClaim?'CLAIM DAY '+((st.nextStreak-1)%7+1)+' · +'+st.reward.coins+' coins · +'+st.reward.xp+' XP · '+st.reward.bait.name+' x'+st.reward.bait.n
   :'Already claimed today — resets 00:00 WIB')+'</button>'+
  '<p style="text-align:center;opacity:.8">Miss a day and your streak resets to Day 1.</p>';
 const btn=$('dailyClaimBtn');if(btn)btn.addEventListener('click',claimDaily);return st;}

/* ---------- event detection by polling save/DOM ---------- */
let prev=null;
function poll(){if(document.hidden)return;const s=save();if(!s)return;
 if(!prev){tutorialInit(s);dailyInit(s);prev={total:s.total||0,coins:s.coins||0,level:s.level||1,rod:s.rod,bait:s.baitEquipped,boat:s.boat};renderTutorialHud();renderDaily();return;}
 const shopOpen=$('shopModal')&&$('shopModal').classList.contains('on');
 if(shopOpen&&s.rodEquipped!==false)tutorialEvent('rod');
 if(shopOpen&&s.baitEquipped)tutorialEvent('bait');
 if((s.boat||1)!==prev.boat)tutorialEvent('boat');
 if((s.total||0)>prev.total)tutorialEvent('catch');
 if($('marketModal')&&$('marketModal').classList.contains('on')&&(s.coins||0)>prev.coins)tutorialEvent('sell');
 if((s.level||1)>prev.level)tutorialEvent('level');
 prev={total:s.total||0,coins:s.coins||0,level:s.level||1,rod:s.rod,bait:s.baitEquipped,boat:s.boat};
 renderTutorialHud();}
injectDom();
setInterval(poll,700);
window.__rozakPort={tutorialEvent,dailyState:()=>dailyState(save()),renderDaily,renderTutorialHud,steps:TUTORIAL_STEPS};
