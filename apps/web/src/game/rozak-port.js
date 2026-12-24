/* Rozak PR#5/#6 port to live apps/web client (dul ACC 24 Dec 2026).
   Source of truth: legacy/src/game.js (tutorial, daily reward, shop NPC).
   The live bundle is minified, so this module hooks window.__game.save()
   (same object reference the bundle persists) and window.__rozakNpc,
   which the bundle's interact dispatcher calls before opening a shop.
   Prices/economy/wallet untouched; rewards are Rozak's legacy design. */

const TUTORIAL_STEPS=[
 {key:'rod',title:'Ambil Rod',desc:'Ke Rod Shop, equip Driftwood Rod',place:'Rod Shop',x:-12.8,z:-7.5,reward:25},
 {key:'bait',title:'Ambil Umpan',desc:'Ke Bait & Lures, equip Earthworm',place:'Bait & Lures',x:-7.2,z:-10.1,reward:25},
 {key:'boat',title:'Ambil Kapal',desc:'Ke Boat Yard, spawn kapal di laut',place:'Boat Yard',x:12.8,z:-7.5,reward:50},
 {key:'catch',title:'Tangkap Ikan',desc:'Ke pier, HOLD CAST, HOOK saat BITE',place:'Long Pier',x:0,z:24.6,reward:25},
 {key:'sell',title:'Jual Ikan',desc:'Ke Fish Market, jual ikan jadi coin',place:'Fish Market',x:6.3,z:-10.1,reward:50},
 {key:'lv5',title:'Naik ke Lv.5 — Coral Terbuka',desc:'Tangkap ikan + quest sampai Lv.5',place:'Coral Island',x:90.5,z:124,reward:100,needLevel:5},
 {key:'lv20',title:'Naik ke Lv.20 — Market Unlock',desc:'Lanjut mancing + quest sampai Lv.20',place:'Coral Market',x:122.1,z:132.9,reward:200,needLevel:20},
 {key:'exchange',title:'Tukar Coin ke ETH',desc:'Berlayar ke Coral Market, tukar coin (SIMULASI)',place:'Coral Market',x:122.1,z:132.9,reward:50}];
const DAILY_REWARDS=[
 {coins:50,xp:20,bait:{key:'worm',name:'Earthworm',n:10}},
 {coins:75,xp:30,bait:{key:'worm',name:'Earthworm',n:15}},
 {coins:100,xp:40,bait:{key:'leech',name:'Leech',n:5}},
 {coins:150,xp:60,bait:{key:'leech',name:'Leech',n:10}},
 {coins:200,xp:80,bait:{key:'shrimp',name:'Fresh Shrimp',n:5}},
 {coins:300,xp:110,bait:{key:'shrimp',name:'Fresh Shrimp',n:10}},
 {coins:500,xp:160,bait:{key:'glow',name:'Glow Lure',n:5}}];
const SHOP_NPCS=[
 {key:'rod',act:'rodTent',name:'Bram “Tangan Besi”',role:'Pengrajin Rod',icon:'🎣',color:'#b45309',
  full:['Hoi, nak. Bram “Tangan Besi” di sini — rod bagus itu separuh hasil tangkapanmu.','Tiap rod spesialis satu rarity. Cocokkan rod-mu sama ikan incaran, reel-nya terasa jauh lebih ringan.'],
  greet:['Rod-mu masih tajam? Cek stokku, nak.','Ikan besar butuh rod yang bener. Masuk aja.','Tangan besi, harga bersahabat. Silakan lihat-lihat.']},
 {key:'bait',act:'baitTent',name:'Luma',role:'Penjual Umpan',icon:'🦐',color:'#0f766e',
  full:['Halo! Aku Luma. Umpan segar tiap pagi, dari Earthworm sampai Glow Lure.','Luck paling besar datang dari umpan, lho. Umpan yang tepat juga narik spesies tertentu tiga kali lebih sering.'],
  greet:['Umpan segar hari ini, mau yang mana?','Glow Lure lagi laris buat ikan malam!','Jangan mancing pakai tangan kosong, ya.']},
 {key:'boat',act:'boatTent',name:'Kapten Mara',role:'Shipwright',icon:'⛵',color:'#1d4ed8',
  full:['Kapten Mara, shipwright pelabuhan ini. Empat tier kapal kubangun dengan tanganku sendiri.','Kapal lebih besar = lebih cepat, lebih beruntung, dan hiu mikir dua kali. Pilih yang cocok sama rute-mu.'],
  greet:['Laut lagi tenang, enak buat berlayar.','Kapalmu butuh upgrade? Aku siap.','Cek lambung kapalmu sebelum jauh-jauh, ya.']},
 {key:'fish',act:'market',name:'Dimas',role:'Pedagang Ikan',icon:'🐟',color:'#be123c',
  full:['Dimas di Fish Market! Di sini ikanmu kutukar jadi coin, harga sesuai berat dan rarity.','Ingat ya: coin cuma dari jual ikan. Mancing dapat XP, jual di sini baru dapat coin.'],
  greet:['Ada tangkapan segar buatku?','Harga ikan lagi bagus hari ini!','Jual semua sekalian biar tasmu lega.']},
 {key:'quest',act:'questBoard',name:'Pak Tua Elias',role:'Tetua Pelabuhan',icon:'🗺️',color:'#92400e',
  full:['Ah, wajah baru. Pak Tua Elias, tetua pelabuhan ini. Papan misi di sampingku penuh pekerjaan.','Selesaikan misi harian buat XP dan coin. Pelan-pelan saja, laut tidak ke mana-mana.'],
  greet:['Misi hari ini sudah kau lihat?','Laut memberi pada yang sabar, nak.','Ada kabar dari pulau seberang buatmu.']}];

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
  toast('Tutorial '+step.title+' selesai · +'+step.reward+' coins'+(t.done?' · Tutorial tamat!':''));}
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
 if(!st.canClaim){toast('Daily reward sudah diklaim hari ini — balik besok (reset 00.00 WIB)');renderDaily();return;}
 const d=dailyInit(s);d.last=st.today;d.streak=st.nextStreak;d.total++;
 s.coins=(s.coins||0)+st.reward.coins;s.xp=(s.xp||0)+st.reward.xp;s.totalXp=(s.totalXp||0)+st.reward.xp;
 if(!s.bait)s.bait={};s.bait[st.reward.bait.key]=(s.bait[st.reward.bait.key]||0)+st.reward.bait.n;
 persist();renderDaily();
 toast('Daily Reward Hari '+((d.streak-1)%7+1)+' · +'+st.reward.coins+' coins · +'+st.reward.xp+' XP · '+st.reward.bait.name+' x'+st.reward.bait.n);}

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
 $('npcPortrait').textContent=npcState.npc.icon;
 $('npcPortrait').style.background='linear-gradient(145deg,'+npcState.npc.color+',#0b2537)';
 $('npcName').textContent=npcState.npc.name;$('npcRole').textContent=npcState.npc.role;
 $('npcText').textContent=npcState.lines[npcState.idx];
 $('npcNext').textContent=npcState.idx>=npcState.lines.length-1?'Buka Toko ▶':'Lanjut ▶';
 $('npcDots').textContent=npcState.lines.map((_,i)=>i===npcState.idx?'●':'○').join(' ');
 d.classList.add('on');}
function npcNext(){if(!npcState)return;
 if(npcState.idx>=npcState.lines.length-1){const f=npcState.openFn;npcState=null;$('npcDialog').classList.remove('on');f();}
 else{npcState.idx++;renderNpc();}}
window.addEventListener('keydown',e=>{if(npcState&&['KeyE','Enter','Space'].includes(e.code)){e.preventDefault();e.stopPropagation();npcNext();}},true);

/* ---------- DOM + CSS (from legacy template) ---------- */
function injectDom(){
 if($('npcDialog'))return;
 const style=document.createElement('style');style.textContent=`
#tutorialHud{display:none;position:fixed;left:12px;top:150px;z-index:24;align-items:center;gap:7px;padding:7px 8px 7px 10px;border-radius:14px;background:rgba(3,24,40,.82);border:1.5px solid rgba(74,222,128,.85);color:#fff;font-weight:800;font-size:12px;max-width:300px;box-shadow:0 6px 20px rgba(0,0,0,.35)}
#tutorialHud.on{display:flex}#tutorialHud small{display:block;font-weight:600;opacity:.85}
#tutSkip{flex:none;border:0;border-radius:9px;padding:5px 8px;font-weight:900;background:#14532d;color:#bbf7d0;cursor:pointer}
#dailyBtn{position:fixed;right:12px;top:118px;z-index:24;width:44px;height:44px;border-radius:14px;border:1.5px solid rgba(255,255,255,.35);background:rgba(3,24,40,.82);color:#fff;font-size:20px;cursor:pointer}
body:not(.playing) #dailyBtn{display:none}
#dailyBtn.hasReward::after{content:'';position:absolute;top:2px;right:2px;width:10px;height:10px;border-radius:50%;background:#ef4444;border:2px solid #fff}
#dailyModal{display:none;position:fixed;inset:0;z-index:40;align-items:center;justify-content:center;background:rgba(2,12,22,.55)}
#dailyModal.on{display:flex}.dailyCard{width:min(560px,94vw);padding:16px;border-radius:20px;background:rgba(4,26,42,.96);border:1.5px solid rgba(251,191,36,.8);color:#fff}
.dailyGrid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:10px 0}
.dailyDay{text-align:center;padding:8px 2px;border-radius:12px;background:rgba(255,255,255,.07);font-size:11px}
.dailyDay b{display:flex;align-items:center;justify-content:center;width:30px;height:30px;margin:0 auto 4px;border-radius:50%;background:#164e63}
.dailyDay small{display:block;opacity:.85}.dailyDay.today{outline:2px solid #fbbf24}.dailyDay.claimed{opacity:.55}
#dailyClaimBtn{width:100%;padding:12px;border:0;border-radius:14px;font-weight:900;background:#f59e0b;color:#1c1005;cursor:pointer}
#dailyClaimBtn:disabled{background:#475569;color:#cbd5e1;cursor:default}
#npcDialog{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(118px + env(safe-area-inset-bottom));z-index:26;display:none;gap:12px;align-items:stretch;width:min(560px,94vw);padding:12px;border-radius:20px;background:rgba(4,26,42,.92);border:1.5px solid rgba(251,191,36,.8);color:#fff;box-shadow:0 16px 40px rgba(0,0,0,.5)}
#npcDialog.on{display:flex}#npcPortrait{flex:none;width:64px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:34px}
#npcBody{flex:1}#npcName{font-weight:900}#npcRole{font-size:11px;opacity:.75}#npcText{margin:6px 0;min-height:40px}
#npcNext,#npcSkip{border:0;border-radius:10px;padding:8px 12px;font-weight:900;cursor:pointer}
#npcNext{background:#f59e0b;color:#1c1005}#npcSkip{background:rgba(255,255,255,.14);color:#fff;margin-left:6px}
#rozakToast{position:fixed;left:50%;transform:translateX(-50%);top:84px;z-index:50;padding:10px 16px;border-radius:14px;background:rgba(3,24,40,.92);color:#fff;font-weight:800;opacity:0;pointer-events:none;transition:opacity .25s;max-width:92vw;text-align:center}
#rozakToast.on{opacity:1}`;
 document.head.appendChild(style);
 const wrap=document.createElement('div');wrap.innerHTML=`
<div id="tutorialHud" role="status"><span id="tutText"></span><button id="tutSkip">SKIP</button></div>
<button id="dailyBtn" title="Daily Reward" aria-label="Daily Reward">🎁</button>
<div id="dailyModal"><div class="dailyCard"><h3 style="margin:0">🎁 Daily Reward</h3><div id="dailyList"></div>
<button id="dailyClose" style="width:100%;margin-top:8px;padding:10px;border:0;border-radius:12px;font-weight:900;background:rgba(255,255,255,.14);color:#fff;cursor:pointer">Tutup</button></div></div>
<div id="npcDialog" role="dialog" aria-label="NPC dialog"><div id="npcPortrait"></div><div id="npcBody">
<div id="npcName"></div><div id="npcRole"></div><div id="npcText"></div>
<button id="npcNext">Lanjut ▶</button><button id="npcSkip">Lewati</button> <span id="npcDots"></span></div></div>`;
 document.body.appendChild(wrap);
 $('tutSkip').addEventListener('click',e=>{e.stopPropagation();const s=save();if(s){tutorialInit(s).skipped=true;persist();renderTutorialHud();toast('Tutorial di-skip — main bebas, progress kesimpan');}});
 $('dailyBtn').addEventListener('click',()=>{renderDaily();$('dailyModal').classList.add('on');});
 $('dailyClose').addEventListener('click',()=>$('dailyModal').classList.remove('on'));
 $('npcNext').addEventListener('click',npcNext);
 $('npcSkip').addEventListener('click',()=>{if(npcState){const f=npcState.openFn;npcState=null;$('npcDialog').classList.remove('on');f();}});
}
function renderTutorialHud(){const el=$('tutorialHud');if(!el)return;const s=save();if(!s)return;
 const t=tutorialInit(s);const step=TUTORIAL_STEPS[t.step];
 if(t.done||t.skipped||!step||!document.body.classList.contains('playing')){el.classList.remove('on');return;}
 el.classList.add('on');
 $('tutText').innerHTML='Tutorial '+(t.step+1)+'/8 · '+step.title+'<small>'+step.desc+' · '+step.place+' · reward '+step.reward+' coins</small>';}
function renderDaily(){const s=save();if(!s||!$('dailyList'))return;const st=dailyState(s);
 $('dailyBtn').classList.toggle('hasReward',st.canClaim);
 $('dailyList').innerHTML='<p style="text-align:center">Streak: <b>'+st.streak+' hari</b> · total klaim '+st.total+
  (st.canClaim?' · hari ini <b>Hari '+((st.nextStreak-1)%7+1)+'</b> siap diklaim':' · sudah klaim hari ini, balik besok')+'</p>'+
  '<div class="dailyGrid">'+DAILY_REWARDS.map((r,i)=>{const dayNum=i+1,cycleDay=(Math.max(1,st.nextStreak)-1)%7+1;
   const cls=st.canClaim&&dayNum===cycleDay?' today':(!st.canClaim&&dayNum===((Math.max(1,st.streak)-1)%7+1)?' claimed':'');
   return '<div class="dailyDay'+cls+'"><b>'+dayNum+'</b>Hari '+dayNum+'<small>'+r.coins+' coins</small><small>+'+r.xp+' XP</small><small>'+r.bait.name+' x'+r.bait.n+'</small>'+
    (cls===' claimed'?'<small>✓ diklaim</small>':cls===' today'?'<small>HARI INI</small>':'')+'</div>';}).join('')+'</div>'+
  '<button id="dailyClaimBtn" '+(st.canClaim?'':'disabled')+'>'+
  (st.canClaim?'KLAIM HARI '+((st.nextStreak-1)%7+1)+' · +'+st.reward.coins+' coins · +'+st.reward.xp+' XP · '+st.reward.bait.name+' x'+st.reward.bait.n
   :'Sudah diklaim hari ini — reset 00.00 WIB')+'</button>'+
  '<p style="text-align:center;opacity:.8">Lewat sehari = streak reset ke Hari 1.</p>';
 const btn=$('dailyClaimBtn');if(btn)btn.addEventListener('click',claimDaily);return st;}

/* ---------- event detection by polling save/DOM ---------- */
let prev=null;
function poll(){const s=save();if(!s)return;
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
