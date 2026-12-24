import * as THREE from './lib/three.module.js';
import {GLTFLoader} from './lib/loaders/GLTFLoader.js';

const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rand=(a,b)=>a+Math.random()*(b-a);
const lerp=(a,b,t)=>a+(b-a)*t;

/* ---------- save ---------- */
let save={econV:2,coins:40,rod:1,sound:true,gfx:'auto',water:'tropical',caught:[],best:0,total:0,wallet:'',bait:{worm:999,leech:0,shrimp:0,glow:0,golden:0},baitEquipped:'worm',boat:1,spot:'beach',missions:null,camMode:'far',energy:100,sleeps:0,level:1,xp:0,totalXp:0,casts:0,questsClaimed:0,pet:'cat',chests:0,raceBest:0,bossKills:0,cooked:0,buff:null,character:null,characterCreated:false,account:null};
try{const s=localStorage.getItem('fishingBattleV1');if(s){const p=JSON.parse(s);
 if(p&&typeof p==='object'&&!Array.isArray(p))save=Object.assign(save,p);}}catch(e){}
/* sanitize corrupt/foreign saves so one bad field can't crash the game */
{const num=(v,d,a,b)=>{v=+v;return isFinite(v)?clamp(v,a,b):d;};
 save.coins=Math.round(num(save.coins,40,0,1e9));save.best=Math.round(num(save.best,0,0,1e9));
 save.total=Math.round(num(save.total,0,0,1e7));save.rod=Math.round(num(save.rod,1,1,5));
 save.boat=Math.round(num(save.boat,1,1,4));save.level=Math.round(num(save.level,1,1,999));
 save.xp=num(save.xp,0,0,1e9);save.totalXp=num(save.totalXp,0,0,1e9);
 save.energy=num(save.energy,100,0,100);save.volume=num(save.volume,.7,0,1);
 save.mockETH=num(save.mockETH,0,0,1e6);
 if(!Array.isArray(save.caught))save.caught=[];
 save.caught=save.caught.filter(f=>f&&typeof f==='object'&&typeof f.name==='string')
  .map(f=>({key:String(f.key||''),name:f.name,emoji:String(f.emoji||'🐟'),
   rarity:['Common','Uncommon','Rare','Epic','Legendary'].includes(f.rarity)?f.rarity:'Common',
   kg:num(f.kg,1,.01,1e4),coins:Math.round(num(f.coins,1,0,1e7)),
   sellValue:Math.round(num(f.sellValue,num(f.coins,1,0,1e7),0,1e7)),
   token:Math.round(num(f.token,0,0,1e9))}));
 if(!save.bait||typeof save.bait!=='object'||Array.isArray(save.bait))save.bait={};
 if(typeof save.wallet!=='string')save.wallet='';
 if(!['far','third','pov'].includes(save.camMode))save.camMode='far';
 if(!['auto','low','medium','high','emergency'].includes(save.gfx))save.gfx='auto';
 if(!['tropical','deep','sunset','crystal'].includes(save.water))save.water='tropical';
 save.pet='none'; /* pet companion removed 16 Dec */
 if(save.missions&&(!Array.isArray(save.missions.ids)||typeof save.missions.prog!=='object'
   ||typeof save.missions.claimed!=='object'))save.missions=null;
 if(save.buff&&!(+save.buff.until>Date.now()))save.buff=null;
 if(!Array.isArray(save.ownedRods))save.ownedRods=[1];
 if(!Array.isArray(save.ownedBoats))save.ownedBoats=[1];
 if(!save.marketClaims||typeof save.marketClaims!=='object')save.marketClaims={};
 if(save.character&&typeof save.character!=='object')save.character=null;
 if(save.character){const c=save.character;
  c.name=typeof c.name==='string'&&c.name.trim()?c.name.slice(0,16):'Rzk Mew';
  ['skin','hair','outfit','hat','hatColor'].forEach(k=>{c[k]=Math.round(num(c[k],0,0,15));});}}
save.bait=Object.assign({worm:999,leech:0,shrimp:0,glow:0,golden:0},save.bait||{});
/* Wyven bait lineup migration: crab->leech, squid->glow, diamond->golden */
save.bait.leech=Math.max(save.bait.leech||0,save.bait.crab||0);
save.bait.glow=Math.max(save.bait.glow||0,save.bait.squid||0);
save.bait.golden=Math.max(save.bait.golden||0,save.bait.diamond||0);
delete save.bait.crab;delete save.bait.squid;delete save.bait.diamond;
save.baitEquipped={crab:'leech',squid:'glow',diamond:'golden'}[save.baitEquipped]||save.baitEquipped;
if(!['worm','leech','shrimp','glow','golden'].includes(save.baitEquipped))save.baitEquipped='worm';if(!save.boat)save.boat=1;
if(save.energy==null)save.energy=100;
if(!save.level||save.level<1)save.level=1;if(save.xp==null)save.xp=0;
if(save.totalXp==null)save.totalXp=0;if(save.casts==null)save.casts=0;
if(save.questsClaimed==null)save.questsClaimed=0;
save.pet='none';if(save.chests==null)save.chests=0;
if(save.raceBest==null)save.raceBest=0;if(save.bossKills==null)save.bossKills=0;
if(save.cooked==null)save.cooked=0;if(save.buff===undefined)save.buff=null;
/* Economy v2 (100,000 coins = $1): coin nominals scaled down ~3x.
   Migrate old saves once so balances/caught values match new rewards. */
if(save.econV!==2){save.coins=Math.round((save.coins||0)/3);
 save.best=Math.round((save.best||0)/3);
 (save.caught||[]).forEach(f=>{if(f.coins)f.coins=Math.max(1,Math.round(f.coins/3));
  if(f.sellValue)f.sellValue=Math.max(1,Math.round(f.sellValue/3));});
 save.econV=2;try{localStorage.setItem('fishingBattleV1',JSON.stringify(save));}catch(e){}}
/* START flow: existing players (saved character/progress) go straight
   into the game; brand-new players do login nickname + character
   creation first, on its own clean screen. */
const _hasProgress=(save.total>0||save.casts>0||save.level>1||save.totalXp>0||
 (Array.isArray(save.caught)&&save.caught.length>0));
if(save.characterCreated!==true&&_hasProgress)save.characterCreated=true;
function needsCharacterCreation(){return save.characterCreated!==true;}
/* BETA MODE: every shop item free + unlocked (rods, bait, boats, food,
   marketplace). Prices show FREE, nothing deducts coins, bait never runs out. */
const BETA_MODE=true;
if(BETA_MODE){save.beta=true;Object.keys(save.bait).forEach(k=>save.bait[k]=999);}
let persistWarned=false;
function persist(){try{localStorage.setItem('fishingBattleV1',JSON.stringify(save));}
 catch(e){if(!persistWarned){persistWarned=true;
  setTimeout(()=>{try{toast('⚠️ Save failed — device storage is full');}catch(_){}},800);}}}


/* TUTORIAL_DAILY_START */
/* Tutorial pemain baru (poster ACC Tuan 21 Dec 2026) + daily reward.
   Coral Island gate Lv.5 tetap; Coral Market exchange unlock Lv.20,
   SIMULATION ONLY. Player lama tidak mengulang tutorial. */
const MARKET_UNLOCK_LEVEL=20;
const TUTORIAL_STEPS=[
 {key:'rod',title:'Ambil Rod',desc:'Ke Rod Shop, equip Driftwood Rod',place:'Rod Shop',x:-12.8,z:-7.5,reward:25},
 {key:'bait',title:'Ambil Umpan',desc:'Ke Bait & Lures, equip Earthworm',place:'Bait & Lures',x:-7.2,z:-10.1,reward:25},
 {key:'boat',title:'Ambil Kapal',desc:'Ke Boat Yard, spawn kapal di laut',place:'Boat Yard',x:12.8,z:-7.5,reward:50},
 {key:'catch',title:'Tangkap Ikan',desc:'Ke pier, HOLD CAST, HOOK saat BITE',place:'Long Pier',x:0,z:24.6,reward:25},
 {key:'sell',title:'Jual Ikan',desc:'Ke Fish Market, jual ikan jadi coin',place:'Fish Market',x:6.3,z:-10.1,reward:50},
 {key:'lv5',title:'Naik ke Lv.5 — Coral Terbuka',desc:'Tangkap ikan + quest sampai Lv.5',place:'Coral Island',x:90.5,z:124,reward:100,needLevel:5},
 {key:'lv20',title:'Naik ke Lv.20 — Market Unlock',desc:'Lanjut mancing + quest sampai Lv.20',place:'Coral Market',x:122.1,z:132.9,reward:200,needLevel:20},
 {key:'exchange',title:'Tukar Coin ke ETH',desc:'Berlayar ke Coral Market, tukar coin (SIMULASI)',place:'Coral Market',x:122.1,z:132.9,reward:50}];
function tutorialInit(sv,hasProgress){
 if(sv.tutorial&&typeof sv.tutorial==='object'&&isFinite(sv.tutorial.step)){
  sv.tutorial.step=Math.max(0,Math.min(TUTORIAL_STEPS.length,Math.round(sv.tutorial.step)));
  sv.tutorial.skipped=!!sv.tutorial.skipped;
  sv.tutorial.done=!!sv.tutorial.done||sv.tutorial.step>=TUTORIAL_STEPS.length;
  return sv.tutorial;}
 sv.tutorial=hasProgress?{step:TUTORIAL_STEPS.length,skipped:false,done:true}
  :{step:0,skipped:false,done:false};
 return sv.tutorial;}
function marketUnlocked(sv){return (sv.level||1)>=MARKET_UNLOCK_LEVEL;}
function tutorialAdvance(sv,event){
 const t=tutorialInit(sv,false);
 if(t.done||t.skipped||t.step>=TUTORIAL_STEPS.length)return null;
 const step=TUTORIAL_STEPS[t.step];
 const match=step.needLevel?(event==='level'&&(sv.level||1)>=step.needLevel)
  :event===step.key;
 if(!match)return null;
 t.step++;if(t.step>=TUTORIAL_STEPS.length)t.done=true;
 sv.coins=(sv.coins||0)+step.reward;
 return step;}
/* Daily reward: klaim sekali per hari kalender WIB (UTC+7), streak
   7 hari, reward coin/XP/umpan naik. Lewat sehari = streak reset. */
const DAILY_REWARDS=[
 {coins:50,xp:20,bait:{key:'worm',name:'Earthworm',n:10}},
 {coins:75,xp:30,bait:{key:'worm',name:'Earthworm',n:15}},
 {coins:100,xp:40,bait:{key:'leech',name:'Leech',n:5}},
 {coins:150,xp:60,bait:{key:'leech',name:'Leech',n:10}},
 {coins:200,xp:80,bait:{key:'shrimp',name:'Fresh Shrimp',n:5}},
 {coins:300,xp:110,bait:{key:'shrimp',name:'Fresh Shrimp',n:10}},
 {coins:500,xp:160,bait:{key:'glow',name:'Glow Lure',n:5}}];
function wibDateKey(ts){
 const d=new Date((ts==null?Date.now():ts)+7*3600e3);
 return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+
  '-'+String(d.getUTCDate()).padStart(2,'0');}
function dailyInit(sv){
 if(!sv.daily||typeof sv.daily!=='object'||Array.isArray(sv.daily))
  sv.daily={last:'',streak:0,total:0};
 sv.daily.last=typeof sv.daily.last==='string'?sv.daily.last:'';
 sv.daily.streak=Math.max(0,Math.round(+sv.daily.streak||0));
 sv.daily.total=Math.max(0,Math.round(+sv.daily.total||0));
 return sv.daily;}
function dailyState(sv,now){
 const d=dailyInit(sv),today=wibDateKey(now);
 const yesterday=wibDateKey((now==null?Date.now():now)-86400e3);
 const canClaim=d.last!==today&&!(d.last>today);
 const nextStreak=!canClaim?d.streak:(d.last===yesterday?d.streak+1:1);
 return{canClaim,today,streak:d.streak,nextStreak,
  reward:DAILY_REWARDS[(Math.max(1,nextStreak)-1)%7],total:d.total};}
function claimDaily(sv,now){
 const st=dailyState(sv,now);
 if(!st.canClaim)return{ok:false,reason:'already-claimed',streak:st.streak,reward:null};
 const d=dailyInit(sv);
 d.last=st.today;d.streak=st.nextStreak;d.total++;
 sv.coins=(sv.coins||0)+st.reward.coins;
 return{ok:true,streak:d.streak,reward:st.reward};}
function mergeTutorialDaily(sv,lt,ld){const st=sv.tutorial||{},sd=sv.daily||{};
 const step=Math.max(st.step|0,(lt&&lt.step)|0);
 sv.tutorial={step:Math.min(8,step),done:!!(st.done||(lt&&lt.done)||step>=8),skipped:!!(st.skipped||(lt&&lt.skipped))};
 const last=[sd.last||'',(ld&&ld.last)||''].sort().pop();
 const src=(ld&&ld.last===last)?ld:sd;
 sv.daily={last,streak:src.streak|0,total:Math.max(sd.total|0,(ld&&ld.total)|0)};}
/* TUTORIAL_DAILY_END */
tutorialInit(save,_hasProgress);dailyInit(save);
/* SHOP_NPC_START */
/* NPC toko (sample ACC Tuan 21 Dec 2026): beda NPC tiap toko +
   dialog pas akses. Pertama dialog penuh, berikutnya sapaan pendek
   berganti. Coral Market exchange terkunci di bawah Lv.20. */
const SHOP_NPCS=[
 {key:'rod',short:'Bram',act:'rodTent',name:'Bram “Tangan Besi”',role:'Pengrajin Rod',icon:'🎣',color:'#b45309',look:'apron-kulit-tua',
  full:['Hoi, nak. Bram “Tangan Besi” di sini — rod bagus itu separuh hasil tangkapanmu.',
   'Tiap rod spesialis satu rarity. Cocokkan rod-mu sama ikan incaran, reel-nya terasa jauh lebih ringan.'],
  greet:['Rod-mu masih tajam? Cek stokku, nak.','Ikan besar butuh rod yang bener. Masuk aja.','Tangan besi, harga bersahabat. Silakan lihat-lihat.']},
 {key:'bait',short:'Luma',act:'baitTent',name:'Luma',role:'Penjual Umpan',icon:'🦐',color:'#0f766e',look:'kerudung-teal-keranjang',
  full:['Halo! Aku Luma. Umpan segar tiap pagi, dari Earthworm sampai Glow Lure.',
   'Luck paling besar datang dari umpan, lho. Umpan yang tepat juga narik spesies tertentu tiga kali lebih sering.'],
  greet:['Umpan segar hari ini, mau yang mana?','Glow Lure lagi laris buat ikan malam!','Jangan mancing pakai tangan kosong, ya.']},
 {key:'boat',short:'Kapten Mara',act:'boatTent',name:'Kapten Mara',role:'Shipwright',icon:'⛵',color:'#1d4ed8',look:'topi-kapten-sabuk-perkakas',
  full:['Kapten Mara, shipwright pelabuhan ini. Empat tier kapal kubangun dengan tanganku sendiri.',
   'Kapal lebih besar = lebih cepat, lebih beruntung, dan hiu mikir dua kali. Pilih yang cocok sama rute-mu.'],
  greet:['Laut lagi tenang, enak buat berlayar.','Kapalmu butuh upgrade? Aku siap.','Cek lambung kapalmu sebelum jauh-jauh, ya.']},
 {key:'fish',short:'Dimas',act:'market',name:'Dimas',role:'Pedagang Ikan',icon:'🐟',color:'#be123c',look:'apron-pasar',
  full:['Dimas di Fish Market! Di sini ikanmu kutukar jadi coin, harga sesuai berat dan rarity.',
   'Ingat ya: coin cuma dari jual ikan. Mancing dapat XP, jual di sini baru dapat coin.'],
  greet:['Ada tangkapan segar buatku?','Harga ikan lagi bagus hari ini!','Jual semua sekalian biar tasmu lega.']},
 {key:'coral',short:'Nara Pearl',act:'exchange',name:'Nara Pearl',role:'Broker Coral Market',icon:'🪸',color:'#7c3aed',look:'mutiara-elegan',
  full:['Selamat datang di Coral Market. Aku Nara Pearl, broker tukar coin ke ETH dan USD.',
   'Kurs simulasi: 100.000 coin = $1. Ini simulasi saja, bukan ETH asli — tapi hitungannya persis.'],
  greet:['Kurs hari ini stabil. Mau tukar berapa?','Coin-mu sudah cukup buat ditukar?','Simulasi saja, tanpa risiko. Silakan.'],
  locked:['Halo, aku Nara Pearl dari Coral Market. Maaf, tukar coin ke ETH masih terkunci buatmu.',
   'Fitur exchange terbuka di Lv.20. Naikkan levelmu dulu lewat mancing dan quest, lalu kembali ke sini.']},
 {key:'quest',short:'Pak Tua Elias',act:'questBoard',name:'Pak Tua Elias',role:'Tetua Pelabuhan',icon:'🗺️',color:'#92400e',look:'janggut-putih-lentera',
  full:['Ah, wajah baru. Pak Tua Elias, tetua pelabuhan ini. Papan misi di sampingku penuh pekerjaan.',
   'Selesaikan misi harian buat XP dan coin. Pelan-pelan saja, laut tidak ke mana-mana.'],
  greet:['Misi hari ini sudah kau lihat?','Laut memberi pada yang sabar, nak.','Ada kabar dari pulau seberang buatmu.']}];
const npcForAction=act=>SHOP_NPCS.find(n=>n.act===act)||null;
function npcSeenInit(sv){
 if(!sv.npcSeen||typeof sv.npcSeen!=='object'||Array.isArray(sv.npcSeen))sv.npcSeen={};
 for(const k of Object.keys(sv.npcSeen)){
  const v=Math.round(+sv.npcSeen[k]||0);
  if(v>0)sv.npcSeen[k]=v;else delete sv.npcSeen[k];}
 return sv.npcSeen;}
function markNpcSeen(sv,key){const seen=npcSeenInit(sv);
 seen[key]=(seen[key]||0)+1;return seen[key];}
function npcDialogLines(sv,key){
 const npc=SHOP_NPCS.find(n=>n.key===key);if(!npc)return[];
 if(key==='coral'&&!marketUnlocked(sv))return npc.locked.slice();
 const seen=npcSeenInit(sv),count=seen[key]||0;
 seen[key]=count+1;
 if(count===0)return npc.full.slice();
 return [npc.greet[(count-1)%npc.greet.length]];}
/* SHOP_NPC_END */
npcSeenInit(save);

function tutorialEvent(event){
 let done=null,guard=0;
 while(guard++<4){const d=tutorialAdvance(save,event);if(!d)break;done=d;
  toast('Tutorial '+d.title+' selesai · +'+d.reward+' coins'+
   (save.tutorial.done?' · Tutorial tamat!':''));}
 if(done){persist();refreshHUD();}
 if(typeof updateTutorialHud==='function')updateTutorialHud();
 return done;}

/* Token contract address shown on the start menu. Empty = not launched yet:
   the menu shows "Coming Soon" and the Copy button stays disabled. Paste the
   real CA here at launch and the address + copy button light up. */
const TOKEN_CA='';

/* Histatu lore rods: Driftwood / Emberbark / Marshstalker /
   Coralspine / Duskweaver. Distinct themed model per tier. */
/* Rod system v2 (Tuan ACC 20 Dec): stat ladder terasa beda + tiap rod
   spesialis satu rarity. specBonus = bonus peluang roll rarity itu saja;
   matched juga reel lebih ringan (catchDifficulty). Harga = DRAFT repo
   packages/shared, tidak berubah. Luck utama tetap di umpan. */
const RODS=[
 {tier:1,reqLevel:1,name:'Driftwood Rod',price:0,power:1,reel:1,luck:0,spec:'Common',specBonus:.15,emoji:'🎣'},
 {tier:2,reqLevel:6,name:'Emberbark Rod',price:50,power:1.25,reel:1.2,luck:.05,spec:'Uncommon',specBonus:.2,emoji:'🎣'},
 {tier:3,reqLevel:11,name:'Marshstalker Rod',price:150,power:1.55,reel:1.45,luck:.1,spec:'Rare',specBonus:.25,emoji:'🪰'},
 {tier:4,reqLevel:16,name:'Coralspine Rod',price:400,power:1.9,reel:1.75,luck:.16,spec:'Epic',specBonus:.3,emoji:'🏆'},
 {tier:5,reqLevel:21,name:'Duskweaver Rod',price:1000,power:2.4,reel:2.2,luck:.25,spec:'Legendary',specBonus:.4,emoji:'👑'}];

/* ===== level system: XP ONLY from verified catches/chest/quests (never cast/cancel: QA 19 Dec farm).
   Rod tiers unlock by player level: Lv1-5 Baitcasting, 6-10 Spinning,
   11-15 Fly, 16-20 Carp, 21+ Golden Fly. BETA: price FREE,
   but the level gate always applies. ===== */
const xpNeed=lvl=>Math.round(45*Math.pow(Math.max(1,lvl),1.25));
/* TEMPORARY (20 Dec Tuan: try every rod one by one): all rods unlocked.
   Revert = set ROD_TEMP_UNLOCK_ALL=false; level gate returns everywhere. */
const ROD_TEMP_UNLOCK_ALL=true;
const rodUnlocked=r=>ROD_TEMP_UNLOCK_ALL||save.level>=r.reqLevel;
const bestRodTier=()=>{let t=1;RODS.forEach(r=>{if(rodUnlocked(r))t=r.tier;});return t;};
if(save.rod>bestRodTier())save.rod=bestRodTier(); /* enforce gate on old saves */
function levelInfo(){const need=xpNeed(save.level);
 return{level:save.level,xp:Math.floor(save.xp),need,
  pct:Math.min(100,Math.round(save.xp/need*100)),totalXp:save.totalXp,
  casts:save.casts||0,catches:save.total||0,quests:save.questsClaimed||0,
  bestRod:bestRodTier(),rod:save.rod};}
function celebrateLevelUp(lvl,coins,rodName){
 let el=document.getElementById('levelUpFx');
 if(!el){el=document.createElement('div');el.id='levelUpFx';document.body.appendChild(el);}
 let conf='';const cols=['#facc15','#38bdf8','#4ade80','#fb7185','#f59e0b','#a78bfa'];
 for(let i=0;i<42;i++)conf+='<i style="left:'+(Math.random()*100)+'%;background:'+
  cols[i%cols.length]+';animation-delay:'+(Math.random()*.5)+'s;transform:rotate('+
  Math.floor(Math.random()*360)+'deg)"></i>';
 el.innerHTML=conf+'<div class="luCard"><div class="luStar">⭐</div>'+
  '<h2>LEVEL UP!</h2><p class="luLvl">Level '+lvl+'</p>'+
  '<p>🪙 +'+coins.toLocaleString('en-US')+' coins · ⚡ +50 energy'+
  (rodName?'<br>🎣 <b>'+rodName+'</b> unlocked &amp; equipped!':'')+'</p></div>';
 el.className='on';clearTimeout(el._t);
 el._t=setTimeout(()=>{el.className='';el.innerHTML='';},3400);}
function gainXP(amount,reason){
 if(!amount||amount<=0)return 0;
 save.xp+=amount;save.totalXp+=amount;
 let ups=0,rewardCoins=0,newRod=null;
 while(save.xp>=xpNeed(save.level)){save.xp-=xpNeed(save.level);save.level++;ups++;
  const c=15*save.level;rewardCoins+=c;save.coins+=c;
  save.energy=clamp((save.energy==null?100:save.energy)+50,0,100);
  const bt=bestRodTier();
  if(bt>save.rod){newRod=RODS[bt-1];
   if(BETA_MODE){save.rod=bt;save.rodEquipped=true;if(!save.ownedRods.includes(bt))save.ownedRods.push(bt);
    if(typeof paintRod==='function')paintRod();
    if(typeof applyRodEquip==='function')applyRodEquip();}}}
 persist();
 if(ups&&typeof tutorialEvent==='function')tutorialEvent('level');
 if(ups){celebrateLevelUp(save.level,rewardCoins,BETA_MODE&&newRod?newRod.name:null);
  try{sfx.coin();setTimeout(()=>sfx.catch&&sfx.catch(),250);}catch(e){}
  toast('⭐ LEVEL '+save.level+'! +🪙'+rewardCoins.toLocaleString('en-US')+' · ⚡ +50'+
   (newRod?(BETA_MODE?' · 🎣 '+newRod.name+' equipped!':' · 🎣 '+newRod.name+' unlocked in shop!'):''));
  if(document.getElementById('shopModal').classList.contains('on'))renderShop();
  if(document.getElementById('inventoryModal').classList.contains('on'))renderInventory();}
 else if(reason)toast('+'+amount+' XP · '+reason+' (Lv.'+save.level+' '+Math.floor(save.xp)+'/'+xpNeed(save.level)+')');
 if(typeof refreshHUD==='function')refreshHUD();
 return ups;}
const RARITY_RANK={Common:0,Uncommon:1,Rare:2,Epic:3,Legendary:4,Mythic:5,Boss:6};
const catchXP=(sp,kg)=>Math.round(({Common:18,Uncommon:28,Rare:40,Epic:85,Legendary:180}[sp.rarity]||18)+
 Math.min(60,kg*2));

const SPECIES=[
 {key:'bass',name:'Largemouth Bass',emoji:'🐟',hue:0,rarity:'Common',w:38,coins:6,kg:[.4,2.4],model:'bass'},
 {key:'trout',name:'Rainbow Trout',emoji:'🐠',hue:55,rarity:'Common',w:30,coins:8,kg:[.3,1.8],model:'trout'},
 {key:'salmon',name:'Sockeye Salmon',emoji:'🐟',hue:-35,rarity:'Uncommon',w:19,coins:22,kg:[1.5,6],model:'salmon'},
 {key:'pike',name:'Northern Pike',emoji:'🐟',hue:85,rarity:'Rare',w:11,coins:55,kg:[2,9],model:'pike'},
 {key:'gold',name:'Koi Legend',emoji:'🐠',hue:38,rarity:'Legendary',w:2.2,coins:215,kg:[3,12],model:'koi',spots:['golden']},
 {key:'snapper',name:'Atlantic Mackerel',emoji:'🐟',hue:-55,rarity:'Uncommon',w:17,coins:28,kg:[.5,3],model:'mackerel',spots:['dock','boat']},
 {key:'grouper',name:'Pier Grouper',emoji:'🐡',hue:25,rarity:'Rare',w:10,coins:65,kg:[3,14],model:'grouper',spots:['dock','deep']},
 {key:'tuna',name:'Bluefin Tuna',emoji:'🐟',hue:-15,rarity:'Epic',w:9,coins:90,kg:[8,40],model:'tuna',spots:['boat','deep','golden']},
 {key:'sailfish',name:'Blue Marlin Legend',emoji:'🐟',hue:15,rarity:'Legendary',w:2.6,coins:300,kg:[15,60],model:'marlin',spots:['boat','deep','golden']},
 {key:'catfish',name:'Channel Catfish',emoji:'🐟',hue:110,rarity:'Rare',w:14,coins:35,kg:[2,10],model:'catfish',night:true,spots:['deep']},
 {key:'glow',name:'Deep Anglerfish',emoji:'🐠',hue:95,rarity:'Epic',w:7,coins:105,kg:[1,6],model:'angler',glow:true,night:true,spots:['deep','golden']},
 {key:'carp',name:'Rain Carp',emoji:'🐟',hue:65,rarity:'Uncommon',w:17,coins:30,kg:[1,7],model:'carp',rain:true},
 {key:'stormray',name:'Silver Barracuda',emoji:'🐟',hue:140,rarity:'Epic',w:6,coins:140,kg:[3,18],model:'barracuda',rain:true},
 {key:'puffer',name:'Pufferfish',emoji:'🐡',hue:45,rarity:'Rare',w:11,coins:45,kg:[.5,3],model:'puffer',spots:['dock','boat']},
 /* Coral Island exclusives: only catchable at the coral reef spot */
 {key:'parrot',name:'Rainbow Parrotfish',emoji:'🐠',hue:160,rarity:'Uncommon',w:24,coins:18,kg:[.5,3.5],model:'parrotfish',spots:['coral']},
 {key:'coraltrout',name:'Mandarinfish',emoji:'🐠',hue:-20,rarity:'Rare',w:24,coins:55,kg:[.1,.8],model:'mandarin',spots:['coral']},
 {key:'mahi',name:'Ancient Coelacanth',emoji:'🐟',hue:70,rarity:'Epic',w:14,coins:140,kg:[20,90],model:'coelacanth',spots:['deep','golden']},
 {key:'trevally',name:'Giant Flounder',emoji:'🐟',hue:-40,rarity:'Epic',w:10,coins:185,kg:[5,40],model:'flounder',spots:['coral','golden']},
 {key:'napoleon',name:'Seahorse Legend',emoji:'🐠',hue:130,rarity:'Legendary',w:3,coins:535,kg:[.2,2],model:'seahorse',spots:['coral','golden']},
 /* v33 expansion: 14 more species across beach / pier / open sea / Coral.
    Distinct 3D models where available; tint+shape variants for eel,
    swordfish, stingray and arowana. Dollar value: 100,000 coins = $1. */
 {key:'clownfish',name:'Clownfish',emoji:'🐠',hue:25,rarity:'Common',w:34,coins:15,kg:[.1,.6],model:'clownfish',spots:['coral']},
 {key:'bluetang',name:'Blue Tang',emoji:'🐠',hue:-55,rarity:'Rare',w:18,coins:45,kg:[.3,1.2],model:'bluetang',spots:['coral']},
 {key:'yellowtang',name:'Yellow Tang',emoji:'🐠',hue:48,rarity:'Uncommon',w:22,coins:30,kg:[.3,1],model:'yellowtang',spots:['coral']},
 {key:'lionfish',name:'Lionfish',emoji:'🐡',hue:12,rarity:'Epic',w:9,coins:125,kg:[.5,2.5],model:'lionfish',spots:['coral']},
 {key:'bluegill',name:'Bluegill',emoji:'🐟',hue:-35,rarity:'Common',w:32,coins:7,kg:[.2,1],model:'bluegill',spots:['beach']},
 {key:'perch',name:'European Perch',emoji:'🐟',hue:70,rarity:'Uncommon',w:22,coins:11,kg:[.3,2],model:'perch',spots:['beach','dock']},
 {key:'goldfish',name:'Fancy Goldfish',emoji:'🐠',hue:32,rarity:'Rare',w:10,coins:40,kg:[.1,.8],model:'goldfish',spots:['beach']},
 {key:'sunfish',name:'Ocean Sunfish',emoji:'🐟',hue:0,rarity:'Epic',w:7,coins:250,kg:[20,120],model:'sunfish',spots:['boat','deep']},
 {key:'sturgeon',name:'Giant Sturgeon',emoji:'🐟',hue:0,rarity:'Epic',w:7,coins:225,kg:[10,80],model:'sturgeon',spots:['dock','boat','deep']},
 {key:'eel',name:'Moray Eel',emoji:'🐟',hue:95,rarity:'Rare',w:12,coins:70,kg:[1,8],model:'moray',spots:['dock','deep'],night:true},
 {key:'swordfish',name:'Swordfish',emoji:'🐟',hue:-25,rarity:'Epic',w:8,coins:275,kg:[15,90],model:'swordfish',spots:['boat','deep']},
 {key:'hammerhead',name:'Hammerhead Shark',emoji:'🦈',hue:0,rarity:'Epic',w:6,coins:315,kg:[20,90],model:'hammerhead',spots:['boat','coral','deep']},
 {key:'stingray',name:'Manta Ray',emoji:'🐟',hue:35,rarity:'Epic',w:7,coins:205,kg:[5,45],model:'manta',spots:['dock','coral']},
 {key:'arowana',name:'Silver Arowana Legend',emoji:'🐠',hue:42,rarity:'Legendary',w:1.8,coins:600,kg:[2,12],model:'arowana',spots:['beach','dock','golden']},
 /* Uncommon tier expansion (Common -> Uncommon -> Rare): 5 new species
    reusing existing 3D models with distinct tint/shape, no new assets. */
 {key:'tilapia',name:'Betta Fish',emoji:'🐠',hue:-15,rarity:'Common',w:36,coins:5,kg:[.05,.4],model:'betta',spots:['beach','dock']},
 {key:'seatrout',name:'Red Piranha',emoji:'🐟',hue:80,rarity:'Uncommon',w:20,coins:24,kg:[.5,4],model:'piranha',spots:['beach','dock']},
 {key:'redsnapper',name:'Red Snapper',emoji:'🐟',hue:-18,rarity:'Uncommon',w:16,coins:32,kg:[1,6],model:'redsnapper',spots:['dock','coral']},
 {key:'moorish',name:'Moorish Idol',emoji:'🐠',hue:45,rarity:'Uncommon',w:14,coins:36,kg:[.2,.8],model:'moorishidol',spots:['coral']},
 {key:'emperor',name:'Emperor Angelfish',emoji:'🐠',hue:-45,rarity:'Rare',w:10,coins:58,kg:[.3,1.5],model:'angelfish',spots:['coral']}];
const BOSS_FISH={key:'boss',name:'👑 BOSS Megalodon',emoji:'🦈',hue:0,rarity:'Legendary',w:0,coins:1700,kg:[80,160],model:'greatwhite',boss:true,spots:['boat','coral','dock','deep','golden']};
const SQUID_BOSS={key:'squidboss',name:'🦑 BOSS Giant Squid',emoji:'🦑',hue:280,rarity:'Legendary',w:0,coins:2200,kg:[100,220],model:'squid3d',tint:0xa855f7,boss:true,spots:['boat','coral','dock','deep','golden']};
const BOSS_SPECIES=[BOSS_FISH,SQUID_BOSS];
const ALL_FISH=()=>SPECIES.concat(BOSS_SPECIES);
function ensureDex(){ /* Fishdex discovery is permanent: selling/cooking
   a fish must not un-discover its species (Fish Market Sell All). */
 if(!save.dex||typeof save.dex!=='object'||Array.isArray(save.dex))save.dex={};
 (save.caught||[]).forEach(f=>{const sp=speciesOf(f);if(!sp||sp.chest)return;
  const d=save.dex[sp.key]||(save.dex[sp.key]={count:0,best:0});
  d.best=Math.max(+d.best||0,+f.kg||0);
  if(!d.count)d.count=1;});
 return save.dex;}
function dexRecord(sp,kg){const dex=ensureDex();
 const d=dex[sp.key]||(dex[sp.key]={count:0,best:0});
 d.count=(+d.count||0)+1;d.best=Math.max(+d.best||0,+kg||0);}
function collectionInfo(){
 const owned=new Set(Object.keys(ensureDex()));
 const total=ALL_FISH().length;
 return{owned:ALL_FISH().filter(sp=>owned.has(sp.key)).length,total,
  missing:ALL_FISH().filter(sp=>!owned.has(sp.key)).map(sp=>sp.name)};}
const CHEST={key:'chest',name:'Treasure Chest',emoji:'🧰',hue:0,rarity:'Epic',w:0,coins:0,kg:[5,15],model:null,chest:true};
/* ===== fish dollar value / coin economy v2 =====
   Fixed conversion: 100,000 coins = $1.00 (redeemable value in ETH at
   launch; no game token). Per-fish coin rewards are deliberately small
   (Common ~5-20, Legendary ~200-600, BOSS ~1,700-2,200 base) and scale
   with rarity + actual weight + bait/boat/buff bonuses, so $1 takes
   sustained fishing. Shop prices / level / quest / chest / race rewards
   are scaled to the same nominal. */
const COINS_PER_USD=100000;
const fmtCoins=n=>Math.round(+n||0).toLocaleString('en-US');
const fmtCoinsCompact=n=>{n=Math.round(+n||0);const a=Math.abs(n);
 if(a<10000)return fmtCoins(n);
 const u=a>=1e9?['B',1e9]:a>=1e6?['M',1e6]:['K',1e3];
 return (n/u[1]).toFixed(a/u[1]>=100?0:a/u[1]>=10?1:2).replace(/\.0+$/,'')+u[0];};
const coinsUSDLabel=n=>'≈ '+formatUSD((+n||0)/COINS_PER_USD);
function fishCoinValue(f,kg,coins){
 /* explicit coins = already-computed reward for this catch, use as-is */
 if(coins!=null&&isFinite(coins))return Math.max(0,+coins);
 if(f&&isFinite(f.sellValue))return Math.max(0,Math.round(f.sellValue)); /* caught fish: locked sell value incl bonus */
 const sp=f&&(f.kg&&Array.isArray(f.kg)?f:speciesOf(f));
 const base=sp&&sp.coins!=null?+sp.coins:(f&&f.coins!=null?+f.coins:0);
 if(!base||!isFinite(base))return 0;
 /* species coins = base value; scale by where this fish's weight falls
    inside the species kg range: lightest 0.7x, heaviest 1.6x */
 const weight=kg!=null?+kg:+(f&&f.kg)||0;
 if(sp&&Array.isArray(sp.kg)&&weight>0){
  const t=Math.min(1,Math.max(0,(weight-sp.kg[0])/Math.max(.001,sp.kg[1]-sp.kg[0])));
  return Math.max(1,Math.round(base*(0.7+t*0.9)));}
 return Math.max(0,Math.round(base));}
function fishUSDValue(f,kg,coins){return fishCoinValue(f,kg,coins)/COINS_PER_USD;}
function formatUSD(v){
 const n=Math.max(0,+v||0);
 if(n>=1)return '$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 if(n===0)return '$0.00';
 /* tiny per-fish values: enough decimals to never read as $0.00 */
 let t=n.toFixed(n>=0.01?4:6).replace(/0+$/,'').replace(/\.$/,'');
 if(!t.includes('.'))t+='.00';
 else if(t.split('.')[1].length<2)t+='0';
 return '$'+t;}
function fishUSDLabel(f,kg,coins){return '💵 '+formatUSD(fishUSDValue(f,kg,coins));}
const USD_CONVERSION_LABEL='100,000 coins = $1.00 · draft value, not redeemable yet';
const BAIT_ATTRACT={worm:['bass','trout','carp','bluegill','perch','goldfish','tilapia','seatrout'],
 leech:['catfish','perch','bass','trout','grouper','redsnapper','seatrout','tilapia'],
 shrimp:['snapper','puffer','parrot','coraltrout','clownfish','bluetang','yellowtang','lionfish','stingray','redsnapper','moorish','emperor'],
 glow:['tuna','trevally','swordfish','hammerhead','sunfish','sturgeon','eel','grouper','sailfish'],
 golden:['gold','sailfish','napoleon','arowana','boss','squidboss']};
/* Wyven-style bait lineup (sample 1). Prices = DRAFT economy, pack x10,
   Beta still FREE + unlimited. Luck lives on bait. */
const BAITS=[
 {key:'worm',name:'Earthworm',emoji:'🪱',price:200,pack:10,luck:0,bite:1,coins:1,color:0xe0653a,desc:'DRAFT 20/unit · Attracts Bass · Trout · Carp · Bluegill · Perch ×3'},
 {key:'leech',name:'Leech',emoji:'🩸',price:600,pack:10,luck:.04,bite:.9,coins:1.08,color:0x3f6212,desc:'DRAFT 60/unit · Luck +4% · Attracts Catfish · Grouper · Red Snapper ×3'},
 {key:'shrimp',name:'Fresh Shrimp',emoji:'🦐',price:1400,pack:10,luck:.06,bite:.82,coins:1.15,color:0xff8fab,desc:'DRAFT 140/unit · Luck +6% · Attracts reef fish: Clownfish · Tang · Lionfish ×3'},
 {key:'glow',name:'Glow Lure',emoji:'💡',price:6000,pack:10,luck:.14,bite:.62,coins:1.38,color:0x2dd4bf,desc:'DRAFT 600/unit · Luck +14% · Glowing minnow · Attracts Tuna · Swordfish · Hammerhead ×3'},
 {key:'golden',name:'Golden Minnow',emoji:'✨',price:9000,pack:10,luck:.2,bite:.5,coins:1.6,color:0xffc93c,desc:'DRAFT 900/unit · Luck +20% · Attracts Golden Koi · Arowana · Napoleon · BOSSES ×4'}];
/* Real GLB boats (Mint CC0): small fishing boat / bass boat / center
   console / luxury yacht. scale = hull length in world units. */
/* Real GLB boats (Mint CC0): small fishing boat / bass boat / center
   console / luxury yacht. scale = hull length in world units. */
/* Real GLB boats (Mint CC0): small fishing boat / bass boat / center
   console / luxury yacht. scale = hull length in world units. */
/* Fish It quality bar (17 Dec): boats are a rarity ladder with visible
   Speed / Acceleration / Seats stats, each tier unlocking the next
   island -- fish -> sell -> rod/bait -> boat -> new island. */
const BOATS=[
 {tier:1,name:'Bass Fishing Boat',emoji:'🛶',rarity:'Common',accel:160,seats:2,price:0,luck:0,shark:0,coins:1,scale:11,speed:1,storage:1,desc:'FREE · Home Island · Speed 120% · Accel 160% · Seats 2 · casting deck'},
 {tier:2,name:'Center Console',emoji:'🚤',rarity:'Rare',accel:200,seats:4,price:50000,luck:.02,shark:3,coins:1.05,scale:11.5,speed:1.3,storage:1.5,desc:'DRAFT $0.50 · Coral Island · Speed 160% · Accel 200% · Seats 4 · storage +50%'},
 {tier:3,name:'Crab Fishing Boat',emoji:'🛥️',rarity:'Epic',accel:180,seats:6,price:150000,luck:.04,shark:6,coins:1.1,scale:12.5,speed:1.6,storage:2,desc:'DRAFT $1.50 · Deep Sea Island · Speed 190% · Accel 180% · Seats 6 · storage 2×'},
 {tier:4,name:'Luxury Yacht',emoji:'👑',rarity:'Mythic',accel:220,seats:10,price:400000,luck:.05,shark:10,coins:1.15,scale:14,speed:2,storage:3,desc:'DRAFT $4 · Golden Island · Speed 240% · Accel 220% · Seats 10 · storage 3× · rare +5%'}];
const BOAT_RARITY_COLOR={Common:'#9ca3af',Rare:'#38bdf8',Epic:'#c084fc',Mythic:'#f59e0b'};
/* fish icons: ALWAYS a fish, coloured per species (never weather/object icons);
   derived from SPECIES so old saves with stale emoji are fixed too */
function speciesOf(f){return SPECIES.find(x=>x.name===(f&&f.name)||x.key===(f&&f.key))||
 BOSS_SPECIES.find(x=>f&&(x.key===f.key||x.name===f.name))||
 ((f&&(f.key==='chest'||f.name===CHEST.name))?CHEST:null);}
/* rarity reclassification migration: old saves show the current tier
   (e.g. Yellow Tang caught as Common now displays Uncommon) */
(save.caught||[]).forEach(f=>{const sp=speciesOf(f);if(sp&&!sp.boss)f.rarity=sp.rarity;});
/* fish visuals are always the real 3D model, rendered to a thumbnail */
function fishIconHTML(f){const sp=speciesOf(f);if(!sp)return '';
 const url=(typeof fishThumbURL==='function')?fishThumbURL(sp):'';
 return url?'<img class="fishThumb" alt="" src="'+url+'">':'';}
function applyFishIcon(el,f){if(!el)return;const sp=speciesOf(f);
 el.style.filter='';el.innerHTML=sp?fishIconHTML(sp):'';}
const currentBait=()=>BAITS.find(b=>b.key===save.baitEquipped)||BAITS[0];
const currentBoat=()=>BOATS[save.boat-1]||BOATS[0];
const RIVALS=[['ReelQueen',615],['SharkBait99',510],['PakNelayan',435],['CryptoCaster',325],['MbakPancing',255],['DeepSeaDodi',180]];

const SPOTS=[
 {key:'beach',name:'🏖️ Beach Shore',desc:'Small friendly fish - bass and trout - safe from sharks longer',pos:[-3.6,.8],luck:0},
 {key:'dock',name:'🪵 Long Pier',desc:'Red Snapper + Pier Grouper live under the pier',pos:[0,24.6],luck:.05},
 {key:'boat',name:'⛵ Open Sea (Boat)',desc:'Tuna + Sailfish Legend - rare fish, shark comes fast!',pos:[-7.2,13],luck:.12},
 {key:'coral',name:'🪸 Coral Island',desc:'Sail NE by boat (red buoys + compass) - reef Rare/Epic fish - needs Lv.5',pos:[90.5,124],luck:.18},
 {key:'deep',name:'🗼 Deep Sea Island',desc:'Sail NW by boat (blue buoys + compass) - rocky cliff fortress, Epic/Legendary - needs Lv.11',pos:[-147.5,148],luck:.24},
 {key:'golden',name:'👑 Golden Island',desc:'Sail far N by boat (gold buoys + compass) - Sunset Marina, Legendary + BOSS event - needs Lv.21',pos:[-22.5,158],luck:.3}];
/* Four islands: Home (start) + Coral NE + Deep Sea NW + Golden far N.
   Outer islands are boat-only, dock on the west shore, fish school zone
   west of each dock. Level/boat gates are DRAFT economy: enforced when
   Beta ends; during Beta everything stays open for testing. */
/* V5 sample islands (17 Dec): radii enlarged so the approved sample
   layout fits at 1:1 scale (no asset shrinking); flat plateau top at
   plateauY inside plateauR, smootherstep ramp down to the sea. */
const ISLANDS=[
 {key:'coral',name:'Coral Island',emoji:'🪸',x:118,z:124,r:21,peak:5.2,plateauR:18.6,plateauY:1.55,level:5},
 {key:'deep',name:'Deep Sea Island',emoji:'🗼',x:-118,z:148,r:23,peak:7.6,plateauR:19.4,plateauY:1.75,level:11},
 {key:'golden',name:'Golden Island',emoji:'👑',x:6,z:158,r:22,peak:5.8,plateauR:19.2,plateauY:1.65,level:21}];
ISLANDS.forEach(i=>{i.dockX=i.x-i.r-6.5;i.dockZ=i.z;});
const CORAL=ISLANDS[0];
/* Solid walkable deck surfaces (17 Dec): every pier/boardwalk/bungalow
   deck registers its real footprint here, so the character stands ON
   the planks and can fish from them instead of sinking through.
   seg = boardwalk capsule, rect = bungalow deck (cabin blocked). */
const DECK_SURFACES=[];
/* Animated feature water (17 Dec): pool/canal/fountain/waterfall
   textures registered here scroll in updateAmbient -- textured AND
   moving, never plain static colour. */
const ANIM_WATER=[],ANIM_JETS=[],WANDER_NPCS=[];
/* Solid objects (17 Dec, lightened per Tuan): ONLY buildings register
   collision -- lighthouse, huts, stalls (plus house walls / tents /
   warung via OBSTACLES, bungalow cabins, and the solid pier/boardwalk
   decks). Rocks, palms/trees, bushes and supporting props (crates,
   barrels, lamps, signs) are PASS-THROUGH on purpose: Tuan asked for
   them tembus so the game stays light -- solidDist then only scans a
   handful of building entries per move instead of hundreds of props.
   Checked in tryMove before deck/island early-returns. */
const SOLID=[],SOLID_RECTS=[];
function solid(x,z,r){if(r>.16)SOLID.push([x,z,r]);}
function solidRect(x,z,hx,hz,ry){SOLID_RECTS.push({x,z,hx,hz,ry:ry||0});}
const BOUNDARY_RECTS=[];
function boundaryRect(x,z,hx,hz,ry){const r={x,z,hx,hz,ry:ry||0};
 SOLID_RECTS.push(r);BOUNDARY_RECTS.push(r);}
function boundaryDist(nx,nz){let best=1e9;
 for(const r of BOUNDARY_RECTS){const dx=nx-r.x,dz=nz-r.z;
  const c=Math.cos(r.ry),sn=Math.sin(r.ry);
  const lx=Math.abs(dx*c-dz*sn)-r.hx,lz=Math.abs(dx*sn+dz*c)-r.hz;
  const d=Math.hypot(Math.max(lx,0),Math.max(lz,0))+Math.min(Math.max(lx,lz),0);
  if(d<best)best=d;}
 return best;}
function solidDist(nx,nz){let best=1e9;
 for(const[ox,oz,orad]of SOLID){const dx=nx-ox;if(dx>orad+1.2||dx<-orad-1.2)continue;
  const dz=nz-oz;if(dz>orad+1.2||dz<-orad-1.2)continue;
  const d=Math.hypot(dx,dz)-orad;if(d<best)best=d;}
 for(const r of SOLID_RECTS){const dx=nx-r.x,dz=nz-r.z;
  if(Math.abs(dx)>r.hx+r.hz+1.2||Math.abs(dz)>r.hx+r.hz+1.2)continue;
  const c=Math.cos(r.ry),sn=Math.sin(r.ry);
  const lx=Math.abs(dx*c-dz*sn)-r.hx,lz=Math.abs(dx*sn+dz*c)-r.hz;
  const d=Math.hypot(Math.max(lx,0),Math.max(lz,0))+Math.min(Math.max(lx,lz),0);
  if(d<best)best=d;}
 return best;}
function deckSurfaceAt(x,z){let best=null;
 for(const d of DECK_SURFACES){
  if(d.kind==='seg'){const vx=d.bx-d.ax,vz=d.bz-d.az,L2=vx*vx+vz*vz||1;
   const t=Math.max(0,Math.min(1,((x-d.ax)*vx+(z-d.az)*vz)/L2));
   if(Math.hypot(x-(d.ax+vx*t),z-(d.az+vz*t))<=d.half&&(!best||d.y>best))best=d.y;}
  else if(d.kind==='ellipse'){const dx=x-d.x,dz=z-d.z,c=Math.cos(d.ry||0),sn=Math.sin(d.ry||0);
   const lx=dx*c-dz*sn,lz=dx*sn+dz*c;
   if((lx/d.rx)*(lx/d.rx)+(lz/d.rz)*(lz/d.rz)<=1&&(!best||d.y>best))best=d.y;}
  else{const dx=x-d.x,dz=z-d.z,c=Math.cos(d.ry),sn=Math.sin(d.ry);
   const lx=dx*c-dz*sn,lz=dx*sn+dz*c;
   if(Math.abs(lx)<=d.hx&&Math.abs(lz)<=d.hz&&(!best||d.y>best))best=d.y;}}
 return best;}
function onDeckSurface(x,z){return deckSurfaceAt(x,z)!=null;}
function deckCabinBlocked(x,z){
 /* rect DECK_SURFACES are Home plaza paths, NOT boat cabins: treating
    them as cabins put an invisible wall across the Bait Shop path */
 return false;
 for(const d of DECK_SURFACES){if(d.kind!=='rect')continue;
  const dx=x-d.x,dz=z-d.z,c=Math.cos(d.ry),sn=Math.sin(d.ry);
  const lx=dx*c-dz*sn,lz=dx*sn+dz*c;
  if(Math.abs(lx)<2.8&&lz>-2.8&&lz<1.85)return true;}
 return false;}
const islandByKey=k=>ISLANDS.find(i=>i.key===k)||null;
function islandDist(isl,x,z){return Math.hypot(x-isl.x,z-isl.z);}
function islandHeight(isl,x,z){const d=islandDist(isl,x,z);
 /* V5 plateau: perfectly flat village top (sample buildings sit at
    one height, nothing floats/buries), then a wide smootherstep ramp
    to the seabed -- zero gradient at plateau edge and at the bottom,
    so walking up/down is one continuous glide with no step/gap. */
 if(d<=isl.plateauR)return isl.plateauY;
 const k=clamp((isl.r+7-d)/(isl.r+7-isl.plateauR),0,1),
  sm=k*k*k*(k*(k*6-15)+10);
 return -1.7+sm*(isl.plateauY+1.7);}
const _smooth01=k=>{k=clamp(k,0,1);return k*k*k*(k*(k*6-15)+10);};
/* V5 outer-island local coords: sample front (+z local) faces the west
   dock, so local x -> world +z, local z -> world -x. */
function v5Local(isl,x,z){return[z-isl.z,-(x-isl.x)];}
function v5World(isl,lx,lz){return[isl.x-lz,isl.z+lx];}
/* raised sample features the character stands ON (bridges, terraces,
   canal bridges, garden steps): exact local heights from the sample */
function v5SurfaceY(isl,x,z){
 const[lx,lz]=v5Local(isl,x,z),py=isl.plateauY;
 if(isl.key==='coral'){
  if(Math.abs(lx)<=5.4&&Math.abs(lz-1.8)<=1.45) /* coral arch bridge */
   return py+.68+Math.sin(clamp((lx+5.25)/10.5,0,1)*Math.PI)*1.5;}
 else if(isl.key==='deep'){
  if(Math.abs(lx)<=7.7&&Math.abs(lz-3.4)<=1.35) /* suspension bridge */
   return py+1.28+Math.sin(clamp((lx+7.5)/15,0,1)*Math.PI)*.85;
  const terr=[[-11,-8.5,13,7,1.1],[11,-8.5,13,7,1.1],[-6,-12.5,12,6,2.6],
   [6.5,-12.8,12,6,2.6],[0,-15,11,5.5,4.3]];
  for(const[tx,tz,tw,td,ty]of terr)
   if(Math.abs(lx-tx)<=tw/2+.2&&Math.abs(lz-tz)<=td/2+.2)return py+ty+.26;
  if(Math.abs(lx+3.4)<=1.4&&lz<=-4.2&&lz>=-10.4) /* switchback stairs */
   return py+.52+clamp((-4.6-lz)/5.1,0,1)*2.1;
  if(Math.abs(lx-3.6)<=1.4&&lz<=-4.3&&lz>=-10.5)
   return py+.52+clamp((-4.7-lz)/5.1,0,1)*2.1;
  if((lx/7.6)*(lx/7.6)+((lz-3.2)/4.4)*((lz-3.2)/4.4)<=1)
   return py+.24;} /* glowing pool rim */
 else if(isl.key==='golden'){
  for(const bz of[6.2,-2.6]) /* marble canal bridges */
   if(Math.abs(lx)<=4.5&&Math.abs(lz-bz)<=1.3)
    return py+.86+Math.sin(clamp((lx+4.3)/8.6,0,1)*Math.PI)*.75;
  const ax=Math.abs(lx); /* stepped gardens beside the canal */
  if(lz>=-9.2&&lz<=6.2&&ax>4.2&&ax<10.6){
   const band=ax<6.9?0:ax<8.1?1:2;
   return py+[.56,1.14,1.72][band];}
  if(Math.abs(lx)<=4.9&&lz>=-13.4&&lz<=-9.4) /* ring steps */
   return py+.34+clamp((-9.4-lz)/4,0,1)*1.02;}
 return null;}
function onIslandLand(isl,x,z){return islandDist(isl,x,z)<isl.r-.6;}
function onIslandDock(isl,x,z){return x>isl.dockX-2.7&&x<isl.x-isl.r+2.2&&Math.abs(z-isl.dockZ)<1.85;}
function nearIsland(isl,x,z,pad){return islandDist(isl,x,z)<isl.r+(pad||14);}
function islandAt(x,z,pad){return ISLANDS.find(i=>onIslandLand(i,x,z)||onIslandDock(i,x,z)||
 (pad&&nearIsland(i,x,z,pad)))||null;}
function islandUnlocked(isl){return save.level>=isl.level;}
function islandGateText(isl){return 'Lv.'+isl.level;}
function onCoralLand(x,z){return onIslandLand(CORAL,x,z);}
function onCoralDock(x,z){return onIslandDock(CORAL,x,z);}
function nearCoral(x,z,pad){return nearIsland(CORAL,x,z,pad);}
let currentSpot=save.spot||'beach';
const spotCfg=()=>SPOTS.find(x=>x.key===currentSpot)||SPOTS[0];
/* ===== windmill rest: direct energy refill at the door (17 Dec:
   old house interior/exterior REMOVED entirely -- entering used to
   teleport into a hidden house overlapping the shops, Exit House
   button, energy stuck at 50% because sleep needed the bed) ===== */
let interactAction=null,aqView=false;
/* aquarium camera: drag left/right pans along the tank (with a slight orbit
   parallax), drag up/down lifts a little, pinch/wheel zooms. Reset on open. */
let aqPan=0,aqLift=0,aqZoom=7;
function openAquarium(){boatView=false;aqView=false; /* house tank removed with the house: list-only modal */
 renderAquarium();openModal('aquariumModal');}
function renderAquarium(){
 const list=(save.caught||[]).slice().reverse();
 $('aquariumSummary').innerHTML=list.length?
  'Swimming in your tank: <b>'+Math.min(12,list.length)+' fish</b> · total caught <b>'+save.total+'</b>':
  'Your tank is empty — catch a fish and it will live here.';
 $('aquariumList').innerHTML=list.length?list.slice(0,24).map(f=>
  '<div class="row"><div><b>'+fishIconHTML(f)+' '+f.name+'</b><small><span class="rarity r-'+
  f.rarity+'">'+f.rarity.toUpperCase()+'</span> · '+f.kg+' kg · <b style="color:#4ade80">'+fishUSDLabel(f)+'</b></small></div></div>').join(''):
  '<p style="text-align:center">No fish stored yet.</p>';}
function goHome(){
 if(npcDialogState){toast('💬 Selesaikan dialog dulu');return;}
 if(boatDrive.on){boatDrive.speed=0;gasHeld=false;brakeHeld=false;boatDrive.on=false;boatDrive.mode='deck';document.body.classList.remove('driving');} /* stranded recovery: Home always works */
 if(state!=='idle'){toast('🎣 Finish this cast first!');return;}
 closeModals();travelAnim=null;currentSpot='beach';save.spot='beach';persist();
 charGroup.position.set(3.6,groundY(3.6,-2.4),-2.4); /* beside fountain, never inside it */charHeading=Math.PI;povYaw=Math.PI;povPitch=-.04;
 charGroup.rotation.y=charHeading;refreshHUD();
 toast('🏠 Sunrise Meadow — shops around the plaza, windmill rest up the hill');}
const SLEEP_COOLDOWN_MS=3*60*1000; /* anti-spam: energy refill every 3 min */
function sleepCooldownLeft(){return Math.max(0,(save.sleepReadyAt||0)-Date.now());}
function fmtCountdown(ms){const sec=Math.ceil(ms/1000);
 return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}
function sleepInBed(){
 if(sleeping)return;
 const cd=sleepCooldownLeft();
 if(cd>0){toast('🛏️ Not sleepy yet — energy refill ready in '+fmtCountdown(cd));
  prompt('🛏️ Rest cooldown · '+fmtCountdown(cd)+' left');return;}
 if(boatDrive.on){toast('🛏️ Jump ashore first — rest at the windmill');return;}
 sleeping=true;joyVec.x=joyVec.y=joyVec.mag=0;moveVel.x=moveVel.z=0;
 /* refill NOW (not after the fade): energy can never read 50% after
    resting, even if the player taps through the fade */
 save.energy=100;save.sleeps=(save.sleeps||0)+1;
 save.sleepReadyAt=Date.now()+SLEEP_COOLDOWN_MS;
 envHour=7;envTimeMode='auto';persist();refreshHUD();
 $('sleepText').textContent='Resting at the windmill · energy → 100%';
 $('sleepFade').className='on';sfx.splash();
 setTimeout(()=>{
  $('sleepText').textContent='☀️ Energy fully restored.';
  setTimeout(()=>{$('sleepFade').className='';sleeping=false;joyVec.x=joyVec.y=joyVec.mag=0;
   toast('☀️ Rested at the windmill — energy 100%');refreshHUD();},650);
 },1100);}
/* NPC dialog pas akses toko (ACC Tuan 21 Dec): dialog dulu
   (Lanjut/Lewati), baru panel shop terbuka. */
let npcDialogState=null;
function showNpcDialog(action,openFn){
 const npc=npcForAction(action);
 if(!npc){openFn();return;}
 const lines=npcDialogLines(save,npc.key);persist();
 npcDialogState={npc,lines,idx:0,openFn};
 joyVec.x=joyVec.y=joyVec.mag=0;moveVel.x=moveVel.z=0;
 $('npcPortrait').textContent=npc.icon;
 $('npcPortrait').style.background='linear-gradient(145deg,'+npc.color+',#0b2537)';
 $('npcName').textContent=npc.name;
 $('npcRole').textContent=npc.role;
 renderNpcDialogLine();
 $('npcDialog').classList.add('on');
 if(typeof updateInteract==='function')updateInteract(0,true);}
function renderNpcDialogLine(){
 if(!npcDialogState)return;
 const{lines,idx}=npcDialogState;
 $('npcText').textContent=lines[idx];
 $('npcNext').textContent=idx>=lines.length-1?'Buka Toko ▶':'Lanjut ▶';
 $('npcDots').textContent=lines.map((_,i)=>i===idx?'●':'○').join(' ');}
function cancelNpcDialog(){npcDialogState=null;
 const d=$('npcDialog');if(d)d.classList.remove('on');}
function finishNpcDialog(){
 if(!npcDialogState)return;
 const openFn=npcDialogState.openFn;npcDialogState=null;
 $('npcDialog').classList.remove('on');openFn();}
function npcDialogNext(){
 if(!npcDialogState)return;
 if(npcDialogState.idx>=npcDialogState.lines.length-1)finishNpcDialog();
 else{npcDialogState.idx++;renderNpcDialogLine();}}
function doInteract(){
 if(npcDialogState){npcDialogNext();return;}
 if(typeof updateInteract==='function')updateInteract(0,true);
 if(!interactAction||sleeping)return;
 const a=interactAction;
 const openers={
  rodTent:()=>openShop('rod'),
  baitTent:()=>openShop('bait'),
  boatTent:()=>openBoatShop(),
  market:()=>{renderMarket();openModal('marketModal');},
  exchange:()=>{renderExchange();openModal('exchangeModal');},
  questBoard:()=>{renderQuests();openModal('questModal');}};
 if(openers[a])showNpcDialog(a,openers[a]);
 else if(a==='warung'){renderWarung();openModal('warungModal');}
 else if(a==='pearlGallery'){renderGallery();openModal('galleryModal');}
 else if(a==='enter'||a==='sleep')sleepInBed(); /* rest at windmill door: direct refill, no house */
 else if(a==='boatMode')toggleBoatMode();
 else if(a==='disembark')doJump();
}
$('interactBtn').addEventListener('click',()=>doInteract()); /* ProximityPrompt: E atau klik (dul 24 Dec) */
$('npcNext').addEventListener('click',npcDialogNext);
$('npcSkip').addEventListener('click',finishNpcDialog);
$('homeBtn').addEventListener('click',goHome);
/* Shop/quest interact points on the outer islands, in V5 local
   coords [lx,lz,act,label]; converted to world once at boot. */
const ISLAND_POIS=(()=>{
 const local={
  coral:[[-8.9,-4.3,'rodTent','Coral Dive · Rod Shop'],
   [-3.5,-7.1,'baitTent','Reef Bait & Lures'],
   [3.6,-7.1,'warung','Eat at Coral Cafe'],
   [8.9,-4.1,'exchange','Exchange · Coral Market'],
   [8.2,4.4,'questBoard','Daily Missions'],
   [0,-8.6,'pearlGallery','Pearl Gallery \u00b7 Fishdex']],
  deep:[[-9.5,-6.2,'rodTent','Deep Tackle · Rod Shop'],
   [-4.4,-8.8,'baitTent','Deep Bait & Lures'],
   [4.7,-9.1,'market','Sell Fish · Harbour Market'],
   [9.7,-6.1,'boatTent','Harbour Boats'],
   [8.6,5.2,'questBoard','Daily Missions']],
  golden:[[-7.7,-4.9,'rodTent','Gold Boutique · Rod Shop'],
   [7.7,-4.9,'market','Sell Fish · Gold Market'],
   [-10.1,2.5,'baitTent','Golden Bait & Lures'],
   [10.1,2.5,'boatTent','Luxury Yachts'],
   [-5.9,9.4,'questBoard','Daily Missions']]};
 const out=[];
 for(const isl of ISLANDS)for(const[lx,lz,act,label]of local[isl.key]||[]){
  const[wx,wz]=v5World(isl,lx,lz);
  out.push({x:wx,z:wz,r:5.0,act,label,isl:isl.key});}
 return out;})();
/* Radius generous (22 Dec): prompt must already show while walking up /
   standing between two shops; nearest POI wins, hysteresis below stops
   flicker when two shops are almost equidistant. */
const HOME_POIS=[
 {x:-12.8,z:-7.5,r:5.2,act:'rodTent',label:'Rod Shop'},
 {x:-7.2,z:-10.1,r:5.2,act:'baitTent',label:'Bait & Lures'},
 {x:6.3,z:-10.1,r:4.6,act:'market',label:'Sell Fish · Fish Market'},
 {x:8.5,z:-10.1,r:4.6,act:'warung',label:'Eat at Fish Market'},
 {x:12.8,z:-7.5,r:5.2,act:'boatTent',label:'Boat Yard'},
 {x:10.2,z:1.4,r:4.8,act:'questBoard',label:'Daily Missions'},
 {x:8.6,z:2.2,r:4.2,act:'questBoard',label:'Talk to Pak Tua'}];
let _interactT=0,_interactLabel=null,_interactPoi=null;
/* PC_PROMPT_CARD_START */
/* Prompt kartu PC gaya Roblox (Tuan 24 Dec): baris atas kecil nama
   NPC/tempat, baris bawah tebal aksi. HP tetap label tap lama. */
function pcPromptCard(act,label,npc){
 const place=String(label||'').split(' · ').pop().trim();
 const actions={rodTent:'Bicara / Buka Toko',baitTent:'Bicara / Buka Toko',
  boatTent:'Bicara / Buka Toko',market:'Bicara / Jual Ikan',
  exchange:'Bicara / Tukar Koin',questBoard:'Bicara / Lihat Misi',
  warung:'Makan / Pulihkan Energi',pearlGallery:'Lihat Koleksi Ikan',
  enter:'Istirahat / Isi Energi 100%'};
 if(act==='enter')return{title:'Windmill Rest',
  action:/ready in/.test(label)?label.split('·').pop().trim():actions.enter};
 if(act==='warung')return{title:place.replace(/^Eat at /,''),action:actions.warung};
 if(act==='pearlGallery')return{title:label,action:actions.pearlGallery};
 if(act==='questBoard')return{title:(npc?npc.short+' · ':'')+'Daily Missions',
  action:actions.questBoard};
 return{title:npc?npc.short+' · '+place:place,
  action:actions[act]||'Interaksi'};}
/* PC_PROMPT_CARD_END */
/* ProximityPrompt nempel di mesh toko (dul 24 Dec, referensi Roblox):
   kartu diproyeksikan dari titik POI toko tiap frame, bukan pill pojok
   / tengah layar. Hilang otomatis di luar radius (updateInteract). */
const _promptV=new THREE.Vector3();
function placeInteractPrompt(){
 const btn=$('interactBtn');
 if(!btn.classList.contains('on')||!_interactPoi)return;
 _promptV.set(_interactPoi.x,charGroup.position.y+2.3,_interactPoi.z).project(camera);
 if(_promptV.z>1||_promptV.z<-1){btn.style.left='50%';btn.style.top='57%';return;}
 const sx=(_promptV.x*.5+.5)*innerWidth, sy=(-_promptV.y*.5+.5)*innerHeight;
 btn.style.left=Math.min(Math.max(sx,110),innerWidth-110)+'px';
 btn.style.top=Math.min(Math.max(sy,70),innerHeight-90)+'px';}
function updateInteract(dt,force){
 if(!force){_interactT-=(dt||0);if(_interactT>0)return;}
 _interactT=.1; /* 10Hz: prompt latency imperceptible, zero per-frame DOM churn */
 const btn=$('interactBtn');
 if(!playing||sleeping||npcDialogState||document.querySelector('.modal.on')){
  if(_interactLabel!==''){btn.className='';_interactLabel='';}
  interactAction=null;_interactPoi=null;return;}
 const x=charGroup.position.x,z=charGroup.position.z;
 let action=null,label='',promptNpc=null,promptLabel='';
 if(boatDrive.on&&boatDrive.mode==='drive'){action=null;label='';_interactPoi=null;} /* no Anchor button: CAST anchors, E anchors on PC */
 else if(state==='idle'){
  let best=null,bd=1e9,prevD=1e9;
  for(const q of HOME_POIS.concat(ISLAND_POIS)){const d=Math.hypot(x-q.x,z-q.z);
   if(q===_interactPoi)prevD=d;
   if(d<q.r&&d<bd){bd=d;best=q;}}
  /* hysteresis: keep current shop until another is clearly closer,
     so standing between two shops never flickers/overlaps prompts */
  if(best&&_interactPoi&&_interactPoi!==best&&prevD<_interactPoi.r&&prevD<=bd+0.7)best=_interactPoi;
  _interactPoi=best;
  if(best&&best.isl&&!islandUnlocked(islandByKey(best.isl))){
   const li=islandByKey(best.isl);
   action=null;label='🔒 '+li.name+' locked · needs '+islandGateText(li)+
    ' (you Lv.'+save.level+')';}
  else if(best){action=best.act;promptNpc=npcForAction(best.act);promptLabel=best.label;
   label=promptNpc?'Bicara · '+promptNpc.short+' · '+best.label:best.label;}
  else if(Math.abs(x)<3.6&&z>-20.2&&z<-15.6){action='enter';const cd=sleepCooldownLeft();
   label=cd>0?'Windmill Rest · ready in '+fmtCountdown(cd):'Rest at Windmill · refill energy to 100%';
   promptLabel=label;}}
 interactAction=action;
 const cacheKey=label+'|'+(action?'card':'');
 if(cacheKey!==_interactLabel){_interactLabel=cacheKey;
  if(action){const card=pcPromptCard(action,promptLabel||label,promptNpc);
   btn.innerHTML='<span class="keycapE" aria-hidden="true">E</span>'+
    '<span class="pcPromptText"><span class="pcPromptTitle">'+card.title+
    '</span><span class="pcPromptAction">'+card.action+'</span></span>';}
  else btn.textContent=label;
  btn.className=(action||label.startsWith('🔒'))?'on':'';}}
/* ===== character creator (16 Dec): skin / hair / outfit / hat =====
   Choices persist in save.character and recolor Lewis by remapping the
   baked COLOR_0 vertex palette (skin/cream shirt/vest/khaki/boot/hair)
   while preserving per-vertex shading. The same choices draw the
   top-left avatar portrait + creator preview. */
/* 16 selectable characters (17 Dec sample sheet, Tuan: all selectable,
   identical to sample, NO skin/hair customization). Each entry carries
   its own skin/hair/outfit palette, hair mesh, hat, gear silhouette,
   height/bulk/head proportions -- built as real 3D attachments on the
   animated Lewis rig in setupLewis (buildCharacterParts). */
const CHARACTERS=[
 ['Henry','Bajak Laut','#8d5524','#17110c','#3a3f4a','#7a2e2e','#2e3440','#26221e','beanie','#b91c1c','short','none',.97,1,1,'char0'],
 ['Kapten Barbarossa','Bajak Laut','#e8b48c','#5a3a22','#f3e5cf','#b91c1c','#3a332c','#26221e','tricorn','#1f2430','beard','none',1.02,1.05,1,'char1'],
 ['Anne','Bajak Laut','#f2c49b','#d9a441','#fdf6ec','#17708a','#274b63','#6b4423','tricorn','#7a2e2e','long','none',.96,.95,1,'char2'],
 ['Skeleton','Bajak Laut','#e8e4d8','#e8e4d8','#2e3440','#1f2430','#2e3440','#17110c','tricorn','#17110c','short','none',.98,.9,1,'char3'],
 ['Sharky','Bajak Laut','#7fb3c8','#3a6b8a','#dbeafe','#2563eb','#1e3a5f','#26221e','beanie','#2563eb','short','none',.94,.95,1,'char4'],
 ['Mako','Bajak Laut','#9aa0a3','#3a3f4a','#4a4038','#5c4630','#33383e','#26221e','none','#5c4630','short','none',1.04,1.18,1,'char5']
].map((a,i)=>({id:i,name:a[0],style:a[1],skin:a[2],hair:a[3],shirt:a[4],vest:a[5],
 pants:a[6],boots:a[7],hat:a[8],hatColor:a[9],hairStyle:a[10],gear:a[11],
 scale:a[12],bulk:a[13],head:a[14],key:a[15]}));
const charDef=()=>CHARACTERS[charChoice().characterId];
/* Nickname registry (local simulation until the server lands):
   reserved words + existing player names cannot be duplicated. */
const RESERVED_NAMES=['admin','administrator','moderator','mod','system','server',
 'fishing battle','fishingbattle','strike harbor','strikeharbor','guest','player','npc','pak tua','official','support'];
const EXISTING_NAMES=['KaptenBudi','SintaLaut','RajaPancing','BimaWave','NelayanPro',
 'PutriOmbak','DimasStrike','RaraReef','GalihGold','TaniaTide'];
const normName=n=>String(n||'').trim().replace(/\s+/g,' ').toLowerCase();
function validateNickname(raw){
 const name=String(raw||'').trim().replace(/\s+/g,' ');
 if(name.length<3)return{ok:false,msg:'Nickname needs at least 3 characters.'};
 if(name.length>16)return{ok:false,msg:'Nickname max 16 characters.'};
 if(!/^[\p{L}\p{N} _]+$/u.test(name))
  return{ok:false,msg:'Letters, numbers, space and _ only.'};
 const key=normName(name);
 if(RESERVED_NAMES.includes(key))
  return{ok:false,msg:'"'+name+'" is reserved.',suggest:nameSuggestions(name)};
 if(EXISTING_NAMES.some(n=>normName(n)===key))
  return{ok:false,msg:'"'+name+'" is already taken.',suggest:nameSuggestions(name)};
 return{ok:true,name};}
function nameSuggestions(base){
 const clean=base.replace(/[^\p{L}\p{N} ]/gu,'').trim()||'Kapten';
 const taken=new Set([...RESERVED_NAMES,...EXISTING_NAMES.map(normName)]);
 const cands=[clean+'ID',clean+'07','Kapten '+clean,clean+'Laut',clean+'X',clean+'99'];
 const out=[];
 for(const c of cands){const t=c.slice(0,16).trim();
  if(t.length>=3&&!taken.has(normName(t))&&!out.includes(t))out.push(t);
  if(out.length>=3)break;}
 return out;}
function charChoice(){
 if(!save.character)save.character={name:'Rzk Mew',characterId:1};
 const c=save.character;
 if(c.characterId==null||c.characterId>=CHARACTERS.length)
  c.characterId=1; /* old 16-character saves -> Kapten Barbarossa */
 c.characterId=clamp(c.characterId|0,0,CHARACTERS.length-1);
 if(!c.name)c.name='Rzk Mew';
 return c;}
const _hexRgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
let _charSwapToken=0;
function applyCharacter(){
 const c=charChoice(),d=CHARACTERS[c.characterId];
 /* each pirate character is its own rigged GLB: swap the model live */
 try{if(typeof lewis!=='undefined'&&lewis&&lewis.userData.charId!==c.characterId
   &&typeof loadGLB==='function'){
  const tok=++_charSwapToken,id=c.characterId;
  loadGLB(d.key).then(g=>{if(g&&tok===_charSwapToken&&charChoice().characterId===id)
   setupCharacter(g,id);});}}catch(e){}
 drawAvatar($('avatarCanvas'));drawAvatar($('creatorCanvas'));
 const nm=$('profileName');if(nm)nm.textContent=c.name;
 const inp=$('creatorName');if(inp&&document.activeElement!==inp)inp.value=c.name;
 const sel=$('creatorSelName');
 if(sel)sel.textContent=(c.characterId+1)+' \u00b7 '+d.name+' \u2014 '+d.style;}
/* 3D character portraits (18 Dec): creator preview, HUD avatar and the
   character cards render the ACTUAL character GLB (same model/texture
   as in-game) at runtime -- no flat 2D substitute, no embedded portrait
   images (file stays under the 10MB single-file limit). Each character
   is rendered once (full body for the creator, bust for HUD/cards),
   cached as a dataURL image, and painted into the existing canvases. */
let thumbRenderer=null; /* shared offscreen renderer: portraits + fish/item thumbs */
const _portraitCache={},_portraitPending={};
let _portraitScene=null,_portraitCam=null;
function _portraitBG(g,W,H){
 const sky=g.createLinearGradient(0,0,0,H);
 sky.addColorStop(0,'#7dd3fc');sky.addColorStop(.62,'#bae6fd');sky.addColorStop(1,'#fef3c7');
 g.fillStyle=sky;g.fillRect(0,0,W,H);
 g.fillStyle='rgba(255,224,130,.95)';g.beginPath();g.arc(W*.82,H*.18,W*.09,0,7);g.fill();
 g.fillStyle='rgba(14,116,144,.55)';g.fillRect(0,H*.84,W,H*.16);}
function drawAvatar(cv,def){
 if(!cv||!cv.getContext)return;
 const d=def||charDef(),kind=cv.id==='creatorCanvas'?'full':'bust';
 const g=cv.getContext('2d');_portraitBG(g,cv.width,cv.height);
 const hit=_portraitCache[d.id],img=hit&&hit[kind];
 if(img&&img.complete&&img.naturalWidth)g.drawImage(img,0,0,cv.width,cv.height);
 else _ensurePortrait(d);}
function _ensurePortrait(d){
 /* loadGLB/renderer do not exist until boot finishes; the ready hook
    repaints, so an early call just leaves the sky background */
 if(!window.__ready||_portraitCache[d.id]||_portraitPending[d.id])return;
 _portraitPending[d.id]=true;
 _renderPortrait(d).catch(()=>{delete _portraitPending[d.id];});}
async function _renderPortrait(d){
 const gltf=await loadGLB(d.key);
 if(!gltf||!gltf.scene)throw new Error('portrait GLB failed: '+d.key);
 const root=gltf.scene;
 /* held props stripped exactly like setupCharacter: clean hands */
 const props=[];root.traverse(o=>{if(/^Weapon_/.test(o.name||''))props.push(o);});
 props.forEach(o=>{if(o.parent)o.parent.remove(o);});
 root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;
   o.frustumCulled=false;
   if(o.material){if('roughness' in o.material)o.material.roughness=.85;
    if('metalness' in o.material)o.material.metalness=0;}}});
 /* Idle pose, same as the character standing in-game */
 const idle=(gltf.animations||[]).find(c=>c.name==='Idle');
 if(idle){const mx=new THREE.AnimationMixer(root);
  mx.clipAction(idle).play();mx.update(.4);}
 root.position.set(0,0,0);root.rotation.y=0;root.scale.setScalar(1);
 root.updateMatrixWorld(true);
 const bb=new THREE.Box3().setFromObject(root);
 const size=bb.getSize(new THREE.Vector3()),ctr=bb.getCenter(new THREE.Vector3());
 if(!_portraitScene){
  _portraitScene=new THREE.Scene();
  _portraitCam=new THREE.PerspectiveCamera(28,1,.05,100);
  _portraitScene.add(new THREE.HemisphereLight(0xd8f4ff,0x1d5f7a,1.15));
  const key=new THREE.DirectionalLight(0xfff2d8,2.5);
  key.position.set(3,5,4);_portraitScene.add(key);
  const rim=new THREE.DirectionalLight(0x7dd3fc,1.3);
  rim.position.set(-4,2,-3);_portraitScene.add(rim);}
 if(!thumbRenderer){
  thumbRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  thumbRenderer.outputColorSpace=THREE.SRGBColorSpace;
  thumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;
  thumbRenderer.toneMappingExposure=1.12;}
 thumbRenderer.outputColorSpace=THREE.SRGBColorSpace;
 thumbRenderer.setClearColor(0x000000,0);
 thumbRenderer.setSize(360,360,false);
 _portraitScene.add(root);
 const tanF=Math.tan(_portraitCam.fov*Math.PI/360);
 const urls={};
 [['full',ctr.y,Math.max(size.y*1.06,size.x*1.15)],
  ['bust',bb.max.y-size.y*.23,Math.max(size.y*.5,size.x*.72)]].forEach(([kind,ty,fitH])=>{
  const dist=fitH/(2*tanF);
  _portraitCam.position.set(ctr.x+dist*.16,ty+fitH*.05,ctr.z+dist);
  _portraitCam.lookAt(ctr.x,ty,ctr.z);
  thumbRenderer.render(_portraitScene,_portraitCam);
  urls[kind]=thumbRenderer.domElement.toDataURL('image/png');});
 _portraitScene.remove(root);
 /* this parse is portrait-only: free its GPU geometry/textures */
 root.traverse(o=>{if(o.isMesh){if(o.geometry)o.geometry.dispose();
  (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{
   if(!m)return;if(m.map)m.map.dispose();m.dispose();});}});
 const entry={};
 _portraitCache[d.id]=entry;delete _portraitPending[d.id];
 Object.keys(urls).forEach(kind=>{const img=new Image();
  img.onload=()=>{ /* repaint every canvas showing this character */
   document.querySelectorAll('[data-portrait="'+d.id+'"]')
    .forEach(cv=>drawAvatar(cv,d));
   if(charChoice().characterId===d.id){
    drawAvatar($('avatarCanvas'));drawAvatar($('creatorCanvas'));}};
  img.src=urls[kind];entry[kind]=img;});}
let _curChar=null;
function buildCreatorOpts(){
 const c=charChoice(),wrap=$('creatorOpts');if(!wrap)return;
 const styleCol={'Bajak Laut':'#b91c1c'};
 let html='<div class="charGrid">';
 CHARACTERS.forEach(d=>{_curChar=d.id;
  html+='<button class="charCard'+(c.characterId===d.id?' on':'')+'" data-char="'+d.id+
   '" style="border-top:3px solid '+(styleCol[d.style]||'#b91c1c')+
   '" aria-label="Character '+(d.id+1)+' '+d.name+'">'+
   '<i><canvas class="charPortrait" data-portrait="'+d.id+'" width="120" height="120"></canvas><b>'+(d.id+1)+'</b></i>'+
   '<span>'+d.name+'</span></button>';
 });
 wrap.innerHTML=html+'</div>';
 wrap.querySelectorAll('[data-portrait]').forEach(cv=>drawAvatar(cv,CHARACTERS[+cv.dataset.portrait]));
 wrap.querySelectorAll('[data-char]').forEach(b=>b.addEventListener('click',()=>{
  charChoice().characterId=+b.dataset.char;persist();applyCharacter();buildCreatorOpts();}));}
let creatorPendingStart=false,creatorFromMenu=false;
function openCreator(opts){opts=opts||{};
 creatorPendingStart=!!opts.startAfter;
 creatorFromMenu=!!opts.fromMenu;
 buildCreatorOpts();applyCharacter();
 /* separate clean screen: START menu is hidden, never stacked under it */
 const ss=$('startScreen');if(ss)ss.style.display='none';
 const done=$('creatorDone');
 if(done)done.textContent=creatorPendingStart?'START PLAYING':'Done';
 const title=$('creatorTitle');
 if(title)title.textContent=creatorPendingStart?'Welcome, Angler':'Customize Character';
 $('creatorScreen').classList.add('on');checkNickname();
 const inp=$('creatorName');if(inp&&matchMedia('(pointer:fine)').matches)setTimeout(()=>{try{inp.focus();inp.select();}catch(e){}},60);}
function checkNickname(){
 const inp=$('creatorName'),st=$('nameStatus');if(!inp||!st)return{ok:true};
 const v=validateNickname(inp.value);
 if(v.ok){st.className='ok';st.textContent='Nickname available';}
 else{st.className='err';st.textContent=v.msg;
  (v.suggest||[]).forEach(sg=>{const b=document.createElement('button');
   b.className='sug';b.type='button';b.textContent=sg;
   b.addEventListener('click',()=>{inp.value=sg;
    inp.dispatchEvent(new Event('input',{bubbles:true}));});
   st.appendChild(document.createElement('br'));st.appendChild(b);});}
 return v;}
function closeCreator(){const v=checkNickname();
 if(!v.ok){toast('Nickname: '+v.msg);return;}
 charChoice().name=v.name;
 save.characterCreated=true;
 if(!save.account||save.account.name!==v.name)
  save.account={name:v.name,createdAt:(save.account&&save.account.createdAt)||Date.now()};
 persist();applyCharacter();
 $('creatorScreen').classList.remove('on');refreshHUD();
 if(creatorPendingStart){creatorPendingStart=false;creatorFromMenu=false;
  if(window.__enterFullscreen)window.__enterFullscreen();
  window.__startGame();}
 else if(creatorFromMenu){creatorFromMenu=false;
  const ss=$('startScreen');if(ss&&!playing)ss.style.display='';}}

/* ===== v5 hotbar + inventory ===== */
if(save.rodEquipped==null)save.rodEquipped=true;
function applyRodEquip(){
 const on=save.rodEquipped!==false;
 /* CAST only when rod equipped; no rod -> JUMP grows big like CAST */
 document.body.classList.toggle('noRod',!on);
 const driving=boatDrive.on&&boatDrive.mode==='drive';
 rodGroup.visible=on&&!driving; /* driving: both hands on the helm wheel */
 if(!on){bobber.visible=false;line.visible=false;}
 else if((state==='idle'||state==='power')&&!driving){bobber.visible=true;line.visible=true;}
 refreshHotbar();}
/* Customizable hotbar: slot 5 (index 4) is always the Bag/inventory.
   Other slots hold any HOTBAR_ITEMS entry, swapped from inside the Bag,
   persisted in save.hotbar. */
/* Quest lives in the top-right HUD (#questHudBtn), not in the hotbar.
   Slot 6 defaults to Empty and stays customizable from the Bag. Old
   saves with 'quest' in the hotbar normalize to the slot default. */
const HOTBAR_DEFAULT=['rod','bait','fish','boat','bag','cook']; /* Cook always 1 tap: food recovery anywhere */
const UICONS={rod:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20C9 12 14 6 20.5 3.5"/><path d="M20.5 3.5V11"/><circle cx="20.5" cy="13.2" r="1.3"/><path d="M4 20l3.2-1.2"/></svg>',hook:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.6" r="1.9"/><path d="M12 6.5V16a4.2 4.2 0 0 1-8.4 0"/><path d="M3.6 16l-1-2.6M3.6 16l2.7-.7"/></svg>',fish:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c2.8-3.9 6.8-6 10.8-6 2.6 0 4.8 2 7.2 6-2.4 4-4.6 6-7.2 6C9.8 18 5.8 15.9 3 12z"/><circle cx="16.6" cy="10.4" r=".9" fill="currentColor" stroke="none"/></svg>',boat:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 16h17l-2.2 4H6z"/><path d="M12 16V4.5"/><path d="M12 5l6 7.5h-6"/><path d="M12 8.5 7.5 13H12"/></svg>',bag:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1.1 12H7.1L6 8z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/></svg>',map:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z"/><path d="M9 4v14M15 6v14"/></svg>',tent:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 3 20h18L12 4z"/><path d="M12 12.5 8.2 20h7.6L12 12.5z"/></svg>',ship:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 16h17l-2.2 4H6z"/><path d="M7 16v-4h7l3 4"/><path d="M10 12V8h4v4"/></svg>',book:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 18V4.5"/><path d="M9 8c1.6-1.7 3.6-2.4 5.6-2"/></svg>',store:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10 6 4.5h12L19.5 10"/><path d="M4.5 10a2.6 2.6 0 0 0 5 0 2.6 2.6 0 0 0 5 0 2.6 2.6 0 0 0 5 0"/><path d="M6 12.5V20h12v-7.5"/><path d="M10 20v-5h4v5"/></svg>',trophy:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 5.5H4a3 3 0 0 0 3.2 4M17 5.5h3a3 3 0 0 1-3.2 4"/><path d="M12 14v3M8.5 20h7M12 17l-1.6 3h3.2z"/></svg>',pin:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 12 3.5 6.5 6.5 0 0 1 18.5 10C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.4"/></svg>',waves:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.6 3-1.6"/><path d="M3 19c2.5-2 5-2 7.5 0s5 2 7.5 0 3-1.6 3-1.6"/><path d="M7 10c2-2.8 4.8-4.2 7.6-4.2 1.8 0 3.4 1.4 5 4.2-1.6 2.8-3.2 4.2-5 4.2C11.8 14.2 9 12.8 7 10z"/></svg>',flag:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4"/><path d="M6 5h11l-2.6 3.5L17 12H6"/></svg>',flame:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5c.8 3.2-.6 5-2.2 6.8C8.4 11.9 7 13.3 7 15.4A5 5 0 0 0 17 15.4c0-1.7-.7-3-1.6-4.2-.5 1-1.2 1.7-2.2 2.2.4-3.4-.2-6.8-1.2-9.9z"/></svg>',home:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 9.5V20h11V9.5"/><path d="M10 20v-5h4v5"/></svg>',plus:'<svg class="uicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6v12M6 12h12"/></svg>'};
const HOTBAR_ITEMS={
 rod:{icon:UICONS.rod,label:'Rod'},bait:{icon:UICONS.hook,label:'Bait'},fish:{icon:UICONS.fish,label:'Fish'},
 boat:{icon:UICONS.boat,label:'Boat'},bag:{icon:UICONS.bag,label:'Bag'},
 map:{icon:UICONS.map,label:'Map'},shop:{icon:UICONS.tent,label:'Shop'},boatshop:{icon:UICONS.ship,label:'Boats'},
 gallery:{icon:UICONS.book,label:'Fishdex'},market:{icon:UICONS.store,label:'Market'},ranking:{icon:UICONS.trophy,label:'Ranking'},
 spots:{icon:UICONS.pin,label:'Spots'},aquarium:{icon:UICONS.waves,label:'Aquarium'},race:{icon:UICONS.flag,label:'Race'},
 cook:{icon:UICONS.flame,label:'Cook'},home:{icon:UICONS.home,label:'Home'},empty:{icon:UICONS.plus,label:'Empty'}};
let hotbarPickSlot=null,hotbarPickItem=null;
function normalizeHotbar(){
 if(Array.isArray(save.hotbar)&&save.hotbar[5]==='empty'&&!save._cookHotbarMigrated){
  save.hotbar[5]='cook';save._cookHotbarMigrated=true;}
 let h=Array.isArray(save.hotbar)?save.hotbar.slice(0,6):[];
 h=HOTBAR_DEFAULT.map((d,i)=>HOTBAR_ITEMS[h[i]]&&h[i]!=='bag'?h[i]:d);
 h[4]='bag';
 const seen=new Set(['bag']);
 h=h.map((k,i)=>{if(i===4||k==='empty')return k;
  if(seen.has(k))return seen.has(HOTBAR_DEFAULT[i])?'empty':HOTBAR_DEFAULT[i];
  seen.add(k);return k;});
 save.hotbar=h;return h;}
function hotbarSlotView(key){
 const bait=currentBait(),latest=(save.caught||[])[(save.caught||[]).length-1];
 if(key==='rod')return{iconHTML:UICONS.rod,
  label:save.rodEquipped===false?'Rod Off':'Rod Lv.'+save.rod,badge:'',
  cls:save.rodEquipped===false?' off':' sel'};
 if(key==='bait')return{iconHTML:baitThumbHTML(bait.key),
  label:bait.name.replace('Earthworm','Worm').split(' ')[0],
  badge:BETA_MODE?'∞':(bait.key==='worm'?'∞':(save.bait[bait.key]||0)),cls:' sel'};
 if(key==='fish'){const tmp=document.createElement('i');applyFishIcon(tmp,latest);
  return{iconHTML:latest?tmp.innerHTML:UICONS.fish,label:latest?latest.kg+' kg':'No Fish',
   badge:(save.caught||[]).length||'',
   cls:latest&&latest.rarity==='Legendary'?' sel':''};}
 if(key==='boat')return{iconHTML:UICONS.boat,label:'Boat Lv.'+save.boat,badge:'',cls:''};
 const m=HOTBAR_ITEMS[key]||HOTBAR_ITEMS.empty;
 return{iconHTML:m.icon,label:m.label,badge:'',cls:key==='bag'?' bagSlot':''};}
let _hotbarSig='';
function refreshHotbar(){
 const bar=$('hotbar');if(!bar)return;
 const h=normalizeHotbar();
 const views=h.map(key=>hotbarSlotView(key));
 const sig=h.join(',')+'|'+views.map(v=>v.label+v.badge+v.cls+(v.iconHTML?v.iconHTML.length:0)).join('|');
 if(sig===_hotbarSig&&bar.children.length)return;_hotbarSig=sig;
 bar.innerHTML=h.map((key,i)=>{const v=views[i];
  return '<button class="slot'+v.cls+'" data-hotbar-slot="'+i+'" data-hotbar-item="'+key+
   '" aria-label="'+(HOTBAR_ITEMS[key]?HOTBAR_ITEMS[key].label:key)+'"><i>'+v.iconHTML+
   '</i><span>'+v.label+'</span><b>'+v.badge+'</b></button>';}).join('');
 bar.querySelectorAll('[data-hotbar-slot]').forEach(el=>
  el.addEventListener('click',()=>hotbarAction(el.dataset.hotbarItem)));}
function hotbarAction(key){
 if(npcDialogState)return;
 if(key==='bag'){renderInventory();openModal('inventoryModal');return;}
 if(key==='empty'){renderInventory();openModal('inventoryModal');
  toast('🎒 Empty slot — tap it above, then tap an item');return;}
 if(key==='rod'){
  if(state!=='idle'){toast('🎣 Finish this cast before unequipping');return;}
  save.rodEquipped=save.rodEquipped===false;persist();applyRodEquip();
  toast(save.rodEquipped?'🎣 Rod equipped':'🎣 Rod unequipped — tap slot or CAST to equip');return;}
 if(key==='bait'){
  if(state!=='idle'){toast('🎣 Finish this cast before switching bait');return;}
  const owned=BETA_MODE?BAITS.slice():BAITS.filter(b=>b.key==='worm'||(save.bait[b.key]||0)>0);
  if(owned.length<2){showNpcDialog('baitTent',()=>openShop('bait'));
   toast('🎣 Buy more bait in the Bait & Lures shop');return;}
  const i=owned.findIndex(b=>b.key===save.baitEquipped);
  const next=owned[(i+1)%owned.length];save.baitEquipped=next.key;persist();
  paintBait();refreshHUD();refreshHotbar();toast('Bait: '+next.name);return;}
 if(key==='fish'){/* equip/hold the latest caught fish in both hands.
    No Fishdex popup here — Fishdex is the top-right HUD icon. */
  if(state!=='idle'){toast('🎣 Finish this cast first!');return;}
  if(showcase.on&&showcase.hold){endShowcase(true);
   toast('🐟 Fish put away');prompt('Hold CAST to fish 🎣');return;}
  const latest=(save.caught||[])[(save.caught||[]).length-1];
  if(!latest){toast('🐟 No fish yet — catch one first!');return;}
  const spF=SPECIES.find(x=>x.key===latest.key)||SPECIES[0];
  lastCatch={sp:spF,kg:latest.kg,coins:latest.coins||0};
  startShowcase(true);
  toast('🐟 Holding '+latest.name+' · '+latest.kg+' kg — tap Fish again to put away');
  return;}
 if(key==='boat'){
  if(boatDrive.on){toast('⚓ On deck · JUMP at the edge to go ashore');return;}
  spawnBoatNearPlayer();return;} /* spawn only: boarding is a free jump, no snap */
 if(key==='map'){openMap();return;}
 if(key==='shop'){showNpcDialog(shopView==='rod'?'rodTent':'baitTent',()=>openShop(shopView));return;}
 if(key==='boatshop'){showNpcDialog('boatTent',openBoatShop);return;}
 if(key==='gallery'){renderGallery();openModal('galleryModal');return;}
 if(key==='market'){showNpcDialog('market',()=>{renderMarket();openModal('marketModal');});return;}
 if(key==='ranking'){renderBoard();openModal('boardModal');return;}
 if(key==='spots'){renderSpots();openModal('spotModal');return;}
 if(key==='aquarium'){openAquarium();return;}
 if(key==='race'){startRace();return;}
 if(key==='cook'){renderWarung();openModal('warungModal');return;}
 if(key==='home'){goHome();return;}}
function setHotbarSlot(i,key){
 if(i===4||key==='bag'||!HOTBAR_ITEMS[key])return;
 const h=normalizeHotbar(),old=h[i],j=h.indexOf(key);
 if(j>=0&&j!==i)h[j]=old;
 h[i]=key;save.hotbar=h;persist();
 hotbarPickSlot=null;hotbarPickItem=null;
 refreshHotbar();renderHotbarEditor();
 toast('🎒 Slot '+(i+1)+' → '+HOTBAR_ITEMS[key].label+' (saved)');}
/* ===== Inventory: ONLY owned items in fixed grid boxes =====
   Caught fish + owned rods + owned bait + owned boats. Nothing
   unowned/locked is listed. Drag the item itself between fixed
   boxes (bag grid <-> bag grid, bag -> hotbar, hotbar <-> hotbar,
   hotbar -> bag clears the slot). Layout persists in save.invGrid
   + save.hotbar. Tap (no drag) equips rod/bait/boat. */
function ownedInvItems(){
 const items=new Map();
 const rodTiers=new Set(BETA_MODE?RODS.map(r=>r.tier):[...(save.ownedRods||[]),save.rod]);
 RODS.filter(r=>rodTiers.has(r.tier)).forEach(r=>items.set('rod:'+r.tier,
  {id:'rod:'+r.tier,kind:'rod',label:r.name.replace(' Rod',''),sub:(save.rod===r.tier?'Equipped · ':(!rodUnlocked(r)?'🔒 Lv.'+r.reqLevel+' · ':''))+r.spec+' specialist +'+Math.round(r.specBonus*100)+'%',
   iconHTML:rodThumbHTML(r.tier),sel:save.rod===r.tier}));
 BAITS.filter(b=>(save.bait[b.key]||0)>0).forEach(b=>items.set('bait:'+b.key,
  {id:'bait:'+b.key,kind:'bait',label:b.name,sub:save.baitEquipped===b.key?'Equipped':(BETA_MODE?'× ∞':'× '+(save.bait[b.key]||0)),
   iconHTML:baitThumbHTML(b.key),sel:save.baitEquipped===b.key}));
 const boatTiers=new Set(BETA_MODE?BOATS.map(b=>b.tier):[...(save.ownedBoats||[]),save.boat]);
 BOATS.filter(b=>boatTiers.has(b.tier)).forEach(b=>items.set('boat:'+b.tier,
  {id:'boat:'+b.tier,kind:'boat',label:b.name,sub:save.boat===b.tier?'Sailing':'Boat Lv.'+b.tier,
   iconHTML:UICONS.boat,sel:save.boat===b.tier}));
 (save.caught||[]).forEach((f,i)=>{if(!f.id)f.id='c'+i+'-'+Math.random().toString(36).slice(2,8);
  items.set('fish:'+f.id,{id:'fish:'+f.id,kind:'fish',label:f.name,
   sub:f.kg+' kg · '+f.rarity,iconHTML:fishIconHTML(f)||UICONS.fish,sel:false});});
 if(BETA_MODE){/* testing: every species (incl. Boss) tryable from the bag,
   synthetic entries — save/collection/economy untouched */
  const caughtKeys=new Set((save.caught||[]).map(f=>f.key));
  ALL_FISH().forEach(sp=>{if(caughtKeys.has(sp.key))return;
   const kg=+(((sp.kg[0]+sp.kg[1])/2)).toFixed(1);
   items.set('fish:test-'+sp.key,{id:'fish:test-'+sp.key,kind:'fish',label:sp.name,
    sub:kg+' kg · '+sp.rarity+' · TEST',iconHTML:fishIconHTML({key:sp.key})||UICONS.fish,sel:false});});}
 return items;}
function normalizeInvGrid(){
 const owned=ownedInvItems();
 const boxes=Math.max(24,Math.ceil(owned.size/6)*6);
 let g=Array.isArray(save.invGrid)?save.invGrid.slice(0,boxes):[];
 while(g.length<boxes)g.push(null);
 const seen=new Set();
 g=g.map(id=>{if(id&&owned.has(id)&&!seen.has(id)){seen.add(id);return id;}return null;});
 owned.forEach((_,id)=>{if(!seen.has(id)){const i=g.indexOf(null);if(i>=0)g[i]=id;seen.add(id);}});
 save.invGrid=g;return g;}
function equipInvItem(id){
 const [kind,val]=String(id).split(/:(.+)/);
 if(kind==='rod'){const r=RODS[+val-1];if(!r)return null;
  if(!rodUnlocked(r)){toast('🔒 '+r.name+' unlocks at Level '+r.reqLevel);return null;}
  save.rod=r.tier;save.rodEquipped=true;persist();paintRod();applyRodEquip();refreshHUD();tutorialEvent('rod');
  toast('🎣 '+r.name+' equipped');return 'rod';}
 if(kind==='bait'){const b=BAITS.find(x=>x.key===val);if(!b)return null;
  save.baitEquipped=b.key;if(BETA_MODE)save.bait[b.key]=999;persist();paintBait();refreshHUD();tutorialEvent('bait');
  toast(b.name+' equipped');return 'bait';}
 if(kind==='boat'){const b=BOATS[+val-1];if(!b)return null;
  save.boat=b.tier;persist();boatDrive.spawned=true;buildBoat();buildDisplayBoat(save.boat);tutorialEvent('boat');
  if(boat)boat.visible=true;refreshHUD();toast(b.emoji+' '+b.name+' equipped');return 'boat';}
 if(kind==='fish'){const f=(save.caught||[]).find(x=>'fish:'+x.id===id);
  const sp=f?SPECIES.find(x=>x.key===f.key):
   ALL_FISH().find(x=>'fish:test-'+x.key===id);
  if(sp){const kg=f?f.kg:+(((sp.kg[0]+sp.kg[1])/2)).toFixed(1);
   lastCatch={sp,kg,coins:f?(f.coins||0):sp.coins};
   closeModals();startShowcase(true); /* tap fish = hold it, try any species */
   toast('🐟 Holding '+sp.name+' · '+kg+' kg'+(f?'':' · TEST'));}
  return 'fish';}
 return null;}
function dragItemHTML(it,source,extra){
 return '<div class="dragItem'+(it.sel?' sel':'')+'" data-drag-source="'+source+'" data-drag-id="'+it.id+'" '+(extra||'')+
  ' role="button" aria-label="'+it.label+'"><i>'+it.iconHTML+'</i><span>'+it.label+'</span><small>'+it.sub+'</small></div>';}
function renderHotbarEditor(){
 const ed=$('hotbarEditor');if(!ed)return;
 const h=normalizeHotbar();
 ed.innerHTML=h.map((key,i)=>{
  if(key==='empty')return '<div class="hbSlot emptyBox" data-drop-hotbar="'+i+'"><small>'+(i+1)+'</small></div>';
  const v=hotbarSlotView(key);
  const item={id:key,kind:key,label:v.label,sub:'',iconHTML:v.iconHTML,sel:key==='bag'};
  return '<div class="hbSlot'+(i===4?' bagSlot':'')+'" data-drop-hotbar="'+i+'"><small>'+(i+1)+'</small>'+
   (i===4?'<div class="dragItem sel" aria-label="Bag"><i>'+v.iconHTML+'</i><span>'+v.label+'</span></div>'
         :dragItemHTML(item,'hotbar','data-drag-slot="'+i+'"'))+'</div>';}).join('');
 attachDragItems(ed);}
function renderInventoryGrid(){
 const grid=$('invGridBoxes');if(!grid)return;
 const owned=ownedInvItems(),g=normalizeInvGrid();
 grid.innerHTML=g.map((id,i)=>'<div class="invBox" data-drop-inv="'+i+'">'+
  (id&&owned.has(id)?dragItemHTML(owned.get(id),'inv','data-drag-box="'+i+'"'):'')+'</div>').join('');
 attachDragItems(grid);}
let dragState=null;
function attachDragItems(root){
 root.querySelectorAll('.dragItem[data-drag-source]').forEach(el=>{
  el.addEventListener('pointerdown',e=>{
   if(e.button!=null&&e.button!==0)return;
   dragState={el,source:el.dataset.dragSource,id:el.dataset.dragId,
    slot:el.dataset.dragSlot!=null?+el.dataset.dragSlot:null,
    box:el.dataset.dragBox!=null?+el.dataset.dragBox:null,
    x0:e.clientX,y0:e.clientY,moved:false,ghost:null,target:null};
   try{el.setPointerCapture(e.pointerId);}catch(_){}});});}
document.addEventListener('pointermove',e=>{
 const d=dragState;if(!d)return;
 if(!d.moved&&Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<8)return;
 if(!d.moved){d.moved=true;d.el.classList.add('dragging');
  d.ghost=d.el.cloneNode(true);d.ghost.className='dragItem dragGhost';
  const r=d.el.getBoundingClientRect();d.ghost.style.width=r.width+'px';d.ghost.style.height=r.height+'px';
  document.body.appendChild(d.ghost);}
 d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
 d.ghost.style.display='none';
 const under=document.elementFromPoint(e.clientX,e.clientY);
 d.ghost.style.display='';
 const box=under&&under.closest?under.closest('[data-drop-inv],[data-drop-hotbar]'):null;
 if(d.target&&d.target!==box)d.target.classList.remove('dropTarget');
 d.target=box;if(box)box.classList.add('dropTarget');
 e.preventDefault();},{passive:false});
document.addEventListener('pointerup',e=>{
 const d=dragState;if(!d)return;dragState=null;
 if(d.ghost)d.ghost.remove();
 if(d.target)d.target.classList.remove('dropTarget');
 d.el.classList.remove('dragging');
 if(!d.moved){ /* tap = equip (bag items) */
  if(d.source==='inv'){equipInvItem(d.id);renderInventory();}
  return;}
 const t=d.target;if(!t)return;
 const toInv=t.dataset.dropInv!=null?+t.dataset.dropInv:null;
 const toHot=t.dataset.dropHotbar!=null?+t.dataset.dropHotbar:null;
 if(d.source==='inv'&&toInv!=null&&toInv!==d.box){
  const g=normalizeInvGrid();const tmp=g[toInv];g[toInv]=g[d.box];g[d.box]=tmp;
  save.invGrid=g;persist();toast('🎒 Moved (saved)');}
 else if(d.source==='inv'&&toHot!=null&&toHot!==4){
  const cat=equipInvItem(d.id);if(cat)setHotbarSlot(toHot,cat);}
 else if(d.source==='hotbar'&&toHot!=null&&toHot!==4&&toHot!==d.slot){
  const h=normalizeHotbar();const tmp=h[toHot];h[toHot]=h[d.slot];h[d.slot]=tmp;
  save.hotbar=h;persist();refreshHotbar();toast('🎒 Hotbar swapped (saved)');}
 else if(d.source==='hotbar'&&toInv!=null){
  const h=normalizeHotbar();h[d.slot]='empty';save.hotbar=h;persist();refreshHotbar();
  toast('🎒 Slot '+(d.slot+1)+' emptied (saved)');}
 renderInventory();});
document.addEventListener('pointercancel',()=>{
 const d=dragState;if(!d)return;dragState=null;
 if(d.ghost)d.ghost.remove();
 if(d.target)d.target.classList.remove('dropTarget');
 d.el.classList.remove('dragging');});
function renderInventory(){
 renderHotbarEditor();renderInventoryGrid();
 const li=levelInfo(),bestKg=(save.caught||[]).length?Math.max.apply(null,save.caught.map(f=>f.kg||0)):0;
 $('invSummary').innerHTML='⭐ <b>Level '+li.level+'</b> · '+li.xp+'/'+li.need+' XP '+
  '<span class="xpBar big"><i style="width:'+li.pct+'%"></i></span><br>'+
  (BETA_MODE?'<b style="color:#f59e0b">BETA — prices FREE'+(ROD_TEMP_UNLOCK_ALL?', ALL RODS TEMP UNLOCKED':', rods unlock by level')+'</b><br>':'')+
  '🪙 <b>'+fmtCoins(save.coins)+'</b> <small>('+coinsUSDLabel(save.coins)+')</small> · 💵 fish value <b style="color:#4ade80">'+
  formatUSD((save.caught||[]).reduce((sum,f)=>sum+fishUSDValue(f),0))+'</b> <small>('+USD_CONVERSION_LABEL+')</small><br>'+
  '⚡ <b>'+Math.round(save.energy==null?100:save.energy)+'%</b> · 🎣 casts <b>'+li.casts+
  '</b> · 🐟 catches <b>'+li.catches+'</b> · 🏆 best <b>'+(bestKg?bestKg.toFixed(1)+'kg':'—')+
  '</b> · 📜 quests <b>'+li.quests+'</b> · total XP <b>'+li.totalXp+'</b><br>'+
  '🖼️ collection <b>'+collectionInfo().owned+'/'+collectionInfo().total+' species</b>';}
$('bagBtn').addEventListener('click',()=>{renderInventory();openModal('inventoryModal');});
$('questHudBtn').addEventListener('click',()=>showNpcDialog('questBoard',()=>{renderQuests();openModal('questModal');}));
$('fishdexHudBtn').addEventListener('click',()=>{renderGallery();openModal('galleryModal');}); /* Fishdex top-right with Quest */
/* Layout 3 Premium: profile avatar + quest card + character creator */
$('questCard').addEventListener('click',()=>showNpcDialog('questBoard',()=>{renderQuests();openModal('questModal');}));
$('profileCard').addEventListener('click',()=>openCreator({}));
{const _cb=$('customizeBtn');if(_cb)_cb.addEventListener('click',()=>openCreator({fromMenu:true}));}
$('creatorDone').addEventListener('click',closeCreator);
$('creatorRandom').addEventListener('click',()=>{const c=charChoice();
 c.characterId=Math.floor(Math.random()*CHARACTERS.length);
 persist();applyCharacter();buildCreatorOpts();
 toast('Character: '+CHARACTERS[c.characterId].name);});
$('creatorName').addEventListener('input',e=>{
 const v=checkNickname();
 if(v.ok){charChoice().name=v.name;persist();
  const pn=$('profileName');if(pn)pn.textContent=v.name;}});
applyCharacter();
/* ===== global chat (local simulated messages until the server) =====
   Left-middle collapsible bubble above the joystick; panel opens to
   the right of the bubble so the centre view stays clean. */
const CHAT_SIM=[
 {name:'KaptenBudi',text:'Ada yang udah dapet ikan Epic hari ini?'},
 {name:'SintaLaut',text:'Di Coral Island ikannya gede-gede!'},
 {name:'RajaPancing',text:'Boss event bentar lagi, siap-siap ke laut dalam'},
 {name:'PutriOmbak',text:'Umpan glow ampuh banget buat malam hari'},
 {name:'BimaWave',text:'Kapal tier 2 enak, jalannya kenceng'}];
let chatSimIdx=0;
function chatAdd(name,text,cls){
 const box=$('chatMsgs');if(!box)return;
 const d=document.createElement('div');
 d.className='chatMsg'+(cls?' '+cls:'');
 if(name){const b=document.createElement('b');b.textContent=name+': ';
  d.appendChild(b);}
 d.appendChild(document.createTextNode(text));
 box.appendChild(d);
 while(box.children.length>40)box.removeChild(box.firstChild);
 box.scrollTop=box.scrollHeight;}
chatAdd(null,'Welcome to Island Chat.','sys');
CHAT_SIM.slice(0,3).forEach(m=>chatAdd(m.name,m.text));
chatSimIdx=3;
function chatToggle(open){
 const panel=$('chatPanel');
 const on=open==null?!panel.classList.contains('on'):open;
 panel.classList.toggle('on',on);
 if(on){$('chatDot').classList.remove('on');
  const box=$('chatMsgs');box.scrollTop=box.scrollHeight;}}
$('chatBubble').addEventListener('click',()=>chatToggle());
$('chatClose').addEventListener('click',()=>chatToggle(false));
function chatSend(){
 const inp=$('chatInput'),text=inp.value.trim();if(!text)return;
 chatAdd(charChoice().name,text,'me');inp.value='';
 setTimeout(()=>{if(typeof MP!=='undefined'&&MP.online)return;const m=CHAT_SIM[chatSimIdx++%CHAT_SIM.length];
  chatAdd(m.name,m.text);
  if(!$('chatPanel').classList.contains('on'))
   $('chatDot').classList.add('on');},1400+Math.random()*1600);}
$('chatSend').addEventListener('click',()=>chatSend());
$('chatInput').addEventListener('keydown',e=>{
 if(e.key==='Enter')chatSend();e.stopPropagation();});
setInterval(()=>{if(!playing||document.hidden||(typeof MP!=='undefined'&&MP.online))return;
 const m=CHAT_SIM[chatSimIdx++%CHAT_SIM.length];
 chatAdd(m.name,m.text);
 if(!$('chatPanel').classList.contains('on'))
  $('chatDot').classList.add('on');},55000);
$('mapBtn').addEventListener('click',openMap);
document.querySelectorAll('[data-mapkey]').forEach(el=>el.addEventListener('click',e=>{e.stopPropagation();const isl=MAP_ISLANDS.find(i=>i.key===el.dataset.mapkey);if(isl)mapIslandInfo(isl);}));
$('neonMap').addEventListener('click',e=>{if(e.target.closest('[data-mapkey],[data-close]'))return;const r=e.currentTarget.getBoundingClientRect();const mx=(e.clientX-r.left)/r.width*950,my=(e.clientY-r.top)/r.height*590;let best=null,bd=1e9;MAP_ISLANDS.forEach(isl=>{const d=Math.hypot(mx-isl.sx,my-isl.sy);if(d<bd){bd=d;best=isl;}});if(best&&bd<150)mapIslandInfo(best);});
document.querySelectorAll('.invNav').forEach(b=>b.addEventListener('click',()=>{
 $('inventoryModal').classList.remove('on');},true));
/* Navigation buoys sitting in the sea: the hull must never spawn
   on top of them. (Decorative sailboats deleted 17 Dec per Tuan.) */
function seaProps(){
 return [[-17,22,2],[16,36,2],[38,58,2],[62,88,2]]; /* toward Coral dock 90.5,124 */}
/* Whole-hull clearance (17 Dec, Tuan: boat only spawns in EMPTY sea,
   never overlapping anything): sample the full oriented hull
   footprint -- bow, stern and both rails, with margin -- and require
   every sample to be open seawater: not pier/deck/dock/land, clear
   of island discs, lighthouse, solid buildings, sea props and the
   player. The old centre-point check let the 11-unit hull extend
   back over the pier end and its crates. */
function hullClearAt(cx,cz,h,px,pz,props){
 const halfLen=currentBoat().scale/2+.7,halfBeam=boatCfg().rx+.65;
 const ch=Math.cos(h),sh=Math.sin(h);
 for(let lz=-halfLen;lz<=halfLen+.01;lz+=1.1)
  for(const lx of[-halfBeam,0,halfBeam]){
   const x=cx+lx*ch+lz*sh,z=cz-lx*sh+lz*ch;
   if(x<-172||x>157||z<-54||z>210)return false;
   if(onPier(x,z)||onDeckSurface(x,z))return false;
   if(Math.hypot(x-px,z-pz)<1.4)return false; /* not on the player */
     for(const isl of ISLANDS)
    if(onIslandLand(isl,x,z)||onIslandDock(isl,x,z)||
       islandDist(isl,x,z)<isl.r+.8)return false;
   if(solidDist(x,z)<.25)return false; /* solid buildings */
   for(const[ox,oz,orad]of OBSTACLES)
    if(Math.hypot(x-ox,z-oz)<orad+.3)return false;
   for(const[ox,oz,orad]of props)
    if(Math.hypot(x-ox,z-oz)<orad)return false;
   if(waterDepthAt(x,z)<.38)return false;} /* floats, never beached */
 return true;}
function spawnBoatNearPlayer(){
 if(!boat){toast('⛵ Boat is still loading…');return false;}
 if(insideHouse(charGroup.position.x,charGroup.position.z)){
  toast('⛵ Go outside first — boat spawns at the shoreline');return false;}
 if(state!=='idle'){toast('🎣 Finish this cast first!');return false;}
 const px=charGroup.position.x,pz=charGroup.position.z,props=seaProps();
 /* Spawn ANYWHERE in the seawater adjacent to the player (17 Dec):
    search rings around the character for the nearest EMPTY-sea spot
    -- home beach, pier (either side), boardwalk, or any side of any
    island. Several headings are tried per spot (bow away from the
    player preferred, then angled/parallel, e.g. alongside the pier)
    and the WHOLE hull must clear everything. No unchecked fallback:
    if no empty sea is in reach, say so instead of overlapping. */
 let bx=null,bz=null,heading=0,bestScore=1e9;
 for(let ring=4.5;ring<=34;ring+=1.5){
  if(bx!=null&&ring>bestScore+4)break;
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2;
   const cx=px+Math.cos(a)*ring,cz=pz+Math.sin(a)*ring;
   if(cx<-165||cx>155||cz<-52||cz>205)continue;
   if(onPier(cx,cz)||onDeckSurface(cx,cz))continue;
   if(waterDepthAt(cx,cz)<.55)continue; /* centre floats deep enough */
   const away=Math.atan2(cx-px,cz-pz);
   for(const dh of[0,.6,-.6,1.2,-1.2,Math.PI/2,-Math.PI/2]){
    const h=away+dh;
    if(!hullClearAt(cx,cz,h,px,pz,props))continue;
    const bcfg=boatCfg(),blx=bcfg.board[0],blz=bcfg.board[1];
    const boardDist=Math.hypot(px-(cx+blx*Math.cos(h)+blz*Math.sin(h)),
     pz-(cz-blx*Math.sin(h)+blz*Math.cos(h)));
    const score=ring+Math.abs(dh)*1.6+
     Math.max(0,waterDepthAt(cx,cz)-1.6)*2.2+
     Math.max(0,boardDist-8.5)*1.2; /* prefer jump-reachable */
    if(score<bestScore){bestScore=score;bx=cx;bz=cz;heading=h;}}}}
 if(bx==null){
  toast('⛵ No empty sea beside you — move to open water and spawn again');
  return false;}
 boatDrive.spawned=true;boat.visible=true;boatDrive.x=bx;boatDrive.z=bz;
 boatDrive.heading=heading;boatDrive.speed=0;
 boat.position.x=bx;boat.position.z=bz;boat.rotation.y=heading;
 toast('⛵ Boat spawned in the sea beside you — wade out and JUMP onto it!');
 prompt('⛵ Wade out to your boat · get close, then JUMP aboard');
 return true;}
function boardBoat(){
 if(!boatDrive.spawned&&!spawnBoatNearPlayer())return;
 boatDrive.on=true;boatDrive.mode='deck';boatDrive.speed=0;driverFreeze=null;driverSit=0;
 moveVel.x=moveVel.z=0;boatDrive.deckVX=boatDrive.deckVZ=0;
 boatDrive.helmGate=false; /* board point is far from wheel: helm armed, easy entry */
 const bcfg=boatCfg();boatDrive.deckX=bcfg.board[0];boatDrive.deckZ=bcfg.board[1]; /* open deck, clear of cabin */
 const islB=boat?islandAt(boat.position.x,boat.position.z,16):null;
 currentSpot=islB&&islandUnlocked(islB)?islB.key:'boat';
 save.spot=currentSpot;persist();
 charHeading=boatDrive.heading;povYaw=charHeading;charGroup.rotation.y=charHeading;
 boatDrive.helmArm=true;boatDrive.helmMoved=false;boatDrive.helmDwell=0;
 syncBoatChar();applyRodEquip();refreshHUD();updateEngineSound();
 toast('⚓ On deck — step to the wheel and stop to drive, CAST to fish');
 prompt('⚓ Anchored · step to the wheel + stop to drive · CAST to fish');}

/* No Board button: get close to the spawned boat and JUMP aboard.
   Arc lands exactly on the open deck board point. */
function jumpOntoBoat(){
 if(!boat||!boatDrive.spawned||boatDrive.on||travelAnim)return false;
 if(state!=='idle'){toast('🎣 Finish this cast first');return false;}
 const px=charGroup.position.x,pz=charGroup.position.z;
 const cfg=boatCfg(),h=boatDrive.heading,lx=cfg.board[0],lz=cfg.board[1];
 /* reachable = near the hull/board point, not only near the centre:
    a clear-sea spawn alongside the pier can sit >7.5 from centre
    while its stern/board point is right beside the player */
 const bwx=boat.position.x+lx*Math.cos(h)+lz*Math.sin(h),
  bwz=boat.position.z-lx*Math.sin(h)+lz*Math.cos(h);
 if(Math.hypot(px-boat.position.x,pz-boat.position.z)>7.5&&
    Math.hypot(px-bwx,pz-bwz)>8.5)return false;
 const land=new THREE.Vector3(
  boat.position.x+lx*Math.cos(h)+lz*Math.sin(h),deckSurfaceY(lx,lz),
  boat.position.z-lx*Math.sin(h)+lz*Math.cos(h));
 travelAnim={t:0,from:charGroup.position.clone(),to:land,landExact:true,dur:.62,onLand:'board'};
 charHeading=Math.atan2(land.x-px,land.z-pz);povYaw=charHeading;
 charGroup.rotation.y=charHeading;
 if(sfx.splash)sfx.splash();
 return true;}
function toggleBoatMode(){
 if(!boatDrive.on)return;
 moveVel.x=moveVel.z=0;boatDrive.deckVX=boatDrive.deckVZ=0;
 if(boatDrive.mode==='deck'){boatDrive.mode='drive';boatDrive.moved=false;boatDrive.stopT=0;boatDrive.helmGate=false;beginDriverFreeze();
  toast('⛵ Driving! Hold GAS, steer with the arrows');
  prompt('⛵ Driving · hold GAS, steer with arrows · JUMP to leave the helm');}
 else{beginDriverStand();boatDrive.mode='deck';boatDrive.speed=0;boatDrive.steer=0;
  boatDrive.deckX=boatCfg().helm[0];boatDrive.deckZ=boatCfg().driverZ;
  boatDrive.helmArm=false;boatDrive.helmMoved=false;boatDrive.helmDwell=0;
  boatDrive.helmGate=true; /* jump-from-helm landing cannot re-grab helm */
  /* step away from the wheel, then back + stop, to drive again */
  toast('⚓ Anchored — walk the deck, CAST from anywhere on board');
  prompt('⚓ Anchored · walk the deck · CAST to fish');}
 applyRodEquip();syncBoatChar();updateEngineSound();}
let disembarkArmUntil=0;
function boatNearLand(){
 if(!boat)return{nearShore:false,nearPier:false,isl:null};
 const bx=boat.position.x,bz=boat.position.z;
 const isl=ISLANDS.find(i=>Math.hypot(bx-i.dockX,bz-i.dockZ)<15)||null;
 return{nearShore:homeQ(bx,bz)<1.60,nearPier:Math.abs(bx)<9&&bz>2&&bz<28,
  isl,nearCoral:!!(isl&&isl.key==='coral')};}
function validLandPoint(x,z){
 /* a landing spot the character can actually walk away from:
    not on the boat deck ellipse, not inside an obstacle, not deep */
 if(onBoatDeck(x,z))return false;
 for(const[ox,oz,orad]of OBSTACLES)
  if(Math.hypot(x-ox,z-oz)<orad+.25)return false;
 if(onPier(x,z)||onDeckSurface(x,z))return true;
 for(const isl of ISLANDS)
  if(islandUnlocked(isl)&&(onIslandDock(isl,x,z)||onIslandLand(isl,x,z)))return true;
 if(Math.abs(x)<9.85&&z>-21.9&&z<-10.15)return false; /* house footprint */
 return waterDepthAt(x,z)<=WADE_MAX;}
function findLandPoint(x,z){
 if(validLandPoint(x,z))return[x,z];
 for(const r of[.8,1.6,2.4,3.4,4.6])
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
   const nx=x+Math.cos(a)*r,nz=z+Math.sin(a)*r;
   if(validLandPoint(nx,nz))return[nx,nz];}
 return[x,z];}
function disembarkBoat(jumpOff){
 if(!boat||!boatDrive.on)return false;
 if(state!=='idle'){toast('🎣 Finish this cast first, then disembark');return false;}
 let bx=boat.position.x,bz=boat.position.z;
 let{nearShore,nearPier,isl:nearIsl}=boatNearLand();
 const nearCoralDock=!!nearIsl;
 const farWater=!nearShore&&!nearPier&&!nearCoralDock; /* jump into the water beside the boat */
 if(nearIsl&&!islandUnlocked(nearIsl)){
  toast('🔒 '+nearIsl.name+' needs '+islandGateText(nearIsl)+' — level up first');
  prompt('🔒 '+nearIsl.emoji+' '+nearIsl.name+' locked · '+islandGateText(nearIsl));
  return false;}
 boatDrive.on=false;boatDrive.mode='deck';boatDrive.speed=0;boatDrive.x=bx;boatDrive.z=bz;
 /* landing point: island beach edge nearest the boat (or its dock),
    home beach sand, or pier planks — feet exactly on that surface */
 let land=null;
 if(nearIsl){const dx=bx-nearIsl.x,dz=bz-nearIsl.z,dl=Math.hypot(dx,dz)||1;
  const nearDock=Math.hypot(bx-nearIsl.dockX,bz-nearIsl.dockZ)<9;
  if(nearDock)land=new THREE.Vector3(nearIsl.dockX+1.2,1.21,nearIsl.dockZ);
  else{const ex=nearIsl.x+dx/dl*(nearIsl.r-2.4),ez=nearIsl.z+dz/dl*(nearIsl.r-2.4);
   land=new THREE.Vector3(ex,islandHeight(nearIsl,ex,ez),ez);}
  currentSpot=nearIsl.key;
  toast(nearIsl.emoji+' '+(jumpOff?'Jumped onto ':'Disembarked at ')+nearIsl.name+
   (nearDock?' dock':' beach'));}
 else if(nearPier&&!nearShore){land=new THREE.Vector3(0,1.21,clamp(bz,4,26));
  currentSpot='dock';toast('🪵 '+(jumpOff?'Jumped onto':'Disembarked at')+' the pier');}
 else if(farWater){const h=boatDrive.heading,lx=2.9,lz=-1.6;
  const wx=bx+lx*Math.cos(h)+lz*Math.sin(h),wz=bz-lx*Math.sin(h)+lz*Math.cos(h);
  land=new THREE.Vector3(wx,Math.max(groundY(wx,wz),-.85),wz);
  currentSpot='boat';toast('🌊 Jumped into the water — JUMP near the boat to climb back aboard');}
 else{const dzl=bz+10,ql=Math.max(homeQ(bx,bz),.2),kk=1.02/ql;
  const sx=bx*kk,sz=-10+dzl*kk;
  land=new THREE.Vector3(sx,groundY(sx,sz),sz);
  currentSpot='beach';toast('🏖️ '+(jumpOff?'Jumped onto':'Disembarked at')+' the beach');}
 if(!farWater){ /* never land stuck inside an obstacle / on the deck ellipse */
  const[fx,fz]=findLandPoint(land.x,land.z);
  if(fx!==land.x||fz!==land.z){land.x=fx;land.z=fz;land.y=groundY(fx,fz);}}
 if(jumpOff){/* arc from the deck to the landing point, land exactly there */
  travelAnim={t:0,from:charGroup.position.clone(),to:land,landExact:true,dur:.62};
  charHeading=Math.atan2(land.x-charGroup.position.x,land.z-charGroup.position.z);
  povYaw=charHeading;charGroup.rotation.y=charHeading;}
 else charGroup.position.copy(land);
 save.spot=currentSpot;persist();updateEngineSound(); /* engine off ashore */
 if(!jumpOff){charHeading=islandByKey(currentSpot)?-Math.PI/2:Math.PI;povYaw=charHeading;}
 charGroup.rotation.y=charHeading;applyRodEquip();refreshHUD();
 const islP=islandByKey(currentSpot);
 prompt(islP?islP.emoji+' '+islP.name+' — CAST from the dock!':'Hold CAST to fish 🎣');
 return true;}
/* Walkable deck per real GLB boat (bow +Z). deckWorldY = sole height
   above water; cabin = blocked rectangle (console/cabin/superstructure). */
/* deckModelY measured from each GLB's up-facing deck triangles
   (17 Dec): the old values put feet 0.6-1.3 units above the real
   deck = floating character. deckWorldY = sole height above water. */
let driverSit=0; /* 0 standing at helm, 1 seated driving */
let driverFreeze=null; /* rigid seated snapshot while driving: mixer/IK/lean OFF */
const BOAT_GLB={
 1:{key:'boat1',deckModelY:-0.08,deckWorldY:0.95,rx:1.7,rz:4.6,seatDeckY:0.74,
    helm:[0,1.95,-0.18],driverZ:-0.98,seat:{x:0,z:-0.98,y:0.62},board:[0.3,3.6],
    blocks:[{x:1.0,z0:-0.7,z1:1.5}]},
 2:{key:'boat2',deckModelY:-0.22,deckWorldY:1.1,rx:1.75,rz:5.4,seatDeckY:0.83,
    /* raycast GLB: cockpit sole .83, console z-1.0..2.6 top2.40;
       old helm z-.82 was INSIDE console, wheel buried */
    helm:[0,2.02,-1.18],driverZ:-1.95,seat:{x:0,z:-1.95,y:0.62},board:[0.3,3.8],
    helmMount:[0,1.55,-1.0],
    blocks:[{x:1.1,z0:-1.0,z1:2.6},{x:1.9,z0:-5.7,z1:-2.75}]},
 3:{key:'boat3',deckModelY:-0.30,deckWorldY:1.25,rx:1.85,rz:5.9,seatDeckY:5.66,
    /* raycast GLB: wheelhouse SOLID roof 5.66 z-3.4..-1.5, cargo block
       top3.37 z-5.1..-3.8; no interior. Helm = flybridge on roof. */
    helm:[0.55,6.91,-1.55],driverZ:-2.35,seat:{x:0.55,z:-2.35,y:0.62},board:[1.65,-5.4],
    blocks:[{x:1.35,z0:-5.1,z1:-1.4},{x:1.7,z0:-0.2,z1:2.6}]},
 4:{key:'boat4',deckModelY:-0.15,deckWorldY:1.45,rx:1.55,rz:6.4,seatDeckY:2.77,
    /* raycast GLB: aft cabin floor1.38 ceiling2.45 roof2.77 z-4.6..-2.4;
       helm = flybridge on lower roof, never inside cabin */
    helm:[0.55,4.02,-3.15],driverZ:-3.95,seat:{x:0.55,z:-3.95,y:0.62},board:[0.9,-5.0],
    blocks:[{x:1.35,z0:-4.6,z1:3.4}]}};
const boatCfg=()=>BOAT_GLB[save.boat]||BOAT_GLB[1];
const boatTier=()=>BOAT_GLB[save.boat]?save.boat:1;
/* Real deck sole height per zone (18 Dec measured): bow/stern decks sit
   higher than the cockpit sole; one flat deckWorldY floated/sank feet
   depending on where on the boat you stood. */
function deckBaseY(tier,lz){const z=lz||0;
 if(tier===1)return (z>0.25||z<-2.25)?1.29:0.74;
 if(tier===2)return z>1.75?1.60:(z<-2.75?1.63:0.83);
 if(tier===3)return z>4.5?1.34:(z<-5.2?1.21:1.19); /* walking decks */
 return z>3.5?2.25:(z<-5.8?0.35:(z<-4.9?1.50:1.40));}
/* local deck height at a point: seat/flybridge surface near the seat,
   walking deck elsewhere (roof helm tiers 3-4) */
function deckLocalY(lx,lz){const cfg=boatCfg();
 if(cfg.seat&&cfg.seatDeckY!=null&&
   Math.hypot(lx-cfg.seat.x,lz-cfg.seat.z)<1.15)return cfg.seatDeckY;
 return deckBaseY(boatTier(),lz);}
function deckSurfaceY(lx,lz){
 /* include hull pitch/roll so feet stay glued to the deck plane
    beside/above the cabin instead of clipping through its roof */
 const dy=boat?-Math.sin(boat.rotation.x)*(lz||0)+Math.sin(boat.rotation.z)*(lx||0):0;
 return deckLocalY(lx||0,lz)+(boat?boat.position.y-boatBaseY:0)+dy;}
/* same tapered ellipse clampDeck enforces: landing inside it = on deck */
function onDeckEllipse(lx,lz){const cfg=boatCfg();
 const rx=cfg.rx*(1-.38*clamp((Math.abs(lz)-(cfg.rz-1.3))/1.3,0,1));
 return (lx/rx)*(lx/rx)+(lz/cfg.rz)*(lz/cfg.rz)<=1;}
const _syncV=new THREE.Vector3();
function clampDeck(){
 const cfg=boatCfg();let lx=boatDrive.deckX,lz=boatDrive.deckZ;
 const rx=cfg.rx*(1-.38*clamp((Math.abs(lz)-(cfg.rz-1.3))/1.3,0,1));
 const e=(lx/rx)*(lx/rx)+(lz/cfg.rz)*(lz/cfg.rz);
 if(e>1){const k=1/Math.sqrt(e);lx*=k;lz*=k;}
 /* cabin/console block: slide around it, never walk through it */
 const BR=.35; /* body radius: never clip cabin walls/roof edge */
 (cfg.blocks||[]).forEach(cb=>{
  const cx=cb.x+BR,cz0=cb.z0-BR,cz1=cb.z1+BR;
  if(Math.abs(lx)<cx&&lz>cz0&&lz<cz1){
   const dx=cx-Math.abs(lx),dzf=cz1-lz,dza=lz-cz0;
   if(dx<=dzf&&dx<=dza)lx=lx<0?-cx:cx;
   else if(dzf<dza)lz=cz1;else lz=cz0;}});
 /* driver seat is solid: slide around it, never walk through it */
 if(cfg.seat){const sx=cfg.seat.x,sz=cfg.seat.z;
  if(Math.abs(lx-sx)<.62&&Math.abs(lz-sz)<.52){
   const dx=.62-Math.abs(lx-sx),dz=.52-Math.abs(lz-sz);
   if(dx<dz)lx=sx+(lx<sx?-.62:.62);else lz=sz+(lz<sz?-.52:.52);}}
 boatDrive.deckX=clamp(lx,-cfg.rx,cfg.rx);
 boatDrive.deckZ=clamp(lz,-cfg.rz,cfg.rz);}
function syncBoatChar(){
 if(!boat)return;
 const h=boatDrive.heading;
 boat.updateMatrixWorld(true);
 /* Position through the boat's own transform: bob, pitch and roll move
    the character exactly with the hull every frame (18 Dec defect:
    character bent/glitched against the moving boat). Sole +.045. */
 if(boatDrive.mode==='deck'){
  if(!boatDrive.air)clampDeck(); /* airborne free jump may leave the deck */
  /* NO drive trigger here: syncBoatChar runs from ambient/animation
     code too, and the old hd<1.25 radius grabbed the helm whenever
     you merely walked past the cabin. Drive starts only from the
     deck-movement code: step exactly to the wheel and STOP there. */
  const lx=boatDrive.deckX,lz=boatDrive.deckZ;
  /* standing up from the helm: keep the seated drop while still at the
     seat and ease it out, instead of popping to full height */
  const st=boatCfg().seat;
  const eSit=driverSit*driverSit*(3-2*driverSit);
  const nearSeat=st&&Math.hypot(lx-st.x,lz-st.z)<1.6;
  const dropSit=nearSeat?Math.max(0,((lewis&&lewis.userData.hipY)||.77)-.70)*eSit:0;
  charGroup.position.copy(boat.localToWorld(
   _syncV.set(lx,deckLocalY(lx,lz)+.045-dropSit,lz)));
  if(driverFreeze&&driverFreeze.phase==='out'){
   const _m=new THREE.Matrix4().multiplyMatrices(boat.matrixWorld,
    new THREE.Matrix4().makeTranslation(_syncV.x,_syncV.y,_syncV.z));
   _m.decompose(charGroup.position,charGroup.quaternion,charGroup.scale);
   charGroup.scale.setScalar(1.12);} /* same scale as standing: 1.0 snapped shrink on drive entry (19 Dec) */
 }else{ /* drive: SEATED on the driver seat at the wheel, facing the
    bow, hands on the wheel. Drop = this character's measured standing
    hip height down to cushion top + butt offset (.70 over deck). */
  const cfg=boatCfg(),st=cfg.seat||{x:cfg.helm[0],z:cfg.driverZ,y:.50};
  const e=driverSit*driverSit*(3-2*driverSit);
  const lx=cfg.helm[0]+(st.x-cfg.helm[0])*e;
  const lz=cfg.driverZ+(st.z-cfg.driverZ)*e;
  const hipY=(lewis&&lewis.userData.hipY)||.77;
  const drop=Math.max(0,hipY-.70)*e;
  _syncV.set(lx,(cfg.seatDeckY!=null?cfg.seatDeckY:deckBaseY(boatTier(),lz))+.045-drop,lz);
  /* RIGID hull attachment: exact boat matrix x seat-local offset.
     Copying only position + yaw and approximating pitch/roll in
     animateWalk made the body slide/rotate against seat+wheel. */
  const _m=new THREE.Matrix4().multiplyMatrices(boat.matrixWorld,
   new THREE.Matrix4().makeTranslation(_syncV.x,_syncV.y,_syncV.z));
  _m.decompose(charGroup.position,charGroup.quaternion,charGroup.scale);
  charGroup.scale.setScalar(1.12);}} /* standing scale, no snap */
/* no Disembark button: leaving the boat is jump-only (16 Dec) */
const jumpBtn=$('jumpBtn');
if(jumpBtn){jumpBtn.addEventListener('pointerdown',e=>{e.preventDefault();
  jumpHeld=true;doJump();});
 ['pointerup','pointercancel','pointerleave'].forEach(ev=>
  jumpBtn.addEventListener(ev,releaseJump));}
/* environment: day cycle + weather */
let envHour=17.15,envTimeMode='auto',envWeather='clear',envWeatherMode='clear',weatherTimer=75; /* golden-hour main menu; start resets to bright day. Default Clear, auto-weather OFF */
const isNight=()=>envHour>=19||envHour<5.5;
const isRainy=()=>envWeather!=='clear';
function phaseName(){return envHour<5.5?'🌙 Night':envHour<8?'🌅 Sunrise':envHour<16.5?'☀️ Day':envHour<19?'🌇 Sunset':'🌙 Night';}
/* daily missions */
function todayKey(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
const MISSION_POOL=[
 {id:'catch5',text:'Catch 5 fish (any)',goal:5,reward:40,reqLevel:1,kind:'any'},
 {id:'rare2',text:'Catch 2 Rare or better fish',goal:2,reward:65,reqLevel:1,kind:'rare'},
 {id:'dock2',text:'Catch 2 fish at the Long Pier',goal:2,reward:60,reqLevel:1,kind:'spot',spot:'dock'},
 {id:'boat1',text:'Catch 1 fish in the Open Sea',goal:1,reward:85,reqLevel:1,kind:'spot',spot:'boat'},
 {id:'coral1',text:'Catch 1 fish at Coral Island',goal:1,reward:135,reqLevel:5,kind:'spot',spot:'coral'},
 {id:'deep1',text:'Catch 1 fish at Deep Sea Island',goal:1,reward:220,reqLevel:11,kind:'spot',spot:'deep'},
 {id:'golden1',text:'Catch 1 fish at Golden Island',goal:1,reward:400,reqLevel:21,kind:'spot',spot:'golden'},
 {id:'night1',text:'Catch 1 fish at night',goal:1,reward:75,reqLevel:1,kind:'night'},
 {id:'rain1',text:'Catch 1 fish while it rains',goal:1,reward:75,reqLevel:1,kind:'rain'},
 {id:'epic1',text:'Catch 1 Epic or Legendary fish',goal:1,reward:115,reqLevel:5,kind:'epic'},
 {id:'heavy',text:'Catch a fish over 5 kg',goal:1,reward:65,reqLevel:1,kind:'heavy'}];
function ensureMissions(){
 const _lvl=save.level||1,eligible=MISSION_POOL.filter(x=>(x.reqLevel||1)<=_lvl);
 if(save.missions&&Array.isArray(save.missions.ids)){
  save.missions.ids=save.missions.ids.filter(id=>MISSION_POOL.some(x=>x.id===id));
  if(save.missions.ids.length!==3)save.missions=null;}
 if(save.missions&&save.missions.date===todayKey()){
  /* migrate saves generated before level filtering: replace locked,
     unclaimed dailies, preserving progress/claims on kept quests */
  let changed=false;
  save.missions.ids=save.missions.ids.map(id=>{
   const def=MISSION_POOL.find(x=>x.id===id);
   if(def&&(def.reqLevel||1)<=_lvl)return id;
   if(save.missions.claimed&&save.missions.claimed[id])return id;
   const repl=eligible.find(x=>!save.missions.ids.includes(x.id));
   if(repl){changed=true;return repl.id;}return id;});
  if(changed)persist();}
 if(!save.missions||save.missions.date!==todayKey()){
  let seed=0;for(const c of todayKey())seed=Math.imul(seed,31)+c.charCodeAt(0);
  const pool=eligible.slice(),picked=[];
  for(let i=0;i<3&&pool.length;i++){seed=(Math.imul(seed,1103515245)+12345)>>>0;
   picked.push(pool.splice(seed%pool.length,1)[0].id);}
  save.missions={date:todayKey(),ids:picked,prog:{},claimed:{}};persist();}
 return save.missions;}
/* Staged island missions: 3 stages per outer island, rare fish at that
   island's spot, escalating rewards, next stage unlocks on claim. */
const ISLAND_MISSIONS={
 coral:[{rarity:'Rare',goal:2,reward:150,xp:60},{rarity:'Epic',goal:1,reward:300,xp:100},
  {rarity:'Legendary',goal:1,reward:700,xp:180}],
 deep:[{rarity:'Rare',goal:3,reward:250,xp:80},{rarity:'Epic',goal:2,reward:500,xp:140},
  {rarity:'Legendary',goal:1,reward:1000,xp:220}],
 golden:[{rarity:'Epic',goal:2,reward:600,xp:160},{rarity:'Legendary',goal:2,reward:1500,xp:300},
  {rarity:'Legendary',goal:1,boss:true,reward:3000,xp:500}]};
function islandMissionState(){
 if(!save.islandMissions)save.islandMissions={};
 for(const k of Object.keys(ISLAND_MISSIONS))
  if(!save.islandMissions[k])save.islandMissions[k]={stage:0,prog:0};
 return save.islandMissions;}
function islandMissionProgress(sp){
 const spot=effectiveSpot(),stages=ISLAND_MISSIONS[spot];if(!stages)return;
 const st=islandMissionState()[spot];if(st.stage>=stages.length)return;
 const def=stages[st.stage];
 const hit=def.boss?!!sp.boss:(RARITY_RANK[sp.rarity]||0)>=(RARITY_RANK[def.rarity]||0);
 if(!hit||st.prog>=def.goal)return;
 st.prog++;persist();
 const isl=islandByKey(spot);
 if(st.prog>=def.goal)setTimeout(()=>toast('🏝️ '+isl.name+' stage '+(st.stage+1)+
  ' complete — claim 🪙'+fmtCoins(def.reward)+' in Quests'),900);
 else toast('🏝️ '+isl.name+' mission '+st.prog+'/'+def.goal);}
function missionProgress(sp,kg){
 islandMissionProgress(sp);
 const m=ensureMissions();let changed=false;
 for(const id of m.ids){if(m.claimed[id])continue;
  const def=MISSION_POOL.find(x=>x.id===id);let hit=false;
  if(def.kind==='any')hit=true;
  else if(def.kind==='rare')hit=(RARITY_RANK[sp.rarity]||0)>=RARITY_RANK.Rare;
  else if(def.kind==='epic')hit=sp.rarity==='Epic'||sp.rarity==='Legendary';
  else if(def.kind==='spot')hit=effectiveSpot()===def.spot;
  else if(def.kind==='night')hit=isNight();
  else if(def.kind==='rain')hit=isRainy();
  else if(def.kind==='heavy')hit=kg>5;
  if(hit&&(m.prog[id]||0)<def.goal){m.prog[id]=(m.prog[id]||0)+1;changed=true;
   if(m.prog[id]>=def.goal)setTimeout(()=>toast('📜 Mission complete: '+def.text+' — claim 🪙'+fmtCoins(def.reward)),900);}}
 if(changed)persist();}

/* Base85 payload decode (build.py b85encode): 5 chars per 4 bytes,
   ~6% smaller than base64 in the single file. Alphabet has no quote,
   backslash or angle brackets, so payloads are script-string safe. */
const B85_ALPHA='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%()*+,-./:;=?@^_{|}~';
const B85_MAP=new Uint8Array(128);for(let i=0;i<85;i++)B85_MAP[B85_ALPHA.charCodeAt(i)]=i;
function decode85(str){
 const len=str.length,groups=Math.ceil(len/5),out=new Uint8Array(groups*4);
 let o=0;const full=len-(len%5);
 for(let i=0;i<full;i+=5){
  const val=(((((B85_MAP[str.charCodeAt(i)]*85+B85_MAP[str.charCodeAt(i+1)])*85
   +B85_MAP[str.charCodeAt(i+2)])*85+B85_MAP[str.charCodeAt(i+3)])*85
   +B85_MAP[str.charCodeAt(i+4)]));
  out[o++]=(val>>>24)&255;out[o++]=(val>>>16)&255;
  out[o++]=(val>>>8)&255;out[o++]=val&255;}
 if(full<len){let val=0;const n=len-full;
  for(let j=0;j<5;j++)val=val*85+(j<n?B85_MAP[str.charCodeAt(full+j)]:84);
  out[o++]=(val>>>24)&255;out[o++]=(val>>>16)&255;
  out[o++]=(val>>>8)&255;out[o++]=val&255;}
 return out.subarray(0,Math.floor(len/5)*4+(len%5?len%5-1:0));}

/* ---------- audio: REAL recorded CC0 beach/fishing samples (embedded,
   see assets-audio/CREDITS.md) + small UI tones, master volume ---------- */
if(save.volume==null)save.volume=.7;
let AC=null,masterGain=null,ambStarted=false,ambNodes=null;
const sampleBufs={};let samplesLoading=false;
function loadSamples(ac){
 if(samplesLoading||!window.__AUDIO)return;samplesLoading=true;
 Object.keys(window.__AUDIO).forEach(k=>{try{
  const bytes=decode85(window.__AUDIO[k]);
  ac.decodeAudioData(bytes.buffer.slice(0),
   buf=>{sampleBufs[k]=buf;if(k==='ambience')startAmbLoop();},
   ()=>{samplesLoading=false;});}catch(e){samplesLoading=false;}});}
function playSample(name,gain,rate,offset,dur){
 const ac=audio();if(!ac||!save.sound||!sampleBufs[name])return false;
 try{const src=ac.createBufferSource();src.buffer=sampleBufs[name];
  src.playbackRate.value=rate||1;
  const gn=ac.createGain(),gv=gain==null?.8:gain,t0=ac.currentTime;
  const playDur=dur||((sampleBufs[name].duration-(offset||0))/(rate||1));
  gn.gain.setValueAtTime(0,t0);
  gn.gain.linearRampToValueAtTime(gv,t0+.015);
  gn.gain.setValueAtTime(gv,Math.max(t0+.015,t0+playDur-.06));
  gn.gain.linearRampToValueAtTime(0,t0+playDur);
  src.connect(gn);gn.connect(masterGain);
  src.onended=()=>{try{src.disconnect();gn.disconnect();}catch(e){}};
  src.start(0,offset||0,dur);return true;}catch(e){return false;}}
function startAmbLoop(){
 const ac=audio();if(!ac||ambNodes||!sampleBufs.ambience)return;
 const src=ac.createBufferSource();src.buffer=sampleBufs.ambience;src.loop=true;
 /* calmer waves: soft lowpass takes the harsh crash edge off, lower level
    so it sits under the music instead of dominating */
 const flt=ac.createBiquadFilter();flt.type='lowpass';flt.frequency.value=1250;flt.Q.value=.4;
 const gn=ac.createGain();gn.gain.value=0;
 gn.gain.linearRampToValueAtTime(.4,ac.currentTime+3.5); /* slow gentle fade-in */
 src.connect(flt);flt.connect(gn);gn.connect(masterGain);src.start();
 ambNodes={src,gn,flt};}
/* relaxing ambient pad music: slow warm chord drift (Cmaj7-Am7-Fmaj7-G6),
   sine+triangle voices with long crossfades, very low in the mix */
let calmMusicOn=false;
function startCalmMusic(){
 const ac=audio();if(!ac||calmMusicOn)return;calmMusicOn=true;
 const chords=[[130.81,196,246.94,329.63],[110,164.81,261.63,329.63],
  [87.31,174.61,220,329.63],[98,196,246.94,293.66]];
 let ci=0;
 const master=ac.createGain();master.gain.value=0;
 master.gain.linearRampToValueAtTime(.5,ac.currentTime+4);
 const flt=ac.createBiquadFilter();flt.type='lowpass';flt.frequency.value=900;
 master.connect(flt);flt.connect(masterGain);
 function playChord(){
  if(!calmMusicOn)return;
  const t=ac.currentTime,notes=chords[ci%chords.length];ci++;
  notes.forEach((f,i)=>{
   [ ['sine',0],['triangle',4] ].forEach(([type,det])=>{
    const o=ac.createOscillator();o.type=type;o.frequency.value=f;o.detune.value=det;
    const g=ac.createGain();const peak=(i===0?.05:.032)/(type==='sine'?1:2.2);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(peak,t+3.2);
    g.gain.setValueAtTime(peak,t+6.4);
    g.gain.linearRampToValueAtTime(0,t+10.5);
    o.connect(g);g.connect(master);o.start(t);o.stop(t+10.8);});});
  setTimeout(playChord,8000);}
 playChord();}
function duckAmbience(level){if(ambNodes&&AC)ambNodes.gn.gain.setTargetAtTime(level,AC.currentTime,.25);}
function audio(){try{
 if(!AC){AC=new (window.AudioContext||window.webkitAudioContext)();
  masterGain=AC.createGain();
  const comp=AC.createDynamicsCompressor();
  comp.threshold.value=-12;comp.knee.value=18;comp.ratio.value=12;
  comp.attack.value=.003;comp.release.value=.24;
  masterGain.connect(comp);comp.connect(AC.destination);}
 masterGain.gain.value=save.sound?clamp(save.volume,0,1):0;
 if(AC.state==='suspended'&&save.sound){const pr=AC.resume();if(pr&&pr.catch)pr.catch(()=>{});}
 return AC;}catch(e){return null;}}
function noiseBuffer(ac,secs){const len=ac.sampleRate*secs,buf=ac.createBuffer(1,len,ac.sampleRate),
 ch=buf.getChannelData(0);let last=0;
 for(let i=0;i<len;i++){const w=Math.random()*2-1;
  last=(last+.02*w)/1.02;ch[i]=last*3.2;} /* pinkish */
 return buf;}
function startAmbience(){
 const ac=audio();if(!ac||ambStarted)return;ambStarted=true;
 loadSamples(ac);startAmbLoop();startCalmMusic();
 /* occasional real gulls in daytime */
 (function gullLoop(){
  setTimeout(()=>{if(save.sound&&playing&&!isNight()&&Math.random()<.8)sfx.gull();
   gullLoop();},rand(30000,65000));})();
}
function tone(f,d,type,g,slide){const ac=audio();if(!ac||!save.sound)return;try{
 const o=ac.createOscillator(),gn=ac.createGain();o.type=type||'sine';o.frequency.value=f;
 if(slide)o.frequency.exponentialRampToValueAtTime(slide,ac.currentTime+d);
 gn.gain.setValueAtTime(g||.12,ac.currentTime);gn.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);
 o.connect(gn);gn.connect(masterGain);o.start();o.stop(ac.currentTime+d);}catch(e){}}
function noise(d,g,fc){const ac=audio();if(!ac||!save.sound)return;try{
 const len=ac.sampleRate*d,buf=ac.createBuffer(1,len,ac.sampleRate),ch=buf.getChannelData(0);
 for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len);
 const src=ac.createBufferSource();src.buffer=buf;
 const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=fc||900;
 const gn=ac.createGain();gn.gain.value=g||.15;
 src.connect(f);f.connect(gn);gn.connect(masterGain);src.start();}catch(e){}}
const sfx={cast(){if(!playSample('reel',.5,1.5,0,.7))noise(.35,.1,1600);},
 splash(){if(!playSample('splash',.9,rand(.92,1.08)))noise(.45,.22,650);},
 bite(){tone(880,.12,'square',.1);setTimeout(()=>tone(880,.12,'square',.1),140);},
 reel(){if(!playSample('reel',.55,rand(1.15,1.45),rand(0,1.2),.28))noise(.07,.045,2400);},
 catch(){[523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,.22,'triangle',.12),i*110));},
 catchTier(sp){const fx=sp.boss?RARITY_FX.Boss:(RARITY_FX[sp.rarity]||RARITY_FX.Common);
  fx.notes.forEach((f,i)=>setTimeout(()=>tone(f,.3,'triangle',.13),i*105));
  if(sp.rarity==='Epic'||sp.rarity==='Legendary'||sp.boss)
   setTimeout(()=>{tone(1568,.5,'sine',.1);tone(2093,.6,'sine',.07);},fx.notes.length*105);
  if(sp.boss){noise(.8,.2,300);setTimeout(()=>tone(98,.9,'sawtooth',.14,55),60);}},
 fail(){tone(300,.4,'sawtooth',.07,140);},
 coin(){tone(1320,.12,'square',.07);setTimeout(()=>tone(1760,.18,'square',.07),90);},
 shark(){tone(110,.7,'sawtooth',.12,70);noise(.6,.12,400);},
 gull(){playSample('gull',.26,rand(.94,1.05),rand(0,2.5),3.4);},
 hook(){tone(196,.18,'sawtooth',.12,392);noise(.16,.14,900);
  setTimeout(()=>tone(587,.14,'square',.09),70);},
 reelTense(tension,phase){/* ratchet clicks pitch up with tension + line creak */
  const k=clamp(tension/100,0,1);
  tone(1500+k*1400,.035,'square',.035+k*.05);
  if(phase==='shake'||k>.72)noise(.09,.05+k*.07,2600);
  if(k>.82)tone(72,.16,'sine',.14,54); /* heartbeat thump in the red */},
 lineStrain(){noise(.22,.08,3400);tone(2400,.18,'sine',.035,3100);}};
/* boat engine: procedural idle putt -> throttle roar, follows speed */
let engineNodes=null;
function updateEngineSound(){
 const want=save.sound&&boatDrive.on;
 if(!want){if(engineNodes){engineNodes.gn.gain.setTargetAtTime(0,AC.currentTime,.12);
   const en=engineNodes;engineNodes=null;
   setTimeout(()=>{try{en.osc.stop();en.sub.stop();en.noise.stop();}catch(e){}},450);}
  return;}
 const ac=audio();if(!ac)return;
 if(!engineNodes){const gn=ac.createGain();gn.gain.value=0;
  const flt=ac.createBiquadFilter();flt.type='lowpass';flt.frequency.value=420;flt.Q.value=2.2;
  const osc=ac.createOscillator();osc.type='sawtooth';osc.frequency.value=52;
  const sub=ac.createOscillator();sub.type='square';sub.frequency.value=26;
  const subGn=ac.createGain();subGn.gain.value=.7;
  const lfo=ac.createOscillator();lfo.type='sine';lfo.frequency.value=7.5;
  const lfoGn=ac.createGain();lfoGn.gain.value=.012;
  lfo.connect(lfoGn);lfoGn.connect(gn.gain);
  const nsrc=ac.createBufferSource();nsrc.buffer=noiseBuffer(ac,2);nsrc.loop=true;
  const nflt=ac.createBiquadFilter();nflt.type='bandpass';nflt.frequency.value=650;nflt.Q.value=.7;
  const ngn=ac.createGain();ngn.gain.value=.35;
  osc.connect(flt);sub.connect(subGn);subGn.connect(flt);
  nsrc.connect(nflt);nflt.connect(ngn);ngn.connect(flt);
  flt.connect(gn);gn.connect(masterGain);
  osc.start();sub.start();lfo.start();nsrc.start();
  engineNodes={osc,sub,noise:nsrc,gn,flt,lfo,lfoGn};}
 const sp=Math.abs(boatDrive.speed),drive=boatDrive.mode==='drive';
 const rpm=drive?52+sp*8.5:48; /* idle putt on deck, throttle under way */
 const t=ac.currentTime;
 engineNodes.osc.frequency.setTargetAtTime(rpm,t,.14);
 engineNodes.sub.frequency.setTargetAtTime(rpm/2,t,.14);
 engineNodes.flt.frequency.setTargetAtTime(380+sp*95,t,.18);
 engineNodes.lfo.frequency.setTargetAtTime(drive?7.5+sp*1.15:7.5,t,.2);
 engineNodes.lfoGn.gain.setTargetAtTime(drive?Math.max(.004,.014-sp*.001):.014,t,.2);
 engineNodes.gn.gain.setTargetAtTime(drive?.045+Math.min(.11,sp*.011):.032,t,.22);}
/* ambience starts on first interaction (autoplay policy) */
addEventListener('pointerdown',()=>{if(save.sound)startAmbience();},{once:false});
document.addEventListener('visibilitychange',()=>{
 if(!AC)return;
 if(document.hidden){AC.suspend&&AC.suspend();}
 else if(save.sound){AC.resume&&AC.resume();}});

/* ---------- renderer / scene ---------- */
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',stencil:false,depth:true});}
catch(e){renderer=new THREE.WebGLRenderer({antialias:false});}
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.06;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true; /* shadow pass on alternate frames: same shadows, half the shadow draw calls */ /* PCFSoft = many taps/pixel, too heavy on phones */
$('game').appendChild(renderer.domElement);

const scene=new THREE.Scene();renderer.setClearColor(0x87c7ee,1);
try{const ec=document.createElement('canvas');ec.width=512;ec.height=256;const eg=ec.getContext('2d');const grd=eg.createLinearGradient(0,0,0,256);grd.addColorStop(0,'#7ec8f7');grd.addColorStop(.48,'#dff4ff');grd.addColorStop(.52,'#2e8fb8');grd.addColorStop(1,'#0b4a66');eg.fillStyle=grd;eg.fillRect(0,0,512,256);eg.fillStyle='rgba(255,240,200,.95)';eg.beginPath();eg.arc(390,58,26,0,7);eg.fill();const et=new THREE.CanvasTexture(ec);et.mapping=THREE.EquirectangularReflectionMapping;et.colorSpace=THREE.SRGBColorSpace;const pm=new THREE.PMREMGenerator(renderer);scene.environment=pm.fromEquirectangular(et).texture;scene.environmentIntensity=.38;}catch(e){}
scene.fog=new THREE.Fog(0x9fc8dd,55,190);
const camera=new THREE.PerspectiveCamera(58,1,.5,300); /* near .5/far 300: ~3x depth precision vs .25/500, thin layers stop z-fighting on phones */

const sun=new THREE.DirectionalLight(0xffe3b3,3.0);
sun.position.set(-38,42,-30);sun.castShadow=true;
sun.shadow.mapSize.set(512,512);sun.shadow.radius=2;
sun.shadow.camera.left=-19;sun.shadow.camera.right=19;sun.shadow.camera.top=19;sun.shadow.camera.bottom=-19;
sun.shadow.bias=-0.00025;sun.shadow.normalBias=.035;
scene.add(sun);scene.add(sun.target);
const hemi=new THREE.HemisphereLight(0xbfe6ff,0x1d5f7a,.72);scene.add(hemi);

/* sky dome with sun glow */
const sky=new THREE.Mesh(new THREE.SphereGeometry(240,32,18),new THREE.ShaderMaterial({
 side:THREE.BackSide,depthWrite:false,fog:false,
 uniforms:{uSun:{value:new THREE.Vector3(-.55,.42,-.45).normalize()},
  uHorizon:{value:new THREE.Color(0xcfeeff)},uZenith:{value:new THREE.Color(0x1f7fe0)},
  uLow:{value:new THREE.Color(0x9fd4ef)},uSunColor:{value:new THREE.Color(0xffd18a)},
  uSunGlow:{value:.28},uDay:{value:1}},
 vertexShader:'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 vD;uniform vec3 uSun;uniform vec3 uHorizon;
  uniform vec3 uZenith;uniform vec3 uLow;uniform vec3 uSunColor;uniform float uSunGlow;uniform float uDay;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){float h=clamp(vD.y,-.08,1.);
   /* Rayleigh-style sky: thin bright horizon band melting fast into
      saturated azure, deep blue zenith -- no beige/grey wash */
   float t=pow(clamp(h,0.,1.),.42);
   vec3 mid=mix(uHorizon,uZenith,.62);
   vec3 col=mix(uHorizon,mid,smoothstep(0.,.55,t));
   col=mix(col,uZenith,smoothstep(.45,1.,t));
   col=mix(uLow,col,smoothstep(-.08,.06,vD.y));
   float s=max(dot(vD,uSun),0.);
   /* crisp sun disc + tight halo + forward-scatter glow that warms
      the sky around the sun and fades with height */
   col+=uSunColor*((smoothstep(.99955,.99985,s)*2.6+pow(s,600.)*1.6)*uDay
     +pow(s,90.)*uSunGlow*1.9+pow(s,8.)*uSunGlow*.8*(1.-h*.55));
   /* thin luminous haze only right at the horizon line */
   col=mix(col,uHorizon,exp(-abs(vD.y)*26.)*.22);
   /* dither: kills gradient banding on phone screens */
   col+=(hash(gl_FragCoord.xy)-.5)/255.;
   gl_FragColor=vec4(col,1.);}`}));
scene.add(sky);

/* sea water surface shader - 4 selectable styles (Settings > Water Style) */
const waterU={uTime:{value:0},uSun:{value:new THREE.Vector3(-.55,.42,-.45).normalize()},
 uDeep:{value:new THREE.Color(0x046a8a)},uShallow:{value:new THREE.Color(0x1fc8c0)},
 uSkyReflect:{value:new THREE.Color(0x9fe8f2)},uSunColor:{value:new THREE.Color(0xffe0a8)},
 uAlpha:{value:.78},uWaveAmp:{value:.8},uWaveSpeed:{value:.9},uFoam:{value:.8},
 uBoat:{value:new THREE.Vector3(0,999,7)},
 uSpec:{value:1.4},uNormal:{value:.45},uCaustic:{value:.5},uShoreFade:{value:.35},uDim:{value:1}};
const water=new THREE.Mesh(new THREE.PlaneGeometry(900,900,48,48),new THREE.ShaderMaterial({
 transparent:true,fog:false,depthWrite:true,
 uniforms:Object.assign({uFog:{value:new THREE.Color(0x9fc8dd)}},waterU),
 vertexShader:`uniform float uTime;uniform float uWaveAmp;uniform float uWaveSpeed;
  uniform vec3 uBoat;
  varying vec3 vW;varying float vCrest;
  float wave(vec2 p){float t=uTime*uWaveSpeed;
   return (sin(p.x*.32+t*1.15)*.14+sin(p.y*.41-t*.9)*.11
   +sin((p.x+p.y)*.18+t*.6)*.17+sin(length(p)*.22-t*1.3)*.07)*uWaveAmp;}
  void main(){vec4 wp=modelMatrix*vec4(position,1.);
   float dzv=wp.z+10.;float rzv=dzv>0.?13.8:14.66;
   float qv=length(vec2(wp.x/28.2,dzv/rzv));
   float homeD=(qv-1.107)*(length(vec2(wp.x,dzv))/max(qv,.001));
   float shoreDamp=smoothstep(-2.,14.,homeD);
   float h=wave(wp.xz)*mix(.16,1.,shoreDamp);
   /* flatten waves under the hull so water never clips through
      deck/hull while sailing; wake foam masks the seam */
   float boatD=distance(wp.xz,uBoat.xy);
   h*=mix(.08,1.,smoothstep(uBoat.z,uBoat.z+6.5,boatD));
   wp.y+=h;vCrest=h;vW=wp.xyz;
   gl_Position=projectionMatrix*viewMatrix*wp;}`,
 fragmentShader:`uniform float uTime;uniform vec3 uSun;uniform vec3 uFog;
  uniform vec3 uDeep;uniform vec3 uShallow;uniform vec3 uSkyReflect;uniform vec3 uSunColor;
  uniform float uAlpha;uniform float uFoam;uniform float uSpec;uniform float uNormal;
  uniform float uCaustic;uniform float uShoreFade;uniform float uWaveSpeed;uniform float uDim;
  varying vec3 vW;varying float vCrest;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  void main(){
   float t=uTime*uWaveSpeed;
   vec2 p=vW.xz;
   float camDist=length(cameraPosition-vW);
   float detailFade=exp(-camDist*.018);
   float n1=noise(p*.34+vec2(t*.18,t*.10));
   float n2=mix(.5,noise(p*.82-vec2(t*.24,t*.14)),.35+.65*detailFade);
   float n3=n2;
   vec3 N=normalize(vec3((n1-.5)*uNormal*1.1+(n2-.5)*uNormal*.5,1.,
    (n2-.5)*uNormal*1.1+(n1-.5)*uNormal*.5));
   vec3 V=normalize(cameraPosition-vW);
   float fres=pow(1.-max(dot(N,V),0.),4.);
   float dzf=vW.z+10.;float rzf=dzf>0.?13.8:14.66;
   float qf=length(vec2(vW.x/28.2,dzf/rzf));
   float shoreDist=(qf-1.107)*(length(vec2(vW.x,dzf))/max(qf,.001));
   /* same shoreline distance for outer islands (centres/radii mirror
      ISLANDS, waterline ~r+2): depth colour, foam and alpha must not
      switch behaviour away from Home or a colour seam appears there */
   shoreDist=min(shoreDist,distance(vW.xz,vec2(118.,124.))-23.);
   shoreDist=min(shoreDist,distance(vW.xz,vec2(-118.,148.))-25.);
   shoreDist=min(shoreDist,distance(vW.xz,vec2(6.,158.))-24.);
   /* ONE unified surface (17 Dec): very wide, gentle depth blend so
      shallow turquoise melts into deep blue with no visible seam line
      or two-colour split anywhere on the sea */
   float depthF=smoothstep(0.,85.,shoreDist);
   vec3 col=mix(uShallow,uDeep,clamp(depthF*.78+(n1-.5)*.13,0.,1.));
   col*= .92+.16*n2;
   col=mix(col,uSkyReflect,clamp(fres*.88+.04,0.,1.));
   vec3 R=reflect(-V,N);
   float sd=max(dot(R,uSun),0.);
   col+=uSunColor*(pow(sd,90.)*.55+pow(sd,24.)*.20+pow(sd,6.)*.05)*uSpec*(.35+.65*detailFade);
   float glint=pow(n2,7.)*.10*detailFade;
   col+=uSunColor*glint*uSpec*smoothstep(.05,.4,depthF);
   float caustic=pow(n1*n2,2.)*1.7*detailFade;
   col+=vec3(1.,.98,.9)*caustic*uCaustic*(1.-depthF*.6);
   float crestFoam=smoothstep(.70,.95,n2*.55+n3*.55)*smoothstep(.06,.26,vCrest);
   float waveBand=smoothstep(.78,.97,sin(p.x*.55+p.y*.38-t*2.1+n1*4.2)*.5+.5)
    *smoothstep(.55,.9,n3)*.5;
   crestFoam=max(crestFoam,waveBand*smoothstep(.03,.3,depthF));
   float lap=sin(t*1.25+atan(vW.x,vW.z+10.)*3.)*.9+sin(t*.62-atan(vW.x,vW.z+10.))*.55;
   float shoreFoam=exp(-abs(shoreDist-lap)*.82)*smoothstep(.28,.72,n3);
   shoreFoam+=exp(-abs(shoreDist-2.4-lap*.7)*1.25)*.42*smoothstep(.4,.8,n2);
   shoreFoam+=exp(-abs(shoreDist-4.6-lap*.6)*1.5)*.3*smoothstep(.45,.85,n3);
   float foam=clamp(crestFoam+shoreFoam,0.,1.)*uFoam;
   col=mix(col,vec3(.97,.99,1.),foam*.65);
   float dist=length(cameraPosition-vW);
   col=mix(col,uFog,smoothstep(55.,190.,dist));
   float edgeFade=smoothstep(-3.5-uShoreFade*2.,2.0,shoreDist);
   /* alpha depends ONLY on shoreline proximity, never on depthF:
      the old depth multiplier made foreground water ~18% transparent,
      revealing the Home terrain mesh edge (z=16) as a hard dark band */
   float alpha=uAlpha*mix(.08,1.,edgeFade);
   alpha=max(alpha,foam*.88*edgeFade);
   gl_FragColor=vec4(col*uDim,alpha);}`}));
water.rotation.x=-Math.PI/2;water.position.y=0;water.renderOrder=2;scene.add(water);
/* NO seabed plane (17 Dec): the flat green 0x7fa393 plane showed
   through the transparent water beyond the sand mesh edge (z=16) as
   a second flat green sea with a straight seam. One water surface
   only; the deep floor far below matches the water's deep colour so
   nothing two-tone can show through anywhere. */
const seabed=new THREE.Mesh(new THREE.PlaneGeometry(900,900),
 new THREE.MeshBasicMaterial({color:0x046a8a}));
seabed.rotation.x=-Math.PI/2;seabed.position.set(0,-30,60);seabed.visible=false;scene.add(seabed); /* full-screen overdraw removed: water alpha .97 */


/* ---------- procedural textures ---------- */
function canvasTex(size,fn,rx,ry){const c=document.createElement('canvas');c.width=c.height=size;
 fn(c.getContext('2d'),size);const t=new THREE.CanvasTexture(c);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);
 t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
const woodTex=canvasTex(256,(g,s)=>{g.fillStyle='#8a6844';g.fillRect(0,0,s,s);
 for(let i=0;i<900;i++){g.fillStyle='rgba('+(90+Math.random()*90|0)+','+(60+Math.random()*55|0)+',30,'+(.12+Math.random()*.25)+')';
  g.fillRect(Math.random()*s,Math.random()*s,20+Math.random()*70,1.4);}
 for(let y=0;y<s;y+=42){g.fillStyle='rgba(40,24,10,.75)';g.fillRect(0,y,s,3);}
 for(let i=0;i<26;i++){g.strokeStyle='rgba(60,38,18,.5)';g.beginPath();
  g.arc(Math.random()*s,Math.random()*s,3+Math.random()*6,0,7);g.stroke();}},3,3);
/* near-white grain: multiplied over every MAT() colour + used as bump, so no
   surface in the scene is a plain flat colour (fabric/metal/stone feel) */
const teakTex=canvasTex(512,(g,s)=>{g.fillStyle='#6e4525';g.fillRect(0,0,s,s);
 for(let plank=0;plank<8;plank++){const y0=plank*s/8;
  const grad=g.createLinearGradient(0,y0,0,y0+s/8);
  grad.addColorStop(0,'#8a5a33');grad.addColorStop(.45,'#a06a3a');
  grad.addColorStop(.8,'#7c4f2a');grad.addColorStop(1,'#5d3a1e');
  g.fillStyle=grad;g.fillRect(0,y0,s,s/8);
  for(let i=0;i<130;i++){const yy=y0+Math.random()*s/8;
   g.strokeStyle='rgba('+(40+Math.random()*60|0)+','+(24+Math.random()*38|0)+',12,'+(.25+Math.random()*.45)+')';
   g.lineWidth=.8+Math.random()*1.8;g.beginPath();g.moveTo(0,yy);
   for(let x=0;x<=s;x+=32)g.lineTo(x,yy+Math.sin(x*.02+plank*7+i)*2.2);g.stroke();}
  for(let i=0;i<26;i++){g.strokeStyle='rgba(226,178,116,'+(.18+Math.random()*.3)+')';
   g.lineWidth=1;const yy=y0+Math.random()*s/8;g.beginPath();g.moveTo(0,yy);
   g.lineTo(s,yy+Math.sin(plank+i)*3);g.stroke();}
  g.fillStyle='rgba(24,14,6,.9)';g.fillRect(0,y0+s/8-3,s,3);
  g.fillStyle='rgba(240,205,150,.35)';g.fillRect(0,y0,s,2);}
 for(let i=0;i<22;i++){const x=Math.random()*s,y=Math.random()*s;
  g.strokeStyle='rgba(46,28,12,.75)';g.lineWidth=2;g.beginPath();
  g.ellipse(x,y,4+Math.random()*7,2.5+Math.random()*4,0,0,7);g.stroke();
  g.fillStyle='rgba(30,18,8,.8)';g.beginPath();g.ellipse(x,y,2,1.4,0,0,7);g.fill();}
 for(let i=0;i<2600;i++){g.fillStyle='rgba(255,225,170,'+(Math.random()*.14)+')';
  g.fillRect(Math.random()*s,Math.random()*s,2,1);}},2,2);
const grainTex=canvasTex(256,(g,s)=>{g.fillStyle='#f4f4f4';g.fillRect(0,0,s,s);
 for(let i=0;i<9000;i++){const v=165+Math.random()*90|0;
  g.fillStyle='rgba('+v+','+v+','+v+',.55)';
  g.fillRect(Math.random()*s,Math.random()*s,1.5,1.5);}
 for(let i=0;i<260;i++){g.strokeStyle='rgba(180,180,180,.28)';g.beginPath();
  const x=Math.random()*s,y=Math.random()*s;
  g.moveTo(x,y);g.lineTo(x+rand(-14,14),y+rand(-3,3));g.stroke();}},2,2);
/* palm trunk: fibrous rings; frond: alpha-cut leaflets along a centre rib */
const palmTrunkTex=canvasTex(256,(g,s)=>{g.fillStyle='#8a6b48';g.fillRect(0,0,s,s);
 for(let y=0;y<s;y+=22){g.fillStyle='rgba(52,34,16,.85)';g.fillRect(0,y,s,5);
  g.fillStyle='rgba(214,178,128,.55)';g.fillRect(0,y+5,s,3);}
 for(let i=0;i<2600;i++){g.fillStyle='rgba('+(70+Math.random()*90|0)+','+(48+Math.random()*60|0)+',26,.5)';
  g.fillRect(Math.random()*s,Math.random()*s,2,7+Math.random()*14);}},2,4);
const frondTex=canvasTex(256,(g,s)=>{g.clearRect(0,0,s,s);
 g.strokeStyle='#3d5a33';g.lineWidth=7;g.beginPath();g.moveTo(s/2,s);g.lineTo(s/2,4);g.stroke();
 for(let i=0;i<34;i++){const t=i/34,y=s-8-t*(s-20),len=(1-t*.72)*s*.48;
  [-1,1].forEach(sd=>{g.strokeStyle=i%3?'#4a7a44':'#67855a';g.lineWidth=6-t*3;
   g.beginPath();g.moveTo(s/2,y);
   g.quadraticCurveTo(s/2+sd*len*.55,y-len*.28,s/2+sd*len,y-len*.08);g.stroke();});}},1,1);
const palmCrowns=[];


/* ---------- beach sand shore ---------- */
const homeQ=(x,z)=>{const dz=z+10;return Math.hypot(x/28.2,dz/(dz>0?13.8:14.66));};
const homeShoreDist=(x,z)=>{const dz=z+10,q=homeQ(x,z);
 return (q-1.107)*(Math.hypot(x,dz)/Math.max(q,.001));};
function sandHeight(x,z){
 const shore=4+Math.sin(x*.045)*1.8+Math.cos(x*.013)*1.2;
 const d=shore-z;
 let y;
 if(d>=0){const k=Math.min(1,d/24),sm=k*k*(3-2*k);
  y=sm*3.55+Math.pow(Math.max(0,d-20),1.22)*.028;}
 else y=d*.24-Math.min(1.6,Math.pow(-d,1.18)*.055);
 if(d>8)y+=Math.sin(x*.33+z*.47)*.045;
 /* old beach-house pad (2.52) DELETED with the house: it floated the
    character ~0.85 above the shop paths, then dropped him */
 /* V5 Sunrise Meadow: flat village plateau (ellipse centre 0,-10)
    blending smoothly into beach/sea, plus the windmill hill ellipsoid
    (centre 0,-22.5) the character can walk up via the stone stair.
    Analytic heights match the sample meshes exactly. */
 {const q=Math.hypot(x/25,(z+10)/13);
  const k=_smooth01((1.14-q)/.3);
  if(k>0)y=y*(1-k)+1.5*k;
  const hq=(x/10.5)*(x/10.5)+((z+23.5)/8.19)*((z+23.5)/8.19);
  if(hq<1)y=Math.max(y,.3+6.09*Math.sqrt(1-hq));}
 /* ISLAND EDGE: land ends at rocks+trees boundary (back z=-23.8, sides
    |x|=33.5); beyond that the sand falls away under the sea — no large
    empty sand plane behind/around the buildings */
 /* ISLAND: elliptical cap — Home is surrounded by sea on ALL sides
    (20 Dec Tuan: side slopes filled with water). Shoreline iq~1.107,
    seabed -1.9 beyond iq1.32; windmill hill preserved as headland. */
 const iq=homeQ(x,z);
 const cap=1.5-3.4*_smooth01((iq-.92)/.40)-4*_smooth01((iq-1.7)/1.1);
 const hq2=(x/10.5)*(x/10.5)+((z+23.5)/8.19)*((z+23.5)/8.19);
 const hillY=hq2<1?.3+6.09*Math.sqrt(1-hq2):-9;
 y=Math.min(y,Math.max(cap,hillY));
 return y;}
const terrainTex=canvasTex(512,(g,sz)=>{g.fillStyle='#e9e4d2';g.fillRect(0,0,sz,sz);
 /* large soft dirt/grass mottling */
 for(let i=0;i<260;i++){const x=Math.random()*sz,y=Math.random()*sz,r=18+Math.random()*70;
  const gr=g.createRadialGradient(x,y,0,x,y,r);
  const c=Math.random()<.5?'168,150,105':'150,165,120';
  gr.addColorStop(0,'rgba('+c+','+(.10+Math.random()*.16)+')');
  gr.addColorStop(1,'rgba('+c+',0)');g.fillStyle=gr;
  g.beginPath();g.arc(x,y,r,0,7);g.fill();}
 /* grass blade strokes */
 for(let i=0;i<9000;i++){const x=Math.random()*sz,y=Math.random()*sz,
   l=4+Math.random()*9,a=-Math.PI/2+(Math.random()-.5)*.9;
  g.strokeStyle='rgba('+(70+Math.random()*60|0)+','+(115+Math.random()*70|0)+','+
   (55+Math.random()*40|0)+','+(.25+Math.random()*.45)+')';g.lineWidth=1.3;
  g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();}
 /* sand/soil grain + pebbles */
 for(let i=0;i<22000;i++){const v=Math.random();
  g.fillStyle=v<.45?'rgba(190,160,105,.5)':(v<.8?'rgba(255,244,205,.5)':'rgba(120,95,60,.45)');
  g.fillRect(Math.random()*sz,Math.random()*sz,1.7,1.7);}
 for(let i=0;i<700;i++){const x=Math.random()*sz,y=Math.random()*sz,r=1+Math.random()*2.6;
  g.fillStyle='rgba('+(105+Math.random()*70|0)+','+(100+Math.random()*60|0)+','+
   (90+Math.random()*50|0)+',.75)';g.beginPath();g.arc(x,y,r,0,7);g.fill();
  g.fillStyle='rgba(255,255,255,.35)';g.beginPath();g.arc(x-r*.3,y-r*.3,r*.45,0,7);g.fill();}
 /* faint wind ripples in the sand */
 g.strokeStyle='rgba(195,160,100,.30)';g.lineWidth=2;
 for(let y=8;y<sz;y+=22){g.beginPath();
  for(let x=0;x<=sz;x+=16)g.lineTo(x,y+Math.sin(x*.09+y)*3);g.stroke();}},1,1);
terrainTex.anisotropy=8;
const sandTex=canvasTex(512,(g,sz)=>{g.fillStyle='#e8cf9e';g.fillRect(0,0,sz,sz);
 for(let i=0;i<26000;i++){const v=Math.random();
  g.fillStyle=v<.5?'rgba(190,150,90,.5)':(v<.85?'rgba(255,240,200,.55)':'rgba(140,105,60,.45)');
  g.fillRect(Math.random()*sz,Math.random()*sz,1.6,1.6);}
 g.strokeStyle='rgba(195,160,100,.35)';g.lineWidth=2;
 for(let y=8;y<sz;y+=22){g.beginPath();
  for(let x=0;x<=sz;x+=16)g.lineTo(x,y+Math.sin(x*.09+y)*3);g.stroke();}},1,1);
(function buildBeach(){
 const NX=128,NZ=84,pos=[],col=[],uv=[],idx=[];
 const dry=new THREE.Color(0xe6d3a8),damp=new THREE.Color(0xd9bd8d),
       wet=new THREE.Color(0xbd9663),under=new THREE.Color(0x4aa79b),
       deepSand=new THREE.Color(0x046a8a),tmp=new THREE.Color();
 /* non-uniform grid, same vertex count: dense near Home, then rows/
    columns stretch far under the sea so the mesh edge sits beyond
    fog range. The old z=16 edge showed through the water as the
    hard horizontal colour band in Tuan's pier screenshot. */
 const mapX=t=>{const s=t*2-1,a=Math.abs(s);
   return Math.sign(s)*(a<.78?a/.78*95:95+Math.pow((a-.78)/.22,1.7)*150);};
 const mapZ=t=>t<.76?-58+74*(t/.76):16+Math.pow((t-.76)/.24,1.8)*150;
 for(let iz=0;iz<=NZ;iz++)for(let ix=0;ix<=NX;ix++){
  const x=mapX(ix/NX),z=mapZ(iz/NZ),y=sandHeight(x,z);
  pos.push(x,y,z);uv.push(x/1.6,z/1.6);
  const iq=homeQ(x,z),sd=-homeShoreDist(x,z); /* sd>0 inland */
  if(y<-2.6)tmp.copy(deepSand);
  else if(y<-.65)tmp.copy(under).lerp(deepSand,clamp((-y-.65)/1.95,0,1));
  else if(y<-.15)tmp.copy(wet).lerp(under,clamp((-y-.15)/.5,0,1));
  else if(y<.35)tmp.copy(wet).lerp(damp,clamp((y+.15)/.5,0,1));
  else if(y<.9)tmp.copy(damp).lerp(dry,clamp((y-.35)/.55,0,1));
  else tmp.copy(dry);
  /* multi-scale ground detail: patchy grass/dirt tint inland,
     darker damp band near the waterline, slope shading */
  const patch=.5+.5*Math.sin(x*.31+Math.sin(z*.23)*2.1)*Math.sin(z*.27+Math.sin(x*.19)*1.7);
  if(sd>7&&iq<1.03)tmp.lerp(new THREE.Color(0x7fae62),clamp((sd-7)/14,0,1)*(.3+patch*.18));
  {const mq=Math.hypot(x/26,(z+10)/13); /* V5 meadow grass */
   if(mq<1.25&&y>.4)tmp.lerp(new THREE.Color(0x5da244),
    clamp((1.25-mq)/.35,0,1)*.92);
   /* side slopes left/right of Home are grass too, never plain sand:
      inner slope beside the shops included (18 Dec screenshot) */
   /* side slopes are SEA now: grass only inside the island ellipse */
   if(iq<1.03&&y>.55)tmp.lerp(new THREE.Color(0x5da244),.85);}
  const sl=Math.abs(sandHeight(x+.8,z)-y)+Math.abs(sandHeight(x,z+.8)-y);
  /* steep-slope dirt shading must not repaint Home slopes plain sand */
  if(sl>.16&&iq>=1.0)
   tmp.lerp(new THREE.Color(0x8a7a5c),clamp((sl-.16)*1.4,0,.55));
  const n=.93+patch*.04+((ix*37+iz*17)%10)*.006;
  col.push(tmp.r*n,tmp.g*n,tmp.b*n);}
 for(let iz=0;iz<NZ;iz++)for(let ix=0;ix<NX;ix++){
  const a=iz*(NX+1)+ix,b=a+1,c=a+NX+1,d=c+1;idx.push(a,c,b,b,c,d);}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geo.setIndex(idx);geo.computeVertexNormals();
 const sand=new THREE.Mesh(geo,new THREE.MeshPhongMaterial(
  {map:terrainTex,bumpMap:terrainTex,bumpScale:1.5,vertexColors:true,shininess:6}));
 sand.receiveShadow=true;scene.add(sand);
})();


/* animated wet-sand + foam lace ribbon: blends beach into sea, no hard cut */
const shoreRibbonU={uTime:{value:0}};
(function buildShoreRibbon(){
 const pos=[],uvA=[],idx=[],SEG=180;
 for(let i=0;i<=SEG;i++){const a=i/SEG*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
  [[1.03,0],[1.085,.46],[1.20,1]].forEach(([iq,v])=>{
   const x=ca*28.2*iq,z=-10+sa*(sa>0?13.8:14.66)*iq;
   pos.push(x,clamp(sandHeight(x,z),-.16,.10)+.045,z);uvA.push(i/SEG*36,v);});}
 for(let i=0;i<SEG;i++){const a=i*3;idx.push(a,a+3,a+1,a+1,a+3,a+4,a+1,a+4,a+2,a+2,a+4,a+5);}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvA,2));
 geo.setIndex(idx);
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:shoreRibbonU,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float uTime;varying vec2 vUv;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
   void main(){
    float lap=.5+.5*sin(uTime*1.2+vUv.x*1.7);
    float wet=smoothstep(0.,.48,vUv.y)*(1.-smoothstep(.72,1.,vUv.y));
    vec3 col=mix(vec3(.72,.55,.34),vec3(.55,.78,.76),smoothstep(.42,.95,vUv.y));
    float lace=noise(vec2(vUv.x*7.,vUv.y*9.-uTime*.85));
    float foamBand=exp(-abs(vUv.y-(.52+lap*.16))*7.5)*smoothstep(.38,.78,lace);
    foamBand+=exp(-abs(vUv.y-(.76+lap*.1))*11.)*.55*smoothstep(.45,.85,lace);
    col=mix(col,vec3(1.),clamp(foamBand,0.,1.)*.9);
    float a=wet*.34+foamBand*.72;
    a*=smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.9,1.,vUv.y));
    gl_FragColor=vec4(col,a);}`});
 const mesh=new THREE.Mesh(geo,mat);mesh.renderOrder=3;scene.add(mesh);
})();

/* ---------- GLB loading (embedded base85+gzip, no blob) ---------- */
const glbLoaded={};
async function glbBytes(name){const packed=window.__GLB[name];if(!packed)return null;
 const u=decode85(packed);
 if(u[0]===0x1f&&u[1]===0x8b){ /* gzip-packed GLB: lossless, keeps file <10MB for WhatsApp */
  const stream=new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).arrayBuffer();}
 return u.buffer;}
const loader=new GLTFLoader();
function loadGLB(name){return new Promise(async res=>{
 const buf=await glbBytes(name).catch(()=>null);if(!buf){res(null);return;}
 loader.parse(buf,'',g=>{const maxA=renderer.capabilities.getMaxAnisotropy();g.scene.traverse(o=>{
  /* decimated GLBs omit normals (bytes fund UV-seam verts); recompute
     the same area-weighted smooth normals the optimizer used to bake */
  if(o.geometry&&o.geometry.attributes.position&&!o.geometry.attributes.normal)o.geometry.computeVertexNormals();
  if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{['map','normalMap','roughnessMap','metalnessMap','emissiveMap'].forEach(k=>{if(m[k]){m[k].anisotropy=Math.min(8,maxA);m[k].needsUpdate=true;}});});}});glbLoaded[name]=true;res(g);},e=>{console.warn('GLB load failed',name,e&&e.message);window.__glbErr=name+': '+(e&&e.message);res(null);});});}
/* Priority streaming queue: START only waits for Lewis + current
   boat + current rod. Everything else streams in behind gameplay,
   one at a time with idle gaps; shops/catch can jump the queue. */
const _glbQueue=[],_glbPending={},_glbUrgent=new Set();
function ensureGLB(name,front){
 if(front)_glbUrgent.add(name);
 if(glbLoaded[name])return Promise.resolve(true);
 if(_glbPending[name]){if(front){const i=_glbQueue.indexOf(name);
   if(i>0){_glbQueue.splice(i,1);_glbQueue.unshift(name);}}
  return _glbPending[name].pr;}
 let _res;const pr=new Promise(res=>{_res=res;});_glbPending[name]={res:_res,pr};
 if(front)_glbQueue.unshift(name);else _glbQueue.push(name);
 window.__deferredAll=_glbQueue.slice();
 return pr;}
let _streaming=false;
async function streamDeferredGLBs(){
 if(_streaming)return;_streaming=true;
 while(_glbQueue.length){
  /* first 10s of gameplay: only urgent (shop/catch/equipped) GLBs load,
     background species wait so opening frames stay smooth */
  if(typeof playing!=='undefined'&&playing&&window.__playStartedAt&&
     performance.now()-window.__playStartedAt<10000&&
     !_glbUrgent.has(_glbQueue[0])){
   await new Promise(r=>setTimeout(r,500));continue;}
  const name=_glbQueue.shift();_glbUrgent.delete(name);
  window.__deferredAll=_glbQueue.slice();
  const g=await loadGLB(name).catch(()=>null);
  const pend=_glbPending[name];delete _glbPending[name];
  if(g&&typeof onDeferredGLB==='function')try{onDeferredGLB(name,g);}catch(e){}
  if(pend&&pend.res)pend.res(!!g);
  /* idle gap: never hitch a gameplay frame for background species */
  await new Promise(r=>{if(window.requestIdleCallback)
   requestIdleCallback(()=>r(),{timeout:120});else setTimeout(r,30);});}
 _streaming=false;window.__deferredAll=[];
 if(typeof refreshAquarium==='function')refreshAquarium();
 if(typeof refreshHotbar==='function')refreshHotbar();}
function fitModel(obj,targetSize,alignGround){
 const box=new THREE.Box3().setFromObject(obj),size=box.getSize(new THREE.Vector3());
 const maxDim=Math.max(size.x,size.y,size.z)||1,s=targetSize/maxDim;
 obj.scale.setScalar(s);
 const box2=new THREE.Box3().setFromObject(obj),c=box2.getCenter(new THREE.Vector3());
 obj.position.x-=c.x;obj.position.z-=c.z;
 if(alignGround)obj.position.y-=box2.min.y;else obj.position.y-=c.y;
 const wrap=new THREE.Group();wrap.add(obj);
 wrap.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 return wrap;}
/* Build a species' 3D model: GLB clone, or the procedural giant squid.
   shape:[thickness,height,length] gives eel/stingray/arowana silhouettes. */

/* Real GLB fish: Polyy CC0 + Mint CC0 + Vinish CC BY, exact species
   models with PBR textures. Static meshes get a vertex-shader swim bend
   (world-space, tail-weighted) so every fish swims. Head = +Z after the
   per-model yaw fix below. */
const FISH_YAW={bass:Math.PI/2,moray:Math.PI/2,angelfish:-Math.PI/2};
const FISH_BEND_AMP={seahorse:.25,manta:.5,flounder:.4,sunfish:.35,puffer:.4,goldfish:.7,betta:.7};
const bendMats=[];
function applyFishBend(obj,len,ampMul){
 const entry={obj,len,amp:len*.055*(ampMul==null?1:ampMul),
  phase:Math.random()*9,speed:6.5+Math.random()*2,shaders:[]};
 obj.traverse(o=>{if(o.isMesh&&o.material){
  o.material=o.material.clone();
  o.material.onBeforeCompile=sh=>{
   sh.uniforms.uBendTime={value:0};sh.uniforms.uBendPhase={value:entry.phase};
   sh.uniforms.uBendAmp={value:entry.amp};sh.uniforms.uBendLen={value:entry.len};
   sh.uniforms.uBendOrigin={value:new THREE.Vector3()};
   sh.uniforms.uBendFwd={value:new THREE.Vector3(0,0,1)};
   sh.uniforms.uBendRight={value:new THREE.Vector3(1,0,0)};
   sh.vertexShader=('uniform float uBendTime;uniform float uBendPhase;'+
    'uniform float uBendAmp;uniform float uBendLen;uniform vec3 uBendOrigin;'+
    'uniform vec3 uBendFwd;uniform vec3 uBendRight;\n')+sh.vertexShader.replace(
    '#include <project_vertex>',
    `vec4 wp4=modelMatrix*vec4(transformed,1.0);
     float along=dot(wp4.xyz-uBendOrigin,uBendFwd);
     float tailW=smoothstep(0.45,-0.55,along/max(uBendLen,0.001));
     float bendOff=sin(uBendTime*7.0+uBendPhase-along*2.4/max(uBendLen,0.001))
       *uBendAmp*(0.25+0.75*tailW);
     wp4.xyz+=uBendRight*bendOff;
     vec4 mvPosition=viewMatrix*wp4;
     gl_Position=projectionMatrix*mvPosition;`);
   entry.shaders.push(sh);};
  o.material.customProgramCacheKey=()=>'fishbend';
  o.material.needsUpdate=true;}});
 bendMats.push(entry);return entry;}
const _bendV=new THREE.Vector3(),_bendQ=new THREE.Quaternion(),
 _bendFwd=new THREE.Vector3(),_bendRight=new THREE.Vector3();
function updateFishBend(t){
 for(let i=bendMats.length-1;i>=0;i--){const e=bendMats[i];
  if(!e.obj.parent&&!e.obj.isScene){/* keep: thumbnails render off-scene */}
  e.obj.getWorldPosition(_bendV);
  e.obj.getWorldQuaternion(_bendQ);
  _bendFwd.set(0,0,1).applyQuaternion(_bendQ);
  _bendRight.set(1,0,0).applyQuaternion(_bendQ);
  e.shaders.forEach(sh=>{sh.uniforms.uBendTime.value=t*e.speed/7;
   sh.uniforms.uBendOrigin.value.copy(_bendV);
   sh.uniforms.uBendFwd.value.copy(_bendFwd);
   sh.uniforms.uBendRight.value.copy(_bendRight);});}}

/* GLB fish ONLY: no code-added decorations / marking patches on fish
   (no stripe bars, dorsal spine cones, side fins, spots, bands, bills,
   teeth, sails, fork tails, eyes). The textured GLB model is the fish.
   Removed 16 Dec 2026: addSpeciesDetail() caused floating dorsal cones,
   a thick lateral stripe bar and a flat green fin on the bass closeup. */
function makeSpeciesModel(sp,targetSize){
 if(sp.key==='eel'||sp.key==='stingray'||sp.key==='squidboss')targetSize*=1.55;
 let m;
 if(sp.model==='squid3d'){
  const g=makeBaitModel('squid');g.rotation.z=Math.PI/2; /* horizontal */
  g.traverse(o=>{if(o.isMesh){o.material=o.material.clone();
   if(o.material.color)o.material.color.multiply(new THREE.Color(0x7c3aed));}});
  m=fitModel(g,targetSize,false);
 }else{
  const src=fishModels[sp.model];if(!src)return null;
  const inner=src.scene.clone(true);
  if(FISH_YAW[sp.model])inner.rotation.y=FISH_YAW[sp.model];
  m=fitModel(inner,targetSize,false);
 }
 if(sp.shape)m.scale.multiply(new THREE.Vector3(sp.shape[0],sp.shape[1],sp.shape[2]));
 applyFishBend(m,targetSize,FISH_BEND_AMP[sp.model]);
 return m;}

/* ===== TIER FX: every rarity reads instantly =====
   Common plain · Uncommon green shimmer · Rare blue glow + bubbles ·
   Epic purple aura + particles · Legendary golden aura + rays + confetti ·
   Boss red/gold dramatic aura + rays.
   Attached to catch-arc fish, catch-card fish, showcase fish, aquarium fish. */
const RARITY_FX={
 Common:{color:0x9ca3af,css:'#9ca3af',glow:0,particles:0,rays:0,confetti:0,notes:[523,659]},
 Uncommon:{color:0x4ade80,css:'#4ade80',glow:.16,particles:14,rays:0,confetti:0,notes:[523,659,784]},
 Rare:{color:0x38bdf8,css:'#38bdf8',glow:.3,particles:26,rays:0,confetti:10,notes:[523,659,784,1046]},
 Epic:{color:0xc084fc,css:'#c084fc',glow:.45,particles:44,rays:0,confetti:26,notes:[587,740,880,1174,1479]},
 Legendary:{color:0xfbbf24,css:'#fbbf24',glow:.62,particles:64,rays:8,confetti:52,notes:[659,831,987,1318,1661,1975]},
 Boss:{color:0xef4444,css:'#ef4444',glow:.8,particles:90,rays:12,confetti:80,notes:[392,523,659,784,1046,1318,1568]}};
const tierFxList=[];
let _glowTex=null;
function glowTexture(){if(_glowTex)return _glowTex;
 _glowTex=canvasTex(128,(g,sz)=>{const gr=g.createRadialGradient(sz/2,sz/2,2,sz/2,sz/2,sz/2);
  gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.35,'rgba(255,255,255,.45)');
  gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,sz,sz);});
 return _glowTex;}
function makeTierAura(sp,scale){
 const fx=sp.boss?RARITY_FX.Boss:(RARITY_FX[sp.rarity]||RARITY_FX.Common);
 if(!fx.particles&&!fx.glow)return null;
 const g=new THREE.Group();const sc=scale||1;
 const spr=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture(),
  color:fx.color,transparent:true,opacity:fx.glow*.5,depthWrite:false,
  blending:THREE.AdditiveBlending}));
 spr.scale.set(3.4*sc,2.2*sc,1);g.add(spr);
 let pts=null;
 if(fx.particles){
  const n=fx.particles,pos=new Float32Array(n*3),seed=[];
  for(let i=0;i<n;i++){seed.push({a:Math.random()*Math.PI*2,r:.55+Math.random()*1.05,
   y:(Math.random()-.5)*1.1,sp:.7+Math.random()*1.3,ph:Math.random()*9});}
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  pts=new THREE.Points(geo,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,color:fx.color,
   size:sp.rarity==='Rare'?.09:.075,transparent:true,opacity:.95,
   depthWrite:false,blending:THREE.AdditiveBlending}));
  pts.userData.seed=seed;g.add(pts);}
 let rays=null;
 if(fx.rays){rays=new THREE.Group();
  const rayM=new THREE.MeshBasicMaterial({color:sp.boss?0xf59e0b:0xfde68a,
   transparent:true,opacity:.1,side:THREE.DoubleSide,depthWrite:false,
   blending:THREE.AdditiveBlending});
  for(let i=0;i<fx.rays;i++){const a=i/fx.rays*Math.PI*2;
   const ray=new THREE.Mesh(new THREE.ConeGeometry(.09*sc,2.2*sc,4),rayM);
   ray.position.set(Math.cos(a)*1.35*sc,Math.sin(a)*1.35*sc,-.55*sc);
   ray.rotation.z=a-Math.PI/2;rays.add(ray);}
  g.add(rays);}
 g.userData={pts,rays,spr,ph:Math.random()*9,sc,boss:!!sp.boss,
  baseGlow:fx.glow*.5};
 tierFxList.push(g);return g;}
function attachTierAura(parent,sp,scale){
 const a=makeTierAura(sp,scale);if(a)parent.add(a);return a;}
function updateTierFx(t){
 for(let i=tierFxList.length-1;i>=0;i--){const g=tierFxList[i];
  if(!g.parent){tierFxList.splice(i,1);continue;}
  const u=g.userData;
  if(u.spr)u.spr.material.opacity=u.baseGlow*(.82+.28*Math.sin(t*3.2+u.ph));
  if(u.rays){u.rays.rotation.z=t*(u.boss?.85:.5);
   const s=1+.1*Math.sin(t*4+u.ph);u.rays.scale.set(s,s,1);}
  if(u.pts){const pos=u.pts.geometry.attributes.position,seed=u.pts.userData.seed;
   for(let j=0;j<seed.length;j++){const s=seed[j],a=s.a+t*s.sp;
    pos.setXYZ(j,Math.cos(a)*s.r*u.sc,
     s.y*u.sc+Math.sin(t*1.8+s.ph)*.22*u.sc+((t*.24+s.ph)%1)*.5*u.sc,
     Math.sin(a)*s.r*u.sc*.62);}
   pos.needsUpdate=true;}}}
/* celebration: confetti burst scaled by tier, no camera shake */
function celebrateCatch(sp){
 const fx=sp.boss?RARITY_FX.Boss:(RARITY_FX[sp.rarity]||RARITY_FX.Common);
 sfx.catchTier(sp);
 if(fx.confetti){
  let el=document.getElementById('catchConfetti');
  if(!el){el=document.createElement('div');el.id='catchConfetti';document.body.appendChild(el);}
  const cols=[fx.css,'#ffffff','#facc15','#38bdf8','#4ade80','#f472b6'];
  let html='';
  for(let i=0;i<fx.confetti;i++)
   html+='<i style="left:'+(Math.random()*100)+'%;background:'+cols[i%cols.length]+
    ';animation-delay:'+(Math.random()*.45)+'s;animation-duration:'+(1.5+Math.random())+'s;transform:rotate('+
    Math.floor(Math.random()*360)+'deg)"></i>';
  el.innerHTML=html;el.className='on';
  clearTimeout(el._t);el._t=setTimeout(()=>{el.className='';el.innerHTML='';},3200);}
 /* no camera/screen shake on catch (user 16 Dec) */}
/* detailed scale texture: overlapping scale arcs, used as bump on every fish */
let _scaleTex=null;
function scaleTexture(){if(_scaleTex)return _scaleTex;
 _scaleTex=canvasTex(256,(g,sz)=>{g.fillStyle='#808080';g.fillRect(0,0,sz,sz);
  const R=17;
  for(let row=0;row<sz/(R*.72)+1;row++)for(let col=-1;col<sz/(R*1.15)+1;col++){
   const x=col*R*1.15+(row%2?R*.57:0),y=row*R*.72;
   const gr=g.createRadialGradient(x,y+R*.25,2,x,y+R*.25,R);
   gr.addColorStop(0,'#c8c8c8');gr.addColorStop(.72,'#8a8a8a');gr.addColorStop(1,'#3d3d3d');
   g.fillStyle=gr;g.beginPath();g.arc(x,y,R,0,Math.PI);g.fill();
   g.strokeStyle='rgba(30,30,30,.85)';g.lineWidth=2;
   g.beginPath();g.arc(x,y,R,0,Math.PI);g.stroke();}
  for(let i=0;i<900;i++){g.fillStyle='rgba(255,255,255,'+(Math.random()*.14)+')';
   g.fillRect(Math.random()*sz,Math.random()*sz,2,1);}},3,2);
 return _scaleTex;}

function tintSpeciesModel(m,sp,cloneMats){
 /* Real PBR textures stay untouched (no tint wash, no procedural scale
    bump over them); rarity reads via emissive lift + tier aura. */
 if(!m)return m;
 const fx=sp.boss?RARITY_FX.Boss:(RARITY_FX[sp.rarity]||RARITY_FX.Common);
 const rank=sp.boss?5:({Common:0,Uncommon:1,Rare:2,Epic:3,Legendary:4}[sp.rarity]||0);
 m.traverse(o=>{if(o.isMesh&&o.material){
  if(cloneMats)o.material._catchClone=true;
  if(o.material.emissive){
   if(sp.glow)o.material.emissive=new THREE.Color(0x0a7a5e);
   else if(rank>=1){o.material.emissive=new THREE.Color(fx.color);
    o.material.emissiveIntensity=.012+rank*.016;}
   else o.material.emissiveIntensity=0;}
  if('roughness' in o.material)o.material.roughness=Math.max(.3,.55-rank*.05);
  if('metalness' in o.material)o.material.metalness=rank>=3?.18+(rank-3)*.12:.06;}});
 return m;}

/* ---------- world objects ---------- */
const world=new THREE.Group();scene.add(world);
let boat=null,boatBaseY=0,buoy=null,shark=null,sharkFin=null;
const boatModels={};
const boatDrive={on:false,spawned:false,heading:0,speed:0,lean:0,steer:0,helmAngle:0,mode:'deck',deckX:0,deckZ:-1.2,moved:false,stopT:0};
let gasHeld=false,steerHeld=0,brakeHeld=false;
function bindDriveBtn(id,on,off){const b=$(id);if(!b)return;
 /* multitouch-safe: GAS with one thumb + steer with the other.
    Track the owning pointerId so the other finger's up/cancel (or a
    pointerleave as the thumb slides) can never release this button. */
 let activeId=null;
 const start=e=>{e.preventDefault();if(activeId!==null)return;
  activeId=e.pointerId;try{b.setPointerCapture(e.pointerId);}catch(_){}on();};
 const end=e=>{if(e.pointerId!==activeId)return;e.preventDefault();
  activeId=null;off();};
 b.addEventListener('pointerdown',start);
 ['pointerup','pointercancel'].forEach(ev=>b.addEventListener(ev,end));}
bindDriveBtn('gasBtn',()=>gasHeld=true,()=>gasHeld=false);
bindDriveBtn('steerLBtn',()=>steerHeld=-1,()=>{if(steerHeld<0)steerHeld=0;});
bindDriveBtn('steerRBtn',()=>steerHeld=1,()=>{if(steerHeld>0)steerHeld=0;});
bindDriveBtn('brakeBtn',()=>brakeHeld=true,()=>brakeHeld=false);
let boatWake=null;
const fishModels={},swimmers=[],birds=[],foamRings=[];
/* Fish schools live in FIXED water zones (beach / pier / open sea / coral
   reef). They never follow the character or the bobber — walking along the
   shore must not drag the school with you (bug reported 15 Dec).
   Shark is hard-limited to deep water: never shore/sand/pier shallows. */
const FISH_ZONES=[
 {key:'beach',x:-9,z:15,r:4},
 {key:'pier',x:7.5,z:28,r:4.5},
 {key:'open',x:-20,z:42,r:6},
 {key:'coral',x:85,z:124,r:5},
 {key:'deep',x:-150,z:148,r:5.5},
 {key:'golden',x:-29,z:158,r:6}];
const fishAnchor=new THREE.Vector3(FISH_ZONES[0].x,0,FISH_ZONES[0].z); /* legacy API */
const SHARK_MIN_Z=30; /* pier ends z=24.6, shoreline z~4: deep water only */
const sharkState={x:24,z:40,heading:2.4,tx:10,tz:44,retarget:0};

/* ---------- character standing on the sand, rod in hands ---------- */
const _matCache=new Map();
const MAT=c=>{if(!_matCache.has(c))_matCache.set(c,
 new THREE.MeshPhongMaterial({color:c,shininess:28,
 map:grainTex,bumpMap:grainTex,bumpScale:.6}));
 return _matCache.get(c);};
function limb(parent,a,b,r,mat){
 const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b);
 const dir=B.clone().sub(A),len=dir.length();
 const m=new THREE.Mesh(new THREE.CylinderGeometry(r*.82,r,len,7),mat);
 m.position.copy(A).add(B).multiplyScalar(.5);
 m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
 m.castShadow=true;parent.add(m);return m;}
function ball(parent,x,y,z,r,mat,sy){const m=new THREE.Mesh(new THREE.SphereGeometry(r,11,8),mat);
 m.position.set(x,y,z);if(sy)m.scale.y=sy;m.castShadow=true;parent.add(m);return m;}
function box(parent,x,y,z,w,h,d,mat,ry){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
 m.position.set(x,y,z);if(ry)m.rotation.y=ry;m.castShadow=m.receiveShadow=true;parent.add(m);return m;}

const charGroup=new THREE.Group();
charGroup.position.set(0,sandHeight(0,.8),.8);
charGroup.rotation.y=.1;charGroup.scale.setScalar(1.12);
world.add(charGroup);
/* soft blob contact shadow: radial-fade, slope-aligned, never a solid disc */
const blobTex=canvasTex(128,(g,sz)=>{const gr=g.createRadialGradient(sz/2,sz/2,4,sz/2,sz/2,sz/2);
 gr.addColorStop(0,'rgba(52,36,18,.62)');gr.addColorStop(.55,'rgba(52,36,18,.34)');
 gr.addColorStop(1,'rgba(52,36,18,0)');g.fillStyle=gr;g.fillRect(0,0,sz,sz);});
function blobShadow(parent,x,y,z,r,op){const m=new THREE.Mesh(new THREE.CircleGeometry(r,26),
 new THREE.MeshBasicMaterial({map:blobTex,transparent:true,opacity:op==null?.85:op,
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
 m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.renderOrder=1;parent.add(m);return m;}
const contact=blobShadow(world,0,sandHeight(0,.8)+.035,.8,.72,.9);
const skin=MAT(0xc98a5e),shirt=MAT(0x0e7490),vest=MAT(0xc97a2e),shortsM=MAT(0x334155),bootM=MAT(0x3f2d20);
/* boots + legs: soles at local y=0 = sand surface */
const charBoots=[],charLegs=[];
[-.24,.24].forEach(x=>{
 charBoots.push(box(charGroup,x,.09,.1,.34,.18,.62,bootM));            /* boot, sole on sand */
 charLegs.push(limb(charGroup,[x,.16,0],[x,.78,0],.145,skin)); /* leg */
 limb(charGroup,[x,.72,0],[x,1.08,0],.19,shortsM);}); /* shorts leg */
box(charGroup,0,1.14,0,.78,.34,.48,shortsM);            /* shorts */
const torso=box(charGroup,0,1.62,0,.86,.78,.52,shirt);  /* torso */
box(charGroup,0,1.66,.28,.7,.62,.08,vest);              /* life vest front */
box(charGroup,-.3,1.66,.3,.13,.6,.05,MAT(0xffffff));
box(charGroup,.3,1.66,.3,.13,.6,.05,MAT(0xffffff));
ball(charGroup,-.46,1.94,0,.2,shirt);ball(charGroup,.46,1.94,0,.2,shirt);
/* articulated arms: fishing pose when rod equipped, swing at sides when rod off */
let armBlend=1; /* 1=fishing pose, 0=normal arms */
function makeArm(side){ /* side -1 left, +1 right */
 const shoulder=new THREE.Group();shoulder.position.set(side*.46,1.92,0);charGroup.add(shoulder);
 limb(shoulder,[0,0,0],[side*.07,-.46,0],.135,shirt).userData.povKeep=true;
 const elbow=new THREE.Group();elbow.position.set(side*.07,-.46,0);shoulder.add(elbow);
 limb(elbow,[0,0,0],[side*.03,-.44,0],.115,skin).userData.povKeep=true;
 ball(elbow,side*.03,-.48,0,.14,skin).userData.povKeep=true; /* hand */
 return{shoulder,elbow,side};}
const charArmL=makeArm(-1),charArmR=makeArm(1);
/* head + fishing hat */
const headMesh=ball(charGroup,0,2.38,0,.37,skin,1.08);headMesh.userData.head=true;
ball(charGroup,-.13,2.44,.33,.045,MAT(0x1f2937)).userData.head=true;ball(charGroup,.13,2.44,.33,.045,MAT(0x1f2937)).userData.head=true;
ball(charGroup,0,2.32,.37,.06,skin).userData.head=true;
const smile=new THREE.Mesh(new THREE.TorusGeometry(.13,.028,8,18,Math.PI),MAT(0x7c2d12));
smile.userData.head=true;smile.position.set(0,2.24,.34);smile.rotation.z=Math.PI;charGroup.add(smile);
const brim=new THREE.Mesh(new THREE.CylinderGeometry(.58,.62,.07,22),MAT(0xe7c873));
brim.userData.head=true;brim.position.y=2.66;brim.castShadow=true;charGroup.add(brim);
const hatTop=new THREE.Mesh(new THREE.CylinderGeometry(.34,.4,.34,18),MAT(0xd9b95c));
hatTop.userData.head=true;hatTop.position.y=2.84;hatTop.castShadow=true;charGroup.add(hatTop);
const hatBand=new THREE.Mesh(new THREE.CylinderGeometry(.41,.42,.12,18),MAT(0x0e7490));
hatBand.userData.head=true;hatBand.position.y=2.72;charGroup.add(hatBand);

/* ===== HISTATU LORE RODS (sample 3, picked by Miskin 15 Dec 2026) =====
   Every tier a different MODEL + theme, never a recolor, never plain:
   1 Driftwood: gnarled pale driftwood, branch stubs, knots, rope-wrap
     grip + hanging rope loop, tiny wooden spool reel, 4 big wire guides.
   2 Emberbark: charred black bark, glowing orange ember cracks
     (emissive texture), leather grip, copper bands, ember particles.
   3 Marshstalker: vine spiral climbing the blank, moss, leaves, lily
     pads, tiny mushrooms, bark grip, bronze reel.
   4 Coralspine: bone-white spiky spine, coral clusters, shells,
     starfish, pearl reel, bone guides with coral.
   5 Duskweaver: violet blank, gold spiral, translucent dusk ribbons
     weaving around the top, star sparkles, gem reel.
   Realistic spinning reel (spool/bail/crank) + ceramic guides on every
   tier. Grip point y=.44, reel seat y~0 for all tiers (Lewis hand
   attach); blank along +Y, guides + reel on +Z. Same model in hand,
   tent display and shop thumbnails. */
let reelSpin=null;
const ROD_SCALE=.74; /* 21 Dec Tuan night cast: .55 read as a thin line on
   phone gameplay camera; .66 + cross-section below keeps Histatu detail
   readable idle/cast/reel without a giant rod (grip->tip ~2.9 units) */
const ROD_TIP_Y=[4.87,4.87,4.87,4.87,4.87]; /* uniform sample scale .5, all tiers same length as poster */
const ROD_GLOW=[0,0xff7a1a,0x4ade80,0x2dd4bf,0xa855f7];
/* ===== HISTATU LORE RODS in game (Tuan ACC 20 Dec 2026) =====
   Ported persis from rod-candidates/histatu.html sample Tuan approved
   ('Okey bagus', all extra details): Driftwood / Emberbark /
   Marshstalker / Coralspine / Duskweaver, procedural textures +
   per-tier props (moss+shell, smoke+embers, frog+dew+roots,
   crab+pearls, moon+comet+crystals). Plain tube rod + Vinish GLB
   rods removed, no stacking. Seeded RNG per tier + cached template
   clone, so hand model == shop preview exactly.
   Sample axis: blank +X (butt 0, grip ~1.15, tip 10), guides +Y,
   reel -Y. Game axis: blank +Y, grip y=.44, tip ROD_TIP_Y[tier],
   guides -Z (above blank), reel +Z (below blank). */
let histSeed=1;
function histRand(){histSeed=(histSeed*1103515245+12345)&0x7fffffff;
 return histSeed/0x7fffffff;}
const histR=(a,b)=>a+histRand()*(b-a);
let histWoodTex,histBarkTex,histEmberTex,histMossTex,histBoneTex,
 histNebulaTex,histRopeTex,histLeatherTex,histLineTex,histTexReady=false;
function histTextures(){if(histTexReady)return;histTexReady=true;histSeed=987654321;
function histCtex(w,h,draw,rx=1,ry=1){const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;}
histWoodTex=histCtex(512,256,(x,w,h)=>{x.fillStyle='#a9763e';x.fillRect(0,0,w,h);
 for(let j=0;j<h;j+=5){x.strokeStyle=`rgba(${60+histR(0,50)|0},${34+histR(0,26)|0},12,${histR(.35,.8)})`;x.lineWidth=histR(1.5,4);
  x.beginPath();x.moveTo(0,j);for(let i=0;i<=w;i+=32)x.lineTo(i,j+Math.sin(i*.02+j)*5+histR(-2,2));x.stroke();}
 for(let i=0;i<7;i++){const kx=histR(30,w-30),ky=histR(20,h-20);
  for(let r=16;r>2;r-=3){x.strokeStyle='rgba(70,42,16,.75)';x.lineWidth=2.4;
   x.beginPath();x.ellipse(kx,ky,r*1.7,r,0,0,7);x.stroke();}
  x.fillStyle='#4a2c10';x.beginPath();x.ellipse(kx,ky,5,3.4,0,0,7);x.fill();}
 for(let i=0;i<2600;i++){x.fillStyle=`rgba(${histR(90,220)|0},${histR(55,140)|0},30,.28)`;x.fillRect(histR(0,w),histR(0,h),histR(2,7),1.6);}},2,1);
histBarkTex=histCtex(512,256,(x,w,h)=>{x.fillStyle='#332016';x.fillRect(0,0,w,h);
 for(let i=0;i<130;i++){x.fillStyle=`rgb(${histR(42,88)|0},${histR(26,54)|0},${histR(16,34)|0})`;x.fillRect(histR(0,w),0,histR(5,17),h);}
 for(let i=0;i<900;i++){x.fillStyle=`rgba(0,0,0,${histR(.2,.55)})`;x.fillRect(histR(0,w),histR(0,h),histR(3,14),histR(2,6));}},2,1);
histEmberTex=histCtex(512,256,(x,w,h)=>{x.fillStyle='#000';x.fillRect(0,0,w,h);
 for(let i=0;i<30;i++){let px=histR(0,w),py=histR(0,h);x.strokeStyle='#ff7a1a';x.lineWidth=histR(2.5,5);
  x.shadowColor='#ff5500';x.shadowBlur=13;x.beginPath();x.moveTo(px,py);
  for(let s=0;s<6;s++){px+=histR(-46,72);py+=histR(-26,26);x.lineTo(px,py);}x.stroke();
  x.strokeStyle='#ffd23e';x.lineWidth=1.4;x.stroke();}
 for(let i=0;i<110;i++){x.fillStyle='#ffb03a';x.shadowColor='#ff6600';x.shadowBlur=9;
  x.beginPath();x.arc(histR(0,w),histR(0,h),histR(1.4,3.6),0,7);x.fill();}},2,1);
histMossTex=histCtex(512,256,(x,w,h)=>{x.fillStyle='#35591f';x.fillRect(0,0,w,h);
 for(let i=0;i<5200;i++){x.fillStyle=`rgb(${histR(46,118)|0},${histR(100,182)|0},${histR(30,70)|0})`;
  x.beginPath();x.arc(histR(0,w),histR(0,h),histR(2,7),0,7);x.fill();}
 for(let i=0;i<260;i++){x.fillStyle=`rgba(200,240,150,${histR(.25,.7)})`;x.fillRect(histR(0,w),histR(0,h),2.4,histR(4,11));}},2,1);
histBoneTex=histCtex(512,256,(x,w,h)=>{x.fillStyle='#ecdfc2';x.fillRect(0,0,w,h);
 for(let i=0;i<2000;i++){x.fillStyle=`rgba(${histR(150,200)|0},${histR(128,168)|0},${histR(92,124)|0},.4)`;
  x.fillRect(histR(0,w),histR(0,h),histR(2,10),histR(1,3));}
 for(let j=0;j<h;j+=26){x.fillStyle='rgba(146,120,82,.55)';x.fillRect(0,j,w,4);}
 for(let i=0;i<26;i++){x.strokeStyle='rgba(120,96,60,.6)';x.lineWidth=1.6;x.beginPath();
  const sx=histR(0,w),sy=histR(0,h);x.moveTo(sx,sy);x.lineTo(sx+histR(-60,60),sy+histR(-16,16));x.stroke();}},2,1);
histNebulaTex=histCtex(512,256,(x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);
 g.addColorStop(0,'#451570');g.addColorStop(.5,'#7d26b5');g.addColorStop(1,'#320e5c');
 x.fillStyle=g;x.fillRect(0,0,w,h);
 for(let i=0;i<36;i++){const rg=x.createRadialGradient(histR(0,w),histR(0,h),2,histR(0,w),histR(0,h),histR(30,95));
  rg.addColorStop(0,`rgba(${histR(160,235)|0},${histR(70,140)|0},255,.36)`);rg.addColorStop(1,'rgba(80,0,160,0)');
  x.fillStyle=rg;x.fillRect(0,0,w,h);}
 for(let i=0;i<420;i++){x.fillStyle=`rgba(255,255,255,${histR(.5,1)})`;
  const sx=histR(0,w),sy=histR(0,h);x.beginPath();x.arc(sx,sy,histR(.8,2.6),0,7);x.fill();
  if(i%17===0){x.strokeStyle='rgba(255,240,190,.9)';x.lineWidth=1.3;x.beginPath();
   x.moveTo(sx-7,sy);x.lineTo(sx+7,sy);x.moveTo(sx,sy-7);x.lineTo(sx,sy+7);x.stroke();}}},2,1);
histRopeTex=histCtex(256,128,(x,w,h)=>{x.fillStyle='#c09a5c';x.fillRect(0,0,w,h);
 for(let i=-h;i<w+h;i+=17){x.strokeStyle='#846233';x.lineWidth=8;x.beginPath();x.moveTo(i,h);x.lineTo(i+h*.62,0);x.stroke();
  x.strokeStyle='#e6c98c';x.lineWidth=3;x.beginPath();x.moveTo(i+5,h);x.lineTo(i+5+h*.62,0);x.stroke();}
 for(let i=0;i<1200;i++){x.fillStyle='rgba(90,64,30,.4)';x.fillRect(histR(0,w),histR(0,h),3,1.4);}},4,1);
histLeatherTex=histCtex(256,128,(x,w,h)=>{x.fillStyle='#6b371d';x.fillRect(0,0,w,h);
 for(let i=0;i<3400;i++){x.fillStyle=`rgba(${histR(84,158)|0},${histR(44,86)|0},22,.5)`;x.fillRect(histR(0,w),histR(0,h),histR(2,6),histR(1,3));}
 x.strokeStyle='#e8c48a';x.lineWidth=3;x.setLineDash([11,8]);
 x.beginPath();x.moveTo(0,20);x.lineTo(w,20);x.moveTo(0,h-20);x.lineTo(w,h-20);x.stroke();},3,1);
histLineTex=histCtex(128,128,(x,w,h)=>{x.fillStyle='#dfe9ee';x.fillRect(0,0,w,h);
 for(let j=0;j<h;j+=5){x.fillStyle=j%10?'#9fb4bc':'#f4fafc';x.fillRect(0,j,w,3);}},1,3);
}
const histM=o=>new THREE.MeshStandardMaterial(o);
const histMetal=(c,r=.28)=>histM({color:c,metalness:.92,roughness:r});
function histMesh(geo,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);
 m.castShadow=true;m.receiveShadow=true;return m;}
function histSeg(p1,p2,r1,r2,mat,radial=14){const d=new THREE.Vector3().subVectors(p2,p1),len=d.length();
 const m=histMesh(new THREE.CylinderGeometry(r2,r1,len,radial),mat);
 m.position.copy(p1).addScaledVector(d,.5);
 m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize());return m;}
const histV=(x,y,z)=>new THREE.Vector3(x,y,z);
function histGuide(r,mat,insertMat){const g=new THREE.Group();
 g.add(histMesh(new THREE.BoxGeometry(r*1.5,.07,.16),mat,0,-r*.82,0));
 for(const s of[-1,1])g.add(histSeg(histV(s*r*.62,-r*.8,0),histV(s*r*.3,-r*.18,0),.035,.03,mat,8));
 g.add(histMesh(new THREE.TorusGeometry(r,.068,12,36),mat));
 g.add(histMesh(new THREE.TorusGeometry(r*.8,.05,10,32),insertMat,0,0,.012));
 return g;}
function histReel(cfg){const g=new THREE.Group();
 const frame=histMetal(cfg.frame,.32),accent=histMetal(cfg.accent,.22);
 g.add(histMesh(new THREE.BoxGeometry(.72,.1,.2),frame,0,.52,0));
 g.add(histSeg(histV(0,.5,0),histV(0,.12,0),.09,.11,frame,10));
 const body=histMesh(new THREE.CylinderGeometry(.42,.42,.3,28),frame,0,-.18,0);body.rotation.x=Math.PI/2;g.add(body);
 const plate=histMesh(new THREE.CylinderGeometry(.34,.34,.07,28),accent,0,-.18,.19);plate.rotation.x=Math.PI/2;g.add(plate);
 for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
  const sc=histMesh(new THREE.CylinderGeometry(.035,.035,.05,10),histMetal(0x2a2f36,.35),
   Math.cos(a)*.26,-.18+Math.sin(a)*.26,.24);sc.rotation.x=Math.PI/2;g.add(sc);}
 const spin=new THREE.Group();spin.name='histReelSpin';spin.position.set(-.62,.08,0);g.add(spin);
 const spool=histMesh(new THREE.CylinderGeometry(.3,.3,.34,28),histM({map:histLineTex,roughness:.55}),0,0,0);
 spool.rotation.z=Math.PI/2;spin.add(spool);
 for(const s of[-1,1]){const lip=histMesh(new THREE.TorusGeometry(.31,.045,10,32),accent,s*.18,0,0);
  lip.rotation.y=Math.PI/2;spin.add(lip);}
 const drag=histMesh(new THREE.CylinderGeometry(.15,.17,.14,18),frame,-.26,0,0);drag.rotation.z=Math.PI/2;spin.add(drag);
 for(let i=0;i<10;i++){const a=i/10*Math.PI*2;
  spin.add(histMesh(new THREE.BoxGeometry(.1,.05,.05),accent,-.26,Math.cos(a)*.16,Math.sin(a)*.16));}
 const bailPts=[histV(.17,.26,.3),histV(-.16,.34,.34),histV(-.4,.04,.3),histV(-.28,-.32,.26),histV(.12,-.38,.24)];
 spin.add(histMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bailPts),32,.028,8),histMetal(0xd9e4ec,.18)));
 spin.add(histMesh(new THREE.CylinderGeometry(.07,.07,.16,12),accent,.12,-.38,.24));
 g.add(histSeg(histV(.18,-.3,.22),histV(.52,-.62,.34),.045,.04,frame,10));
 const knob=histMesh(new THREE.CapsuleGeometry(.11,.24,6,14),cfg.knobMat,.66,-.72,.38);
 knob.rotation.z=.8;knob.rotation.x=.5;g.add(knob);
 g.add(histMesh(new THREE.SphereGeometry(.075,14,10),accent,.78,-.84,.42));
 if(cfg.gem){const gem=histMesh(new THREE.OctahedronGeometry(.17),
   histM({color:cfg.gem,metalness:.1,roughness:.08,emissive:cfg.gem,emissiveIntensity:.55}),0,-.18,.34);
  gem.scale.z=.55;g.add(gem);}
 g.scale.setScalar(1.16);
 if(cfg.pearl)g.add(histMesh(new THREE.SphereGeometry(.16,20,14),
   histM({color:0xf6eef2,metalness:.25,roughness:.16}),0,-.18,.3));
 return g;}
function histSpiral(mat,r0,r1,x0,x1,turns,tube=.035,phase=0){const pts=[];
 for(let i=0;i<=140;i++){const f=i/140,a=phase+f*turns*Math.PI*2,r=r0+(r1-r0)*f;
  pts.push(histV(x0+(x1-x0)*f,Math.cos(a)*r,Math.sin(a)*r));}
 return histMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),180,tube,8),mat);}
function histParticles(color,n,spread,size=.09){const pos=new Float32Array(n*3);
 for(let i=0;i<n;i++){pos[i*3]=histR(0,10);pos[i*3+1]=histR(-spread,spread);pos[i*3+2]=histR(-.7,.9);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 const g=x.createRadialGradient(32,32,1,32,32,30);g.addColorStop(0,'rgba(255,255,255,1)');
 g.addColorStop(.35,'rgba(255,255,255,.75)');g.addColorStop(1,'rgba(255,255,255,0)');
 x.fillStyle=g;x.fillRect(0,0,64,64);
 return new THREE.Points(geo,new THREE.PointsMaterial({color,size,map:new THREE.CanvasTexture(c),
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));}
function histLeaf(mat,s=1){const sh=new THREE.Shape();
 sh.moveTo(0,0);sh.quadraticCurveTo(.34*s,.2*s,0,.78*s);sh.quadraticCurveTo(-.34*s,.2*s,0,0);
 const m=histMesh(new THREE.ShapeGeometry(sh,8),mat);m.material.side=THREE.DoubleSide;return m;}
function histStarGeo(r,depth){const sh=new THREE.Shape();
 for(let i=0;i<10;i++){const a=i/10*Math.PI*2-Math.PI/2,rr=i%2?r*.48:r;
  const px=Math.cos(a)*rr,py=Math.sin(a)*rr;i?sh.lineTo(px,py):sh.moveTo(px,py);}
 sh.closePath();return new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelSize:.02,bevelThickness:.02});}
const HIST_L=10;
function histBlank(mat,rButt=.21,rTip=.045,bend=.16,gnarl=0){const g=new THREE.Group();const N=26;let prev=null;
 for(let i=0;i<=N;i++){const f=i/N,x=f*HIST_L,y=Math.sin(f*Math.PI)*bend*.35+f*f*bend;
  const r=rButt+(rTip-rButt)*Math.pow(f,.82)*(1+gnarl*Math.sin(f*46)*.16);
  const p=histV(x,y,gnarl*Math.sin(f*31)*.035);
  if(prev)g.add(histSeg(prev.p,p,prev.r,r,mat,16));
  prev={p,r};}
 return g;}
const histBlankY=f=>Math.sin(f*Math.PI)*.16*.35+f*f*.16;
function histAddGuides(g,n,mat,ins){for(let i=0;i<n;i++){const f=.3+i/(n-1)*.66;
 const r=.35-(f-.3)*.3,x=f*HIST_L,y=histBlankY(f);
 const gd=histGuide(r,mat,ins);gd.position.set(x,y+r+.1,0);g.add(gd);
 const wrap=histMesh(new THREE.CylinderGeometry(.16-f*.1,.16-f*.1,.17,14),ins,x,y,0);
 wrap.rotation.z=Math.PI/2;g.add(wrap);}}
function histGripWrap(g,mat,x0,x1,r){const m=histMesh(new THREE.CylinderGeometry(r,r*.94,x1-x0,20),mat,(x0+x1)/2,histBlankY((x0+x1)/2/HIST_L),0);
 m.rotation.z=Math.PI/2;g.add(m);return m;}
function histRod1(){const g=new THREE.Group();
 const wood=histM({map:histWoodTex,bumpMap:histWoodTex,bumpScale:.6,roughness:.82});
 g.add(histBlank(wood,.25,.088,.14,.9));
 for(const[f,a]of[[.22,.7],[.42,-.9],[.58,1.9],[.74,-2.4],[.86,.5]]){
  const x=f*HIST_L,y=histBlankY(f),dir=histV(histR(-.25,.1),Math.cos(a),Math.sin(a)).normalize();
  g.add(histSeg(histV(x,y,0),histV(x,y,0).addScaledVector(dir,histR(.34,.52)),.085,.04,wood,10));
  g.add(histMesh(new THREE.SphereGeometry(.1,12,9),wood,x,y,0));}
 for(let i=0;i<9;i++){const f=histR(.12,.92);
  const k=histMesh(new THREE.SphereGeometry(histR(.07,.12),12,9),wood,f*HIST_L,histBlankY(f)+histR(-.08,.08),histR(-.08,.1));
  k.scale.set(1.5,.8,.8);g.add(k);}
 histGripWrap(g,histM({map:histRopeTex,bumpMap:histRopeTex,bumpScale:.8,roughness:.95}),.12,2.15,.27);
 const loop=histMesh(new THREE.TorusGeometry(.3,.055,10,28),histM({map:histRopeTex,roughness:.95}),-.32,-.24,0);
 loop.rotation.z=.5;g.add(loop);
 g.add(histMesh(new THREE.SphereGeometry(.24,16,12),wood,.02,0,0));
 const rl=histReel({frame:0x8a5a2b,accent:0xc9973f,knobMat:histM({map:histWoodTex,roughness:.8})});
 rl.position.set(2.45,-.78,.16);g.add(rl);
 histAddGuides(g,4,histMetal(0x6e4a22,.45),histM({map:histRopeTex,roughness:.9}));
 histMossClumps(g);histShellPendant(g);
 return g;}
function histRod2(){const g=new THREE.Group();
 const bark=histM({map:histBarkTex,bumpMap:histBarkTex,bumpScale:1.1,roughness:.94,
  emissive:0xff5a00,emissiveMap:histEmberTex,emissiveIntensity:1.25});
 g.add(histBlank(bark,.24,.082,.15,.55));
 for(let i=0;i<16;i++){const f=histR(.08,.96),a=histR(0,6.28);
  const chunk=histMesh(new THREE.DodecahedronGeometry(histR(.06,.13)),bark,f*HIST_L,histBlankY(f)+Math.cos(a)*.15,Math.sin(a)*.15);
  chunk.scale.set(1.8,.7,.7);chunk.rotation.set(histR(0,3),histR(0,3),histR(0,3));g.add(chunk);}
 histGripWrap(g,histM({map:histLeatherTex,bumpMap:histLeatherTex,bumpScale:.5,roughness:.78}),.12,2.1,.26);
 for(const x of[.18,1.15,2.08,3.1,4.6,6.2,7.8]){const f=x/HIST_L;
  const band=histMesh(new THREE.CylinderGeometry(.245-f*.15,.245-f*.15,.17,18),histMetal(0xb87333,.3),x,histBlankY(f),0);
  band.rotation.z=Math.PI/2;g.add(band);
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
   g.add(histMesh(new THREE.SphereGeometry(.032,8,6),histMetal(0xe09a52,.25),
    x,histBlankY(f)+Math.cos(a)*(.245-f*.15),Math.sin(a)*(.245-f*.15)));}}
 const rl=histReel({frame:0x4a2c1a,accent:0xd9822e,knobMat:histM({map:histLeatherTex,roughness:.8})});
 rl.position.set(2.42,-.78,.16);g.add(rl);
 histAddGuides(g,6,histMetal(0xb87333,.3),histM({color:0xff8c2e,emissive:0xff5500,emissiveIntensity:.8,roughness:.4}));
 g.add(histParticles(0xff9a2e,90,.85,.1));
 histSmokeAndEmbers(g);
 return g;}
function histRod3(){const g=new THREE.Group();
 const moss=histM({map:histMossTex,bumpMap:histMossTex,bumpScale:.9,roughness:.95});
 g.add(histBlank(moss,.23,.082,.17,.35));
 g.add(histSpiral(histM({color:0x557a2c,roughness:.85,bumpMap:histMossTex,bumpScale:.5}),.27,.1,.25,9.6,13,.068));
 g.add(histSpiral(histM({color:0x7cab42,roughness:.8}),.28,.11,.25,9.6,13,.03,Math.PI));
 const leafM=histM({color:0x46a03c,roughness:.7}),leafM2=histM({color:0x84c654,roughness:.7});
 for(let i=0;i<30;i++){const f=histR(.06,.97),a=histR(0,6.28),lf=histLeaf(i%2?leafM:leafM2,histR(.55,1.05));
  lf.position.set(f*HIST_L,histBlankY(f)+Math.cos(a)*.2,Math.sin(a)*.2);
  lf.rotation.set(histR(-.8,.8),histR(0,3),histR(-1.4,1.4));g.add(lf);}
 for(const f of[.3,.55,.8]){const pad=histMesh(new THREE.CircleGeometry(.34,22,0,5.5),
   histM({color:0x35914e,roughness:.6,side:THREE.DoubleSide}),f*HIST_L,histBlankY(f)+.3,.18);
  pad.rotation.set(-.9,.3,.4);g.add(pad);
  g.add(histMesh(new THREE.ConeGeometry(.11,.2,8),histM({color:0xf7b8d0,roughness:.5}),f*HIST_L,histBlankY(f)+.42,.2));}
 for(const[f,s]of[[.18,1],[.24,.7],[.62,.85],[.68,.6],[.88,.55]]){
  const x=f*HIST_L,y=histBlankY(f)+.16;
  g.add(histSeg(histV(x,y,0),histV(x+.05,y+.3*s,.05),.07*s,.055*s,histM({color:0xe8dcc0,roughness:.85}),10));
  const cap=histMesh(new THREE.SphereGeometry(.21*s,18,10,0,Math.PI*2,0,Math.PI/2),
    histM({color:0xc24e34,roughness:.55}),x+.05,y+.3*s,.05);cap.scale.y=.72;g.add(cap);
  for(let i=0;i<6;i++)g.add(histMesh(new THREE.SphereGeometry(.032*s,8,6),
    histM({color:0xfff2d8,roughness:.7}),x+.05+histR(-.13,.13)*s,y+.3*s+histR(.05,.13)*s,.05+histR(-.13,.13)*s));}
 histGripWrap(g,histM({map:histMossTex,bumpMap:histMossTex,bumpScale:1,roughness:.97}),.12,2.05,.27);
 const rl=histReel({frame:0x8c6a2f,accent:0xc9a24a,knobMat:histM({map:histWoodTex,roughness:.8})});
 rl.position.set(2.4,-.78,.16);g.add(rl);
 histAddGuides(g,6,histMetal(0xa67c3a,.35),histM({color:0x9fd66a,roughness:.5}));
 g.add(histParticles(0xc6ff7a,70,.9,.085));
 histFrogDewRoots(g);
 return g;}
function histRod4(){const g=new THREE.Group();
 const bone=histM({map:histBoneTex,bumpMap:histBoneTex,bumpScale:.55,roughness:.62});
 g.add(histBlank(bone,.22,.078,.15,.25));
 for(let i=0;i<15;i++){const f=.06+i*.062,x=f*HIST_L,y=histBlankY(f),r=.24-f*.14;
  const vert=histMesh(new THREE.TorusGeometry(r,.062,10,22),bone,x,y,0);vert.rotation.y=Math.PI/2;g.add(vert);
  if(i%2===0){const sp=histMesh(new THREE.ConeGeometry(.075,.5-f*.28,10),bone,x,y+r+.16,0);
   sp.rotation.z=-.35;g.add(sp);}}
 const coralCols=[0xff7d6b,0xffa3b5,0xff9e57,0xf2789f];
 for(const f of[.2,.45,.7,.88]){const bx=f*HIST_L,by=histBlankY(f)+.14;
  for(let b=0;b<7;b++){const cm=histM({color:coralCols[b%4],roughness:.55});
   let p=histV(bx+histR(-.1,.1),by,histR(-.08,.14));const dir=histV(histR(-.4,.4),1,histR(-.3,.5)).normalize();
   for(let sgm=0;sgm<3;sgm++){const np=p.clone().addScaledVector(dir,histR(.14,.24));
    g.add(histSeg(p,np,.055-sgm*.014,.04-sgm*.01,cm,8));
    g.add(histMesh(new THREE.SphereGeometry(.05-sgm*.01,10,8),cm,np.x,np.y,np.z));p=np;}}}
 for(const f of[.3,.58,.8]){const sh=histMesh(new THREE.SphereGeometry(.2,18,12),
   histM({color:0xf3d9c8,roughness:.42}),f*HIST_L,histBlankY(f)-.2,.22);
  sh.scale.set(1.15,.62,.8);sh.rotation.z=.5;g.add(sh);
  for(let i=0;i<5;i++){const rib=histMesh(new THREE.TorusGeometry(.17-i*.024,.018,6,20,Math.PI),
    histM({color:0xd9a583,roughness:.5}),f*HIST_L,histBlankY(f)-.2,.3);rib.rotation.z=.5;g.add(rib);}}
 for(const f of[.38,.66]){const sf=histMesh(histStarGeo(.3,.09),histM({color:0xff9e57,roughness:.65}),
   f*HIST_L,histBlankY(f)+.26,.16);sf.rotation.set(.4,.3,histR(0,3));g.add(sf);
  for(let i=0;i<9;i++)g.add(histMesh(new THREE.SphereGeometry(.028,8,6),
   histM({color:0xffe0bd,roughness:.6}),f*HIST_L+histR(-.16,.16),histBlankY(f)+.26+histR(-.16,.16),.26));}
 for(let i=0;i<12;i++){const f=.1+i*.07;
  g.add(histMesh(new THREE.SphereGeometry(.062,14,10),
   histM({color:0xf8f0f4,metalness:.3,roughness:.15}),f*HIST_L,histBlankY(f)-.24,.12));}
 histGripWrap(g,bone,.12,2.0,.25);
 const rl=histReel({frame:0xe8dcc2,accent:0xd9a7b8,knobMat:histM({color:0xf3d9c8,roughness:.45}),pearl:true});
 rl.position.set(2.38,-.78,.16);g.add(rl);
 histAddGuides(g,6,bone,histM({color:0xffa3b5,roughness:.45}));
 histCrabPearlsStar(g);
 return g;}
function histRod5(){const g=new THREE.Group();
 const neb=histM({map:histNebulaTex,bumpMap:histNebulaTex,bumpScale:.3,roughness:.3,metalness:.25,
  emissive:0x5a189a,emissiveMap:histNebulaTex,emissiveIntensity:.55});
 g.add(histBlank(neb,.23,.082,.17,.12));
 g.add(histSpiral(histMetal(0xd4af37,.18),.27,.09,.2,9.7,15,.062));
 g.add(histSpiral(histMetal(0xffe9a8,.15),.28,.1,.2,9.7,15,.034,.5));
 for(const[phase,col]of[[0,0x9d4edd],[2.2,0xff8fab],[4.1,0x6a1fb0]]){
  const pts=[];for(let i=0;i<=60;i++){const f=i/60;
   pts.push(histV(1+f*8.4,histBlankY(.1+f*.84)+Math.sin(f*13+phase)*.34,Math.cos(f*13+phase)*.3));}
  const rib=histMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),90,.075,6),
   histM({color:col,roughness:.42,metalness:.15,emissive:col,emissiveIntensity:.28}));
  rib.scale.z=.45;g.add(rib);}
 for(const f of[.28,.48,.68,.86]){const x=f*HIST_L,y=histBlankY(f);
  g.add(histSeg(histV(x,y-.1,.1),histV(x+.06,y-.52,.16),.016,.016,histMetal(0xd4af37,.2),6));
  const st=histMesh(histStarGeo(.21,.07),histMetal(0xffd60a,.16),x+.06,y-.72,.16);st.rotation.z=histR(-.4,.4);g.add(st);
  g.add(histMesh(new THREE.OctahedronGeometry(.07),
   histM({color:0xc77dff,emissive:0x9d4edd,emissiveIntensity:.8,roughness:.1}),x+.06,y-.72,.26));}
 for(let i=0;i<9;i++){const f=.14+i*.095;
  const gem=histMesh(new THREE.OctahedronGeometry(.085),
   histM({color:i%2?0xffd60a:0xc77dff,emissive:i%2?0xcc9900:0x7b2cbf,emissiveIntensity:.7,roughness:.08}),
   f*HIST_L,histBlankY(f)+.2,.1);gem.scale.y=1.5;g.add(gem);}
 histGripWrap(g,histM({map:histNebulaTex,roughness:.38,emissive:0x3c096c,emissiveMap:histNebulaTex,emissiveIntensity:.5}),.12,2.1,.26);
 for(const x of[.16,2.08]){const ring=histMesh(new THREE.TorusGeometry(.27,.05,10,26),histMetal(0xd4af37,.18),x,histBlankY(x/HIST_L),0);
  ring.rotation.y=Math.PI/2;g.add(ring);}
 const rl=histReel({frame:0x3c096c,accent:0xd4af37,knobMat:histM({color:0x5a189a,roughness:.3}),gem:0xc77dff});
 rl.position.set(2.42,-.78,.16);g.add(rl);
 histAddGuides(g,7,histMetal(0xd4af37,.18),histM({color:0xc77dff,emissive:0x7b2cbf,emissiveIntensity:.55,roughness:.3}));
 g.add(histParticles(0xffe9a8,110,1.0,.14));
 g.add(histParticles(0xc77dff,60,1.0,.115));
 histMoonCometCrystals(g);
 return g;}

// --- extra detail helpers (Tuan: tambahkan semuanya) ---
function histMossClumps(g){const cols=[0x4e7d2e,0x6da544,0x87bd58];
 for(const f of[.16,.34,.52,.7,.88])for(let i=0;i<7;i++){const a=histR(-.6,2.6);
  const m=histMesh(new THREE.SphereGeometry(histR(.055,.11),10,8),histM({color:cols[i%3],roughness:1,bumpMap:histMossTex,bumpScale:.7}),
   f*HIST_L+histR(-.16,.16),histBlankY(f)+Math.cos(a)*.19,Math.sin(a)*.19+.04);m.scale.set(1.5,.65,.9);g.add(m);}}
function histShellPendant(g){const rope=histM({map:histRopeTex,roughness:.95});
 // tali melilit grip: spiral rope over grip
 g.add(histSpiral(rope,.30,.285,.18,2.05,9,.035));
 // gantungan cangkang kecil di butt
 g.add(histSeg(histV(.18,-.18,.18),histV(.18,-.62,.24),.018,.018,rope,6));
 const sh=histMesh(new THREE.SphereGeometry(.17,18,12),histM({color:0xf6e3c8,roughness:.35}),.18,-.82,.26);
 sh.scale.set(1,.82,.55);sh.rotation.z=.35;g.add(sh);
 for(let i=0;i<5;i++){const rib=histMesh(new THREE.TorusGeometry(.145-i*.02,.016,6,20,Math.PI),
  histM({color:0xd99a6c,roughness:.45}),.18,-.82,.34);rib.rotation.z=.35;g.add(rib);}
 g.add(histMesh(new THREE.SphereGeometry(.055,12,9),histM({color:0xfff6e8,roughness:.25}),.18,-.64,.28));}
function histSmokeAndEmbers(g){
 for(let i=0;i<9;i++){const f=.25+i*.08;
  const sm=histMesh(new THREE.SphereGeometry(.16+i*.035,14,10),
   histM({color:0xcfd6da,transparent:true,opacity:.13,roughness:1,depthWrite:false}),
   f*HIST_L+histR(-.1,.25),histBlankY(f)+.42+i*.07,histR(-.05,.25));sm.scale.set(1.35,.6,1);sm.castShadow=false;g.add(sm);}
 // bara jatuh di bawah blank
 const pos=new Float32Array(70*3);
 for(let i=0;i<70;i++){pos[i*3]=histR(.5,9.8);pos[i*3+1]=histR(-1.15,-.15);pos[i*3+2]=histR(-.2,.7);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 const gr=x.createRadialGradient(32,32,1,32,32,30);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');
 x.fillStyle=gr;x.fillRect(0,0,64,64);
 g.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0xff7a1a,size:.11,map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})));
 // ukiran api di grip: flame shapes glowing
 for(let i=0;i<5;i++){const fx=.45+i*.36;
  const sh=new THREE.Shape();sh.moveTo(0,-.16);sh.quadraticCurveTo(.13,-.02,.05,.18);
  sh.quadraticCurveTo(.16,.05,.11,-.16);sh.closePath();
  const fl=histMesh(new THREE.ExtrudeGeometry(sh,{depth:.03,bevelEnabled:false}),
   histM({color:0xff6a00,emissive:0xff4400,emissiveIntensity:2.2,roughness:.4}),fx,histBlankY(fx/HIST_L),.26);
  g.add(fl);}}
function histFrogDewRoots(g){
 // akar gantung
 for(const f of[.22,.46,.72]){const pts=[];const bx=f*HIST_L,by=histBlankY(f)-.12;
  for(let i=0;i<=20;i++){const t=i/20;pts.push(histV(bx+Math.sin(t*5+f*9)*.09,by-t*.75,.12+Math.cos(t*4)*.05));}
  g.add(histMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),28,.032,7),histM({color:0x5d7a35,roughness:.95,bumpMap:histMossTex,bumpScale:.6})));
  const lf=histLeaf(histM({color:0x5dbb4a,roughness:.7}),.55);lf.position.set(bx,by-.78,.16);lf.rotation.z=2.6;g.add(lf);}
 // embun: droplet bening di daun/blank
 const dew=histM({color:0xbfeaff,transparent:true,opacity:.72,roughness:.05,metalness:.1});
 for(let i=0;i<26;i++){const f=histR(.08,.95),a=histR(-.4,2.2);
  const d=histMesh(new THREE.SphereGeometry(histR(.04,.07),10,8),dew,f*HIST_L,histBlankY(f)+Math.cos(a)*.24,Math.sin(a)*.24+.06);
  d.scale.y=1.35;g.add(d);}
 // katak kecil di daun besar
 const pad=histMesh(new THREE.CircleGeometry(.42,24,0,5.6),histM({color:0x2f9e57,roughness:.55,side:THREE.DoubleSide}),5.5,histBlankY(.55)+.38,.30);
 pad.rotation.set(-1.05,.2,.3);g.add(pad);
 const frog=new THREE.Group();const fm=histM({color:0x57c84e,roughness:.55}),belly=histM({color:0xeaf7c8,roughness:.6});
 const body=histMesh(new THREE.SphereGeometry(.17,18,13),fm,0,0,0);body.scale.set(1.15,.82,.95);frog.add(body);
 const bel=histMesh(new THREE.SphereGeometry(.125,16,11),belly,.03,-.055,.09);bel.scale.set(1,.75,.7);frog.add(bel);
 for(const s of[-1,1]){frog.add(histMesh(new THREE.SphereGeometry(.062,12,9),fm,s*.095,.14,.07));
  frog.add(histMesh(new THREE.SphereGeometry(.045,12,9),histM({color:0xffffff,roughness:.3}),s*.095,.155,.115));
  frog.add(histMesh(new THREE.SphereGeometry(.024,10,8),histM({color:0x14200f,roughness:.25}),s*.095,.16,.155));
  const leg=histMesh(new THREE.SphereGeometry(.09,12,9),fm,s*.17,-.09,-.02);leg.scale.set(.7,.55,1.25);frog.add(leg);
  for(let tI=0;tI<3;tI++)frog.add(histSeg(histV(s*.16,-.13,.12),histV(s*(.2+tI*.035),-.15,.24),.018,.013,fm,6));}
 frog.position.set(5.5,histBlankY(.55)+.55,.36);frog.rotation.y=.35;g.add(frog);}
function histCrabPearlsStar(g){
 // mutiara lebih banyak: untai mutiara melilit
 for(let i=0;i<22;i++){const f=.12+i*.04,a=i*2.4;
  g.add(histMesh(new THREE.SphereGeometry(.052,14,10),histM({color:i%3?0xf8f0f4:0xffe3ee,metalness:.32,roughness:.13}),
   f*HIST_L,histBlankY(f)+Math.cos(a)*.25,Math.sin(a)*.25+.05));}
 // bintang laut kedua (ungu muda)
 const sf=histMesh(histStarGeo(.26,.08),histM({color:0xc99bd8,roughness:.6}),8.35,histBlankY(.835)+.28,.18);
 sf.rotation.set(.35,.25,1.1);g.add(sf);
 for(let i=0;i<8;i++)g.add(histMesh(new THREE.SphereGeometry(.026,8,6),histM({color:0xf3e2ff,roughness:.6}),
  8.35+histR(-.14,.14),histBlankY(.835)+.28+histR(-.14,.14),.28));
 // kepiting kecil di blank
 const crab=new THREE.Group();const cm=histM({color:0xe85d3d,roughness:.5}),cm2=histM({color:0xff8a5c,roughness:.5});
 const shell=histMesh(new THREE.SphereGeometry(.19,18,12),cm,0,0,0);shell.scale.set(1.25,.62,.95);crab.add(shell);
 crab.add(histMesh(new THREE.SphereGeometry(.13,14,10),cm2,0,.045,.05));
 for(const s of[-1,1]){crab.add(histSeg(histV(s*.07,.08,.12),histV(s*.1,.2,.16),.018,.015,cm,6));
  crab.add(histMesh(new THREE.SphereGeometry(.035,10,8),histM({color:0x201510,roughness:.3}),s*.1,.22,.17));
  const claw=histMesh(new THREE.SphereGeometry(.11,14,10),cm,s*.3,.02,.14);claw.scale.set(1.15,.75,.8);crab.add(claw);
  const pincer=histMesh(new THREE.ConeGeometry(.055,.17,10),cm2,s*.42,.06,.18);pincer.rotation.z=s*-1.2;crab.add(pincer);
  for(let l=0;l<3;l++)crab.add(histSeg(histV(s*.18,-.05,-.05+l*.09),histV(s*.36,-.17,-.12+l*.13),.022,.014,cm,6));}
 crab.position.set(4.55,histBlankY(.455)+.30,.24);crab.rotation.set(.15,.3,-.1);g.add(crab);}
function histMoonCometCrystals(g){
 // kristal ungu di blank
 for(const[f,s]of[[.3,1],[.52,.75],[.74,1.1],[.9,.65]]){
  const cr=histMesh(new THREE.OctahedronGeometry(.17*s),histM({color:0xb388ff,emissive:0x7b2cbf,emissiveIntensity:1.15,roughness:.08,metalness:.15}),
   f*HIST_L,histBlankY(f)+.30,.14);cr.scale.set(.65,1.9,.65);cr.rotation.z=-.25;g.add(cr);
  const cr2=histMesh(new THREE.OctahedronGeometry(.085*s),histM({color:0xe0aaff,emissive:0x9d4edd,emissiveIntensity:.7,roughness:.08}),
   f*HIST_L+.16,histBlankY(f)+.22,.2);cr2.scale.set(.6,1.7,.6);cr2.rotation.z=.45;g.add(cr2);}
 // bulan sabit kecil tergantung
 g.add(histSeg(histV(6.3,histBlankY(.63)-.05,.14),histV(6.36,histBlankY(.63)-.42,.2),.014,.014,histMetal(0xd4af37,.2),6));
 const moonShape=new THREE.Shape();moonShape.absarc(0,0,.24,Math.PI*.32,Math.PI*1.68,false);
 moonShape.absarc(.11,0,.19,Math.PI*1.62,Math.PI*.38,true);
 const moon=histMesh(new THREE.ExtrudeGeometry(moonShape,{depth:.055,bevelEnabled:true,bevelSize:.015,bevelThickness:.015}),
  histMetal(0xffe9a8,.16),6.36,histBlankY(.63)-.68,.2);moon.rotation.z=-.5;g.add(moon);
 // ekor komet: kepala bintang + ekor partikel melengkung
 const head=histMesh(histStarGeo(.17,.06),histMetal(0xfff3b0,.15),8.9,histBlankY(.89)+.52,.24);g.add(head);
 g.add(histMesh(new THREE.SphereGeometry(.075,14,10),histM({color:0xffffff,emissive:0xffe9a8,emissiveIntensity:1.4,roughness:.2}),8.9,histBlankY(.89)+.52,.3));
 const pos=new Float32Array(90*3);
 for(let i=0;i<90;i++){const t=Math.pow(histRand(),1.6);
  pos[i*3]=8.9-t*2.6;pos[i*3+1]=histBlankY(.89)+.52-t*.55+histR(-.06,.06)*(1+t*2);pos[i*3+2]=.24+histR(-.05,.12);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 const gr=x.createRadialGradient(32,32,1,32,32,30);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(1,'rgba(255,255,255,0)');
 x.fillStyle=gr;x.fillRect(0,0,64,64);
 g.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0xaee7ff,size:.14,map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})));}


const HIST_BUILDERS=[histRod1,histRod2,histRod3,histRod4,histRod5];
const histTemplates={};
function histRodModel(tier){
 histTextures();
 if(!histTemplates[tier]){histSeed=4242+tier*7919;
  histTemplates[tier]=HIST_BUILDERS[tier-1]();}
 const inner=histTemplates[tier].clone(true);
 const tipY=ROD_TIP_Y[tier-1];
 const s=(tipY-.44)/(HIST_L-1.15); /* grip x=1.15 -> y=.44, tip x=10 -> tipY */
 /* length scale s; cross-section (sample Y/Z) 1.75x thicker: at uniform
    scale the blank was .06u radius at the butt / .012u at the tip, so at
    gameplay distance + night lighting only a brown line survived and
    the theme props vanished. Length/grip/tip positions unchanged. */
 inner.scale.set(s,s*2.3,s*2.3);
 const basis=new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0,1,0),   /* sample +X (blank) -> game +Y */
  new THREE.Vector3(0,0,-1),  /* sample +Y (guides) -> game -Z */
  new THREE.Vector3(-1,0,0)); /* sample +Z -> game -X */
 inner.quaternion.setFromRotationMatrix(basis);
 inner.position.set(0,.44-1.15*s,0);
 const g=new THREE.Group();g.add(inner);
 g.userData.tipY=tipY;
 g.userData.reelSpin=inner.getObjectByName('histReelSpin')||null;
 g.traverse(o=>{if(o.isMesh){o.receiveShadow=false;
  /* night readability (21 Dec): theme accents must survive night
     lighting at gameplay distance, not only poster close-up. Boost
     existing emissive; give plain/textured parts a soft self-glow
     from their own colour/texture. Guarded: materials are shared
     across template clones (hand == shop). */
  const _m=o.material;
  if(_m&&_m.isMeshStandardMaterial&&!_m.userData.histNightGlow){
   _m.userData.histNightGlow=true;
   if(_m.emissive.getHex()!==0)_m.emissiveIntensity*=1.7;
   else if(!_m.transparent){
    if(_m.map){_m.emissiveMap=_m.map;_m.emissive.set(0x8a8a8a);_m.needsUpdate=true;}
    else _m.emissive.copy(_m.color);
    _m.emissiveIntensity=_m.metalness>.5?.22:.3;}}
  /* shadow only from readable parts; tiny decor (pearls/dew/rivets)
     casting doubles draw calls on potato phones for no visible gain */
  if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
  o.castShadow=!(o.material&&o.material.transparent)
   &&o.geometry.boundingSphere.radius>=.16;}});
 g.scale.setScalar(ROD_SCALE);
 return g;}
function makeRodModel(tier){return histRodModel(tier);}
/* rod held in both hands, tip forward over the water */
const rodGroup=new THREE.Group();
rodGroup.position.set(.14,1.34,.68);
charGroup.add(rodGroup);
const ROD_BASE={x:.68,z:-.4};
/* 21 Dec rod visibility root cause: at lat -.09 the blank sits in the
   YZ plane aligned with the default behind-character cameras (far +
   third), so it foreshortens into a thin vertical line directly
   behind the head -- lower half occluded, only the tip segment shows
   at night (Tuan phone + 640x288 QA). Thickness/emissive cannot fix
   occlusion. While waiting for a bite the rod settles diagonally to
   ROD_WAIT_LAT (same lean direction, grip stays on the right hand),
   putting most of the blank clear of the head/torso silhouette in
   both default cameras. Histatu model/design unchanged. */
const ROD_WAIT_LAT=-.68;
const ROD_WAIT_PITCH=.52; /* wait rod also rises: pitch .8 kept the
   blank low behind the torso; .52 lifts most of it above the head */
rodGroup.rotation.set(ROD_BASE.x,0,ROD_BASE.z);
function paintRod(){
 while(rodGroup.children.length)rodGroup.remove(rodGroup.children[0]);
 const m=makeRodModel(save.rod);rodGroup.add(m);reelSpin=m.userData.reelSpin;}
paintRod();
/* rod tip trail: higher tier = brighter, longer trail on cast/reel */
const rodTrailN=42,rodTrailPos=new Float32Array(rodTrailN*3),rodTrailHist=[];
const rodTrailGeo=new THREE.BufferGeometry();
rodTrailGeo.setAttribute('position',new THREE.BufferAttribute(rodTrailPos,3));
const rodTrail=new THREE.Points(rodTrailGeo,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,
 color:0x38bdf8,size:.17,transparent:true,opacity:0,depthWrite:false,
 blending:THREE.AdditiveBlending}));
rodTrail.frustumCulled=false;world.add(rodTrail);
function updateRodTrail(t){
 const tier=save.rod;
 if(tier<2||!playing||save.rodEquipped===false||(boatDrive.on&&boatDrive.mode==='drive')){
  rodTrail.material.opacity=0;rodTrailHist.length=0;return;}
 const active=castAnim<.75||state==='reel'||state==='cast';
 if(active){rodTrailHist.unshift(rodTip());
  const max=8+tier*7;while(rodTrailHist.length>max)rodTrailHist.pop();}
 else if(rodTrailHist.length)rodTrailHist.pop();
 rodTrail.material.color.setHex(ROD_GLOW[tier-1]);
 rodTrail.material.opacity=rodTrailHist.length?(.28+tier*.13):0;
 rodTrail.material.size=.1+tier*.035;
 for(let i=0;i<rodTrailN;i++){const p=rodTrailHist[Math.min(i,rodTrailHist.length-1)]||rodTip();
  rodTrailPos[i*3]=p.x;rodTrailPos[i*3+1]=p.y;rodTrailPos[i*3+2]=p.z;}
 rodTrailGeo.attributes.position.needsUpdate=true;}

/* bobber + line */
const bobber=new THREE.Group();
const bobTop=new THREE.Mesh(new THREE.SphereGeometry(.24,14,10),
 new THREE.MeshPhongMaterial({color:0xef4444,shininess:70}));
bobTop.scale.y=.85;bobber.add(bobTop);
const bobBot=new THREE.Mesh(new THREE.SphereGeometry(.23,14,10),
 new THREE.MeshPhongMaterial({color:0xffffff,shininess:70}));
bobBot.scale.y=.7;bobBot.position.y=-.13;bobber.add(bobBot);
const bobStem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.55,8),
 new THREE.MeshPhongMaterial({color:0xffffff,shininess:60}));
bobStem.position.y=.32;bobber.add(bobStem);
ball(bobber,0,.62,0,.09,MAT(0xfacc15));
/* ===== detailed 3D bait models: worm / shrimp / squid / golden lure.
   Same model hangs under the bobber and renders in shop/hotbar thumbs. */
function makeBaitModel(key){
 const g=new THREE.Group();
 const tube=(pts,r,mat)=>{const curve=new THREE.CatmullRomCurve3(
   pts.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
  const m=new THREE.Mesh(new THREE.TubeGeometry(curve,20,r,7),mat);
  m.castShadow=true;g.add(m);return m;};
 if(key==='shrimp'){
  const shell=new THREE.MeshPhongMaterial({color:0xff8f6b,shininess:85,specular:0xffd9c4,map:grainTex,bumpMap:grainTex,bumpScale:.85});
  const shell2=new THREE.MeshPhongMaterial({color:0xe85d3d,map:grainTex,bumpMap:grainTex,bumpScale:.7,shininess:85});
  const flesh=new THREE.MeshPhongMaterial({color:0xffd9c9,shininess:55});
  for(let i=0;i<7;i++){const a=i/6*Math.PI*.95,px=Math.sin(a)*.42,py=.28-Math.cos(a)*.34;
   const seg=ball(g,px,py,0,.17-i*.012,i%2?shell2:shell,1.15);
   seg.scale.z=.72;seg.rotation.z=-a;}
  ball(g,-.08,.42,0,.19,shell2,1.1).scale.z=.75;          /* head */
  ball(g,-.2,.5,.1,.045,MAT(0x1f2937));ball(g,-.2,.5,-.1,.045,MAT(0x1f2937));
  tube([[-.18,.55,.06],[-.55,.78,.22],[-.95,.72,.34]],.014,shell2);  /* antennae */
  tube([[-.18,.55,-.06],[-.55,.82,-.2],[-.92,.95,-.3]],.014,shell2);
  for(let i=0;i<4;i++)limb(g,[.05+i*.13,.02-i*.05,.08],
   [.12+i*.15,-.3-i*.04,.2],.016,flesh);                  /* legs */
  [-1,0,1].forEach(s=>{const fan=ball(g,.52,-.18,s*.13,.15,shell2,.55);
   fan.scale.x=1.5;fan.rotation.y=s*.5;});                 /* tail fan */
 }else if(key==='squid'){
  const mantle=new THREE.MeshPhongMaterial({color:0xf2c9d8,shininess:95,specular:0xffffff,map:grainTex,bumpMap:grainTex,bumpScale:.8});
  const spotM=new THREE.MeshPhongMaterial({color:0xc2567f,shininess:70});
  const body=new THREE.Mesh(new THREE.ConeGeometry(.3,.95,18),mantle);
  body.position.y=.42;body.scale.z=.72;body.castShadow=true;g.add(body);
  [-1,1].forEach(s=>{const fin=ball(g,s*.3,.72,0,.2,spotM,.5);
   fin.scale.x=1.3;fin.rotation.z=s*.7;});
  for(let i=0;i<9;i++)ball(g,Math.sin(i*2.4)*.2,.18+ (i%4)*.18,
   Math.cos(i*2.4)*.14,.035,spotM);                       /* speckles */
  ball(g,0,-.12,0,.24,mantle,.9).scale.z=.8;              /* head */
  ball(g,.17,-.1,.13,.07,MAT(0x1f2937));ball(g,-.17,-.1,.13,.07,MAT(0x1f2937));
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2,x=Math.cos(a)*.13,z=Math.sin(a)*.1;
   tube([[x,-.28,z],[x*1.9,-.62,z*1.9],[x*1.4,-.92,z*1.4]],.032,i%2?spotM:mantle);}
  tube([[.08,-.28,.05],[.34,-.7,.14],[.22,-1.12,.2]],.04,mantle); /* long tentacles */
  tube([[-.08,-.28,-.05],[-.34,-.7,-.14],[-.22,-1.12,-.2]],.04,mantle);
 }else if(key==='leech'){
  /* Wyven leech: dark olive-black, flattened arch, fine ring segments,
     glossy wet sheen, oral sucker + tail sucker disc */
  const skin=new THREE.MeshPhongMaterial({color:0x2e3319,shininess:130,specular:0xd9f99d,map:grainTex,bumpMap:grainTex,bumpScale:.9});
  const skin2=new THREE.MeshPhongMaterial({color:0x171a0d,shininess:120,specular:0xa3e635,map:grainTex,bumpMap:grainTex,bumpScale:.9});
  const belly=new THREE.MeshPhongMaterial({color:0x57534e,shininess:90,map:grainTex});
  for(let i=0;i<17;i++){const t=i/16,a=Math.PI*(.08+t*.84);
   const px=Math.cos(a)*.72,py=Math.sin(a)*.52-.18;
   const w=.30-Math.abs(t-.45)*.22;
   const seg=ball(g,px,py,0,w,i%2?skin2:skin,1.25);
   seg.scale.z=1.35;seg.rotation.z=a-Math.PI/2;
   const ring=new THREE.Mesh(new THREE.TorusGeometry(w*.92,.016,6,20),skin2);
   ring.position.set(px,py,0);ring.rotation.y=Math.PI/2;ring.rotation.z=a-Math.PI/2;
   ring.scale.set(1,1,1.3);g.add(ring);}
  for(let i=0;i<9;i++){const t=.12+i*.095,a=Math.PI*(.08+t*.84); /* dorsal spots */
   ball(g,Math.cos(a)*.72,Math.sin(a)*.52+.06,0,.035,
    new THREE.MeshPhongMaterial({color:0xa3e635,shininess:80,emissive:0x365314,emissiveIntensity:.35}));}
  const head=ball(g,.78,-.2,0,.2,skin2,.8);head.scale.z=1.2;
  const sucker=new THREE.Mesh(new THREE.CylinderGeometry(.17,.2,.09,18),belly);
  sucker.position.set(.86,-.34,0);sucker.rotation.z=.7;g.add(sucker);
  const tailS=new THREE.Mesh(new THREE.CylinderGeometry(.2,.23,.09,18),belly);
  tailS.position.set(-.8,-.32,0);tailS.rotation.z=-.7;g.add(tailS);
  ball(g,.86,-.12,.09,.035,MAT(0x0a0a0a));ball(g,.86,-.12,-.09,.035,MAT(0x0a0a0a));
 }else if(key==='glow'){
  /* Wyven Glow Lure: translucent glass minnow, cyan glowing core + dots,
     scale texture, clear fins, treble hooks, additive sparkles */
  const glass=new THREE.MeshPhongMaterial({color:0xcffafe,shininess:200,specular:0xffffff,
   transparent:true,opacity:.55,map:grainTex,bumpMap:scaleTexture(),bumpScale:1.2,
   emissive:0x0e7490,emissiveIntensity:.55});
  const core=new THREE.MeshPhongMaterial({color:0x22d3ee,shininess:160,emissive:0x06b6d4,emissiveIntensity:1.6});
  const finM=new THREE.MeshPhongMaterial({color:0xa5f3fc,transparent:true,opacity:.5,shininess:140,side:THREE.DoubleSide});
  const body=ball(g,0,.05,0,.34,glass,.78);body.scale.set(2.5,.72,.4);
  const inner=ball(g,-.02,.05,0,.24,core,.7);inner.scale.set(2.3,.55,.3);
  for(let i=0;i<7;i++)ball(g,-.55+i*.17,.05,(i%2?.1:-.1),.045,core); /* glow dots */
  const dorsal=ball(g,-.1,.27,0,.16,finM,.45);dorsal.scale.set(1.5,.6,.12);
  const tail=ball(g,-.78,.05,0,.24,finM,1.25);tail.scale.x=.42;tail.scale.z=.14;
  [-1,1].forEach(sd=>{const fin=ball(g,.05,-.16,sd*.15,.13,finM,.5);
   fin.scale.x=1.5;fin.rotation.y=sd*.6;
   ball(g,.55,.14,sd*.12,.06,new THREE.MeshPhongMaterial({color:0x083344,emissive:0x22d3ee,emissiveIntensity:1.2}));});
  const lip=box(g,.74,-.08,0,.3,.035,.2,finM);lip.rotation.z=-.5;
  const hookM=new THREE.MeshPhongMaterial({color:0xd7dde3,shininess:150});
  [.3,-.35].forEach(x=>{for(let i=0;i<3;i++){const a=i/3*Math.PI*2;
   const h=new THREE.Mesh(new THREE.TorusGeometry(.11,.018,6,14,Math.PI*1.3),hookM);
   h.position.set(x+Math.cos(a)*.07,-.36,Math.sin(a)*.07);h.rotation.set(a,0,2.4);g.add(h);}});
  const n=26,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,r=.4+Math.random()*.6;
   pos[i*3]=Math.cos(a)*r;pos[i*3+1]=(Math.random()-.5)*.9;pos[i*3+2]=Math.sin(a)*r*.6;}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.add(new THREE.Points(geo,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,color:0x67e8f9,size:.06,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending})));
 }else if(key==='crab'){
  const shell=new THREE.MeshPhongMaterial({color:0xc73e2c,shininess:95,
   specular:0xffd9c4,map:grainTex,bumpMap:grainTex,bumpScale:1.0});
  const shell2=new THREE.MeshPhongMaterial({color:0x96281b,shininess:90,map:grainTex});
  const flesh=new THREE.MeshPhongMaterial({color:0xf6c9a8,shininess:55,map:grainTex});
  const body=ball(g,0,.05,0,.42,shell,.58);body.scale.x=1.4;body.scale.z=1.05;
  ball(g,0,.24,-.05,.3,shell2,.5).scale.x=1.35;            /* carapace ridge */
  [-.14,.14].forEach(x=>{limb(g,[x,.22,.34],[x,.52,.44],.03,shell2);
   ball(g,x,.56,.46,.06,MAT(0x1f2937));});                  /* eye stalks */
  [-1,1].forEach(sd=>{                                     /* big claws */
   limb(g,[sd*.45,0,.25],[sd*.78,.08,.52],.09,shell);
   const claw=ball(g,sd*.88,.14,.66,.24,shell,.85);claw.scale.z=1.45;claw.rotation.y=sd*.4;
   const pincer=new THREE.Mesh(new THREE.ConeGeometry(.11,.42,10),shell2);
   pincer.position.set(sd*.8,.16,1.02);pincer.rotation.x=Math.PI/2.3;
   pincer.rotation.y=sd*.35;g.add(pincer);
   for(let i=0;i<3;i++)limb(g,[sd*.5,-.08,.12-i*.26],
    [sd*1.02,-.42,.34-i*.42],.045,i%2?flesh:shell2);});     /* walking legs */
 }else if(key==='diamond'||key==='golden'){
  const isDia=key==='diamond';
  const gold=new THREE.MeshPhongMaterial({color:isDia?0xbfefff:0xf5b81f,shininess:180,
   specular:0xffffff,map:grainTex,bumpMap:grainTex,bumpScale:.15,
   emissive:isDia?0x155e75:0x6b3d00,emissiveIntensity:isDia?.55:.3});
  const gold2=new THREE.MeshPhongMaterial({color:isDia?0x38bdf8:0xb45309,shininess:160,
   emissive:isDia?0x0c4a6e:0x000000,emissiveIntensity:.5});
  const body=ball(g,0,.05,0,.34,gold,.78);body.scale.set(2.25,.68,.42);body.material.bumpMap=scaleTexture();body.material.bumpScale=1.1;
  ball(g,.18,.14,0,.2,gold2,.6).scale.set(1.7,.8,.36);
  [-.35,-.05,.25].forEach(x=>{const stripe=new THREE.Mesh(new THREE.TorusGeometry(.24,.035,8,24),gold2);
   stripe.scale.set(.55,1,.62);stripe.position.set(x,.05,0);stripe.rotation.y=Math.PI/2;g.add(stripe);});
  const dorsal=ball(g,-.08,.26,0,.16,gold2,.45);dorsal.scale.set(1.4,.55,.14);
  [-1,1].forEach(sd=>{const gill=ball(g,.42,.02,sd*.13,.16,gold2,.7);gill.scale.set(.35,1.15,.25);});
  const tail=ball(g,-.68,.05,0,.22,gold2,1.15);tail.scale.x=.45;tail.scale.z=.16;
  [-1,1].forEach(s=>{const fin=ball(g,-.05,-.14,s*.14,.13,gold2,.5);
   fin.scale.x=1.4;fin.rotation.y=s*.6;});
  [-1,1].forEach(sd=>{ball(g,.48,.13,sd*.13,.065,new THREE.MeshPhongMaterial({color:0x065f46,shininess:200,emissive:0x10b981,emissiveIntensity:.8}));ball(g,.5,.15,sd*.17,.028,MAT(0xffffff));}); /* emerald gem eyes */
  const lip=box(g,.66,-.1,0,.3,.035,.2,
   new THREE.MeshPhongMaterial({color:0xdbeafe,transparent:true,opacity:.65,shininess:140}));
  lip.rotation.z=-.5;                                      /* diving lip */
  const hookM=new THREE.MeshPhongMaterial({color:0xd7dde3,shininess:140});
  [.25,-.3].forEach(x=>{for(let i=0;i<3;i++){const a=i/3*Math.PI*2;
   const h=new THREE.Mesh(new THREE.TorusGeometry(.11,.018,6,14,Math.PI*1.3),hookM);
   h.position.set(x+Math.cos(a)*.07,-.34,Math.sin(a)*.07);
   h.rotation.set(a,0,2.4);g.add(h);}});                   /* treble hooks */
 }else{ /* earthworm: banded segmented S-curve */
  const worm=new THREE.MeshPhongMaterial({color:0xb4552f,shininess:75,specular:0xffc4a3,map:grainTex,bumpMap:grainTex,bumpScale:.9});
  const worm2=new THREE.MeshPhongMaterial({color:0x8a3a20,shininess:70});
  const clit=new THREE.MeshPhongMaterial({color:0xe8a37c,shininess:60});
  for(let i=0;i<13;i++){const t=i/12,px=Math.sin(t*4.6)*.2,py=.5-t*1.15;
   const seg=ball(g,px,py,Math.cos(t*4.6)*.05,.115-Math.abs(t-.45)*.07,
    i===4?clit:(i%2?worm2:worm),1.3);
   seg.rotation.z=Math.cos(t*4.6)*.5;}
 }
 /* close-up detail pass: no plain bait at any price */
 if(key==='shrimp'){for(let i=0;i<7;i++){const a=i/6*Math.PI*.95;
   const plate=ball(g,Math.sin(a)*.42,.42-Math.cos(a)*.34,0,.15-i*.01,
    new THREE.MeshPhongMaterial({color:i%2?0xffb59d:0xd94f30,shininess:95,map:grainTex,bumpMap:grainTex,bumpScale:.8}),.55);
   plate.scale.set(1.15,.55,.78);plate.rotation.z=-a;}
  for(let i=0;i<6;i++)limb(g,[.02+i*.09,-.08-i*.03,.1],[.08+i*.1,-.38-i*.03,.24],.013,
   new THREE.MeshPhongMaterial({color:0xffd9c9,shininess:60}));}
 if(key==='crab'){for(let i=0;i<14;i++){const a=i/14*Math.PI*2;
   const spike=new THREE.Mesh(new THREE.ConeGeometry(.045,.16,7),
    new THREE.MeshPhongMaterial({color:0x7c1d12,shininess:80,map:grainTex,bumpMap:grainTex,bumpScale:.7}));
   spike.position.set(Math.cos(a)*.52,.28,Math.sin(a)*.34);spike.rotation.z=-Math.cos(a)*.7;g.add(spike);}
  [-1,1].forEach(sd=>{const lower=new THREE.Mesh(new THREE.ConeGeometry(.09,.4,10),
    new THREE.MeshPhongMaterial({color:0xf0a868,shininess:85,map:grainTex,bumpMap:grainTex,bumpScale:.7}));
   lower.position.set(sd*.72,.02,1.0);lower.rotation.x=Math.PI/2.1;lower.rotation.y=-sd*.3;g.add(lower);});}
 if(key==='squid'){[.08,.3,.52,.74].forEach(y=>{const ring=new THREE.Mesh(
   new THREE.TorusGeometry(.27-(y-.08)*.16,.025,8,24),
   new THREE.MeshPhongMaterial({color:0xc2567f,shininess:80,map:grainTex,bumpMap:grainTex,bumpScale:.7}));
   ring.rotation.x=Math.PI/2;ring.scale.z=.72;ring.position.y=y;g.add(ring);});
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
   for(let j=0;j<4;j++)ball(g,Math.cos(a)*(.16+j*.035),-.45-j*.16,Math.sin(a)*(.12+j*.025),.028,
    new THREE.MeshPhongMaterial({color:0xfff1f2,shininess:70}));}}
 if(key==='worm'){for(let i=0;i<13;i++){const t=i/12;
   const ring=new THREE.Mesh(new THREE.TorusGeometry(.105-Math.abs(t-.45)*.06,.018,7,18),
    new THREE.MeshPhongMaterial({color:0x6e2b16,shininess:70,map:grainTex,bumpMap:grainTex,bumpScale:.8}));
   ring.position.set(Math.sin(t*4.6)*.2,.5-t*1.15,Math.cos(t*4.6)*.05);
   ring.rotation.x=Math.PI/2;ring.rotation.z=Math.cos(t*4.6)*.5;g.add(ring);}}
 if(key==='golden'||key==='diamond'){ /* lure sparkle: price up = effects up */
  const n=key==='diamond'?34:18,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,r=.35+Math.random()*.55;
   pos[i*3]=Math.cos(a)*r;pos[i*3+1]=(Math.random()-.5)*.9;pos[i*3+2]=Math.sin(a)*r*.6;}
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const spark=new THREE.Points(geo,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,
   color:key==='diamond'?0xa5f3fc:0xfde68a,size:key==='diamond'?.07:.055,
   transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));
  g.add(spark);
  if(key==='diamond'){const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.17),
    new THREE.MeshPhongMaterial({color:0xe0faff,shininess:200,specular:0xffffff,
     emissive:0x38bdf8,emissiveIntensity:.9,flatShading:true}));
   gem.position.set(0,.34,0);g.add(gem);}}
 return g;}
/* hook + bait hanging below the bobber - always visible */
const baitGroup=new THREE.Group();baitGroup.position.y=-.34;bobber.add(baitGroup);
const hook=new THREE.Mesh(new THREE.TorusGeometry(.17,.035,8,18,Math.PI*1.45),
 new THREE.MeshPhongMaterial({color:0xd7dde3,shininess:110}));
hook.rotation.z=Math.PI*.78;baitGroup.add(hook);
const baitHolder=new THREE.Group();baitHolder.position.y=-.32;
baitHolder.scale.setScalar(.62);baitGroup.add(baitHolder);
function paintBait(){
 while(baitHolder.children.length)baitHolder.remove(baitHolder.children[0]);
 baitHolder.add(makeBaitModel(currentBait().key));}
paintBait();
bobber.scale.setScalar(.48);bobber.visible=true;world.add(bobber);
const lineGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]);
const line=new THREE.Line(lineGeo,new THREE.LineBasicMaterial({color:0xf8fafc,transparent:true,opacity:.85}));
line.visible=true;world.add(line);

/* splash particles */
const splashN=90,splashPos=new Float32Array(splashN*3),splashVel=[];
for(let i=0;i<splashN;i++)splashVel.push(new THREE.Vector3());
const splashGeo=new THREE.BufferGeometry();
splashGeo.setAttribute('position',new THREE.BufferAttribute(splashPos,3));
const splash=new THREE.Points(splashGeo,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,color:0xe0f2fe,size:.22,transparent:true,opacity:.95}));
splash.visible=false;world.add(splash);
let splashT=9;
function doSplash(p,big,silent){splashT=0;splash.visible=true;
 for(let i=0;i<splashN;i++){splashPos[i*3]=p.x;splashPos[i*3+1]=.15;splashPos[i*3+2]=p.z;
  const a=rand(0,Math.PI*2),r=rand(.4,big?2.6:1.4);
  splashVel[i].set(Math.cos(a)*r,rand(2,big?5.5:3.6),Math.sin(a)*r);}
 splashGeo.attributes.position.needsUpdate=true;if(!silent)sfx.splash();}

/* expanding ripple rings where the hooked fish thrashes */
const struggleRings=[];
for(let i=0;i<3;i++){const r=new THREE.Mesh(new THREE.RingGeometry(.85,1,36),
 new THREE.MeshBasicMaterial({color:0xe0f2fe,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
 r.rotation.x=-Math.PI/2;r.position.y=.06;r.visible=false;r.userData.ph=i/3;
 world.add(r);struggleRings.push(r);}
function updateStruggleRings(dt,t){
 struggleRings.forEach(r=>{r.visible=state==='reel'||state==='wait'||state==='bite';
  if(!r.visible)return;
  const k=((t*.85)+r.userData.ph)%1;
  r.position.x=bobber.position.x;r.position.z=bobber.position.z;
  const sc=state==='reel'?.7+k*2.6:.55+k*1.15;r.scale.set(sc,sc,1);
  r.material.opacity=(1-k)*(state==='reel'?.5:.38);});}
/* distant plain cone islands DELETED (17 Dec, Tuan circled one):
   untextured Lambert cones in the sea read as tiny fake islands.
   The sea stays clean; real islands are the four built ones. */

/* birds */
for(let i=0;i<9;i++){const b=new THREE.Group();
 const mat=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide});
 const w1=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.42),mat);w1.position.x=-.72;b.add(w1);
 const w2=w1.clone();w2.position.x=.72;b.add(w2);
 b.userData={w1,w2,ph:rand(0,9),r:rand(34,70),h:rand(16,30),sp:rand(.05,.11)};
 world.add(b);birds.push(b);}

/* foam rings near pier/boat */
for(let i=0;i<14;i++){const r=new THREE.Mesh(new THREE.RingGeometry(.7,1,26),
 new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.28,side:THREE.DoubleSide,depthWrite:false}));
 r.rotation.x=-Math.PI/2;const fa=rand(0,Math.PI*2),fiq=rand(1.13,1.3);
 r.position.set(Math.cos(fa)*28.2*fiq,.07,-10+Math.sin(fa)*(Math.sin(fa)>0?13.8:14.66)*fiq);
 if(sandHeight(r.position.x,r.position.z)>.15)r.position.set(rand(-30,30),.07,rand(8,20));
 r.userData={ph:rand(0,9),baseZ:r.position.z};world.add(r);foamRings.push(r);}


/* ===== camera occlusion fade (17 Dec) =====
   Any building / roof / tent between camera and character fades to a
   ghost so the player is never hidden. Groups register here, stay out
   of the static world merge (merged internally instead), and get
   cloned materials at finalize time so fading one building can never
   fade the shared baked world materials. */
const occluders=[];
function registerOccluder(g,name){if(g)occluders.push({g,name:name||'building',
 mats:[],fade:0,blocking:false,center:null,radius:0});return g;}
const _occRay=new THREE.Raycaster(),_occDir=new THREE.Vector3(),
 _occHead=new THREE.Vector3(),_occSeg=new THREE.Vector3(),_occTmp=new THREE.Vector3();
let _occT=0;
function finalizeOccluders(){
 occluders.forEach(o=>{if(o._finalized)return;o._finalized=true;
  o.g.traverse(m=>{if(!m.isMesh||!m.material||Array.isArray(m.material))return;
   if(m.material.map===blobTex)return; /* ground blob shadow: never fade */
   if(lampBulbs.includes(m.material))return;
   m.material=m.material.clone();
   /* NOT transparent from finalize: ~300 building meshes in the
      transparent pass every frame costs more than the one-time
      program switch when a fade starts (measured 18 Dec) */
   o.mats.push({m:m.material,op:m.material.opacity,
    trans:m.material.transparent,dw:m.material.depthWrite});});
  /* bounds from sane meshes only: display-rod GLB geometry carries
     huge raw coordinates that would blow up the precheck sphere */
  o.g.updateMatrixWorld(true);
  const bb=new THREE.Box3();let any=false;
  o.g.traverse(m=>{if(!m.isMesh||!m.geometry)return;
   m.geometry.computeBoundingSphere();
   const bs=m.geometry.boundingSphere;if(!bs)return;
   const sc=Math.max(Math.abs(m.getWorldScale(_occTmp).x),
    Math.abs(m.getWorldScale(_occTmp).y),Math.abs(m.getWorldScale(_occTmp).z));
   if(bs.radius*sc>30)return;
   const c=bs.center.clone().applyMatrix4(m.matrixWorld);
   bb.expandByPoint(c.clone().addScalar(-bs.radius*sc));
   bb.expandByPoint(c.clone().addScalar(bs.radius*sc));any=true;});
  if(any){o.center=bb.getCenter(new THREE.Vector3());
   o.radius=bb.getSize(new THREE.Vector3()).length()/2;}});}
function updateOcclusion(dt){
 const active=playing&&camMode!=='pov'&&!aqView;
 _occT-=dt;
 if(active&&_occT<=0){_occT=.4;
  _occHead.set(charGroup.position.x,charGroup.position.y+1.9,charGroup.position.z);
  _occDir.copy(_occHead).sub(camera.position);
  const dist=_occDir.length();_occDir.normalize();
  _occRay.set(camera.position,_occDir);_occRay.far=Math.max(0,dist-.7);
  occluders.forEach(o=>{o._wasBlocking=o.blocking;o.blocking=false;
   if(!o.center||o.culled)return;
   if(o.center.distanceToSquared(camera.position)>4900)return;
   /* cheap segment-vs-sphere precheck before any triangle raycast */
   _occSeg.copy(_occHead).sub(camera.position);
   _occTmp.copy(o.center).sub(camera.position);
   const tt=clamp(_occTmp.dot(_occSeg)/Math.max(.001,_occSeg.lengthSq()),0,1);
   _occTmp.copy(camera.position).addScaledVector(_occSeg,tt);
   if(_occTmp.distanceTo(o.center)>o.radius)return;
   const hits=_occRay.intersectObject(o.g,true);
   for(const h of hits){if(h.object.visible&&h.object.material&&
     h.object.material.map!==blobTex){o.blocking=true;break;}}
   if(!o.blocking&&o._wasBlocking){o._miss=(o._miss||0)+1;
    if(o._miss<3)o.blocking=true;}else o._miss=0;});}
 occluders.forEach(o=>{
  if(!o.blocking&&!o.fade&&!o.hiddenByOcc)return;
  const target=(active&&o.blocking)?1:0;
  if(o.fade===target&&target===0)return;
  o.fade+=(target-o.fade)*Math.min(1,dt*5);
  if(Math.abs(target-o.fade)<.02)o.fade=target;
  const ghost=1-o.fade*.68; /* blocking building -> 32% opacity, never vanishes */
  o.mats.forEach(e=>{e.m.opacity=e.op*ghost;
   const tr=o.fade>.02?true:e.trans;
   if(e.m.transparent!==tr){e.m.transparent=tr;e.m.needsUpdate=true;}
   e.m.depthWrite=o.fade>.02?false:e.dw;});
  /* guarantee the character is never hidden: fully blocking building
     hides at the end of the fade ramp, returns as the fade reverses */
  if(o.hiddenByOcc){if(!o.culled)o.g.visible=true;o.hiddenByOcc=false;}});}

/* ---------- beach props: tents, dock, palms ---------- */
function signMesh(text,sub,bg,fg,w){
 const c=document.createElement('canvas');c.width=640;c.height=180;
 const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,640,180);
 g.strokeStyle=fg;g.lineWidth=10;g.strokeRect(10,10,620,160);
 g.fillStyle=fg;g.textAlign='center';g.font='950 62px system-ui,sans-serif';
 g.fillText(text,320,sub?82:112);
 if(sub){g.font='800 40px system-ui,sans-serif';g.fillText(sub,320,142);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*180/640),
  new THREE.MeshPhongMaterial({map:t,shininess:10}));
 return m;}
function palm(x,z,sc,lean,baseY){return new THREE.Group(); /* palms deleted 17 Dec night per Tuan */
 const g=new THREE.Group();g.position.set(x,(baseY==null?sandHeight(x,z):baseY)-.18,z);
 const trunkM=new THREE.MeshPhongMaterial({map:palmTrunkTex,bumpMap:palmTrunkTex,
  bumpScale:.5,shininess:6});
 let px=0,py=0;
 for(let i=0;i<6;i++){const seg=new THREE.Mesh(
   new THREE.CylinderGeometry(.21-i*.018,.27-i*.018,1.08,10),trunkM);
  seg.position.set(px,py+.52,0);seg.rotation.z=lean;seg.castShadow=true;g.add(seg);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.255-i*.018,.035,6,14),trunkM);
  ring.rotation.x=Math.PI/2;ring.rotation.z=lean;
  ring.position.set(px+Math.sin(lean)*1.02,py+1.02,0);g.add(ring);
  px+=Math.sin(lean)*1.02;py+=Math.cos(lean)*1.02;}
 /* crown: bent alpha-textured fronds in two layers + coconut cluster, sways */
 const crown=new THREE.Group();crown.position.set(px,py+.12,0);g.add(crown);
 const frondM=new THREE.MeshPhongMaterial({map:frondTex,alphaTest:.42,
  side:THREE.DoubleSide,shininess:14,emissive:0x1d4a24,emissiveIntensity:.55});
 const frondGeo=new THREE.PlaneGeometry(1.05,3.15,1,7);
 {const pos=frondGeo.attributes.position;
  for(let i=0;i<pos.count;i++){const y=pos.getY(i),t=(y+1.575)/3.15;
   pos.setZ(i,-t*t*.95);pos.setY(i,y+1.575);}
  frondGeo.computeVertexNormals();}
 for(let layer=0;layer<2;layer++)for(let i=0;i<7;i++){
  const a=(i/7+layer*.07)*Math.PI*2;
  const holder=new THREE.Group();holder.rotation.y=a;crown.add(holder);
  const frond=new THREE.Mesh(frondGeo,frondM);
  frond.rotation.x=layer?1.28:.92;frond.castShadow=true;holder.add(frond);}
 const cocoM=new THREE.MeshPhongMaterial({map:grainTex,color:0x7a5a30,
  bumpMap:grainTex,bumpScale:.35,shininess:18});
 [[-.3,-.18,.16],[.28,-.22,-.1],[0,-.3,.34],[-.12,-.34,-.3],[.34,-.12,.24]]
  .forEach(([cx,cy,cz])=>ball(crown,cx,cy,cz,.23,cocoM,.92));
 const husk=new THREE.Mesh(new THREE.ConeGeometry(.42,.7,9),
  new THREE.MeshPhongMaterial({map:palmTrunkTex,bumpMap:palmTrunkTex,bumpScale:.4}));
 husk.rotation.x=Math.PI;husk.position.y=-.28;crown.add(husk);
 palmCrowns.push({g:crown,ph:Math.random()*7}); /* tree: pass-through */
 g.scale.setScalar(sc);world.add(g);return g;}
function buildPier(){
 /* Long Pier only (legacy beach clutter deleted 17 Dec): deck starts
    where the V5 plaza ramp ends (z~5.8) so no old boardwalk deck or
    rails overlap the meadow/ramp; onPier footprint still covers the
    ramp transition for ground height. */
 const dock=new THREE.Group();world.add(dock);
 const deckM=new THREE.MeshPhongMaterial({map:woodTex,bumpMap:woodTex,bumpScale:.5,shininess:10});
 for(let i=2;i<16;i++){const plank=box(dock,0,1.12,2.6+i*1.55,3.4,.18,1.38,deckM);
  plank.castShadow=true;}
 box(dock,0,1.12,26.4,5.2,.18,3.2,deckM);
 for(let i=1;i<9;i++)[-1.45,1.45].forEach(px=>{
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.2,.24,3.1,9),MAT(0x6b4e2e));
  post.position.set(px,-.25,3+i*2.9);post.castShadow=true;dock.add(post);});
 [-1.9,1.9].forEach(px=>{const post=new THREE.Mesh(
   new THREE.CylinderGeometry(.2,.24,3.1,9),MAT(0x6b4e2e));
  post.position.set(px,-.25,27.4);dock.add(post);});
 [-1.6,1.6].forEach(px=>{box(dock,px,1.95,15.95,.14,.14,19.1,MAT(0x8a6844));
  for(let i=1;i<8;i++)box(dock,px,1.55,4+i*3,.13,.85,.13,MAT(0x7c5a36));});
 [-2.3,2.3].forEach(px=>box(dock,px,1.95,26.4,.14,.14,3.2,MAT(0x8a6844)));
 box(dock,0,1.95,27.9,4.7,.14,.14,MAT(0x8a6844));
 [9,14,22,26.4].forEach((lz,i)=>{const px=i%2?1.55:-1.55;
  limb(dock,[px,1.2,lz],[px,3.6,lz],.07,MAT(0x334155));
  const bulb=ball(dock,px,3.75,lz,.19,new THREE.MeshPhongMaterial({color:0xffedb5,emissive:0xcc8a2a}));
  const cap=new THREE.Mesh(new THREE.ConeGeometry(.34,.3,10),MAT(0x334155));
  cap.position.set(px,4.02,lz);dock.add(cap);
  lampBulbs.push(bulb.material);});
}


/* ===== v4 world: warung, lighthouse, tide pools, NPC, weather ===== */
const lampBulbs=[],crabs=[],gulls=[],clouds=[];
const interiorLights=[]; /* point lights cost every lit pixel scene-wide: off outdoors */
let npcGroup=null,rainPts=null,stars=null,moonMesh=null;
const thatchTex=canvasTex(256,(g,sz)=>{g.fillStyle='#a9824f';g.fillRect(0,0,sz,sz);
 for(let i=0;i<2600;i++){g.strokeStyle='rgba('+(120+Math.random()*110|0)+','+(85+Math.random()*70|0)+',35,.55)';
  const x=Math.random()*sz,y=Math.random()*sz;g.beginPath();g.moveTo(x,y);g.lineTo(x+rand(-4,4),y+16+Math.random()*22);g.stroke();}},4,2);
const stoneTex=canvasTex(256,(g,sz)=>{g.fillStyle='#7d8791';g.fillRect(0,0,sz,sz);
 for(let i=0;i<2400;i++){const v=95+Math.random()*90|0;
  g.fillStyle='rgba('+v+','+(v+6)+','+(v+14)+',.5)';
  g.fillRect(Math.random()*sz,Math.random()*sz,3+Math.random()*9,2+Math.random()*5);}
 g.strokeStyle='rgba(45,55,65,.55)';for(let i=0;i<40;i++){g.beginPath();
  let x=Math.random()*sz,y=Math.random()*sz;g.moveTo(x,y);
  for(let j=0;j<5;j++){x+=rand(-26,26);y+=rand(-10,26);g.lineTo(x,y);}g.stroke();}},3,3);
const rockMat=new THREE.MeshPhongMaterial({map:stoneTex,bumpMap:stoneTex,bumpScale:.9,flatShading:true,shininess:8});
function rock(x,y,z,s){const m=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),rockMat);
 m.position.set(x,y,z);m.rotation.set(rand(0,3),rand(0,3),rand(0,3));
 m.scale.y=.72;m.castShadow=m.receiveShadow=true;world.add(m);return m;}
function makeCrab(x,z,baseY){const g=new THREE.Group();
 const red=MAT(0xd64533);
 const body=ball(g,0,.22,0,.42,red,.55);body.scale.x=1.35;
 [-1,1].forEach(sd=>{ball(g,sd*.16,.48,.3,.09,MAT(0x1f2937));
  const claw=ball(g,sd*.62,.26,.42,.24,red,.8);claw.scale.z=1.3;
  for(let i=0;i<3;i++)limb(g,[sd*.45,.2,-.15+i*.22],[sd*.95,.02,-.45+i*.4],.05,red);});
 g.position.set(x,(baseY==null?sandHeight(x,z):baseY)+.02,z);
 g.userData={cx:x,cz:z,baseY:baseY==null?null:baseY,ph:rand(0,9),r:rand(1.2,2.6),sp:rand(.25,.5)};
 world.add(g);crabs.push(g);return g;}
function skyLife(){
 /* detailed seagulls */
 for(let i=0;i<7;i++){const g=new THREE.Group();
  const white=MAT(0xf8fafc),grey=MAT(0xcbd5e1);
  const body=ball(g,0,0,0,.34,white,.8);body.scale.z=1.7;
  ball(g,0,.16,.55,.21,white);
  const beak=new THREE.Mesh(new THREE.ConeGeometry(.09,.42,8),MAT(0xf59e0b));
  beak.rotation.x=Math.PI/2;beak.position.set(0,.12,.85);g.add(beak);
  ball(g,-.11,.24,.66,.045,MAT(0x111827));ball(g,.11,.24,.66,.045,MAT(0x111827));
  const w1=new THREE.Group(),w2=new THREE.Group();g.add(w1,w2);
  const wingGeo=new THREE.BoxGeometry(1.7,.05,.55);
  const wm1=new THREE.Mesh(wingGeo,grey);wm1.position.x=-.9;w1.add(wm1);
  const wm2=new THREE.Mesh(wingGeo,grey);wm2.position.x=.9;w2.add(wm2);
  const tail=box(g,0,.02,-.62,.5,.05,.5,grey);tail.castShadow=false;
  g.scale.setScalar(.55);g.userData={w1,w2,ph:rand(0,9),r:rand(36,66),h:rand(25,38),sp:rand(.06,.11)};
  world.add(g);gulls.push(g);}
 /* moving clouds */
 for(let i=0;i<11;i++){const g=new THREE.Group();
  const cloudM=new THREE.MeshPhongMaterial({color:0xffffff,transparent:true,
   opacity:rand(.78,.94),shininess:2,flatShading:false,
   emissive:0xdcecf7,emissiveIntensity:.42,depthWrite:false});
  const n=5+(Math.random()*5|0);
  for(let j=0;j<n;j++){const s=new THREE.Mesh(new THREE.SphereGeometry(rand(2.0,4.4),14,10),cloudM);
   const fx=(j/(n-1)-.5)*2;
   s.position.set(fx*n*1.55,rand(-.5,.8)*(1-Math.abs(fx)*.6),rand(-1.7,1.7));
   s.scale.set(rand(1.15,1.6),.46,rand(.8,1.05));g.add(s);}
  /* flat soft underside */
  const base=new THREE.Mesh(new THREE.SphereGeometry(3.4,14,10),cloudM);
  base.scale.set(n*.62,.34,1.05);base.position.y=-.75;g.add(base);
  g.position.set(rand(-135,135),rand(36,56),rand(-105,35));
  g.userData={sp:rand(.45,1.05),mat:cloudM};
  world.add(g);clouds.push(g);}
 /* stars + moon for night */
 const starN=420,sp=new Float32Array(starN*3);
 for(let i=0;i<starN;i++){const a=rand(0,Math.PI*2),e=rand(.12,1.35),r=290;
  sp[i*3]=Math.cos(a)*Math.cos(e)*r;sp[i*3+1]=Math.sin(e)*r;sp[i*3+2]=Math.sin(a)*Math.cos(e)*r;}
 const sg=new THREE.BufferGeometry();
 sg.setAttribute('position',new THREE.BufferAttribute(sp,3));
 stars=new THREE.Points(sg,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,color:0xffffff,size:1.7,
  transparent:true,opacity:0,fog:false,depthWrite:false}));
 scene.add(stars);
 moonMesh=new THREE.Mesh(new THREE.SphereGeometry(9,20,16),
  new THREE.MeshBasicMaterial({color:0xf5f0dc,fog:false,transparent:true,opacity:0}));
 moonMesh.position.set(120,150,-210);scene.add(moonMesh);
}
function questBoardNpc(){
 /* Pak Tua beside the V5 sample quest board on the plaza */
 /* old fisherman NPC beside the board */
 npcGroup=new THREE.Group();
 const nx=8.6,nz=2.2; npcGroup.position.set(nx,1.53,nz);
 npcGroup.rotation.y=-2.0;npcGroup.scale.setScalar(1.08);world.add(npcGroup);
 blobShadow(world,8.6,1.57,2.2,.85,.75);
 const nskin=MAT(0xb87a52),nshirt=MAT(0x7c5a36),npants=MAT(0x475569),greyM=MAT(0xe5e7eb);
 [-.23,.23].forEach(x=>{box(npcGroup,x,.09,.08,.32,.18,.56,MAT(0x292524));
  limb(npcGroup,[x,.16,0],[x,1.02,0],.16,npants);});
 box(npcGroup,0,1.48,0,.82,.92,.5,nshirt);
 limb(npcGroup,[-.45,1.85,0],[-.72,1.25,.3],.13,nshirt);
 limb(npcGroup,[-.72,1.25,.3],[-.25,1.05,.55],.11,nskin);
 limb(npcGroup,[.45,1.85,0],[.7,1.3,.25],.13,nshirt);
 limb(npcGroup,[.7,1.3,.25],[.35,1.55,.5],.11,nskin);   /* hand up, waving-ish */
 ball(npcGroup,0,2.3,0,.36,nskin,1.08);
 const beard=new THREE.Mesh(new THREE.ConeGeometry(.3,.85,12),greyM);
 beard.position.set(0,1.92,.24);beard.rotation.x=.22;npcGroup.add(beard);
 ball(npcGroup,-.12,2.38,.32,.042,MAT(0x1f2937));ball(npcGroup,.12,2.38,.32,.042,MAT(0x1f2937));
 const nbrim=new THREE.Mesh(new THREE.CylinderGeometry(.6,.64,.07,20),MAT(0xc9a86a));
 nbrim.position.y=2.58;nbrim.castShadow=true;npcGroup.add(nbrim);
 const ntop=new THREE.Mesh(new THREE.CylinderGeometry(.35,.41,.36,16),MAT(0xb8934f));
 ntop.position.y=2.76;ntop.castShadow=true;npcGroup.add(ntop);
 /* his rod leaning + fish basket + lantern */
 limb(npcGroup,[.85,.02,.4],[1.7,3.4,.9],.04,MAT(0x8a6844));
 const basket=new THREE.Mesh(new THREE.CylinderGeometry(.55,.42,.7,12,1,true),
  new THREE.MeshPhongMaterial({map:woodTex,side:THREE.DoubleSide}));
 basket.position.set(-.95,.35,.55);basket.castShadow=true;npcGroup.add(basket);
 ball(npcGroup,-.95,.72,.55,.34,MAT(0x9fc8dd),.5);
 const lantern=box(npcGroup,-1.35,1.15,-.2,.34,.46,.34,
  new THREE.MeshPhongMaterial({color:0xffedb5,emissive:0xffb347,emissiveIntensity:.3}));
 lampBulbs.push(lantern.material);
 limb(npcGroup,[-1.35,.02,-.2],[-1.35,.95,-.2],.05,MAT(0x334155));
}
/* Shop NPC models (ACC sample 21 Dec): distinct detailed 3D per shop,
   standing BESIDE the shop front, never blocking door/interact point.
   Home quest = existing Pak Tua (Elias) beside board, not duplicated. */
const SHOP_NPC_MODELS=[];
function makeShopNpcModel(key,x,z,ry){
 const g=new THREE.Group();
 const y=npcGroundY(x,z);
 g.position.set(x,y+.02,z);g.rotation.y=ry;world.add(g);
 solid(x,z,.42);blobShadow(world,x,y+.05,z,.8,.65);
 const skin=MAT(key==='bait'||key==='coral'?0xf2c49b:key==='boat'?0xc68642:0xb87a52);
 const dark=MAT(0x1f2937),bootM=MAT(0x292524);
 const leg=(px,pants)=>{box(g,px,.09,.08,.3,.18,.54,bootM);
  limb(g,[px,.16,0],[px,1.0,0],.155,pants);};
 const arm=(side,shirt,raise)=>{const sx=side*.45;
  limb(g,[sx,1.84,0],[side*.7,1.3,.16],.125,shirt);
  limb(g,[side*.7,1.3,.16],raise?[side*.42,1.72,.42]:[side*.5,.98,.34],.105,skin);};
 const eyes=()=>{ball(g,-.12,2.38,.32,.042,dark);ball(g,.12,2.38,.32,.042,dark);
  ball(g,0,2.24,.35,.05,MAT(0x9c6642));};
 const belt=(col)=>{box(g,0,1.04,0,.84,.16,.52,MAT(col));
  box(g,0,1.04,.28,.2,.13,.05,MAT(0xd9a441));};
 if(key==='rod'){ /* Bram: bulky, grey beard, leather apron, hammer */
  g.scale.setScalar(1.14);
  leg(-.24,MAT(0x44403c));leg(.24,MAT(0x44403c));
  box(g,0,1.48,0,.9,.94,.54,MAT(0x7c2d12));
  const apron=new THREE.Mesh(new THREE.BoxGeometry(.68,.98,.08),
   new THREE.MeshPhongMaterial({map:woodTex,color:0xa16207,bumpMap:woodTex,bumpScale:.4}));
  apron.position.set(0,1.34,.3);apron.castShadow=true;g.add(apron);
  box(g,0,1.62,.35,.5,.3,.04,MAT(0x713f12)); /* apron pocket */
  belt(0x451a03);arm(-1,MAT(0x7c2d12),false);arm(1,MAT(0x7c2d12),true);
  ball(g,0,2.32,0,.37,skin,1.08);eyes();
  const beard=new THREE.Mesh(new THREE.ConeGeometry(.3,.8,12),MAT(0xd6d3d1));
  beard.position.set(0,1.96,.24);beard.rotation.x=.2;beard.castShadow=true;g.add(beard);
  ball(g,-.34,2.44,-.05,.16,MAT(0xd6d3d1));ball(g,.34,2.44,-.05,.16,MAT(0xd6d3d1));
  limb(g,[.42,1.72,.42],[.72,2.18,.55],.05,MAT(0x8a6844)); /* hammer */
  box(g,.78,2.24,.57,.34,.16,.16,MAT(0x64748b));
  limb(g,[-.95,.02,.3],[-1.45,3.1,.75],.035,MAT(0x6b4e2e)); /* leaning rod */
  ball(g,-1.45,3.1,.75,.06,MAT(0xd9a441));}
 else if(key==='bait'){ /* Luma: teal hijab + dress, shrimp basket, glow jar */
  const teal=MAT(0x0f766e),tealD=MAT(0x115e59);
  const dress=new THREE.Mesh(new THREE.CylinderGeometry(.42,.72,1.25,16),teal);
  dress.position.y=.78;dress.castShadow=true;g.add(dress);
  box(g,0,1.62,0,.72,.62,.46,tealD);belt(0xf59e0b);
  arm(-1,tealD,false);arm(1,tealD,true);
  ball(g,0,2.34,.06,.34,skin,1.08);
  const hijab=ball(g,0,2.42,-.1,.42,teal,1.12);hijab.scale.z=.95;
  ball(g,0,2.34,.14,.3,skin,1.05);eyes();
  const drape=new THREE.Mesh(new THREE.CylinderGeometry(.44,.58,.62,16,1,true),
   new THREE.MeshPhongMaterial({color:0x0f766e,side:THREE.DoubleSide}));
  drape.position.set(0,1.98,-.06);drape.castShadow=true;g.add(drape);
  const basket=new THREE.Mesh(new THREE.CylinderGeometry(.5,.38,.62,12,1,true),
   new THREE.MeshPhongMaterial({map:woodTex,side:THREE.DoubleSide}));
  basket.position.set(-.92,.32,.5);basket.castShadow=true;g.add(basket);
  for(let i=0;i<5;i++)ball(g,-.92+Math.cos(i*2.2)*.22,.66,.5+Math.sin(i*2.2)*.22,.13,MAT(0xfb923c),.7);
  const jar=new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,.34,12),
   new THREE.MeshPhongMaterial({color:0xa5f3fc,emissive:0x22d3ee,emissiveIntensity:.85,transparent:true,opacity:.9}));
  jar.position.set(.5,1.0,.42);g.add(jar);
  box(g,.5,1.2,.42,.2,.06,.2,MAT(0x92400e));}
 else if(key==='boat'){ /* Kapten Mara: captain hat, jacket, tool belt */
  leg(-.23,MAT(0x1e3a5f));leg(.23,MAT(0x1e3a5f));
  box(g,0,1.5,0,.84,.94,.5,MAT(0x1d4ed8));
  box(g,0,1.52,.27,.2,.8,.05,MAT(0xf8fafc)); /* shirt front */
  [-.3,.3].forEach(px=>{ball(g,px,1.78,.28,.055,MAT(0xd9a441));
   ball(g,px,1.5,.28,.055,MAT(0xd9a441));});
  belt(0x451a03);
  box(g,-.34,.92,.26,.22,.3,.1,MAT(0x92400e));box(g,.34,.92,.26,.22,.3,.1,MAT(0x92400e));
  arm(-1,MAT(0x1d4ed8),false);arm(1,MAT(0x1d4ed8),true);
  limb(g,[.42,1.72,.42],[.66,2.05,.52],.04,MAT(0x94a3b8)); /* wrench */
  ball(g,.7,2.1,.54,.09,MAT(0x64748b));
  ball(g,0,2.32,0,.36,skin,1.08);eyes();
  ball(g,0,2.5,-.3,.2,MAT(0x292524)); /* ponytail */
  limb(g,[0,2.5,-.38],[.1,1.95,-.48],.09,MAT(0x292524));
  const brim=new THREE.Mesh(new THREE.CylinderGeometry(.52,.55,.07,20),MAT(0x172554));
  brim.position.y=2.62;brim.castShadow=true;g.add(brim);
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(.34,.4,.3,16),MAT(0x1e3a8a));
  cap.position.y=2.78;cap.castShadow=true;g.add(cap);
  ball(g,0,2.74,.38,.08,MAT(0xfbbf24));}
 else if(key==='fish'){ /* Dimas: market apron, cap, fish crate */
  leg(-.23,MAT(0x334155));leg(.23,MAT(0x334155));
  box(g,0,1.5,0,.84,.94,.5,MAT(0xbe123c));
  box(g,0,1.34,.29,.64,1.0,.07,MAT(0xfef3c7)); /* apron */
  box(g,0,1.78,.33,.64,.1,.04,MAT(0xbe123c));
  box(g,0,1.06,.33,.44,.26,.04,MAT(0xfde68a)); /* pocket */
  belt(0x7f1d1d);arm(-1,MAT(0xbe123c),false);arm(1,MAT(0xbe123c),true);
  ball(g,0,2.32,0,.36,skin,1.08);eyes();
  const cap=new THREE.Mesh(new THREE.CylinderGeometry(.38,.42,.2,16),MAT(0x9f1239));
  cap.position.y=2.62;cap.castShadow=true;g.add(cap);
  box(g,0,2.54,.48,.52,.06,.34,MAT(0x881337)); /* cap peak */
  const crate=new THREE.Mesh(new THREE.BoxGeometry(.95,.5,.7),
   new THREE.MeshPhongMaterial({map:woodTex,bumpMap:woodTex,bumpScale:.4}));
  crate.position.set(-.95,.26,.45);crate.castShadow=true;g.add(crate);
  for(let i=0;i<3;i++){const f=ball(g,-1.15+i*.22,.58,.45,.17,MAT(0x9fc8dd),.55);
   f.scale.z=1.7;const tail=new THREE.Mesh(new THREE.ConeGeometry(.11,.24,8),MAT(0x5b8db8));
   tail.position.set(-1.15+i*.22,.58,.12);tail.rotation.x=-Math.PI/2;g.add(tail);}}
 else if(key==='coral'){ /* Nara Pearl: purple dress, pearls, bun, gem */
  const pur=MAT(0x6d28d9),purD=MAT(0x4c1d95);
  const dress=new THREE.Mesh(new THREE.CylinderGeometry(.4,.78,1.45,18),pur);
  dress.position.y=.82;dress.castShadow=true;g.add(dress);
  const hem=new THREE.Mesh(new THREE.TorusGeometry(.76,.06,8,24),MAT(0xfbbf24));
  hem.rotation.x=Math.PI/2;hem.position.y=.14;g.add(hem);
  box(g,0,1.66,0,.7,.6,.44,purD);belt(0xfbbf24);
  arm(-1,purD,false);arm(1,purD,true);
  ball(g,0,2.34,0,.35,skin,1.08);eyes();
  ball(g,0,2.52,-.16,.36,MAT(0x1c1917),.9); /* hair */
  ball(g,0,2.34,.1,.31,skin,1.05);eyes();
  ball(g,0,2.86,-.22,.19,MAT(0x1c1917)); /* bun */
  ball(g,0,2.86,-.22,.07,MAT(0xfbbf24));
  for(let i=0;i<9;i++){const a=(i/8-.5)*1.9; /* pearl necklace */
   ball(g,Math.sin(a)*.3,2.02-Math.cos(a)*.16+.16,.3+Math.cos(a)*.08,.05,MAT(0xffffff));}
  ball(g,-.36,2.28,.05,.05,MAT(0xffffff));ball(g,.36,2.28,.05,.05,MAT(0xffffff));
  const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.11),
   new THREE.MeshPhongMaterial({color:0xc084fc,emissive:0x9333ea,emissiveIntensity:.9}));
  gem.position.set(0,1.78,.3);g.add(gem);
  ball(g,.95,.5,.4,.3,MAT(0xfb7185),.7); /* coral prop */
  ball(g,1.1,.82,.35,.2,MAT(0xfda4af),.8);ball(g,.8,.8,.5,.16,MAT(0xf472b6),.8);}
 else{ /* Elias: robe, white beard, lantern, map scroll */
  const robe=new THREE.Mesh(new THREE.CylinderGeometry(.44,.74,1.5,16),MAT(0x78350f));
  robe.position.y=.85;robe.castShadow=true;g.add(robe);
  box(g,0,1.66,0,.76,.6,.48,MAT(0x92400e));belt(0x451a03);
  arm(-1,MAT(0x92400e),false);arm(1,MAT(0x92400e),true);
  ball(g,0,2.34,0,.36,skin,1.08);eyes();
  const beard=new THREE.Mesh(new THREE.ConeGeometry(.31,.95,12),MAT(0xf5f5f4));
  beard.position.set(0,1.9,.24);beard.rotation.x=.2;beard.castShadow=true;g.add(beard);
  const brim=new THREE.Mesh(new THREE.CylinderGeometry(.58,.62,.07,20),MAT(0xc9a86a));
  brim.position.y=2.62;brim.castShadow=true;g.add(brim);
  const top=new THREE.Mesh(new THREE.CylinderGeometry(.34,.4,.36,16),MAT(0xb8934f));
  top.position.y=2.8;top.castShadow=true;g.add(top);
  const lantern=box(g,.55,1.35,.5,.3,.42,.3,
   new THREE.MeshPhongMaterial({color:0xffedb5,emissive:0xffb347,emissiveIntensity:.55}));
  lampBulbs.push(lantern.material);
  const scroll=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.85,12),MAT(0xfde68a));
  scroll.position.set(-.55,1.05,.42);scroll.rotation.z=.5;scroll.castShadow=true;g.add(scroll);}
 g.userData={baseY:y,ph:Math.random()*9,ry,key};
 SHOP_NPC_MODELS.push(g);return g;}
function buildShopNpcs(){
 if(SHOP_NPC_MODELS.length)return;
 const place=(poi,cx,cz)=>{
  const npc=npcForAction(poi.act);if(!npc)return;
  if(!poi.isl&&npc.key==='quest')return; /* home Elias already stands by board */
  const dx=cx-poi.x,dz=cz-poi.z,d=Math.hypot(dx,dz)||1;
  const fx=dx/d,fz=dz/d; /* toward plaza/centre = player approach side */
  const side=(poi.x+poi.z)>0?1:-1;
  const nx=poi.x+(-fz)*side*1.95+fx*.35,nz=poi.z+(fx)*side*1.95+fz*.35;
  makeShopNpcModel(npc.key,nx,nz,Math.atan2(fx,fz));};
 HOME_POIS.forEach(poi=>place(poi,0,3.6));
 ISLAND_POIS.forEach(poi=>{const isl=islandByKey(poi.isl);
  if(isl)place(poi,isl.x,isl.z);});}
/* Wandering villagers (17 Dec): NPCs MOVE -- waypoint loops around
   each island's plaza/pool/canal with a real walk swing, then stop
   and idle-gesture (wave / look around / stretch) before walking on.
   Articulated pivots, distance-culled past 70m for potato phones. */
function npcGroundY(x,z){const was=boatDrive.on;boatDrive.on=false;
 const y=groundY(x,z);boatDrive.on=was;return y;}
function makeWanderNpc(cols,pts,phase){
 const g=new THREE.Group();world.add(g);
 const skin=MAT(cols[0]),shirt=MAT(cols[1]),pants=MAT(cols[2]),hatM=MAT(cols[3]);
 const legL=new THREE.Group(),legR=new THREE.Group();
 legL.position.set(-.16,.95,0);legR.position.set(.16,.95,0);g.add(legL,legR);
 box(legL,0,-.45,0,.26,.9,.3,pants);box(legR,0,-.45,0,.26,.9,.3,pants);
 box(legL,0,-.92,.06,.28,.14,.44,MAT(0x292524));
 box(legR,0,-.92,.06,.28,.14,.44,MAT(0x292524));
 box(g,0,1.42,0,.78,.95,.46,shirt);
 const armL=new THREE.Group(),armR=new THREE.Group();
 armL.position.set(-.47,1.82,0);armR.position.set(.47,1.82,0);g.add(armL,armR);
 box(armL,0,-.36,0,.22,.78,.26,shirt);box(armR,0,-.36,0,.22,.78,.26,shirt);
 ball(armL,0,-.8,0,.13,skin);ball(armR,0,-.8,0,.13,skin);
 const head=new THREE.Group();head.position.y=2.14;g.add(head);
 ball(head,0,0,0,.34,skin,1.08);
 ball(head,-.11,.05,.3,.04,MAT(0x1f2937));ball(head,.11,.05,.3,.04,MAT(0x1f2937));
 const brim=new THREE.Mesh(new THREE.CylinderGeometry(.55,.58,.07,18),hatM);
 brim.position.y=.3;brim.castShadow=true;head.add(brim);
 const top=new THREE.Mesh(new THREE.CylinderGeometry(.32,.38,.34,14),hatM);
 top.position.y=.48;top.castShadow=true;head.add(top);
 g.scale.setScalar(.92+phase*.05);
 const start=pts[phase%pts.length];
 g.position.set(start[0],npcGroundY(start[0],start[1]),start[1]);
 WANDER_NPCS.push({g,legL,legR,armL,armR,head,pts,
  wp:(phase+1)%pts.length,mode:'walk',timer:0,gesture:phase%3,
  speed:1.05+phase*.13,ph:phase*1.7,heading:0});
 return g;}
function ellipsePts(cx,cz,rx,rz,n){
 const pts=[];for(let i=0;i<n;i++){const a=i/n*Math.PI*2;
  pts.push([cx+Math.cos(a)*rx,cz+Math.sin(a)*rz]);}return pts;}
function buildWanderNpcs(){
 const outfits=[[0xb87a52,0x0e7490,0x334155,0xf0d9a0],
  [0x8d5524,0xc2410c,0x44403c,0xdc2626],
  [0xeab086,0x15803d,0x57534e,0xf5b84c],
  [0x6b4423,0x7c3aed,0x1f2937,0xf8fafc],
  [0xc68642,0xbe185d,0x134e4a,0xffd166],
  [0xffe0bd,0x0369a1,0x78350f,0x16a34a],
  [0x9c6642,0xa16207,0x292524,0x0e7490],
  [0xd9a066,0x0f766e,0x3f3f46,0xe11d48]];
 const islPts=isl=>{const c=isl.key==='coral'?[0,0]:[0,3.2];
  const r=isl.key==='coral'?[11,4.5]:[10.5,6];
  return ellipsePts(c[0],c[1],r[0],r[1],8)
   .map(([lx,lz])=>v5World(isl,lx,lz));};
 const goldSide=s=>[[s*6.2,-8],[s*6.2,9.5],[s*9.2,9.5],[s*9.2,-8]]
  .map(([lx,lz])=>v5World(islandByKey('golden'),lx,lz));
 const routes=[ellipsePts(0,-4,8.5,5,8),ellipsePts(0,-3.2,7.2,4.1,8),
  islPts(islandByKey('coral')),islPts(islandByKey('coral')),
  islPts(islandByKey('deep')),islPts(islandByKey('deep')),
  goldSide(1),goldSide(-1)];
 routes.forEach((pts,i)=>makeWanderNpc(outfits[i],pts,i));}
function updateWanderNpcs(dt,t){
 for(const n of WANDER_NPCS){
  const dx=charGroup.position.x-n.g.position.x,
   dz=charGroup.position.z-n.g.position.z;
  n.g.visible=dx*dx+dz*dz<4900; /* 70m cull */
  if(!n.g.visible)continue;
  if(n.mode==='walk'){
   const[tx,tz]=n.pts[n.wp];
   const vx=tx-n.g.position.x,vz=tz-n.g.position.z,d=Math.hypot(vx,vz);
   if(d<.45){n.mode='idle';n.timer=2.6+(n.ph%2.2);
    n.gesture=(n.gesture+1)%3;n.wp=(n.wp+1)%n.pts.length;}
   else{let sx=0,sz=0;
    for(const o of WANDER_NPCS){if(o===n)continue;
     const ox=n.g.position.x-o.g.position.x,oz=n.g.position.z-o.g.position.z,
      od=Math.hypot(ox,oz);
     if(od>0&&od<1.7){sx+=ox/od*(1.7-od)*2.2;sz+=oz/od*(1.7-od)*2.2;}}
    {const ox=n.g.position.x-charGroup.position.x,
      oz=n.g.position.z-charGroup.position.z,od=Math.hypot(ox,oz);
     if(od>0&&od<1.5){sx+=ox/od*(1.5-od)*2.6;sz+=oz/od*(1.5-od)*2.6;}}
    const want=Math.atan2(vx/d+sx,vz/d+sz);
    let dh=want-n.heading;
    while(dh>Math.PI)dh-=Math.PI*2;while(dh<-Math.PI)dh+=Math.PI*2;
    n.heading+=clamp(dh,-2.4*dt,2.4*dt);
    n.g.position.x+=Math.sin(n.heading)*n.speed*dt;
    n.g.position.z+=Math.cos(n.heading)*n.speed*dt;
    const sw=Math.sin(t*7+n.ph)*.62;
    n.legL.rotation.x=sw;n.legR.rotation.x=-sw;
    n.armL.rotation.x=-sw*.75;n.armR.rotation.x=sw*.75;
    n.armL.rotation.z=.1;n.armR.rotation.z=-.1;
    n.head.rotation.y=Math.sin(t*1.3+n.ph)*.18;}}
  else{ /* idle gestures: wave / look around / stretch */
   n.timer-=dt;
   const k=Math.min(1,(2.6-n.timer)*2.2);
   n.legL.rotation.x*=.85;n.legR.rotation.x*=.85;
   if(n.gesture===0){ /* wave */
    n.armR.rotation.z=-2.55*k;
    n.armR.rotation.x=Math.sin(t*9+n.ph)*.45*k;
    n.armL.rotation.x*=.85;n.head.rotation.y*=.9;}
   else if(n.gesture===1){ /* look around, hands sway */
    n.armR.rotation.z=-.1;n.armL.rotation.z=.1;
    n.armL.rotation.x=Math.sin(t*1.8+n.ph)*.16;
    n.armR.rotation.x=-Math.sin(t*1.8+n.ph)*.16;
    n.head.rotation.y=Math.sin(t*1.1+n.ph)*.75;}
   else{ /* stretch both arms up */
    n.armL.rotation.z=2.7*k;n.armR.rotation.z=-2.7*k;
    n.armL.rotation.x=n.armR.rotation.x=Math.sin(t*2.4+n.ph)*.14;
    n.head.rotation.y*=.9;}
   if(n.timer<=0){n.mode='walk';
    n.armL.rotation.z=.1;n.armR.rotation.z=-.1;}}
  n.g.rotation.y=n.heading;
  n.g.position.y=npcGroundY(n.g.position.x,n.g.position.z)+
   (n.mode==='walk'?Math.abs(Math.sin(t*7+n.ph))*.06:
    Math.sin(t*2+n.ph)*.015);}}
function rainSystem(){
 const N=900,pos=new Float32Array(N*3);
 for(let i=0;i<N;i++){pos[i*3]=rand(-45,45);pos[i*3+1]=rand(0,34);pos[i*3+2]=rand(-30,45);}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 rainPts=new THREE.Points(geo,new THREE.PointsMaterial({map:glowTexture(),alphaTest:.01,color:0xe8f4ff,size:.22,
  transparent:true,opacity:.55,depthWrite:false}));
 rainPts.visible=false;world.add(rainPts);
}
/* Old beach house (interior+exterior+aquarium tank) DELETED 17 Dec:
   it overlapped the Home shops when shown. Windmill rest refills
   energy directly at the door; aquarium is a list-only modal. */
let aquariumFishGroup=null,aquariumBubbles=null;
const aquariumPlants=[],aquariumCaustics=[];
const aquariumFish=[];
function insideHouse(){return false;}
function refreshAquarium(){}
/* ===== v35 FOUR ISLANDS: Home / Coral / Deep Sea / Golden =====
   Each outer island: distinct terrain palette, buildings, vegetation,
   props, NPCs, animals — dense and lively, nothing floating, all
   textured (wood/stone/thatch/leaf/grain canvas textures + vertex tint).
   Static meshes merge by material+cell at boot for potato phones. */
const islandNpcs=[];
const _islSeed={v:13579};
function islRnd(){_islSeed.v=(_islSeed.v*1103515245+12345)%2147483648;return _islSeed.v/2147483648;}
function islRand(a,b){return a+islRnd()*(b-a);}
async function islandTerrain(isl,pal){
 const RINGS=48,SEG=96,pos=[],col=[],uvA=[],idx=[];
 const dry=new THREE.Color(pal.dry),grass=new THREE.Color(pal.grass),
       wet=new THREE.Color(pal.wet),under=new THREE.Color(pal.under),
       deep=new THREE.Color(pal.deep),rockC=new THREE.Color(pal.rock||pal.grass),
       tmp=new THREE.Color();
 for(let ri=0;ri<=RINGS;ri++){for(let si=0;si<=SEG;si++){
  /* dense rings near the island, outer rings stretch far under the
     sea (same vertex count) so no circular mesh-edge seam is visible */
  const rt=ri/RINGS,r=rt<.75?(isl.r+12)*(rt/.75)
   :(isl.r+12)+Math.pow((rt-.75)/.25,1.8)*85,a=si/SEG*Math.PI*2;
  const x=isl.x+Math.cos(a)*r,z=isl.z+Math.sin(a)*r,y=islandHeight(isl,x,z);
  pos.push(x,y,z);uvA.push(x/1.6,z/1.6);
  if(y<-1.55)tmp.copy(deep);
  else if(y<.12)tmp.copy(wet).lerp(deep,clamp((.12-y)/1.67,0,1));
  else if(y<1.15)tmp.copy(wet).lerp(dry,clamp((y-.12)/1,0,1));
  else if(pal.flat)tmp.copy(dry);
  else tmp.copy(dry).lerp(grass,clamp((y-1.15)/1.8,0,1));
  if(pal.rocky&&y>2.2)tmp.lerp(rockC,clamp((y-2.2)/2.6,0,.85));
  const patch=.5+.5*Math.sin(x*.33+Math.sin(z*.21)*2.3)*Math.sin(z*.29+Math.sin(x*.17)*1.9);
  if(y>1.15&&!pal.rocky&&!pal.flat)tmp.lerp(new THREE.Color(0x4e8a42),patch*.18);
  const n=.93+patch*.04+((ri*31+si*17)%10)*.006;col.push(tmp.r*n,tmp.g*n,tmp.b*n);}
  if(ri%8===7)await new Promise(r=>setTimeout(r,0));} /* staged: never one long task */
 for(let ri=0;ri<RINGS;ri++)for(let si=0;si<SEG;si++){
  const a=ri*(SEG+1)+si,b=a+1,c=a+SEG+1,d=c+1;idx.push(a,b,c,b,d,c);}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvA,2));
 geo.setIndex(idx);geo.computeVertexNormals();
 const m=new THREE.Mesh(geo,new THREE.MeshPhongMaterial(
  {map:pal.rocky?stoneTex:terrainTex,bumpMap:pal.rocky?stoneTex:terrainTex,
   bumpScale:1.5,vertexColors:true,shininess:6}));
 m.receiveShadow=true;world.add(m);}
function islandDock(isl,sign,sub,bg,fg,trim){
 const cz=isl.dockZ,deckM=new THREE.MeshPhongMaterial({map:woodTex,bumpMap:woodTex,bumpScale:.5,shininess:10});
 const x0=isl.dockX-2.2,x1=isl.x-isl.r+1.8;
 for(let x=x0;x<x1;x+=1.45)box(world,x,1.12,cz,1.32,.18,3.5,deckM);
 box(world,x1+.4,1.12,cz,2.2,.18,4.4,deckM);
 if(trim){box(world,(x0+x1)/2,1.24,cz-1.78,x1-x0,.1,.14,MAT(trim));
  box(world,(x0+x1)/2,1.24,cz+1.78,x1-x0,.1,.14,MAT(trim));}
 for(let x=x0+.4;x<x1;x+=2.05)[-1.5,1.5].forEach(off=>{
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.2,.24,3.4,9),MAT(0x6b4e2e));
  post.position.set(x,-.3,cz+off);post.castShadow=true;world.add(post);});
 [x0+1.2,(x0+x1)/2,x1-.4].forEach((lx,i)=>lampPost(lx,cz+(i%2?1.55:-1.55),1.21));
 /* welcome sign facing arriving boats (west) */
 const sx=isl.x-isl.r+2.6,sz2=cz+5.6,sy=islandHeight(isl,sx,sz2); /* sign beside the dock path, never blocking it */
 [-1.7,1.7].forEach(off=>limb(world,[sx,sy-.2,sz2+off],[sx,sy+3.1,sz2+off],.11,MAT(0x6b4e2e)));
 const sgn=signMesh(sign,sub,bg,fg,4.6);
 sgn.position.set(sx-.12,sy+2.55,sz2);sgn.rotation.y=-Math.PI/2;world.add(sgn);
 box(world,sx+.02,sy+2.55,sz2,.1,1.7,5.75,MAT(0x5b3a22));}
function lampPost(x,z,baseY){ /* lamp prop: pass-through */
 limb(world,[x,baseY,z],[x,baseY+2.4,z],.07,MAT(0x334155));
 const bulb=ball(world,x,baseY+2.55,z,.19,
  new THREE.MeshPhongMaterial({color:0xffedb5,emissive:0xcc8a2a}));
 const cap=new THREE.Mesh(new THREE.ConeGeometry(.34,.3,10),MAT(0x334155));
 cap.position.set(x,baseY+2.82,z);world.add(cap);lampBulbs.push(bulb.material);}
function islNpc(isl,x,z,ry,shirt,pants,hatCol,skinCol){
 const y=islandHeight(isl,x,z),g=new THREE.Group();
 solid(x,z,.46);
 g.position.set(x,y,z);g.rotation.y=ry;g.scale.setScalar(1.08);world.add(g);
 const skin=MAT(skinCol||0xb87a52),sh=MAT(shirt),pa=MAT(pants);
 [-.23,.23].forEach(px=>{box(g,px,.09,.08,.32,.18,.56,MAT(0x292524));
  limb(g,[px,.16,0],[px,1.02,0],.16,pa);});
 box(g,0,1.48,0,.82,.92,.5,sh);
 limb(g,[-.45,1.85,0],[-.7,1.28,.18],.13,sh);
 limb(g,[-.7,1.28,.18],[-.55,.95,.4],.11,skin);
 limb(g,[.45,1.85,0],[.7,1.32,.15],.13,sh);
 limb(g,[.7,1.32,.15],[.38,1.6,.48],.11,skin);
 ball(g,0,2.3,0,.36,skin,1.08);
 ball(g,-.12,2.38,.32,.042,MAT(0x1f2937));ball(g,.12,2.38,.32,.042,MAT(0x1f2937));
 const brim=new THREE.Mesh(new THREE.CylinderGeometry(.6,.64,.07,20),MAT(hatCol));
 brim.position.y=2.58;brim.castShadow=true;g.add(brim);
 const top=new THREE.Mesh(new THREE.CylinderGeometry(.35,.41,.36,16),MAT(hatCol));
 top.position.y=2.76;top.castShadow=true;g.add(top);
 blobShadow(world,x,y+.04,z,.85,.7);
 g.userData={baseY:y,ph:islRand(0,9),ry};
 islandNpcs.push(g);return g;}
function islGulls(isl,n){
 for(let i=0;i<n;i++){const g=new THREE.Group();
  const white=MAT(0xf8fafc),grey=MAT(0xcbd5e1);
  const body=ball(g,0,0,0,.34,white,.8);body.scale.z=1.7;
  ball(g,0,.16,.55,.21,white);
  const beak=new THREE.Mesh(new THREE.ConeGeometry(.09,.42,8),MAT(0xf59e0b));
  beak.rotation.x=Math.PI/2;beak.position.set(0,.12,.85);g.add(beak);
  const w1=new THREE.Group(),w2=new THREE.Group();g.add(w1,w2);
  const wingGeo=new THREE.BoxGeometry(1.7,.05,.55);
  const wm1=new THREE.Mesh(wingGeo,grey);wm1.position.x=-.9;w1.add(wm1);
  const wm2=new THREE.Mesh(wingGeo,grey);wm2.position.x=.9;w2.add(wm2);
  g.scale.setScalar(.55);
  g.userData={w1,w2,ph:islRand(0,9),r:islRand(16,30),h:islRand(18,30),
   sp:islRand(.06,.11),cx:isl.x,cz:isl.z};
  world.add(g);gulls.push(g);}}

/* ===== V5 SAMPLE ISLANDS (17 Dec, Tuan approved poster) =====
   Builder functions, procedural 256px textures, geometry segment
   counts and island layouts below are the approved sample code
   (building-samples-v5/showcase.html) ported verbatim into a closure:
   sample detail == in-game detail, nothing downgraded or shrunk.
   Each island is built in sample-local coordinates under one root
   group; only the root transform (position / facing the west dock),
   terrain plateau, collision, occlusion and walkable surfaces are
   game-side. Unused sample archetypes (villa/pavilion/harbour/stilt)
   are not ported. */
let v5WindmillBlades=null;
function buildV5Islands(){
 const DEEP_ISL=islandByKey('deep'),GOLD_ISL=islandByKey('golden');
 let scene=null; /* current island root; sample grp() adds here */
 const homeGroundY=(lx,lz)=>sandHeight(lx,lz-6)-1.5;
 const islGroundY=(isl,lx,lz)=>{const[wx,wz]=v5World(isl,lx,lz);
  return islandHeight(isl,wx,wz)-isl.plateauY;};
// ---------- procedural textures ----------

const _texCache=new Map();
function texCached(key,w,h,fn){
 let img=_texCache.get(key);
 if(!img){const c=document.createElement('canvas');c.width=w;c.height=h;
  fn(c.getContext('2d'),w,h);img=c;_texCache.set(key,img);}
 const t=new THREE.CanvasTexture(img);
 t.wrapS=t.wrapT=THREE.RepeatWrapping;
 t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 if('colorSpace'in t)t.colorSpace=THREE.SRGBColorSpace;
 t.userData.cacheKey=key;return t;}
let seed=11;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
function shade(hex,f){const n=parseInt(hex.slice(1),16);
 return `rgb(${Math.min(255,((n>>16)&255)*f)|0},${Math.min(255,((n>>8)&255)*f)|0},${Math.min(255,(n&255)*f)|0})`;}
const stucco=col=>texCached('stucco|'+col,256,256,(x,w,h)=>{x.fillStyle=col;x.fillRect(0,0,w,h);
 for(let i=0;i<7000;i++){x.fillStyle=`rgba(${rnd()<.5?'60,45,30':'255,255,255'},${.025+rnd()*.05})`;x.fillRect(rnd()*w,rnd()*h,2,2);}
 const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,.10)');g.addColorStop(1,'rgba(80,60,40,.12)');
 x.fillStyle=g;x.fillRect(0,0,w,h);});
const plank=col=>texCached('plank|'+col,256,256,(x,w,h)=>{x.fillStyle=col;x.fillRect(0,0,w,h);
 for(let i=0;i<6;i++){x.fillStyle=shade(col,.9+rnd()*.18);x.fillRect(i*43,0,41,h);
  x.fillStyle='rgba(0,0,0,.32)';x.fillRect(i*43+41,0,2,h);
  for(let g=0;g<22;g++){x.strokeStyle=`rgba(40,25,10,${.06+rnd()*.1})`;const px=i*43+rnd()*40;
   x.beginPath();x.moveTo(px,0);x.bezierCurveTo(px+3,h*.33,px-3,h*.66,px+2,h);x.stroke();}}});
const tileRoof=col=>texCached('tileRoof|'+col,256,256,(x,w,h)=>{x.fillStyle=shade(col,.68);x.fillRect(0,0,w,h);
 for(let r=0;r<7;r++)for(let i=0;i<9;i++){const px=i*30+(r%2)*15-8,py=r*37;
  const g=x.createLinearGradient(px,py,px+30,py);g.addColorStop(0,shade(col,.72));g.addColorStop(.5,shade(col,1.12));g.addColorStop(1,shade(col,.7));
  x.fillStyle=g;x.beginPath();x.roundRect(px+1,py,28,42,12);x.fill();
  x.fillStyle='rgba(0,0,0,.22)';x.fillRect(px+1,py+36,28,5);}});
const slateRoof=col=>texCached('slateRoof|'+col,256,256,(x,w,h)=>{x.fillStyle=shade(col,.7);x.fillRect(0,0,w,h);
 for(let r=0;r<8;r++)for(let i=-1;i<7;i++){const px=i*42+(r%2)*21,py=r*32;
  x.fillStyle=shade(col,.88+rnd()*.28);x.beginPath();x.roundRect(px+2,py,38,38,4);x.fill();
  x.fillStyle='rgba(255,255,255,.12)';x.fillRect(px+4,py+2,34,3);}});
const stoneWall=col=>texCached('stoneWall|'+col,256,256,(x,w,h)=>{x.fillStyle=shade(col,.66);x.fillRect(0,0,w,h);
 for(let r=0;r<6;r++)for(let i=-1;i<5;i++){const px=i*58+(r%2)*29,py=r*43;
  x.fillStyle=shade(col,.9+rnd()*.22);x.beginPath();x.roundRect(px+2,py+2,54,39,9);x.fill();
  for(let g=0;g<46;g++){x.fillStyle=`rgba(0,0,0,${rnd()*.13})`;x.fillRect(px+rnd()*54,py+rnd()*40,2,2);}}});
const marble=()=>texCached('marble',256,256,(x,w,h)=>{x.fillStyle='#f6f2e9';x.fillRect(0,0,w,h);
 for(let i=0;i<24;i++){x.strokeStyle=`rgba(155,140,115,${.1+rnd()*.24})`;x.lineWidth=.8+rnd()*1.8;
  x.beginPath();let px=rnd()*w,py=0;x.moveTo(px,py);
  while(py<h){py+=16+rnd()*26;px+=(rnd()-.5)*44;x.lineTo(px,py);}x.stroke();}});
const glassT=(a,b)=>texCached('glass|'+a+'|'+b,256,256,(x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);
 g.addColorStop(0,a);g.addColorStop(.42,b);g.addColorStop(.54,'#f2fbff');g.addColorStop(.66,b);g.addColorStop(1,a);
 x.fillStyle=g;x.fillRect(0,0,w,h);
 x.fillStyle='rgba(255,230,180,.5)';x.fillRect(14,h*.66,w-28,6);
 x.fillStyle='rgba(255,255,255,.18)';x.beginPath();x.moveTo(26,h);x.lineTo(118,0);x.lineTo(168,0);x.lineTo(76,h);x.fill();});
const canvasStripe=(a,b)=>texCached('stripe|'+a+'|'+b,256,128,(x,w,h)=>{for(let i=0;i<12;i++){x.fillStyle=i%2?a:b;x.fillRect(i*w/12,0,w/12,h);}
 const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,.2)');g.addColorStop(1,'rgba(0,0,0,.18)');
 x.fillStyle=g;x.fillRect(0,0,w,h);});
const mosaic=(cols)=>texCached('mosaic|'+cols.join(','),256,256,(x,w,h)=>{x.fillStyle='#7c766a';x.fillRect(0,0,w,h);
 for(let r=0;r<8;r++)for(let i=0;i<8;i++){x.fillStyle=cols[(i+r*3)%cols.length];
  x.beginPath();x.roundRect(i*32+2,r*32+2,28,28,5);x.fill();
  x.fillStyle='rgba(255,255,255,.14)';x.fillRect(i*32+4,r*32+4,24,4);}});
const paver=col=>texCached('paver|'+col,256,256,(x,w,h)=>{x.fillStyle=shade(col,.74);x.fillRect(0,0,w,h);
 for(let r=0;r<4;r++)for(let i=0;i<4;i++){x.fillStyle=shade(col,.94+rnd()*.14);
  x.beginPath();x.roundRect(i*64+3,r*64+3,58,58,7);x.fill();
  for(let g=0;g<110;g++){x.fillStyle=`rgba(70,62,50,${rnd()*.13})`;x.fillRect(i*64+rnd()*60,r*64+rnd()*60,2,2);}}});
const grassT=base=>texCached('grassT|'+base,256,256,(x,w,h)=>{x.fillStyle=base;x.fillRect(0,0,w,h);
 /* subtle fine mottling ONLY: large contrast ellipses stretched by
    sphere UVs read as bright diamond patches on the windmill hill */
 for(let i=0;i<900;i++){x.fillStyle=`rgba(${40+rnd()*30|0},${105+rnd()*40|0},${38+rnd()*22|0},${.05+rnd()*.07})`;
  x.beginPath();x.ellipse(rnd()*w,rnd()*h,3+rnd()*7,2+rnd()*4,rnd()*3,0,7);x.fill();}
 for(let i=0;i<5200;i++){x.strokeStyle=`rgba(30,90,32,${.16+rnd()*.26})`;const px=rnd()*w,py=rnd()*h;
  x.beginPath();x.moveTo(px,py);x.lineTo(px+(rnd()-.5)*3,py-3-rnd()*5);x.stroke();}
 for(let i=0;i<1800;i++){x.strokeStyle=`rgba(150,210,120,${.10+rnd()*.16})`;const px=rnd()*w,py=rnd()*h;
  x.beginPath();x.moveTo(px,py);x.lineTo(px+(rnd()-.5)*3,py-3-rnd()*4);x.stroke();}});
const sandT=()=>texCached('sand',256,256,(x,w,h)=>{x.fillStyle='#ecd9ab';x.fillRect(0,0,w,h);
 for(let i=0;i<4600;i++){x.fillStyle=`rgba(${155+rnd()*80|0},${122+rnd()*58|0},72,${rnd()*.32})`;x.fillRect(rnd()*w,rnd()*h,2,2);}
 for(let i=0;i<18;i++){x.strokeStyle='rgba(196,164,106,.34)';x.beginPath();x.arc(rnd()*w,rnd()*h,14+rnd()*32,0,3);x.stroke();}});
const seaT=()=>texCached('sea',256,256,(x,w,h)=>{x.fillStyle='#0a86a8';x.fillRect(0,0,w,h);
 for(let i=0;i<170;i++){x.strokeStyle=`rgba(200,244,255,${.05+rnd()*.17})`;x.lineWidth=1.7;
  x.beginPath();x.arc(rnd()*w,rnd()*h,6+rnd()*22,.2,2.7);x.stroke();}});
function signT(txt,bg,fg,sub){return texCached('sign|'+txt+'|'+bg+'|'+fg+'|'+(sub||''),640,sub?176:140,(x,w,h)=>{
 x.fillStyle=bg;x.beginPath();x.roundRect(5,5,w-10,h-10,26);x.fill();
 x.strokeStyle=fg;x.lineWidth=4;x.beginPath();x.roundRect(16,16,w-32,h-32,18);x.stroke();
 x.textAlign='center';x.fillStyle='#ffffff';let fs=72;x.font=`800 ${fs}px Georgia,serif`;
 while(x.measureText(txt).width>w-90&&fs>24){fs-=4;x.font=`800 ${fs}px Georgia,serif`;}
 x.fillText(txt,w/2,sub?86:92);
 if(sub){x.font='600 36px Georgia,serif';x.fillStyle=fg;x.fillText(sub,w/2,140);}});}

// ---------- helpers ----------
const M=(map,rough=.85,extra={})=>new THREE.MeshStandardMaterial({map,roughness:rough,metalness:0,...extra});
const C=(col,rough=.85,extra={})=>new THREE.MeshStandardMaterial({color:col,roughness:rough,metalness:0,...extra});
function add(p,m,x=0,y=0,z=0,ry=0){m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=true;m.receiveShadow=true;p.add(m);return m;}
const box=(p,w,h,d,mat,x,y,z,ry=0)=>add(p,new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat),x,y,z,ry);
const cyl=(p,rt,rb,h,mat,x,y,z,seg=20)=>add(p,new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat),x,y,z);
const sph=(p,r,mat,x,y,z,sy=1)=>{const m=add(p,new THREE.Mesh(new THREE.SphereGeometry(r,r<=.55?14:20,r<=.55?10:15),mat),x,y,z);m.scale.y=sy;return m;}; /* small decor: fewer tris, same silhouette at gameplay distance */
const cone=(p,r,h,mat,x,y,z,seg=20)=>add(p,new THREE.Mesh(new THREE.ConeGeometry(r,h,seg),mat),x,y,z);
const plane=(p,w,h,mat,x,y,z,ry=0)=>{const m=add(p,new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat),x,y,z,ry);m.castShadow=false;return m;};
const torus=(p,r,t,mat,x,y,z)=>add(p,new THREE.Mesh(new THREE.TorusGeometry(r,t,10,28),mat),x,y,z);
function grp(x,z,ry=0,y=0){const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;scene.add(g);return g;}
// arched window / door shape (flat, with frame + glass)
function arch(p,w,h,x,y,z,frame,glassA='#8fd0e8',glassB='#ffedbe'){
 const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(-w/2,h-w/2);
 s.absarc(0,h-w/2,w/2,Math.PI,0,true);s.lineTo(w/2,0);s.closePath();
 const fr=new THREE.Mesh(new THREE.ShapeGeometry(s),C(frame,.55));
 fr.scale.set(1.16,1.07,1);add(p,fr,x,y-.04,z);fr.castShadow=false;
 const gt=glassT(glassA,glassB);
 const gl=new THREE.Mesh(new THREE.ShapeGeometry(s),
  M(gt,.2,{emissive:0xffd9a0,emissiveIntensity:.28,emissiveMap:gt}));
 add(p,gl,x,y,z+.035);gl.castShadow=false;
 box(p,.06,h*.92,.04,C(frame,.55),x,y+h*.46,z+.06);
 box(p,w*.94,.06,.04,C(frame,.55),x,y+h*.52,z+.06);
 box(p,w*1.24,.12,.22,C(frame,.7),x,y-.02,z+.08);}
function archDoor(p,w,h,x,z,frame,doorCol){
 const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(-w/2,h-w/2);
 s.absarc(0,h-w/2,w/2,Math.PI,0,true);s.lineTo(w/2,0);s.closePath();
 const fr=new THREE.Mesh(new THREE.ShapeGeometry(s),C(frame,.55));fr.scale.set(1.18,1.06,1);
 add(p,fr,x,-.03,z);fr.castShadow=false;
 const dt=plank(doorCol);
 const dr=new THREE.Mesh(new THREE.ShapeGeometry(s),M(dt,.8));add(p,dr,x,0,z+.04);
 arch(p,w*.52,h*.34,x,h*.52,z+.07,frame);
 sph(p,.075,C(0xd9a441,.3,{metalness:.75}),x+w*.32,h*.42,z+.13);
 box(p,w*1.7,.16,.95,C(0xa79c8d,.95),x,.08,z+.5);}
function sign(p,txt,sub,bg,fg,w,x,y,z){
 box(p,w+.22,(sub?1.18:.94)+.2,.17,C(0x3a2c1e,.7),x,y,z);
 plane(p,w,sub?1.18:.94,new THREE.MeshBasicMaterial({map:signT(txt,bg,fg,sub)}),x,y,z+.1);}
// pitched roof with curved eaves (ridge along x)
function roofPitch(p,w,d,y,col,trim,rh){
 rh=rh||Math.min(2.1,w*.26);const ov=.7,ang=Math.atan2(rh,d/2+ov),len=Math.hypot(rh,d/2+ov)+.2;
 const rt=tileRoof(col);rt.repeat.set(w/2.4,1.7);
 [-1,1].forEach(s=>{const r=box(p,w+ov*2,.17,len,M(rt,.88),0,y+rh/2,s*(d/4+ov/4));r.rotation.x=s*ang;
  const eave=cyl(p,.13,.13,w+ov*2,C(shade(col,.78),.8),0,y-.02,s*(d/2+ov),10);eave.rotation.z=Math.PI/2;});
 const shape=new THREE.Shape();shape.moveTo(-d/2,0);shape.lineTo(d/2,0);shape.lineTo(0,rh);shape.closePath();
 [-1,1].forEach(s=>{const m=new THREE.Mesh(new THREE.ShapeGeometry(shape),C(trim,.9));
  add(p,m,s*w/2,y,0,s*Math.PI/2);});
 const ridge=cyl(p,.17,.17,w+ov*2,C(shade(col,.82),.8),0,y+rh+.06,0,10);ridge.rotation.z=Math.PI/2;
 for(let i=0;i<Math.floor(w/1.1);i++)sph(p,.14,C(shade(col,.9),.85),-w/2+.6+i*1.1,y+rh+.18,0,.8);
 return y+rh;}
function roofCone(p,r,y,h,col,trim){
 const rt=tileRoof(col);rt.repeat.set(6,1.6);
 cone(p,r,h,M(rt,.88),0,y+h/2,0,26);
 const eave=torus(p,r-.06,.13,C(shade(col,.76),.8),0,y+.04,0);eave.rotation.x=Math.PI/2;
 sph(p,.24,C(trim,.4,{metalness:.55}),0,y+h+.18,0);
 cyl(p,.045,.045,.85,C(trim,.4,{metalness:.6}),0,y+h+.55,0,8);
 return y+h;}
function roofDome(p,r,y,col,trim,squash=.78){
 const dt=slateRoof(col);dt.repeat.set(7,2.2);
 const d=sph(p,r,M(dt,.6,{metalness:.18}),0,y,0,squash);
 const ring=torus(p,r*.995,.14,C(trim,.45,{metalness:.5}),0,y+.05,0);ring.rotation.x=Math.PI/2;
 cyl(p,.34,.46,.55,C(trim,.45,{metalness:.5}),0,y+r*squash+.18,0,14);
 sph(p,.3,C(0xffd98a,.3,{metalness:.7,emissive:0xffbe55,emissiveIntensity:.25}),0,y+r*squash+.68,0);
 return y+r*squash;}
// sculpted wave roof (shell pavilion) - parametric ribbon
function roofWave(p,w,d,y,col,trim,amp=1.15){
 const seg=28,pos=[],uv=[],idx=[];
 for(let i=0;i<=seg;i++)for(let j=0;j<=8;j++){
  const u=i/seg,v=j/8;
  pos.push((u-.5)*w, y+Math.sin(u*Math.PI)*amp+Math.sin(v*Math.PI)*.34, (v-.5)*d);
  uv.push(u*5,v*1.6);}
 for(let i=0;i<seg;i++)for(let j=0;j<8;j++){const a=i*9+j,b=a+9;idx.push(a,b,a+1,b,b+1,a+1);}
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const m=new THREE.Mesh(g,M(slateRoof(col),.55,{side:THREE.DoubleSide,metalness:.12}));
 m.castShadow=true;m.receiveShadow=true;p.add(m);
 [-w/2,w/2].forEach(x=>{const post=cyl(p,.14,.17,y+.4,C(trim,.5),x,(y+.4)/2,0,10);});
 return y+amp;}
function balcony(p,w,y,z,railCol,floorMat){
 box(p,w,.18,1.25,floorMat,0,y,z+.62);
 for(let i=0;i<=Math.floor(w/.42);i++)cyl(p,.035,.035,.78,C(railCol,.45,{metalness:.5}),-w/2+.1+i*.42,y+.48,z+1.18,6);
 const top=cyl(p,.055,.055,w,C(railCol,.4,{metalness:.55}),0,y+.9,z+1.18,8);top.rotation.z=Math.PI/2;
 [-w/2+.35,w/2-.35].forEach(x=>{const br=box(p,.14,.9,.14,C(railCol,.6),x,y-.45,z+.85);br.rotation.x=.6;});
 // flower rail boxes
 [-w/4,w/4].forEach(x=>{box(p,1.5,.26,.3,M(plank('#7d5636'),.9),x,y+.78,z+1.3);
  for(let i=0;i<6;i++)sph(p,.14,C([0xff6b81,0xffd166,0xffffff,0xff9ecb][i%4],.8),x-.62+i*.25,y+.98,z+1.32,.8);});}
function awning(p,w,y,z,a,b){
 const aw=box(p,w,.09,1.85,M(canvasStripe(a,b),.85),0,y,z+.85);aw.rotation.x=.44;
 for(let i=0;i<Math.floor(w/.5);i++){const s=cyl(p,.26,.26,.09,M(canvasStripe(a,b),.85),-w/2+.28+i*.5,y-.4,z+1.66,12);
  s.rotation.x=Math.PI/2;}
 [-w/2+.2,w/2-.2].forEach(x=>{const r=cyl(p,.035,.035,1.8,C(0x444444,.5,{metalness:.6}),x,y-.38,z+.85,6);r.rotation.x=1.02;});}
function glassWall(p,w,h,z,frame,a,b){
 const gt=glassT(a,b);gt.repeat.set(2.4,1);
 plane(p,w,h,M(gt,.16,{metalness:.28,emissive:0xffd9a0,emissiveIntensity:.14,emissiveMap:gt}),0,h/2+.2,z);
 const n=Math.max(2,Math.round(w/1.45));
 for(let i=0;i<=n;i++)box(p,.1,h,.1,C(frame,.4,{metalness:.5}),-w/2+i*w/n,h/2+.2,z+.04);
 box(p,w,.13,.1,C(frame,.4,{metalness:.5}),0,h+.2,z+.04);
 box(p,w,.16,.13,C(frame,.4,{metalness:.5}),0,.2,z+.04);}

// ---------- nature & props ----------
/* Detailed leaning palm (17 Dec, replaces the plain box-frond model
   on every island): curved ringed trunk, two layers of bent
   alpha-textured fronds with drawn leaflets, coconut cluster and
   husk skirt. Same footprint/lean/scale as before. */
const frondT=()=>texCached('frond',256,512,(x,w,h)=>{
 x.clearRect(0,0,w,h);
 for(let i=0;i<46;i++){const t=i/45,yy=h-8-t*(h-30);
  const len=(1-t*.72)*(w*.47),droop=26+t*30;
  [-1,1].forEach(sd=>{const g=x.createLinearGradient(w/2,yy,w/2+sd*len,yy+droop);
   g.addColorStop(0,'#1e6b34');g.addColorStop(.6,'#2e8f47');g.addColorStop(1,'#57b85e');
   x.strokeStyle=g;x.lineWidth=7-t*3.4;x.lineCap='round';
   x.beginPath();x.moveTo(w/2,yy);
   x.quadraticCurveTo(w/2+sd*len*.55,yy+droop*.25,w/2+sd*len,yy+droop);x.stroke();});}
 x.strokeStyle='#7a5a30';x.lineWidth=9;x.lineCap='round';
 x.beginPath();x.moveTo(w/2,h);x.lineTo(w/2,6);x.stroke();});
function palm(x,z,s=1,lean=.17,y=0){return new THREE.Group(); /* palms deleted */const p=grp(x,z,0,y);let px=0,py=0;
 const trunkM=M(plank('#8a6a4a'),1);
 for(let i=0;i<7;i++){const seg=cyl(p,.15-i*.012,.2-i*.013,1.04,trunkM,px,py+.5,0,11);
  seg.rotation.z=lean;
  const ring=torus(p,.185-i*.013,.032,trunkM,px+Math.sin(lean)*.98,py+.98,0);
  ring.rotation.x=Math.PI/2;ring.rotation.z=lean;
  px+=Math.sin(lean)*.98;py+=Math.cos(lean)*.98;}
 const top=new THREE.Group();top.position.set(px,py+.08,0);p.add(top);
 const husk=cone(top,.44,.78,M(plank('#7d5636'),1),0,-.34,0,11);husk.rotation.x=Math.PI;
 const frondM=new THREE.MeshStandardMaterial({map:frondT(),alphaTest:.42,
  side:THREE.DoubleSide,roughness:.82,metalness:0});
 const frondGeo=new THREE.PlaneGeometry(1.35,3.5,1,7);
 {const pos=frondGeo.attributes.position;
  for(let i=0;i<pos.count;i++){const yy=pos.getY(i),t=(yy+1.75)/3.5;
   pos.setZ(i,-t*t*1.05);pos.setY(i,yy+1.75);}
  frondGeo.computeVertexNormals();}
 for(let layer=0;layer<2;layer++)for(let i=0;i<7;i++){
  const holder=new THREE.Group();
  holder.rotation.y=(i/7+layer*.08)*Math.PI*2+rnd()*.14;top.add(holder);
  const frond=new THREE.Mesh(frondGeo,frondM);
  frond.rotation.x=layer?1.3:.94;frond.castShadow=true;holder.add(frond);}
 const cocoM=M(plank('#6e4a2c'),.9);
 [[-.3,-.2,.16],[.28,-.24,-.1],[0,-.34,.34],[-.14,-.38,-.3],[.34,-.14,.24]]
  .forEach(([cx,cy,cz])=>sph(top,.23,cocoM,cx,cy,cz,.92));
 p.scale.setScalar(s);return p;}
function roundTree(x,z,s=1,cols=[0x2f8f43,0x43a854,0x27753a],y=0){const p=grp(x,z,0,y);
 cyl(p,.2,.34,2.6,M(plank('#6e4a2c'),1),0,1.3,0,10);
 const leafM=cols.map(c=>M(grassT('#'+c.toString(16).padStart(6,'0')),.95));
 [[0,3.9,0,1.85],[1.15,3.2,.35,1.3],[-1.1,3.35,-.3,1.35],[.25,4.85,-.4,1.25],[-.5,3.0,.75,1.05]]
  .forEach(([cx,cy,cz,r],i)=>sph(p,r,leafM[i%leafM.length],cx,cy,cz,.88));
 for(let i=0;i<10;i++){const a=rnd()*Math.PI*2,e=rnd()*1.9-.55;
  sph(p,.42+rnd()*.4,leafM[i%leafM.length],Math.cos(a)*1.55,3.85+e,Math.sin(a)*1.25,.85);}
 for(let i=0;i<5;i++)sph(p,.11,C([0xff8fab,0xffd166,0xffffff][i%3],.8),
  (rnd()-.5)*3.2,3+rnd()*1.9,(rnd()-.5)*2.4);
 p.scale.setScalar(s);return p;}
function pine(x,z,s=1,y=0){const p=grp(x,z,0,y);
 cyl(p,.17,.26,1.8,C(0x5d4030,1),0,.9,0,9);
 [[1.9,2.7],[1.45,4.0],[.98,5.2],[.55,6.25]].forEach(([r,yy],i)=>
  cone(p,r,2.3,C(i%2?0x1e5c3c:0x28734c,.95),0,yy,0,13));
 p.scale.setScalar(s);return p;}
function rock(x,z,s=1,y=0){const p=grp(x,z,rnd()*3,y);
 const m=add(p,new THREE.Mesh(new THREE.DodecahedronGeometry(1,0),M(stoneWall('#8d9299'),1)),0,.5,0);
 m.scale.set(1.25*s,.78*s,s);m.rotation.set(rnd()*.5,rnd()*3,rnd()*.4);
 const m2=add(p,new THREE.Mesh(new THREE.DodecahedronGeometry(.62,0),M(stoneWall('#7d838a'),1)),.85*s,.32,.3);
 m2.scale.set(s,.7*s,.85*s);return p;}
function flowerBed(x,z,ry=0,w=3.4){const p=grp(x,z,ry);
 const bed=cyl(p,w/2,w/2+.18,.42,M(stoneWall('#9a8f7d'),1),0,.21,0,22);bed.scale.z=.55;
 const soil=cyl(p,w/2-.16,w/2-.16,.16,C(0x4a3826,1),0,.44,0,22);soil.scale.z=.55;
 for(let i=0;i<14;i++){const a=rnd()*Math.PI*2,rr=rnd()*(w/2-.35);
  sph(p,.17,M(grassT(i%2?'#43a854':'#2f8f43'),.95),Math.cos(a)*rr,.58,Math.sin(a)*rr*.55,.75);
  sph(p,.1,C([0xff6b81,0xffd166,0xffffff,0xc39bff,0xff9e5e][i%5],.8),
   Math.cos(a)*rr,.76,Math.sin(a)*rr*.55);}
 return p;}
function lampPost(x,z,col=0x2e4a42,glow=0xffd98a,y=0){const p=grp(x,z,0,y);
 cyl(p,.3,.42,.5,C(col,.55,{metalness:.45}),0,.25,0,12);
 cyl(p,.065,.095,3.4,C(col,.5,{metalness:.5}),0,2.1,0,10);
 sph(p,.3,C(0xfff3d0,.3,{emissive:glow,emissiveIntensity:.95}),0,4.05,0);
 cone(p,.52,.44,C(col,.6),0,4.48,0,13);
 sph(p,.09,C(0xd9a441,.35,{metalness:.7}),0,4.78,0);return p;}
/* benches deleted all islands (20 Dec Tuan) */
function lanternString(a,b,cols=[0xffd166,0xff8fab,0x8fe8ff,0xb6ff8f]){const p=grp(0,0);
 const pts=[];for(let i=0;i<=20;i++){const t=i/20;
  pts.push(new THREE.Vector3(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-Math.sin(t*Math.PI)*1.0,a[2]+(b[2]-a[2])*t));}
 const wire=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
  new THREE.LineBasicMaterial({color:0x334155}));p.add(wire);
 for(let i=1;i<10;i++){const t=i/10;
  const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t-Math.sin(t*Math.PI)*1.0,z=a[2]+(b[2]-a[2])*t;
  cyl(p,.018,.018,.16,C(0x334155,.7),x,y-.08,z,6);
  const s=sph(p,.09,C(cols[i%4],.4,{emissive:cols[i%4],emissiveIntensity:.8}),x,y-.22,z,1);s.castShadow=false;}}
function questBoard(x,z,ry){const p=grp(x,z,ry);
 [-.9,.9].forEach(px=>box(p,.17,2.6,.17,C(0x6e4a2c,.9),px,1.3,0));
 box(p,2.35,1.72,.15,M(plank('#8a5f3a'),.95),0,1.92,0);
 plane(p,2.12,.72,new THREE.MeshBasicMaterial({map:signT('QUESTS','#6e451c','#ffe9b0','daily missions')}),0,2.36,.09);
 [[-.62,1.6],[0,1.55],[.62,1.63],[-.32,1.16],[.4,1.14]].forEach(([px,py],i)=>{
  const n=plane(p,.44,.52,C(i%2?0xfff6dd:0xffe9a8,.95),px,py,.09);n.rotation.z=(rnd()-.5)*.16;});
 const r=box(p,2.7,.13,1.05,M(tileRoof('#b84a32'),.9),0,2.98,0);r.rotation.x=.3;return p;}
function topiary(x,z,s=1,pot='#a8a29a',y=0){const p=grp(x,z,0,y);
 cyl(p,.52,.66,.8,M(stoneWall(pot),.95),0,.4,0,15);
 cyl(p,.09,.13,1.15,C(0x5d4030,1),0,1.3,0,8);
 sph(p,.82,M(grassT('#2c7a3c'),.95),0,2.45,0,.96);sph(p,.56,M(grassT('#37924a'),.95),.44,2.08,.2,.9);
 p.scale.setScalar(s);return p;}
function umbrella(x,z,col,y=.3){const p=grp(x,z,0,y);
 cyl(p,.78,.78,.09,C(0xffffff,.6),0,.84,0,19);cyl(p,.06,.06,.84,C(0x555f66,.5,{metalness:.5}),0,.42,0,8);
 cyl(p,.05,.05,2.6,C(0x8a6a4a,.8),0,1.66,0,8);
 cone(p,1.72,.66,M(canvasStripe(col,'#ffffff'),.85),0,2.86,0,15);
 [[-1.08,.32],[1.08,-.32]].forEach(([cx,cz])=>{box(p,.56,.09,.56,C(0x3c464c,.7),cx,.5,cz);
  box(p,.56,.62,.08,C(0x3c464c,.7),cx,.88,cz+(cz>0?.27:-.27));});return p;}

// D: deco luxury - stepped tiers, gold trim, colonnade, marble
function decoShop(o){
 const p=grp(o.x,o.z,o.ry||0,o.y??.28),w=o.w,d=o.d||5.8,h=o.h;
 box(p,w+1.9,.36,d+3,M(marble(),.5),0,.18,.8);
 box(p,w+.5,.66,d+.5,M(marble(),.55),0,.62,0);
 const wt=stucco(o.wall);wt.repeat.set(w/3.4,h/3.4);
 box(p,w,h,d,M(wt,.88),0,h/2+.92,0);
 const fz=d/2;
 glassWall(p,w-1.7,h-1.35,fz+.06,0x8a6a1e,o.glassA,o.glassB);
 archDoor(p,1.3,2.6,o.doorX??0,fz+.12,'#8a6a1e',o.door||'#3a2c10');
 // colonnade
 for(let i=0;i<5;i++){const px=-w/2+.7+i*(w-1.4)/4;
  cyl(p,.17,.2,h+.7,M(marble(),.5),px,(h+.7)/2+.8,fz+1.35,14);
  box(p,.52,.3,.52,C(0xd9a441,.35,{metalness:.65}),px,h+1.62,fz+1.35);
  box(p,.52,.34,.52,C(0xd9a441,.35,{metalness:.65}),px,.98,fz+1.35);}
 box(p,w+.9,.42,.55,M(marble(),.5),0,h+1.98,fz+1.35);
 box(p,w+.94,.14,.6,C(0xd9a441,.35,{metalness:.65}),0,h+1.72,fz+1.35);
 // stepped deco crown
 const top=h+.92;
 box(p,w*.78,1.15,d*.8,M(stucco(o.wall),.88),0,top+.57,-.3);
 box(p,w*.56,1.05,d*.62,M(stucco(o.wall),.88),0,top+1.66,-.3);
 box(p,w*.34,1.25,d*.44,M(stucco(o.wall),.88),0,top+2.8,-.3);
 [w*.78,w*.56,w*.34].forEach((tw,i)=>box(p,tw+.22,.16,(i===0?d*.8:i===1?d*.62:d*.44)+.22,
  C(0xd9a441,.35,{metalness:.65}),0,top+1.15+i*1.12,-.3));
 sph(p,.42,C(0xffd94d,.28,{metalness:.75,emissive:0xffbe55,emissiveIntensity:.3}),0,top+3.75,-.3);
 sign(p,o.sign,o.sub,o.signBg,'#ffd94d',Math.min(w-1.5,5.8),0,h+1.98,fz+1.68);
 return p;}
// landmark towers
function coralCluster(p,x,z,s=1,y=0){const cols=[0xff7d9c,0xff9e5e,0xc39bff,0xff6b81,0xffd166];
 for(let j=0;j<5;j++){const br=cyl(p,.08*s,.16*s,(1+rnd()*1.3)*s,C(cols[j%5],.82),
  x+(rnd()-.5)*1.1*s,y+.65*s,z+(rnd()-.5)*.9*s,8);
  br.rotation.z=(rnd()-.5)*.85;br.rotation.x=(rnd()-.5)*.6;
  sph(p,.17*s,C(cols[(j+2)%5],.8),x+(rnd()-.5)*1.5*s,y+(1.25+rnd()*.8)*s,z+(rnd()-.5)*1.1*s);}
 for(let j=0;j<4;j++)sph(p,.34*s,C(cols[(j+1)%5],.85),x+(rnd()-.5)*1.5*s,y+.3*s,z+(rnd()-.5)*1.2*s,.72);}
function bubbleShop(o){const p=grp(o.x,o.z,o.ry||0,0),r=o.r;
 // coral rock base ring
 cyl(p,r*1.06,r*1.22,.85,M(stoneWall(o.base),.98),0,.42,0,30);
 for(let i=0;i<9;i++){const a=i/9*Math.PI*2;
  sph(p,.42+rnd()*.3,C([0xff7d9c,0xff9e5e,0xc39bff][i%3],.85),Math.cos(a)*r*1.08,.55,Math.sin(a)*r*.92,.75);}
 // inner core (visible through glass)
 cyl(p,r*.62,r*.72,r*1.05,M(stucco(o.core),.9),0,r*.62,0,22);
 const gt=glassT(o.glassA,o.glassB);
 const dome=sph(p,r,M(gt,.14,{metalness:.22,transparent:true,opacity:.5,emissive:0xffd9a0,emissiveIntensity:.13,emissiveMap:gt}),0,r*.52,0,.96);
 const ring=torus(p,r*.99,.13,C(o.frame,.4,{metalness:.5}),0,r*.52,0);ring.rotation.x=Math.PI/2;
 // meridian ribs
 for(let i=0;i<4;i++){const rib=torus(p,r*1.005,.04,C(o.frame,.4,{metalness:.5}),0,r*.52,0);
  rib.rotation.y=i*Math.PI/4;}
 sph(p,.34,C(0xfff3f8,.28,{emissive:0xffc2d4,emissiveIntensity:.55,metalness:.3}),0,r*1.52,0); // pearl finial
 cyl(p,.07,.07,.7,C(o.frame,.4,{metalness:.55}),0,r*1.3,0,8);
 // shell awning over door + door
 archDoor(p,1.3,2.5,0,r*.88,o.frame,o.door);
 sign(p,o.sign,o.sub,o.signBg,'#ffffff',Math.min(r*1.7,5.6),0,r*1.28,r*.62);
 coralCluster(p,-r*1.18,r*.55,1.05);coralCluster(p,r*1.2,r*.45,.9);
 return p;}
function clamPearl(x,z){const p=grp(x,z,0,0);
 cyl(p,5.2,5.8,.9,M(paver('#e8dcc4'),.92),0,.45,0,34).scale.z=.8;
 const bot=sph(p,3.6,M(stucco('#ffb9cf'),.85),0,1.15,-.4,.52);bot.scale.z=.78;
 for(let i=0;i<9;i++){const a=(i/8-.5)*2.0;
  const rib=box(p,.34,4.6,.5,M(stucco(i%2?'#ff9ec0':'#ffe3ec'),.85),
   Math.sin(a)*3.1,4.15,-Math.cos(a)*1.5-1.1);
  rib.rotation.z=-a*.8;rib.rotation.x=-.42;}
 const top=sph(p,3.7,M(stucco('#ffc9da'),.85),0,5.6,-2.1,.66);top.scale.z=.52;top.rotation.x=-.5;
 sph(p,1.55,C(0xfff6fb,.16,{metalness:.35,emissive:0xffd9ec,emissiveIntensity:.65}),0,2.85,.35);
 sph(p,.5,C(0xffffff,.2,{emissive:0xffffff,emissiveIntensity:.5}),-.55,3.55,1.55);
 sign(p,'PEARL GALLERY','fishdex · aquarium','#7a2d52','#ffd9ec',5.6,0,6.2,2.0);
 coralCluster(p,-4.6,2.2,1.25);coralCluster(p,4.6,2.2,1.25);
 coralCluster(p,-3.8,-1.6,1.0);coralCluster(p,3.8,-1.6,1.0);
 return p;}
function crystalCluster(x,z,s=1,y=0){const p=grp(x,z,rnd()*3,y);
 [[0,0,1.9,0x59e6ff],[.55,.25,1.35,0xb78bff],[-.55,.3,1.15,0x59e6ff],[.25,-.45,.9,0x8ff2ff],[-.3,-.4,.75,0xff8fd8]]
  .forEach(([px,pz,h,col])=>{const c=cone(p,.34*s,h*s,C(col,.22,{metalness:.25,emissive:col,emissiveIntensity:.62}),px*s,h*s/2,pz*s,6);
   c.rotation.z=(rnd()-.5)*.42;c.rotation.x=(rnd()-.5)*.35;});
 const rk=add(p,new THREE.Mesh(new THREE.DodecahedronGeometry(.85,0),M(stoneWall('#3a4048'),1)),0,.3,0);
 rk.scale.set(1.25*s,.62*s,s);return p;}
function cliffTower(o){const p=grp(o.x,o.z,o.ry||0,o.y||0),r=o.r,h=o.h;
 cyl(p,r*1.22,r*1.42,.9,M(stoneWall('#4c453c'),1),0,.45,0,24);
 const wt=stoneWall(o.wall);wt.repeat.set(4,h/3);
 cyl(p,r,r*1.14,h,M(wt,.98),0,h/2+.85,0,24);
 [h*.38,h*.72].forEach(yy=>{const t=torus(p,r*1.03,.13,C(0xb87333,.45,{metalness:.55}),0,yy+.85,0);t.rotation.x=Math.PI/2;});
 // balcony ring near top
 cyl(p,r*1.24,r*1.24,.22,M(stoneWall('#5d564c'),.98),0,h+.72,0,24);
 for(let i=0;i<14;i++){const a=i/14*Math.PI*2;
  cyl(p,.04,.04,.68,C(0xb87333,.45,{metalness:.55}),Math.cos(a)*r*1.18,h+1.16,Math.sin(a)*r*1.18,6);}
 const rt=slateRoof(o.roof);rt.repeat.set(6,2);
 cone(p,r*1.38,2.9,M(rt,.85),0,h+2.25,0,24);
 sph(p,.3,C(0xffd98a,.3,{metalness:.7,emissive:0xffbe55,emissiveIntensity:.4}),0,h+3.95,0);
 archDoor(p,1.35,2.6,0,r*1.02,o.trim,o.door);
 p.children.slice(-4).forEach(c=>c.position.y+=.85);
 arch(p,.95,1.7,-r*.58,h*.52,r*.86,o.trim,'#7fb8d9','#ffe3a8');
 arch(p,.95,1.7,r*.58,h*.52,r*.86,o.trim,'#7fb8d9','#ffe3a8');
 arch(p,.85,1.5,0,h*.8,r*.94,o.trim,'#7fb8d9','#ffe3a8');
 [-1.15,1.15].forEach(px=>{box(p,.32,.5,.32,C(0x22282c,.5,{metalness:.5}),px,3.4,r*1.06);
  sph(p,.14,C(0xffdf9e,.3,{emissive:0xffbe55,emissiveIntensity:1}),px,3.4,r*1.09);});
 sign(p,o.sign,o.sub,o.signBg,'#ffcf8a',Math.min(r*1.95,5.8),0,h*.34,r*1.14);
 return p;}
function rockSpire(x,z,h,r,col='#454b54'){const p=grp(x,z,rnd()*3,0);
 const m=cone(p,r,h,M(stoneWall(col),1),0,h/2,0,9);m.rotation.z=(rnd()-.5)*.14;
 const m2=cone(p,r*.62,h*.68,M(stoneWall(col),1),r*.75,h*.34,r*.3,8);m2.rotation.z=.2;
 const cap=cone(p,r*.2,h*.13,M(stoneWall('#6d7680'),1),0,h*.96,0,9);
 return p;}

 function islandRoot(x,y,z,ry){seed=11; /* same random sequence as sample */
  scene=new THREE.Group();scene.position.set(x,y,z);scene.rotation.y=ry;
  world.add(scene);return scene;}
 /* Sample island floor, fitted neat to the plateau edge: disc top
    3cm over the plateau (buildings/pools/canal sit on it as in the
    sample), skirt flaring into the ramp, thin rim ring on the edge
    so the floor ends cleanly instead of fading into plain terrain. */
 function islandFloor(isl,mat,rimCol){
  const r=isl.plateauR+.12;
  cyl(grp(0,0),r,r+.6,.62,mat,0,-.28,0,64);
  const rim=torus(grp(0,0),r+.02,.11,C(rimCol,.6),0,.03,0);
  rim.rotation.x=Math.PI/2;}
 /* ---- HOME: Sunrise Meadow (front/plaza south, windmill hill north) ---- */
 islandRoot(0,1.5,-6,0);const homeScene=scene;
 // land base: sand rim + full grass meadow (buildings stand on land, NOT over sea)
 const gt=grassT('#5da244');gt.repeat.set(13,13);
 /* meadow disc fitted to Home land (front edge at the shore, pier
    ramp through the middle); same grass texture/detail as sample */
 const _st=sandT();_st.repeat.set(10,10);
 const apron=cyl(grp(0,-4),28.2,26.4,1.7,M(_st,1),0,-.87,0,64);apron.scale.z=.52;
 const meadow=cyl(grp(0,-4),26,24.2,1.72,M(gt,1),0,-.83,0,60);meadow.scale.z=.5;
 const _mrim=torus(grp(0,-4),26.02,.13,C(0xd8c9a8,.85),0,.03,0);
 _mrim.rotation.x=Math.PI/2;_mrim.scale.set(1,.5,1);
 DECK_SURFACES.push({kind:'ellipse',x:0,z:-10,rx:28.2,rz:14.66,ry:0,y:1.48}); /* sand apron ring top */
 DECK_SURFACES.push({kind:'ellipse',x:0,z:-10,rx:26,rz:13,ry:0,y:1.53});
 DECK_SURFACES.push({kind:'ellipse',x:0,z:-2.4,rx:7.4,rz:5.32,ry:0,y:1.84});
 // rolling grassy hill backdrop (landmark mound) with flower terraces
 const hillY=(x,z)=>{const q=(x/10.5)**2+((z+17.5)/8.19)**2;
  return q>=1?-1.2:-1.2+6.09*Math.sqrt(1-q);};
 const ht=grassT('#4c9440');ht.repeat.set(20,14);
 const hill=new THREE.Mesh(new THREE.SphereGeometry(10.5,72,48),M(ht,1));
 hill.position.set(0,-1.2,-17.5);hill.scale.set(1,.58,.78);
 hill.castShadow=false;hill.receiveShadow=true;scene.add(hill);
 _bt('homeHill');
 // stone stair up the hill front to the windmill door (steps follow hill surface)
 for(let i=0;i<=11;i++){const t=i/11,z=-6.2-t*6.6,y=Math.max(.16,hillY(0,z)+.1);
  box(scene,3.1,Math.max(.3,y+.9),1.2,M(stoneWall('#8d8172'),.98),0,y-Math.max(.3,y+.9)/2+.14,z);
  box(scene,2.7,.34,1.15,M(stoneWall('#a79c8d'),.98),0,y,z);
  if(i%3===0){lampPost(-1.85,z+.2,0x2e4a42,0xffd98a,y+.15).scale.setScalar(.62);
   lampPost(1.85,z+.2,0x2e4a42,0xffd98a,y+.15).scale.setScalar(.62);}}
 // windmill on hilltop
 {const p=grp(0,-16.2,0,4.3);
  cyl(p,2.9,3.4,.9,M(stoneWall('#9a8f7d'),1),0,.2,0,24);
  const wt=stucco('#f7ecd4');wt.repeat.set(3,3);
  cyl(p,1.95,2.65,8.6,M(wt,.92),0,4.9,0,24);
  [2.6,5.4].forEach(y=>{const t=torus(p,2.52-y*.07,.14,C(0xc25436,.75),0,y,0);t.rotation.x=Math.PI/2;});
  archDoor(p,1.3,2.5,0,2.58,'#8a5a3a','#6e4526');
  arch(p,.9,1.6,0,3.6,2.28,'#8a5a3a');arch(p,.9,1.6,0,6.2,2.08,'#8a5a3a');
  cyl(p,2.55,2.55,.34,M(plank('#8a5f3a'),.92),0,8.55,0,24);
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2;
   cyl(p,.04,.04,.7,C(0x6e4a2c,.9),Math.cos(a)*2.42,9.05,Math.sin(a)*2.42,6);}
  const rail=torus(p,2.42,.05,C(0x8a5f3a,.85),0,9.42,0);rail.rotation.x=Math.PI/2;
  roofCone(p,2.85,9.25,2.9,'#1f8a9e','#d9a441');
  // four sail blades
  const blades=new THREE.Group();blades.position.set(0,8.65,2.75);blades.rotation.z=.42;p.add(blades);v5WindmillBlades=blades;
  sph(blades,.42,C(0xd9a441,.35,{metalness:.65}),0,0,.18);
  for(let i=0;i<4;i++){const b=new THREE.Group();b.rotation.z=i*Math.PI/2;blades.add(b);
   box(b,.16,4.9,.14,C(0x6e4a2c,.9),0,2.45,0);
   const sail=box(b,1.35,3.7,.07,M(canvasStripe(i%2?'#e85d75':'#1f8a9e','#ffffff'),.85),.78,2.85,.05);
   for(let j=0;j<4;j++)box(b,1.4,.09,.1,C(0x8a5f3a,.9),.78,1.35+j*1.0,.1);}
  registerOccluder(p,'v5-windmill');}
 /* REST sign beside the windmill stair: rest at the door, energy 100%. */
 {const sx=2.7,sz=-12.6,sy=hillY(sx,sz);
  [-1.05,1.05].forEach(off=>box(scene,.14,1.9,.14,C(0x6e4a2c,.9),sx+off,sy+.85,sz));
  sign(scene,'REST','refill energy','#14565e','#ffe9b0',2.5,sx,sy+1.75,sz);}
 _bt('homeWindmill');
 // meadow shop builder (own design): stone base, pastel stucco, arched glass, varied roof per shop
 function meadowShop(o){const p=grp(o.x,o.z,o.ry||0,0),w=o.w,d=5.6,h=o.h;
  box(p,w+.6,.7,d+.6,M(stoneWall('#9a8f7d'),1),0,.35,0);
  const wt=stucco(o.wall);wt.repeat.set(w/3.2,h/3.2);
  box(p,w,h,d,M(wt,.92),0,h/2+.62,0);
  box(p,w+.26,.3,d+.26,C(o.trim,.75),0,h*.56+.62,0);
  [-w/2,w/2].forEach(px=>{for(let i=0;i<4;i++)
   box(p,.42,.62,.42,M(stoneWall('#9a8f7d'),.95),px,1.0+i*(h-.8)/3.4,d/2);});
  const top=h+.62,fz=d/2;
  if(o.roofType==='dome'){box(p,w+.7,.36,d+.7,C(o.trim,.6),0,top+.16,0);
   roofDome(p,w*.44,top+.34,o.roof,o.trim,.72);}
  else if(o.roofType==='wave')roofWave(p,w+1.6,d+1.0,top+.35,o.roof,o.trim,.85);
  else if(o.roofType==='grass'){const rt=grassT('#4c9440');rt.repeat.set(5,3);
   const dome=sph(p,w*.56,M(rt,1),0,top-.15,0,.52);dome.scale.z=.82;
   const ring=torus(p,w*.555,.15,C(o.trim,.7),0,top+.02,0);ring.rotation.x=Math.PI/2;ring.scale.set(1,.82,1);
   for(let i=0;i<8;i++)sph(p,.16,C([0xff6b81,0xffd166,0xffffff][i%3],.8),
    Math.cos(i*2.4)*w*.34,top+1.15+Math.sin(i*3.1)*.35,Math.sin(i*2.4)*1.7);
   cyl(p,.3,.4,.8,M(stoneWall('#9a8f7d'),.98),w*.3,top+1.25,-1.2,12);}
  else if(o.roofType==='aframe'){roofPitch(p,w,d,top,o.roof,o.wall,3.3);
   const s=new THREE.Shape();s.moveTo(-w*.34,0);s.lineTo(w*.34,0);s.lineTo(0,2.5);s.closePath();
   const gt2=glassT('#8fd0e8','#ffedbe');
   const gl=new THREE.Mesh(new THREE.ShapeGeometry(s),
    M(gt2,.18,{emissive:0xffd9a0,emissiveIntensity:.3,emissiveMap:gt2}));
   add(p,gl,0,top+.12,fz+.05);gl.castShadow=false;
   box(p,.09,2.5,.07,C(o.trim,.55),0,top+1.35,fz+.1);}
  else roofPitch(p,w,d,top,o.roof,o.wall,2.15);
  archDoor(p,1.35,2.55,o.doorX??0,fz+.03,o.trim,o.door);
  const wx=w/2-1.5;
  arch(p,1.3,2.0,-wx,.95,fz+.04,o.trim);
  if(Math.abs(o.doorX??0)<1.7)arch(p,1.3,2.0,wx,.95,fz+.04,o.trim);
  arch(p,1.1,1.7,-wx,h*.56+1.0,fz+.04,o.trim);
  arch(p,1.1,1.7,wx,h*.56+1.0,fz+.04,o.trim);
  if(o.awning)awning(p,3.5,3.4,fz,o.awning[0],o.awning[1]);
  sign(p,o.sign,o.sub,o.signBg,'#ffe9b0',Math.min(w-1.2,5.8),0,top-.68,fz+.46);
  // flower boxes under front windows
  [-wx,wx].forEach(px=>{box(p,1.5,.28,.34,M(plank('#7d5636'),.92),px,.82,fz+.24);
   for(let i=0;i<6;i++)sph(p,.15,C([0xff6b81,0xffd166,0xffffff,0xff9ecb][i%4],.8),px-.6+i*.24,1.04,fz+.27,.8);});
  return p;}
 const _shops=[meadowShop({x:-14.6,z:-4.6,ry:.52,w:7.4,h:4.5,wall:'#f7ecd4',trim:'#14565e',roof:'#1f8a9e',roofType:'dome',
  sign:'ROD SHOP',sub:'rods · reels · tackle',signBg:'#14565e',awning:['#e85d75','#ffffff'],door:'#14565e'}),
 meadowShop({x:-8.2,z:-7.4,ry:.27,w:6.7,h:4.1,wall:'#ffe3c2',trim:'#8c5a12',roof:'#4c9440',roofType:'grass',
  sign:'BAIT & LURES',sub:'fresh every day',signBg:'#6e5212',awning:['#f0a35e','#ffffff'],door:'#7a4a16'}),
 meadowShop({x:8.2,z:-7.4,ry:-.27,w:7.0,h:4.8,wall:'#dff2e2',trim:'#7a2d3e',roof:'#c25436',roofType:'pitch',
  sign:'FISH MARKET',sub:'sell your catch',signBg:'#7a2d3e',awning:['#ffd166','#ffffff'],door:'#7a2d3e'}),
 meadowShop({x:14.6,z:-4.6,ry:-.52,w:7.4,h:4.3,wall:'#e2ecfa',trim:'#1c3d5e',roof:'#31517d',roofType:'aframe',
  sign:'BOAT YARD',sub:'four boat tiers',signBg:'#1c3d5e',awning:['#2ea8a0','#ffffff'],door:'#1c3d5e'})];
 _shops.forEach((g,i)=>{registerOccluder(g,'v5-home-shop'+i);
  const o=[[-14.6,-10.6,7.4,.52],[-8.2,-13.4,6.7,.27],[8.2,-13.4,7.0,-.27],[14.6,-10.6,7.4,-.52]][i];
  solidRect(o[0],o[1],o[2]/2+.15,2.85,o[3]);});
 _bt('homeShops');
 // central compass plaza on the meadow + radiating stone paths
 {const p=grp(0,3.6,0,0);
  const pv=paver('#d8c9a8');pv.repeat.set(6,6);
  const plaza=cyl(p,7.4,7.7,.34,M(pv,.92),0,.17,0,44);plaza.scale.z=.72;
  const rim=torus(p,7.45,.07,C(0x8a7a5e,.8),0,.30,0); /* thin rim: top level with plaza deck, feet no longer sink into it */rim.rotation.x=Math.PI/2;rim.scale.set(1,.72,1);
  /* Tiered stone fountain (20 Dec redesign: old compass triangles +
     gold ball read as plain/unclear, Tuan circled it). Readable at a
     glance: wide basin, two bowls, central jet, arcing spout streams,
     mosaic tile ring, animated textured water in every bowl. */
  const stone=M(stoneWall('#9a8f7d'),.98),stone2=M(stoneWall('#b3a68d'),.95);
  const mosaicT=mosaic(['#14565e','#e8dcc0','#2ea8a0','#c25436']);mosaicT.repeat.set(6,1);
  cyl(p,2.42,2.58,.62,stone,0,.31,0,40);                 /* basin wall */
  const brim=torus(p,2.42,.14,stone2,0,.64,0);brim.rotation.x=Math.PI/2;
  cyl(p,2.46,2.46,.2,M(mosaicT,.7),0,.2,0,40);           /* mosaic band */
  const fwt=seaT();fwt.repeat.set(3,3);ANIM_WATER.push({tex:fwt,sx:.05,sy:.03});
  const basinW=cyl(p,2.22,2.22,.1,M(fwt,.13,{metalness:.2,transparent:true,opacity:.95}),0,.56,0,40);
  basinW.castShadow=false;
  cyl(p,.52,.78,.95,stone,0,.95,0,22);                   /* pedestal */
  cyl(p,1.32,.62,.34,stone2,0,1.52,0,32);                /* lower bowl */
  const lrim=torus(p,1.32,.09,stone,0,1.7,0);lrim.rotation.x=Math.PI/2;
  const lowW=cyl(p,1.16,1.16,.08,M(fwt,.13,{metalness:.2,transparent:true,opacity:.95}),0,1.66,0,32);
  lowW.castShadow=false;
  cyl(p,.3,.44,.72,stone,0,1.98,0,18);                   /* upper column */
  cyl(p,.82,.4,.26,stone2,0,2.42,0,26);                  /* upper bowl */
  const urim=torus(p,.82,.07,stone,0,2.56,0);urim.rotation.x=Math.PI/2;
  const upW=cyl(p,.68,.68,.07,M(fwt,.13,{metalness:.2,transparent:true,opacity:.95}),0,2.52,0,26);
  upW.castShadow=false;
  cyl(p,.13,.2,.42,stone2,0,2.72,0,14);                  /* nozzle */
  const jetMat=M(fwt,.15,{transparent:true,opacity:.6,emissive:0x7fd4ff,emissiveIntensity:.35});
  const jet=cone(p,.3,1.35,jetMat,0,3.45,0,16);jet.castShadow=false;
  ANIM_JETS.push({m:jet,y:3.45,ph:0,jet:true});
  const dropMat=C(0xbfeaff,.15,{transparent:true,opacity:.88,emissive:0x7fd4ff,emissiveIntensity:.4});
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
   /* spout + arcing droplet stream upper bowl -> lower bowl -> basin */
   const sp=cyl(p,.055,.07,.34,stone2,ca*.78,2.42,sa*.78,8);
   sp.rotation.z=ca*.9;sp.rotation.x=-sa*.9;
   for(let k=0;k<4;k++){const t=k/3;
    const d1=sph(p,.075,dropMat,ca*(.82+t*.42),2.42+Math.sin(t*Math.PI)*.22-t*.72,sa*(.82+t*.42),1.5);
    d1.castShadow=false;ANIM_JETS.push({m:d1,y:d1.position.y,ph:i*.9+k*.5});
    const d2=sph(p,.085,dropMat,ca*(1.3+t*.75),1.66+Math.sin(t*Math.PI)*.18-t*1.02,sa*(1.3+t*.75),1.5);
    d2.castShadow=false;ANIM_JETS.push({m:d2,y:d2.position.y,ph:i*.7+k*.6});}
   const foam=sph(p,.16,dropMat,ca*2.02,.62,sa*2.02,.45);foam.castShadow=false;}}
 [[-9.5,.5,.75,8.5],[9.5,.5,-.75,8.5],[-4.6,-2.2,.35,7],[4.6,-2.2,-.35,7]]
  .forEach(([x,z,ry,len])=>{const pt=paver('#e2d4b2');pt.repeat.set(1.2,len/2);
   box(scene,2.3,.15,len,M(pt,.95),x,.1,z,ry);
   DECK_SURFACES.push({kind:'rect',x,z:z-6,ry,hx:1.15,hz:len/2,y:1.675});});
 {const pt=paver('#e2d4b2');pt.repeat.set(1.4,2.2); /* plaza -> pier ramp */
  const ramp=box(scene,3.4,.16,2.7,M(pt,.95),0,-.055,10.16);ramp.rotation.x=.249;} /* top face exactly on groundY ramp line plaza->pier */
 _bt('homePlaza');
 async function buildHomeDecor(){scene=homeScene; /* speed: decor behind gameplay, chunked (cara 1: same look, no single freeze) */
 const _dc=window.__decorChunks=[];let _ct=performance.now();
 const _yield=async n=>{_dc.push([n,Math.round(performance.now()-_ct)]);
  await new Promise(r=>setTimeout(r,0));scene=homeScene;_ct=performance.now();};
 // flower meadows with white picket arcs, trees, benches, lamps
 flowerBed(-15.65,5.35,.5,4.2);flowerBed(15.65,5.35,-.5,4.2);
 flowerBed(-10.5,9.8,.25,3.6).position.y=homeGroundY(-10.5,9.8);
 flowerBed(11,10,-.25,3.6).position.y=homeGroundY(11,10);
 await _yield('flowerBeds');
 /* hill-slope flower beds DELETED: read as square grass patches in video */
 /* neat white picket fence arcs around the flower meadows: even
    posts with caps, two rails following the ground, and solid
    collision per post so the character cannot tembus through. */
 [[-17.1,7.35],[17.1,7.35]].forEach(([cx,cz])=>{
  const pts=[];
  for(let i=0;i<=8;i++){const a=(i/8-.5)*2.1;
   const px=cx+Math.sin(a)*3.1,pz=cz+Math.cos(a)*1.9,gy=homeGroundY(px,pz);
   pts.push([px,pz,gy]);
   box(scene,.15,.95,.09,C(0xffffff,.85),px,gy+.44,pz,-a);
   box(scene,.21,.09,.13,C(0xf3ead2,.85),px,gy+.95,pz,-a);
   solid(px,pz-6,.26);}
  for(let i=0;i<pts.length-1;i++){const[x1,z1,y1]=pts[i],[x2,z2,y2]=pts[i+1];
   const len=Math.hypot(x2-x1,z2-z1)+.06,ry=Math.atan2(x2-x1,z2-z1);
   [.68,.34].forEach(h=>box(scene,.07,.11,len,C(0xffffff,.85),
    (x1+x2)/2,(y1+y2)/2+h,(z1+z2)/2,ry));}});
 await _yield('flowerFence');
 /* round trees beside Rod Shop/Boat Yard deleted: blocked shop fronts/paths */
 /* trees behind shops DELETED (Tuan): ornamental plant boundary
    instead — player cannot pass behind the shops. Boundary follows
    the tanaman hias row (local z=-11, world z=-17), curves to the
    side gardens, centre gap keeps the windmill stair open. */
 [-18,-14,-10,-6,6,10,14,18].forEach((px,i)=>{
  if(i%2)topiary(px,-11,.95,'#a8a29a',homeGroundY(px,-11));
  else flowerBed(px,-11,0,3.6).position.y=homeGroundY(px,-11);});
 boundaryRect(-12.5,-17,10.5,.55,0);boundaryRect(12.5,-17,10.5,.55,0);
 boundaryRect(-23.5,-14.5,1.2,3.2,.5);boundaryRect(23.5,-14.5,1.2,3.2,-.5);
 /* stair corridor walls: windmill access stays, sideways exit
    behind the shops does not */
 boundaryRect(-2.35,-15.5,.35,3.5,0);boundaryRect(2.35,-15.5,.35,3.5,0);
 roundTree(-19,2.5,.9); /* tree at (19.3,2.2) deleted: canopy overlapped the Boat Yard display boat */
 /* palms beside the side shops/display boat deleted: trunks blocked the path */
 palm(-18.5,10.5,.8,.18).position.y=homeGroundY(-18.5,10.5);
 /* lamps in correct, symmetric spots: flanking the plaza and the
    side-shop paths, grounded, clear of doors/paths/display boat.
    Marked crate+barrel clutter in the walkway deleted. */
 [[-6.3,6.7],[6.3,6.7],[-12.6,1.8],[12.6,1.8]].forEach(([lx,lz])=>
  lampPost(lx,lz,0x2e4a42,0xffd98a,homeGroundY(lx,lz)));
 questBoard(10.2,7.4,-.65);
 rock(-20.5,9,1.15,homeGroundY(-20.5,9)-.25);rock(20.8,8.6,1.0,homeGroundY(20.8,8.6)-.25);
 // small pier from the meadow edge to the sea (village on land, boats at the shore)
 /* game pier (centre) replaces the sample side pier */
 await _yield('treesBenchesLamps');
 /* ---- fill empty meadow left/right of Home (17 Dec): detailed
    textured garden + pond, all pass-through props (trees/rocks rule),
    clear of paths (x>=18), shop fronts, display boat (19.5,-1 local)
    and quest board. No plain surfaces: grass/plank/stone/paver/sea
    canvas textures on everything. ---- */
 {const gy=(x,z)=>homeGroundY(x,z);
  const bush=(x,z,sc)=>{const p=grp(x,z,0,gy(x,z));
   [[0,.55,0,.85],[.62,.42,.25,.6],[-.6,.45,-.2,.65],[.15,.85,-.35,.55]].forEach(([cx,cy,cz,r],i)=>
    sph(p,r,M(grassT(['#2f8f43','#43a854','#27753a','#57b85e'][i%4]),.95),cx,cy,cz,.82));
   for(let i=0;i<7;i++)sph(p,.11,M(stucco(['#ff6b81','#ffd166','#ffffff','#c39bff'][i%4]),.8),
    (rnd()-.5)*1.7,.75+rnd()*.55,(rnd()-.5)*1.1);
   p.scale.setScalar(sc);return p;};
  const stepping=(x0,z0,x1,z1,n)=>{for(let i=0;i<n;i++){const t=i/(n-1),
    x=x0+(x1-x0)*t,z=z0+(z1-z0)*t,pv=paver('#e2d4b2');pv.repeat.set(1.4,1.4);
   cyl(grp(x,z),.62,.68,.14,M(pv,.95),0,gy(x,z)+.05,0,14);}};
  const reed=(x,z)=>{const p=grp(x,z,0,gy(x,z));
   for(let i=0;i<7;i++){const h=1.1+rnd()*.8;
    const st=cyl(p,.035,.05,h,M(plank('#4c7a3a'),.95),(rnd()-.5)*.7,h/2,(rnd()-.5)*.7,7);
    st.rotation.z=(rnd()-.5)*.35;
    sph(p,.09,M(plank('#8a5a2e'),.9),st.position.x+st.rotation.z*-h*.5,h+.08,st.position.z,1.9);}};
  const pond=(x,z,rx,rz)=>{const p=grp(x,z,0,gy(x,z));
   const rim=cyl(p,rx+.35,rx+.55,.34,M(stoneWall('#9a8f7d'),1),0,.1,0,30);rim.scale.z=rz/rx;
   const wt=seaT();wt.repeat.set(3,2);ANIM_WATER.push({tex:wt,sx:.03,sy:.018});
   const w=cyl(p,rx,rx,.3,M(wt,.14,{metalness:.18,transparent:true,opacity:.94}),0,.16,0,30);
   w.scale.z=rz/rx;w.castShadow=false;
   for(let i=0;i<9;i++){const a=i/9*Math.PI*2;
    rock(x+Math.cos(a)*(rx+.45),z+Math.sin(a)*(rz+.45),.34+rnd()*.22,gy(x,z)-.12);}
   reed(x-rx-.2,z-rz*.4);reed(x+rx+.15,z+rz*.35);
   for(let i=0;i<4;i++){const lx=x+(rnd()-.5)*rx*1.2,lz=z+(rnd()-.5)*rz*1.2;
    const pad=cyl(p,.34,.34,.05,M(grassT('#2e8b57'),.9),lx-x,.34,lz-z,12);
    sph(p,.13,M(stucco('#ff9ecb'),.8),lx-x,.46,lz-z,.75);}};
  const pergola=(x,z,ry)=>{const p=grp(x,z,ry,gy(x,z)),dk=M(plank('#8a5f3a'),.92);
   [[-1.9,-1.3],[1.9,-1.3],[-1.9,1.3],[1.9,1.3]].forEach(([px,pz])=>{
    cyl(p,.34,.42,.4,M(stoneWall('#9a8f7d'),1),px,.2,pz,12);
    box(p,.24,3.1,.24,dk,px,1.75,pz);});
   [-1.3,1.3].forEach(pz=>box(p,4.7,.22,.26,dk,0,3.32,pz));
   for(let i=0;i<7;i++)box(p,.18,.16,3.5,dk,-2.1+i*.7,3.52,0);
   for(let i=0;i<16;i++)sph(p,.34+rnd()*.24,M(grassT(['#2f8f43','#57b85e','#43a854'][i%3]),.95),
    -2.1+rnd()*4.2,3.62+rnd()*.3,-1.5+rnd()*3,.7);
   for(let i=0;i<8;i++)sph(p,.11,M(stucco(['#ff6b81','#ffd166','#c39bff'][i%3]),.8),
    -2+rnd()*4,3.45+rnd()*.4,-1.4+rnd()*2.8);
  };
  /* LEFT garden */
  pergola(-20.6,.6,.5);
  flowerBed(-21.2,-3.4,.4,4.4).position.y=gy(-21.2,-3.4);
  roundTree(-22.6,-6.8,1.02).position.y=gy(-22.6,-6.8);
  await _yield('leftGardenA');
  bush(-18.4,-2.2,1.15);bush(-22.8,-9.6,1.1);
  topiary(-18.6,3.4,.95,'#a8a29a',gy(-18.6,3.4));
  lampPost(-18.8,-5.6,0x2e4a42,0xffd98a,gy(-18.8,-5.6));
  stepping(-16.8,1.8,-19.2,.9,4);
  rock(-23.4,-4.6,.8,gy(-23.4,-4.6)-.2);
  await _yield('leftGarden');
  /* RIGHT pond garden (clear of display boat at local 19.5,-1) */
  pond(21.6,6.4,2.7,1.9);
  await _yield('rightPond');
  flowerBed(21.4,-4.2,-.4,4.2).position.y=gy(21.4,-4.2);
  roundTree(22.8,-7.6,.98).position.y=gy(22.8,-7.6);
  bush(18.4,-6.4,1.05);bush(22.6,-10.4,1.1);
  lampPost(18.7,-3.4,0x2e4a42,0xffd98a,gy(18.7,-3.4));
  stepping(16.9,3.2,19.4,5.2,4);
  rock(23.6,-2.8,.75,gy(23.6,-2.8)-.2);
  /* outer terrace ring DELETED: left/right minimal, sea beyond */
  await _yield('rightGarden');}
 lanternString([-12,7.2,-1.2],[0,11.4,-13.4]);
 lanternString([0,11.4,-13.4],[12,7.2,-1.2]);
 lanternString([-6.2,4.6,6.8],[6.4,4.6,6.6],[0xffd166,0xff8fab,0xffffff]);
 _dc.push(['lanterns',Math.round(performance.now()-_ct)]);
 }
 _bt('homeDecor');
 /* staged island build: each block yields to a fresh frame once it
    exceeds the 6ms budget, so approaching an island never saturates
    the main thread. Scheduler (boot) owns priority/deadline. */
 let _stageT=performance.now();
 const _stage=async name=>{const ms=performance.now()-_stageT;
  (window.__islandStages=window.__islandStages||[]).push([name,Math.round(ms)]);
  if(ms>3)await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))); /* 3ms budget, frame-aligned yield */
  _stageT=performance.now();};
 async function buildCoralIsland(){_stageT=performance.now();
 /* ---- CORAL: Kota Gelembung Karang (front west to the dock) ---- */
 islandRoot(CORAL.x,CORAL.plateauY,CORAL.z,-Math.PI/2);
 {const st=sandT();st.repeat.set(7.5,7.5);
  islandFloor(CORAL,M(st,1),0xffc9da);}
 // shallow reef pools + channels (no plaza)
 [[-11.5,4.5,6,3.6],[12,4,6.4,3.8],[0,8.5,8,3.4],[-16,-3,4.6,2.8],[16.5,-3.5,5,3]].forEach(([x,z,rx,rz],i)=>{
  const wt=seaT();wt.repeat.set(4,3);
  ANIM_WATER.push({tex:wt,sx:.028+i*.006,sy:.013}); /* reef pool flow */
  const pool=cyl(grp(x,z),rx,rx,.3,M(wt,.15,{metalness:.15,transparent:true,opacity:.92}),0,.02,0,36);
  pool.scale.z=rz/rx;
  const[wx,wz]=v5World(CORAL,x,z);
  DECK_SURFACES.push({kind:'ellipse',x:wx,z:wz,rx:rz,rz:rx,ry:0,y:CORAL.plateauY+.17});});
 await _stage('coral-floor-pools');
 const _bubbles=[];for(const _cfg of [{x:-13.6,z:-6.6,ry:.5,r:4.15,base:'#c98a96',core:'#ffe9f2',glassA:'#2ea8c4',glassB:'#d8fbff',
  frame:0x0b7d8c,shell:'#ffb9cf',sign:'CORAL DIVE',sub:'gear · reef tours',signBg:'#0b5563',door:'#0b5563'},
 {x:-5.6,z:-11.2,ry:.18,r:3.45,base:'#c9a06a',core:'#fff3dd',glassA:'#f0a35e',glassB:'#fff0d8',
  frame:0xb35c22,shell:'#ffd9a8',sign:'REEF BAIT',sub:'glow lures',signBg:'#8c4a12',door:'#8c4a12'},
 {x:5.8,z:-11.3,ry:-.18,r:3.65,base:'#8fb8a4',core:'#eafff4',glassA:'#3fbfa0',glassB:'#dcfff4',
  frame:0x116653,shell:'#b6f0d8',sign:'CORAL CAFE',sub:'coffee · seafood',signBg:'#116653',door:'#116653'},
 {x:13.8,z:-6.4,ry:-.5,r:4.3,base:'#9388b5',core:'#f0ebff',glassA:'#7d63d9',glassB:'#eae4ff',
  frame:0x45307d,shell:'#d8c9ff',sign:'CORAL MARKET',sub:'coin exchange',signBg:'#3c2d73',door:'#3c2d73'}]){_bubbles.push(bubbleShop(_cfg));await _stage('coral-shop');}
 _bubbles.forEach((g,i)=>{registerOccluder(g,'v5-coral-shop'+i);
  const o=[[-13.6,-6.6,4.15],[-5.6,-11.2,3.45],[5.8,-11.3,3.65],[13.8,-6.4,4.3]][i];
  const[wx,wz]=v5World(CORAL,o[0],o[1]);solid(wx,wz,o[2]+.35);});
 {const clam=clamPearl(0,-13.6);clam.scale.setScalar(1.32);
  registerOccluder(clam,'v5-clam-pearl');
  const[wx,wz]=v5World(CORAL,0,-13.6);solidRect(wx,wz,5.6,6.9,0);}
 await _stage('coral-shops-clam');
 // coral arch bridge over central channel
 {const p=grp(0,1.8,0,0);
  for(let i=0;i<9;i++){const t=i/8,px=(t-.5)*10.5,py=Math.sin(t*Math.PI)*1.5+.55;
   const seg=box(p,1.45,.26,2.7,M(paver('#e8dcc4'),.9),px,py,0);seg.rotation.z=Math.cos(t*Math.PI)*.42;}
  [-1.25,1.25].forEach(pz=>{for(let i=0;i<=8;i++){const t=i/8;
   cyl(p,.07,.09,1.0,C(0xff7d9c,.82),(t-.5)*10.5,Math.sin(t*Math.PI)*1.5+1.15,pz,8);}});
  coralCluster(p,-5.9,0,1.15);coralCluster(p,5.9,0,1.15);}
 await _stage('coral-bridge');
 // anemone + coral gardens everywhere, starfish, seaweed
 [[-18,-1],[18.2,-1.4],[-16.5,-11],[16.8,-11.4],[-12.5,-12.5],[12.8,-12.8]]
  .forEach(([x,z],i)=>coralCluster(scene,x,z,.95+(i%3)*.22,islGroundY(CORAL,x,z)+.1));
 [[-7.5,9.5],[7.8,9.8],[-14,7.5],[14.5,7.2]].forEach(([x,z])=>{
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2;
   const arm=box(scene,.85,.16,.34,C(0xff9e5e,.85),x+Math.cos(a)*.42,islGroundY(CORAL,x,z)+.16,z+Math.sin(a)*.42,-a);}
  sph(scene,.3,C(0xffb37d,.85),x,islGroundY(CORAL,x,z)+.2,z,.55);});
 [[-19.5,5],[19.8,5.4],[-10,-14.5],[10.4,-14.8]].forEach(([x,z])=>{
  for(let i=0;i<6;i++){const wd=cone(scene,.16,1.7+rnd(),C(i%2?0x2fbf8f:0x1d9e86,.9),
   x+(rnd()-.5)*1.4,islGroundY(CORAL,x,z)+.85,z+(rnd()-.5)*1.1,7);wd.rotation.z=(rnd()-.5)*.5;}});
 // pearl quest kiosk (shell, not wooden board)
 {const p=grp(8.2,4.4,-.55,0);
  cyl(p,1.15,1.35,.7,M(stoneWall('#c98a96'),.95),0,.35,0,18);
  const sh=sph(p,1.35,M(stucco('#ffc9da'),.85),0,1.75,-.25,.8);sh.scale.z=.55;sh.rotation.x=-.35;
  sph(p,.52,C(0xfff6fb,.2,{emissive:0xffd9ec,emissiveIntensity:.55}),0,1.35,.55);
  sign(p,'QUESTS','daily missions','#7a2d52','#ffd9ec',2.3,0,2.75,.35);
  const[wx,wz]=v5World(CORAL,8.2,4.4);solid(wx,wz,1.45);}
 await _stage('coral-gardens-kiosk');
 palm(-20,-7.5,.95,.21).position.y=islGroundY(CORAL,-20,-7.5);
 palm(20.3,-7.8,.9,-.2).position.y=islGroundY(CORAL,20.3,-7.8);
 rock(-20.8,9,1.15,islGroundY(CORAL,-20.8,9)-.2);rock(21,8.6,1.0,islGroundY(CORAL,21,8.6)-.2);
 lanternString([-13.2,7.6,-3.6],[0,8.8,-6.2],[0x8ff2ff,0xffc2d4,0xffffff]);
 lanternString([0,8.8,-6.2],[13.4,7.8,-3.4],[0xb6ffdf,0xffe9a8,0xffffff]);
 await _stage('coral-decor');}
 async function buildDeepIsland(){_stageT=performance.now();
 /* ---- DEEP: Benteng Tebing Abyss ---- */
 islandRoot(DEEP_ISL.x,DEEP_ISL.plateauY,DEEP_ISL.z,-Math.PI/2);
 {const dk=paver('#4c5058');dk.repeat.set(7.5,7.5);
  islandFloor(DEEP_ISL,M(dk,1),0xb87333);}
 // cliff wall + spires across the back
 rockSpire(-19,-14,15,5.2).position.y=islGroundY(DEEP_ISL,-19,-14)-.5;rockSpire(-12.5,-16,19,6).position.y=islGroundY(DEEP_ISL,-12.5,-16)-.5;rockSpire(-5,-17.5,16.5,5.4).position.y=islGroundY(DEEP_ISL,-5,-17.5)-.5;
 rockSpire(3,-18,21,6.4).position.y=islGroundY(DEEP_ISL,3,-18)-.5;rockSpire(10.5,-16.5,17.5,5.6).position.y=islGroundY(DEEP_ISL,10.5,-16.5)-.5;rockSpire(18,-14.5,14,5).position.y=islGroundY(DEEP_ISL,18,-14.5)-.5;
 rockSpire(-22,-7,10.5,4).position.y=islGroundY(DEEP_ISL,-22,-7)-.5;rockSpire(22,-7.5,11,4.2).position.y=islGroundY(DEEP_ISL,22,-7.5)-.5;
 // terraces (staggered elevations, switchback stairs)
 [[-11,-8.5,13,7,1.1],[11,-8.5,13,7,1.1],[-6,-12.5,12,6,2.6],[6.5,-12.8,12,6,2.6],[0,-15,11,5.5,4.3]]
  .forEach(([x,z,w,d,y])=>{const t=box(scene,w,y*2,d,M(stoneWall('#565049'),1),x,y-1.05,z);
   const top=box(scene,w+.35,.28,d+.35,M(paver('#6d675c'),.95),x,y+.12,z);});
 for(let i=0;i<6;i++){box(scene,2.6,.34,1.05,M(stoneWall('#6d6257'),.98),-3.4,0.35+i*.42,-4.6-i*1.02);
  box(scene,2.6,.34,1.05,M(stoneWall('#6d6257'),.98),3.6,0.35+i*.42,-4.7-i*1.02);}
 await _stage('deep-cliffs-terraces');
 // waterfall from cliff to glowing pool
 {const wf=plane(scene,4.4,12.5,(()=>{const t=seaT();t.repeat.set(1.6,4.5);
   ANIM_WATER.push({tex:t,sx:.01,sy:-.55}); /* waterfall falls */
   return M(t,.15,{transparent:true,opacity:.8,emissive:0x2e9ec4,emissiveIntensity:.5,side:THREE.DoubleSide});})(),0,6.6,-12.6);
  wf.rotation.x=.1;
  const dwt=seaT();dwt.repeat.set(5,3);
  ANIM_WATER.push({tex:dwt,sx:.035,sy:.016}); /* glowing pool flow */
  const pool=cyl(grp(0,3.2),7.6,7.6,.34,M(dwt,.14,{metalness:.2,transparent:true,opacity:.94,emissive:0x0e5e7a,emissiveIntensity:.35}),0,.05,0,38);
  pool.scale.z=.58;
  for(let i=0;i<10;i++)sph(scene,.28+rnd()*.3,C(0xd8f4ff,.2,{transparent:true,opacity:.65}),
   -1.8+rnd()*3.6,.42,-10.8+rnd()*1.6,.6);}
 await _stage('deep-waterfall');
 const _towers=[];for(const _cfg of [{x:-13.2,z:-8.6,ry:.42,r:2.85,h:5.4,y:1.25,wall:'#4a423a',roof:'#232a33',trim:'#b87333',
  sign:'DEEP TACKLE',sub:'pro rods · heavy gear',signBg:'#171d22',door:'#2c1e12'},
 {x:-6.2,z:-12.6,ry:.16,r:2.55,h:6.2,y:2.75,wall:'#37424a',roof:'#17303e',trim:'#4fc3d9',
  sign:'DEEP BAIT',sub:'night glow lures',signBg:'#12262e',door:'#12262e'},
 {x:6.6,z:-12.9,ry:-.16,r:2.7,h:6.6,y:2.75,wall:'#574636',roof:'#2c2118',trim:'#e0a458',
  sign:'HARBOUR MARKET',sub:'sell your catch',signBg:'#241a12',door:'#33220f'},
 {x:13.4,z:-8.5,ry:-.42,r:2.85,h:5.0,y:1.25,wall:'#2c353d',roof:'#141c33',trim:'#8b9cf0',
  sign:'HARBOUR BOATS',sub:'deep fleet',signBg:'#141c33',door:'#141c33'}]){_towers.push(cliffTower(_cfg));await _stage('deep-tower');}
 _towers.forEach((g,i)=>{registerOccluder(g,'v5-deep-tower'+i);
  const o=[[-13.2,-8.6,2.85],[-6.2,-12.6,2.55],[6.6,-12.9,2.7],[13.4,-8.5,2.85]][i];
  const[wx,wz]=v5World(DEEP_ISL,o[0],o[1]);solid(wx,wz,o[2]*1.28);});
 // observatory dome on highest terrace
 {const p=grp(0,-15.2,0,4.45);
  cyl(p,2.5,2.95,6.4,M(stoneWall('#5d564c'),.98),0,3.2,0,24);
  arch(p,.95,1.7,0,1.2,2.72,'#b87333','#7fb8d9','#ffe3a8');
  cyl(p,2.95,2.95,.45,C(0x2c353d,.6),0,6.62,0,24);
  roofDome(p,2.6,6.82,'#2e6f79','#b87333',.82);
  box(p,.6,2.1,.18,C(0xffdf9e,.3,{emissive:0xffbe55,emissiveIntensity:.85}),0,7.9,2.32);
  const beam=cone(p,1.35,16,C(0xfff0bd,.2,{transparent:true,opacity:.15,emissive:0xffe9a8,emissiveIntensity:.5,depthWrite:false}),7,7.8,4.5,18);
  beam.rotation.z=1.32;beam.rotation.y=-.5;beam.castShadow=false;
  registerOccluder(p,'v5-observatory');
  const[wx,wz]=v5World(DEEP_ISL,0,-15.2);solid(wx,wz,3.15);}
 await _stage('deep-observatory');
 // suspension bridge over pool
 {const p=grp(0,3.4,0,0);
  for(let i=0;i<11;i++){const t=i/10,px=(t-.5)*15,py=1.15+Math.sin(t*Math.PI)*.85;
   const seg=box(p,1.55,.2,2.5,M(plank('#7d5636'),.92),px,py,0);seg.rotation.z=Math.cos(t*Math.PI)*.3;}
  [-1.15,1.15].forEach(pz=>{[-7.6,7.6].forEach(px=>cyl(p,.14,.18,4.6,C(0x3a4048,.7),px,2.3,pz,10));
   for(let i=0;i<=16;i++){const t=i/16;
    sph(p,.11,C(0xffbe55,.35,{emissive:0xffbe55,emissiveIntensity:.85}),(t-.5)*15.2,3.55-Math.sin(t*Math.PI)*1.25,pz);}});}
 await _stage('deep-bridge');
 // crystal gardens + pines + mist
 crystalCluster(-17.5,1.5,1.8);crystalCluster(17.8,1.2,1.7);crystalCluster(-9.5,-3.4,1.4);
 crystalCluster(10,-3.6,1.45);crystalCluster(-15.5,-13,1.1,1.2);crystalCluster(16,-13.2,1.0,1.2);
 crystalCluster(-4.8,7.6,.85);crystalCluster(5.2,7.9,.8);
 pine(-19.5,-4.5,1.3).position.y=islGroundY(DEEP_ISL,-19.5,-4.5);pine(19.8,-4.8,1.2).position.y=islGroundY(DEEP_ISL,19.8,-4.8);pine(-16.8,6.2,.95);pine(17.2,6,.9);pine(-21,2.5,1.05).position.y=islGroundY(DEEP_ISL,-21,2.5);pine(21.3,2.2,1.0).position.y=islGroundY(DEEP_ISL,21.3,2.2);
 [[-12,.8,6],[12,.7,6.5],[0,.55,10.5],[-17,.9,-6],[17.5,.85,-6.5]].forEach(([x,y,z])=>{
  const mist=sph(scene,3.6,C(0xeaf4fa,1,{transparent:true,opacity:.16,depthWrite:false}),x,y,z,.32);
  mist.castShadow=false;});
 // stone quest monolith
 {const p=grp(8.6,5.2,-.55,0);
  const mono=box(p,2.0,3.4,.55,M(stoneWall('#454b54'),.98),0,1.7,0);mono.rotation.z=.04;
  sign(p,'QUESTS','daily missions','#171d22','#8ff2ff',2.5,0,2.85,.42);
  crystalCluster(0,0,.62,0).position.set(8.6,0,6.6);
  const[wx,wz]=v5World(DEEP_ISL,8.6,5.2);solid(wx,wz,1.35);}
 lampPost(-8.3,-4.3,0x22282c,0xffbe55);lampPost(8.3,-4.3,0x22282c,0xffbe55);
 rock(-20.5,9.5,1.5,islGroundY(DEEP_ISL,-20.5,9.5)-.3);rock(20.8,9,1.3,islGroundY(DEEP_ISL,20.8,9)-.3);
 await _stage('deep-decor');}
 async function buildGoldenIsland(){_stageT=performance.now();
 /* ---- GOLDEN: Sunset Marina ---- */
 islandRoot(GOLD_ISL.x,GOLD_ISL.plateauY,GOLD_ISL.z,-Math.PI/2);
 {const mv=mosaic(['#f2ead8','#e6dcc4','#d9c9a3','#f7f2e6']);mv.repeat.set(8,8);
  islandFloor(GOLD_ISL,M(mv,.75),0xd9a441);}
 // central reflecting canal (foreground -> ring)
 {const p=grp(0,0);
  box(p,6.4,.5,27,M(marble(),.5),0,-.05,1.5);
  const wt=seaT();wt.repeat.set(2.2,11);
  ANIM_WATER.push({tex:wt,sx:.012,sy:-.09}); /* canal current */
  box(p,5.1,.34,26.2,M(wt,.13,{metalness:.22}),0,.16,1.5);
  [-2.95,2.95].forEach(px=>box(p,.34,.62,27,C(0xd9a441,.35,{metalness:.65}),px,.16,1.5));
  // bridges across canal
  [6.2,-2.6].forEach(bz=>{for(let i=0;i<7;i++){const t=i/6,px=(t-.5)*8.6;
    const seg=box(p,1.4,.24,2.3,M(marble(),.5),px,.72+Math.sin(t*Math.PI)*.75,bz);
    seg.rotation.z=Math.cos(t*Math.PI)*.36;}
   [-1.05,1.05].forEach(pz=>{const r=cyl(p,.05,.05,8.6,C(0xd9a441,.35,{metalness:.65}),0,1.85,bz+pz,8);
    r.rotation.z=Math.PI/2;});});}
 await _stage('golden-canal');
 // giant gold ring landmark + stepped tower behind
 {const p=grp(0,-14.8,0,0);
  box(p,7.2,7.5,4.6,M(stucco('#faf3e2'),.88),0,3.75,-1.6);
  box(p,5.4,3.0,3.9,M(stucco('#faf3e2'),.88),0,9.0,-1.6);
  box(p,3.6,2.7,3.1,M(stucco('#fff8e8'),.88),0,11.85,-1.6);
  [[7.2,7.5],[5.4,10.5],[3.6,13.2]].forEach(([tw,y])=>box(p,tw+.36,.24,tw*.68+.3,C(0xd9a441,.35,{metalness:.65}),0,y,-1.6));
  const ring=torus(p,5.5,.5,C(0xe8b83d,.26,{metalness:.78,emissive:0xffbe55,emissiveIntensity:.22}),0,5.6,1.7);
  const disc=cyl(p,5.2,5.2,.1,M(glassT('#c9a24d','#fff3cf'),.16,{metalness:.3,transparent:true,opacity:.42,emissive:0xffd98a,emissiveIntensity:.25}),0,5.6,1.62,40);
  disc.rotation.x=Math.PI/2;
  sph(p,1.05,C(0xffd94d,.24,{metalness:.78,emissive:0xffbe55,emissiveIntensity:.55}),0,5.6,1.95);
  [-3.4,3.4].forEach(px=>{cyl(p,.34,.44,3.4,M(marble(),.5),px,1.7,1.7,14);
   box(p,1.05,.4,1.05,C(0xd9a441,.35,{metalness:.65}),px,3.55,1.7);});
  for(let i=0;i<4;i++)box(p,9.5-i*1.1,.34,1.15,M(marble(),.5),0,.17+i*.34,4.6-i*.95);
  sign(p,'SUNSET MARINA','golden island','#2b2108','#ffd94d',6.2,0,11.0,1.2);
  registerOccluder(p,'v5-gold-ring');
  const[wx,wz]=v5World(GOLD_ISL,0,-16.4);solidRect(wx,wz,2.55,3.8,0);}
 await _stage('golden-ring');
 const _deco=[];for(const _cfg of [{x:-11.9,z:-7.6,ry:.52,w:8.2,h:5.0,wall:'#faf3e2',
  sign:'GOLD BOUTIQUE',sub:'legendary rods',signBg:'#2b2108',glassA:'#c9a24d',glassB:'#fff3cf',door:'#3a2c10'},
 {x:11.9,z:-7.6,ry:-.52,w:8.2,h:5.0,wall:'#f2f7f5',
  sign:'GOLD MARKET',sub:'sell your catch',signBg:'#0d3d44',glassA:'#2ea8c4',glassB:'#dcfbff',door:'#0d3d44'},
 {x:-14.6,z:3.6,ry:.78,w:6.8,h:4.2,wall:'#fff6e0',
  sign:'GOLDEN BAIT',sub:'rare lures',signBg:'#4a3808',glassA:'#d9b45c',glassB:'#fff8dd',door:'#4a3808'},
 {x:14.6,z:3.6,ry:-.78,w:6.8,h:4.2,wall:'#3a342c',
  sign:'LUXURY YACHTS',sub:'elite fleet',signBg:'#171410',glassA:'#8c743d',glassB:'#ffefc4',door:'#171410'}]){_deco.push(decoShop(_cfg));await _stage('golden-shop');}
 _deco.forEach((g,i)=>{registerOccluder(g,'v5-golden-shop'+i);
  const o=[[-11.9,-7.6,8.2,.52],[11.9,-7.6,8.2,-.52],[-14.6,3.6,6.8,.78],[14.6,3.6,6.8,-.78]][i];
  const[wx,wz]=v5World(GOLD_ISL,o[0],o[1]);
  solidRect(wx,wz,o[2]/2+.3,3.65,o[3]-Math.PI/2);});
 // symmetrical stepped gardens + palm rows along canal
 [-1,1].forEach(s=>{
  for(let i=0;i<3;i++)box(scene,4.6-i*.9,.55+i*.28,15-i*2.2,
   M(i===2?grassT('#57a84e'):paver('#e2d4b2'),.92),s*(6.6+i*1.15),.28+i*.3,-1.5);
  for(let i=0;i<3;i++){palm(s*5.6,-8.5+i*6.4,.78,-s*.13);
   topiary(s*8.8,-8.2+i*6.4,.92,'#cbbfa5',.55);
   lampPost(s*3.85,-6.2+i*6.4,0x3a342c,0xffd94d); /* between canal edge and garden step, no clipping */}
  flowerBed(s*11.2,8.6,-s*.35,3.6);flowerBed(s*11.6,-12.6,s*.3,3.4);
  umbrella(s*9.8,11.6,s<0?'#d9a441':'#14b8c4',.1);});
 await _stage('golden-gardens');
 // gold quest kiosk by bridge
 {const p=grp(-5.9,9.4,.5,0);p.scale.setScalar(.78);
  cyl(p,1.25,1.45,.8,M(marble(),.5),0,.4,0,18);
  [-.95,.95].forEach(px=>cyl(p,.11,.13,2.5,C(0xd9a441,.35,{metalness:.65}),px,2.0,0,10));
  const dome=sph(p,1.55,M(slateRoof('#c9971f'),.45,{metalness:.55}),0,3.25,0,.72);
  sph(p,.26,C(0xffd94d,.26,{metalness:.78,emissive:0xffbe55,emissiveIntensity:.5}),0,4.55,0);
  sign(p,'QUESTS','daily missions','#2b2108','#ffd94d',2.5,0,2.35,.75);
  const[wx,wz]=v5World(GOLD_ISL,-5.9,9.4);solid(wx,wz,1.35);}
 roundTree(-20,-11,.95,[0x3f9c4a,0x57b85e,0x2c7a3c]).position.y=islGroundY(GOLD_ISL,-20,-11);
 roundTree(20,-11,.95,[0x3f9c4a,0x57b85e,0x2c7a3c]).position.y=islGroundY(GOLD_ISL,20,-11);
 rock(-20.8,9.5,1.2,islGroundY(GOLD_ISL,-20.8,9.5)-.25);rock(21,9.2,1.05,islGroundY(GOLD_ISL,21,9.2)-.25);
 lanternString([-11.5,8.2,-4.2],[0,9.6,-7],[0xffd94d,0xffffff,0xffbe55]);
 lanternString([0,9.6,-7],[11.5,8.2,-4.2],[0xffd94d,0x8ff2ff,0xffffff]);
 await _stage('golden-decor');scene=null;}
 return [['homeDecor',buildHomeDecor],['coral',buildCoralIsland],['deep',buildDeepIsland],['golden',buildGoldenIsland]];
}


/* Far-island LOD silhouettes (19 Dec Tuan: flat grey disc pop-in):
   instant coloured hill/tree/building silhouettes per island, hidden
   the moment real terrain builds. ~9 cheap Lambert meshes/island. */
const ISLAND_LOD={},ISLAND_LOD_DONE={};
function buildIslandLOD(){
 const cfg={coral:{hill:0x3fae8a,sand:0xecd9ab,bld:0xffd9ec,tree:0x2e9e6b},
  deep:{hill:0x6d727b,sand:0x8b9099,bld:0x454b54,tree:0x2c5f4a},
  golden:{hill:0xd9b96a,sand:0xf2ead8,bld:0xfff3cf,tree:0x3f9c4a}};
 for(const isl of ISLANDS){const c=cfg[isl.key],g=new THREE.Group();
  const lam=col=>new THREE.MeshLambertMaterial({color:col});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(isl.r*.92,isl.r*1.05,2.2,24),lam(c.sand));
  base.position.y=.4;g.add(base);
  const hill=new THREE.Mesh(new THREE.ConeGeometry(isl.r*.62,isl.peak+3.5,18),lam(c.hill));
  hill.position.set(-isl.r*.15,(isl.peak+3.5)/2+.8,-isl.r*.1);g.add(hill);
  const hill2=new THREE.Mesh(new THREE.ConeGeometry(isl.r*.4,isl.peak*.7+2.5,14),lam(c.hill));
  hill2.position.set(isl.r*.38,(isl.peak*.7+2.5)/2+.8,isl.r*.25);g.add(hill2);
  for(let i=0;i<4;i++){const a=i*1.7+.6;
   const b=new THREE.Mesh(new THREE.BoxGeometry(4.5,3.6+i%2*1.8,4),lam(c.bld));
   b.position.set(Math.cos(a)*isl.r*.45,3.2,Math.sin(a)*isl.r*.45);b.rotation.y=a;g.add(b);
   const tr=new THREE.Mesh(new THREE.SphereGeometry(2.4,10,8),lam(c.tree));
   tr.position.set(Math.cos(a+1)*isl.r*.6,4.4,Math.sin(a+1)*isl.r*.6);g.add(tr);}
  g.position.set(isl.x,0,isl.z);g.visible=false;scene.add(g);ISLAND_LOD[isl.key]=g;}
}
function hideIslandLOD(key){ISLAND_LOD_DONE[key]=true;const g=ISLAND_LOD[key];if(g)g.visible=false;}

function buildExtras(){
 buildIslandLOD();
 /* old house deleted entirely: nothing hidden behind the shops */
 _bt('exSky'); /* skyLife deferred below */ /* old lighthouse deleted 17 Dec (pre-v5 house asset) */
 /* speed: far island terrain+dock behind gameplay, saved island sync */
 const _farTerrain=[
  ['coralTerrain',async()=>{await islandTerrain(CORAL,{dry:0xecd9ab,grass:0xecd9ab,wet:0xdcc294,under:0x3fa8a0,deep:0x046a8a,flat:true});
   islandDock(CORAL,'CORAL ISLAND','KOTA GELEMBUNG KARANG','#0b5563','#ffd9ec',0x0b7d8c);}],
  ['deepTerrain',async()=>{await islandTerrain(islandByKey('deep'),{dry:0xa8adb5,grass:0x8b9099,wet:0x767b84,under:0x1d4e5e,deep:0x046a8a,rock:0x6d727b,rocky:true});
   islandDock(islandByKey('deep'),'DEEP SEA ISLAND','BENTENG TEBING ABYSS','#171d22','#8ff2ff',0x454b54);}],
  ['goldenTerrain',async()=>{await islandTerrain(islandByKey('golden'),{dry:0xf2ead8,grass:0xe9dfc6,wet:0xdcc9a3,under:0x3fa8a0,deep:0x046a8a,flat:true});
   islandDock(islandByKey('golden'),'GOLDEN ISLAND','SUNSET MARINA','#2b2108','#ffd94d',0xd9a441);}]];
 _bt('exTerrainDock');
 {const _far=buildV5Islands();window.__farIslandQueue=[['ambient',()=>{skyLife();questBoardNpc();buildShopNpcs();buildWanderNpcs();ISLANDS.forEach(isl=>islGulls(isl,3));makeCrab(10,4.8);makeCrab(-9,4.6);}],];
  _farTerrain.forEach(([k,fn])=>{const key=k.replace('Terrain','');
   window.__farIslandQueue.push([k,async()=>{await fn();hideIslandLOD(key);}]);});
  _far.forEach(([k,fn])=>window.__farIslandQueue.push([k,fn]));}
 _bt('exV5');rainSystem();_bt('exNpc');
 {const[wx,wz]=v5World(CORAL,6.4,6.2);
  islNpc(CORAL,wx,wz,-2.2,0x0b7d8c,0x334155,0xffb9cf);}
 {const d=islandByKey('deep'),[wx,wz]=v5World(d,6.8,7.4);
  islNpc(d,wx,wz,-2.2,0x37424a,0x1f2937,0xe0a458);}
 {const g=islandByKey('golden'),[wx,wz]=v5World(g,-4.2,11.2);
  islNpc(g,wx,wz,2.6,0x8c6a1d,0x2b2108,0xffd94d);}
 ISLANDS.forEach(isl=>{const[wx,wz]=v5World(isl,-9,11);
  makeCrab(wx,wz,islandHeight(isl,wx,wz));});
}


let displayBoat=null,boatPreviewTier=null,boatView=false,boatDeckY=1.32;
/* Real GLB boats (Mint CC0). One factory for drivable, shop-preview,
   display and parked boats, so the preview is the exact same model.
   Bow +Z. Helm wheel overlay sits on the console/cabin so hands have a
   visible wheel; deck/helm/driver anchors come from BOAT_GLB. */
function makeBoatModel(tier){
 const cfg=BOATS[tier-1]||BOATS[0],g=BOAT_GLB[tier]||BOAT_GLB[1];
 const root=new THREE.Group();
 const src=boatModels[g.key];
 if(src){
  const inner=src.scene.clone(true);
  const sc=cfg.scale/1.9;
  inner.scale.setScalar(sc);
  inner.position.y=g.deckWorldY-g.deckModelY*sc;
  inner.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;
   if(o.material&&!o.material.userData.boatTex)o.material=o.material.clone();
   const m=o.material;if(m&&!m.userData.boatTex){m.userData.boatTex=1;
    /* pale atlases (T2 avg RGB~220, T4~191) blew to plain white under
       sun+env; slight tint + low env keeps texture detail readable */
    if(m.color){const tn=tier===2?[.60,.67,.75]:tier===4?[.68,.71,.76]:[.85,.87,.90];
     m.color.setRGB(tn[0],tn[1],tn[2]);}
    /* Texture restore (20 Dec Tuan: Lv2-4 plain white): maps were never
       missing (2048px baseColor+normal+MR in every GLB) but source
       metallicFactor=1.0/roughness=1.0 washed pale atlases to flat
       white under sky light. Fibreglass hull values + anisotropy let
       the model's own texture read again, sample == in-game. */
    if('metalness' in m)m.metalness=.08;
    if('roughness' in m)m.roughness=.55;
    if('envMapIntensity' in m)m.envMapIntensity=.35;
    [m.map,m.normalMap,m.roughnessMap,m.metalnessMap].forEach(t=>{
     if(t){t.anisotropy=8;t.needsUpdate=true;}});
    if(m.normalScale)m.normalScale.set(1.25,1.25);
    m.needsUpdate=true;}}});
  root.add(inner);
 }
 if(!src)return root; /* no hull yet: never a floating seat/wheel alone */
 /* driver seat at the wheel: textured cushion + backrest + pedestal,
    so the seated driver rests on a real seat on every tier */
 if(g.seat){const seatCols=[0x1e3a5f,0x0f4c5c,0x6b4226,0xe8e0cc];
  const cushM=new THREE.MeshPhongMaterial({map:grainTex,
   color:seatCols[tier-1]||0x1e3a5f,bumpMap:grainTex,bumpScale:.5,shininess:45});
  const trimM=new THREE.MeshPhongMaterial({map:woodTex,color:0x8a6844,
   bumpMap:woodTex,bumpScale:.35,shininess:55});
  const pedM=new THREE.MeshPhongMaterial({map:grainTex,color:0x9aa7b4,
   bumpMap:grainTex,bumpScale:.15,shininess:150,specular:0xffffff});
  const sx=g.seat.x,sz=g.seat.z,deckY=(g.seatDeckY!=null?g.seatDeckY:deckBaseY(tier,sz)),topY=deckY+g.seat.y;
  const cushion=box(root,sx,topY-.09,sz,.80,.18,.62,cushM); /* body-width: seated driver covers it, no empty-seat read */
  cushion.scale.set(1,1,1);
  [-.34,.34].forEach(dx=>{const bol=new THREE.Mesh(
   new THREE.CylinderGeometry(.11,.11,.58,10),cushM);
   bol.rotation.x=Math.PI/2;bol.position.set(sx+dx,topY-.02,sz);
   bol.castShadow=true;root.add(bol);});
  const back=box(root,sx,topY+.38,sz-.38,.84,.92,.16,cushM);
  back.rotation.x=-.13;
  box(root,sx,topY+.38,sz-.48,.88,.96,.05,trimM).rotation.x=-.13;
  [-.3,0,.3].forEach(dx=>box(root,sx+dx,topY+.02,sz,.035,.035,.56,trimM));
  limb(root,[sx,deckY+.06,sz-.05],[sx,topY-.16,sz-.05],.09,pedM);
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.34,.4,.09,16),pedM);
  base.position.set(sx,deckY+.045,sz-.05);base.castShadow=true;root.add(base);
  root.userData.driverSeat={x:sx,z:sz,topY};}
 const wheelM=new THREE.MeshPhongMaterial({map:woodTex,color:0x8a6844,
  bumpMap:woodTex,bumpScale:.4,shininess:60});
 const metalM=new THREE.MeshPhongMaterial({map:grainTex,color:0xc7d2e0,
  bumpMap:grainTex,bumpScale:.15,shininess:150,specular:0xffffff});
 const helm=new THREE.Group();
 helm.position.set(g.helm[0],g.helm[1],g.helm[2]);helm.rotation.x=-.32;
 const rim=new THREE.Mesh(new THREE.TorusGeometry(.52,.05,12,36),wheelM);
 rim.castShadow=true;helm.add(rim);
 for(let i=0;i<5;i++){const a=i*Math.PI*2/5+.4;
  limb(helm,[0,0,0],[Math.cos(a)*.52,Math.sin(a)*.52,0],.03,metalM);}
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.16,14),metalM);
 hub.rotation.x=Math.PI/2;helm.add(hub);
 root.add(helm);
 const mount=g.helmMount||[g.helm[0],(g.seatDeckY!=null?g.seatDeckY:deckBaseY(tier,g.helm[2]))+.05,g.helm[2]];
 limb(root,mount,[g.helm[0],g.helm[1]-.08,g.helm[2]+.05],.07,metalM);
 if(tier===3){ /* flybridge console under wheel on wheelhouse roof */
  const conM=new THREE.MeshPhongMaterial({map:grainTex,color:0x39506b,
   bumpMap:grainTex,bumpScale:.3,shininess:60});
  box(root,g.helm[0],g.seatDeckY+.45,g.helm[2]+.12,.95,.9,.55,conM);
  box(root,g.helm[0],g.seatDeckY+.93,g.helm[2]+.12,1.02,.08,.62,wheelM);}
 root.userData.helmWheel=helm;
 return root;}
function buildBoat(){
 if(boat){world.remove(boat);boat=null;}
 if(!boatModels[boatCfg().key]){ensureGLB(boatCfg().key,true);
  streamDeferredGLBs();return;}
 boat=makeBoatModel(save.boat);
 boat.position.set(boatDrive.spawned?boatDrive.x||-7.2:-7.2,0,boatDrive.spawned?boatDrive.z||13:13);
 boat.rotation.y=boatDrive.heading;
 world.add(boat);
 boatBaseY=0;boatDeckY=boatCfg().deckWorldY;
 boat.visible=boatDrive.spawned||boatDrive.on;
 if(displayBoat)displayBoat.visible=!(boatDrive.spawned||boatDrive.on);
 if(!boatWake){boatWake=new THREE.Group();
  /* natural foam wake (17 Dec): one shader plane, V arms + centre
     churn broken up by noise, fading at edges and tail -- no hard
     straight white strips/lines under the boat */
  const wakeU={uTime:{value:0},uK:{value:0}};
  const wakeM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
   side:THREE.DoubleSide,uniforms:wakeU,
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;'+
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform float uTime;uniform float uK;varying vec2 vUv;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
     return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
      mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){
     float x=abs(vUv.x-.5)*2.;          /* 0 centre -> 1 edge */
     float tail=1.-vUv.y;                /* 0 far tail -> 1 stern */
     float arm=exp(-pow((x-(1.-tail)*.58)*3.2,2.));   /* diverging V arms, hull-width at stern */
     float churn=exp(-x*x*7.)*smoothstep(.35,1.,tail); /* prop wash centre */
     float bow=smoothstep(.86,1.,tail)*exp(-pow((x-.42)*3.4,2.));
     float n=noise(vUv*vec2(26.,44.)+vec2(0.,uTime*1.6));
     float n2=noise(vUv*vec2(9.,16.)-vec2(0.,uTime*.7));
     float foam=(arm*.75+churn+bow*.8)*smoothstep(.25,.90,n*.65+n2*.55);
     /* fade tail end, side edges and the stern edge: no square box */
     foam*=smoothstep(0.,.22,tail)*(1.-smoothstep(.62,.96,x))
      *(1.-smoothstep(.93,1.,tail));
     float a=clamp(foam,0.,1.)*uK*.65;
     gl_FragColor=vec4(vec3(.97,.99,1.),a);}`});
  const w=new THREE.Mesh(new THREE.PlaneGeometry(11,18),wakeM);
  w.rotation.x=-Math.PI/2;w.position.set(0,.06,-8.6);w.renderOrder=3; /* stern edge at hull, long soft tail */
  boatWake.add(w);
  boatWake.userData.mat=wakeM;boatWake.userData.u=wakeU;world.add(boatWake);}}
function buildDisplayBoat(tier){
 if(displayBoat){world.remove(displayBoat);displayBoat=null;}
 const _bk=(BOAT_GLB[tier||save.boat]||BOAT_GLB[1]).key;
 if(!boatModels[_bk]){ensureGLB(_bk,true);streamDeferredGLBs();return;}
 const dx=19.5,dz=-7,dy=sandHeight(dx,dz);
 displayBoat=makeBoatModel(tier||save.boat);
 displayBoat.rotation.y=-.5;displayBoat.position.set(dx,0,dz);world.add(displayBoat);
 displayBoat.visible=!(boatDrive.spawned||boatDrive.on);
 displayBoat.updateMatrixWorld(true);
 const db=new THREE.Box3().setFromObject(displayBoat);
 displayBoat.position.y+=(dy+.72-db.min.y);}
function openBoatShop(){aqView=false;boatPreviewTier=save.boat;buildDisplayBoat(boatPreviewTier);
 renderBoatShop();if(openModal('boatModal'))boatView=true;}

/* Mixamo Lewis (Ch12) — realistic character, Idle/Walking/Running/
   FishingCast/FishingIdle. Legacy blocky character stays as fallback. */



let lewis=null,lewisMixer=null,lewisActions={},lewisAction=null,lewisName='';
function setupCharacter(gltf,id){
 if(!gltf||!gltf.scene)return false;
 const root=gltf.scene,d=CHARACTERS[id==null?charChoice().characterId:id];
 /* held props were stripped in prep.py; belt-and-braces at runtime too
    so the rod grip is always clean (no cutlass/lute/axe/sword/dagger) */
 const props=[];root.traverse(o=>{if(/^Weapon_/.test(o.name||''))props.push(o);});
 props.forEach(o=>{if(o.parent)o.parent.remove(o);});
 root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=false;
   o.frustumCulled=false; /* skinned bounds move with bones */
   if(o.material){
    if(o.material.map)o.material.map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    if('roughness' in o.material)o.material.roughness=.85;
    if('metalness' in o.material)o.material.metalness=0;}}});
 /* fit height to ~2.85 world units (same presence as before) */
 root.position.set(0,0,0);root.rotation.y=0;root.scale.setScalar(1);
 root.updateMatrixWorld(true);
 const bb=new THREE.Box3().setFromObject(root);
 const hgt=Math.max(.1,bb.max.y-bb.min.y);
 const baseScale=(2.85*d.scale)/hgt;
 root.scale.setScalar(baseScale);
 /* Measured hips offset per character (18 Dec): the GLB origin sits
    behind/beside the body, so logical position, seat and deck checks
    were offset from the visible character. Centre hips on origin. */
 const CHAR_ORIGIN=[[-.26,-.94,.77],[-.13,-.40,.72],[-.19,-.65,.74],
  [-.08,-.97,.82],[-.06,-.76,.75],[-.01,-1.19,.81]];
 const org=CHAR_ORIGIN[d.id]||[0,0,.77];
 root.position.set(-org[0],-bb.min.y*baseScale,-org[1]);
 root.userData.hipY=org[2];root.userData.origin=org;
 /* remove previous character, keep rod safe */
 if(rodGroup.parent&&rodGroup.parent!==charGroup)charGroup.add(rodGroup);
 if(lewis&&lewis!==root&&lewis.parent)lewis.parent.remove(lewis);
 charGroup.add(root);lewis=root;
 lewis.userData.charId=d.id;lewis.userData.baseScale=baseScale;
 lewis.userData.propsRemoved=props.length;
 charGroup.children.forEach(c=>{if(c!==rodGroup&&c!==root)c.visible=false;});
 /* Quaternius bone names -> aliases the game poses/IK expect */
 const byName={};root.traverse(o=>{if(o.isBone)byName[o.name]=o;});
 const jb={Head:byName.Head,Hips:byName.Hips,Spine:byName.Abdomen,
  Spine2:byName.Torso,Neck:byName.Neck,
  LeftArm:byName.UpperArmL,LeftForeArm:byName.LowerArmL,
  RightArm:byName.UpperArmR,RightForeArm:byName.LowerArmR,
  LeftUpLeg:byName.UpperLegL,LeftLeg:byName.LowerLegL,LeftFoot:byName.FootL,
  RightUpLeg:byName.UpperLegR,RightLeg:byName.LowerLegR,RightFoot:byName.FootR};
 lewis.userData.bones=jb;
 Object.values(jb).forEach(b=>{if(b)b.userData.bindQ=b.quaternion.clone();});
 lewis.userData.arms={lUp:byName.UpperArmL,lFore:byName.LowerArmL,
  rUp:byName.UpperArmR,rFore:byName.LowerArmR};
 const hand=byName.Middle1R||byName.LowerArmR;
 const handL=byName.Middle1L||byName.LowerArmL;
 lewis.userData.hand=hand;lewis.userData.handL=handL;
 lewis.userData.legs=[
  {up:byName.UpperLegL,low:byName.LowerLegL,foot:byName.FootL,
   footBindQ:byName.FootL?byName.FootL.quaternion.clone():null,footBindP:byName.FootL?byName.FootL.position.clone():null},
  {up:byName.UpperLegR,low:byName.LowerLegR,foot:byName.FootR,
   footBindQ:byName.FootR?byName.FootR.quaternion.clone():null,footBindP:byName.FootR?byName.FootR.position.clone():null}];
 root.updateMatrixWorld(true);
 lewis.userData.legs.forEach(l=>{if(l.low&&l.foot)
  l.shinBind=l.low.getWorldPosition(new THREE.Vector3())
   .distanceTo(l.foot.getWorldPosition(new THREE.Vector3()));});
 if(hand){hand.add(rodGroup);rodGroup.scale.setScalar(1/baseScale);}
 lewisMixer=new THREE.AnimationMixer(root);lewisActions={};lewisAction=null;lewisName='';
 const clips={};(gltf.animations||[]).forEach(cl=>{clips[cl.name]=cl;});
 const addAction=(name,clip,once)=>{if(!clip)return;
  const a=lewisMixer.clipAction(clip);
  if(once){a.setLoop(THREE.LoopOnce);a.clampWhenFinished=true;}
  lewisActions[name]=a;};
 addAction('Idle',clips.Idle);
 addAction('Walking',clips.Walk);
 addAction('Running',clips.Run);
 addAction('JumpIdle',clips.Jump_Idle||clips.Idle);
 /* no fishing clips in the pack: rod swing + Idle clone reads as cast;
    separate clone so Idle<->FishingIdle never resets the same action */
 if(clips.Idle){const fc=clips.Idle.clone();fc.name='FishingIdle';addAction('FishingIdle',fc);
  const cc=clips.Idle.clone();cc.name='FishingCast';addAction('FishingCast',cc,true);}
 playLewis('Idle',0);
 if(typeof setCamMode==='function'&&typeof camMode!=='undefined')setCamMode(camMode,false);
 return true;}
function playLewis(name,fade){
 const a=lewisActions[name];if(!a||lewisName===name)return;
 a.reset();a.enabled=true;
 a.setEffectiveWeight(1);
 if(lewisAction&&fade!==0){a.crossFadeFrom(lewisAction,fade==null?.28:fade,false);}
 a.play();lewisAction=a;lewisName=name;}
const _ikS=new THREE.Vector3(),_ikE=new THREE.Vector3(),_ikH=new THREE.Vector3(),
 _ikT=new THREE.Vector3(),_ikD=new THREE.Vector3(),_ikP=new THREE.Vector3(),
 _ikQ=new THREE.Quaternion(),_ikQ2=new THREE.Quaternion();
function alignBoneTo(bone,child,target){
 bone.getWorldPosition(_ikS);child.getWorldPosition(_ikE);
 const cur=_ikE.sub(_ikS).normalize().clone();
 const des=target.clone().sub(_ikS).normalize();
 _ikQ.setFromUnitVectors(cur,des);
 bone.getWorldQuaternion(_ikQ2);_ikQ.multiply(_ikQ2);
 bone.parent.getWorldQuaternion(_ikQ2).invert();
 bone.quaternion.copy(_ikQ2.multiply(_ikQ));
 bone.updateMatrixWorld(true);}
function solveArmIK(up,fore,hand,target,side){
 if(!up||!fore||!hand)return;
 up.getWorldPosition(_ikS);fore.getWorldPosition(_ikE);hand.getWorldPosition(_ikH);
 const L1=_ikS.distanceTo(_ikE),L2=_ikE.distanceTo(_ikH);
 const toT=target.clone().sub(_ikS);
 let dist=clamp(toT.length(),Math.abs(L1-L2)+.01,(L1+L2)*.985);
 const dir=toT.normalize();
 const a=(L1*L1-L2*L2+dist*dist)/(2*dist);
 const hgt=Math.sqrt(Math.max(0,L1*L1-a*a));
 /* elbow pole: down, out to the side, slightly back — natural helm grip */
 const _fh=(typeof showcase!=='undefined'&&showcase.on)?charHeading:boatDrive.heading;
 const fwd=new THREE.Vector3(Math.sin(_fh),0,Math.cos(_fh));
 const right=new THREE.Vector3(fwd.z,0,-fwd.x);
 _ikP.set(0,-1,0).addScaledVector(right,side*.55).addScaledVector(fwd,-.3);
 _ikP.addScaledVector(dir,-_ikP.dot(dir)).normalize();
 const elbowT=_ikS.clone().addScaledVector(dir,a).addScaledVector(_ikP,hgt);
 alignBoneTo(up,fore,elbowT);
 alignBoneTo(fore,hand,_ikS.clone().addScaledVector(dir,dist));}
function poseHelmHands(dt){
 const arms=lewis&&lewis.userData.arms,wheel=boat&&boat.userData.helmWheel;
 if(!arms||!wheel)return;
 boatDrive.helmAngle+=((-boatDrive.steer*.6)-boatDrive.helmAngle)*Math.min(1,dt*7);
 wheel.rotation.z=boatDrive.helmAngle;
 boat.updateMatrixWorld(true);lewis.updateMatrixWorld(true);
 /* grips on the rim at ~10 and ~2 o'clock, following wheel rotation */
 const gl=wheel.localToWorld(new THREE.Vector3(.44,.20,-.04));
 const gr=wheel.localToWorld(new THREE.Vector3(-.44,.20,-.04));
 solveArmIK(arms.lUp,arms.lFore,lewis.userData.handL,gl,-1);
 solveArmIK(arms.rUp,arms.rFore,lewis.userData.hand,gr,1);}
/* Procedural jump pose (17 Dec): Lewis has no Jump clip, so airborne
   used to translate in a static Idle/FishingIdle pose ('diem aja').
   Blend a lively air pose over the mixer by vertical phase: knees tuck
   + arms swing up on the rise, legs scissor at apex, legs reach down
   and arms spread for balance on the fall, squash on landing. */
let airBlend=0,landSquash=0;
/* Two-bone leg IK blended over the mixer pose. Foot bones are Root
   children (not LowerLeg children), so the foot bone itself is moved
   to the target as well or the boot mesh would stay behind. */
function blendAlign(bone,child,target,e){
 const q0=bone.quaternion.clone();
 alignBoneTo(bone,child,target);
 if(e<1)bone.quaternion.slerpQuaternions(q0,bone.quaternion,e);
 bone.updateMatrixWorld(true);}
function solveLegIK(leg,target,e){
 if(!leg||!leg.up||!leg.low||!leg.foot||e<=0)return;
 /* Foot translation IS keyed in every clip (verified in GLBs 18 Dec):
    mixer restores animated foot pos each frame, no drift. Resetting
    to bind pinned feet while legs swung = stretched soles (Tuan
    video 18:05). Never reset foot position here. */
 const hip=leg.up.getWorldPosition(new THREE.Vector3());
 const knee=leg.low.getWorldPosition(new THREE.Vector3());
 const footP=leg.foot.getWorldPosition(new THREE.Vector3());
 /* L2 = BIND shin length, never current knee-foot distance: current
    distance varies with foot-origin rotation and, when jump+driver
    IK both ran, compounded frame to frame stretching shin mesh to
    2x bind (measured 1.125 vs .54) = long soles. */ 
 const L1=hip.distanceTo(knee),L2=leg.shinBind||knee.distanceTo(footP);
 const toT=target.clone().sub(hip);
 const dist=clamp(toT.length(),Math.abs(L1-L2)+.01,(L1+L2)*.985);
 const dir=toT.normalize();
 const a=(L1*L1-L2*L2+dist*dist)/(2*dist);
 const hgt=Math.sqrt(Math.max(0,L1*L1-a*a));
 const fh=boatDrive.on?boatDrive.heading:charHeading;
 const pole=new THREE.Vector3(Math.sin(fh),.35,Math.cos(fh)); /* knee fwd */
 pole.addScaledVector(dir,-pole.dot(dir));
 if(pole.lengthSq()<.001)pole.set(0,1,0);else pole.normalize();
 const kneeT=hip.clone().addScaledVector(dir,a).addScaledVector(pole,hgt);
 const footT=hip.clone().addScaledVector(dir,dist);
 blendAlign(leg.up,leg.low,kneeT,e);
 blendAlign(leg.low,leg.foot,footT,e);
 const fw=leg.foot.getWorldPosition(new THREE.Vector3()).lerp(footT,e);
 /* hard cap shin stretch: foot never farther than 1.15x bind shin
    from the (post-blend) knee, whatever the target/blend state */
 {const kw=leg.low.getWorldPosition(new THREE.Vector3());
  const d=fw.distanceTo(kw),maxD=L2*1.15;
  if(d>maxD){const dirv=fw.clone().sub(kw).normalize();
   fw.copy(kw).addScaledVector(dirv,maxD);}}
 if(leg.foot.parent){leg.foot.parent.updateMatrixWorld(true);
  leg.foot.position.copy(leg.foot.parent.worldToLocal(fw));}
 /* keep animated foot rotation: slerping to bind twisted the boot */
 leg.foot.updateMatrixWorld(true);}
function leanTorso(amount){
 /* ABSOLUTE lean from bind pose, never multiply current quaternion:
    Abdomen/Torso are not keyed in every clip, so multiplying each
    frame accumulated ~0.1rad/frame and spun the driver upside down
    while the boat moved (Tuan phone video 18 Dec 17:42). */
 const B=lewis&&lewis.userData.bones;if(!B||!amount)return;
 const q=new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1,0,0),amount);
 [B.Spine,B.Spine2].forEach(b=>{if(b&&b.userData.bindQ)
  b.quaternion.copy(b.userData.bindQ).multiply(q);});}
function poseJumpAir(dt){
 const air=jumpY>.02||jumpVy>0;
 airBlend+=((air?1:0)-airBlend)*Math.min(1,dt*11);
 if(landSquash>0)landSquash=Math.max(0,landSquash-dt*3.4);
 if(!lewis)return;
 const bs=lewis.userData.baseScale||1,sq=landSquash>0?Math.sin(Math.min(1,landSquash)*Math.PI)*.085:0;
 lewis.scale.set(bs*(1+sq*.55),bs*(1-sq),bs*(1+sq*.55));
 if(airBlend<=.02||jumpY<=.02)return;
 /* simple tuck: knees bend, feet lift under the body, slight lean;
    stronger on the rise, easing open for the landing */
 const e=airBlend*(jumpVy>0?1:.65);
 const fwd=new THREE.Vector3(Math.sin(charHeading),0,Math.cos(charHeading));
 const right=new THREE.Vector3(-Math.cos(charHeading),0,Math.sin(charHeading));
 (lewis.userData.legs||[]).forEach((leg,i)=>{
  const target=charGroup.position.clone().addScaledVector(fwd,.34)
   .addScaledVector(right,(i===0?-1:1)*.19);
  target.y=charGroup.position.y+.38;
  solveLegIK(leg,target,e);});
 leanTorso(.06*e);}
/* Seated driver pose: thighs forward, shins down, feet flat on the
   deck in front of the seat, slight spine lean; blends with driverSit
   so entering/leaving the helm reads as sit down / stand up. */
function poseDriverSit(dt){
 const driving=boatDrive.on&&boatDrive.mode==='drive';
 driverSit+=((driving?1:0)-driverSit)*Math.min(1,dt*(driving?4.2:6.5));
 if(!driving&&driverSit<.01)driverSit=0;
 if(!lewis||driverSit<=.01||jumpY>.02||!boat)return;
 const cfg=boatCfg(),st=cfg.seat;if(!st)return;
 /* walked away from the seat: mixer owns the legs again, no stretch */
 if(!driving&&Math.hypot(boatDrive.deckX-st.x,boatDrive.deckZ-st.z)>=1.6)return;
 const e=driverSit*driverSit*(3-2*driverSit);
 boat.updateMatrixWorld(true);
 (lewis.userData.legs||[]).forEach((leg,i)=>{
  const lx=st.x+(i===0?.23:-.23),lz=st.z+.45;
  const target=boat.localToWorld(new THREE.Vector3(
   lx,(cfg.seatDeckY!=null?cfg.seatDeckY:deckBaseY(boatTier(),lz))+.08,lz));
  solveLegIK(leg,target,e);});
 leanTorso(.05*e);} /* total ~.10 rad over two spine bones */
/* ---- Rigid seated driver (20 Dec, Tuan: still glitch after lean+seat
   fixes). Root cause class: Idle mixer animated every bone while leg
   IK, arm IK to a rotating wheel, lean and approximate pitch/roll all
   fought per frame, worst at phone frame rates. Solution: capture ONE
   seated pose (fixed Idle frame + leg IK + lean + arm IK to a fixed
   wheel), blend in deterministically, then FREEZE: no mixer, no IK,
   no lean while driving. Only the hull matrix moves the whole body. */
function captureCharPose(){
 if(!lewis)return null;const nodes=[];
 const walk=o=>{if(o===rodGroup)return;
  nodes.push({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});
  o.children.forEach(walk);};
 walk(lewis);return nodes;}
function applyCharPose(nodes,from,e){
 if(!nodes)return;
 nodes.forEach((n,i)=>{const f=from&&from[i];
  if(f&&e<1){n.o.position.lerpVectors(f.p,n.p,e);
   n.o.quaternion.slerpQuaternions(f.q,n.q,e);
   n.o.scale.lerpVectors(f.s,n.s,e);}
  else{n.o.position.copy(n.p);n.o.quaternion.copy(n.q);n.o.scale.copy(n.s);}});}
function beginDriverFreeze(){
 if(!lewis||!boat||!lewisMixer)return;
 const key=(lewis.userData.charId||0)+':'+boatTier();
 if(driverFreeze&&driverFreeze.key===key&&driverFreeze.phase!=='out')return;
 const from=captureCharPose();
 /* deterministic seated snapshot */
 Object.values(lewisActions).forEach(a=>{a.enabled=false;a.setEffectiveWeight(0);});
 const idle=lewisActions.Idle;
 if(idle){idle.enabled=true;idle.setEffectiveWeight(1);idle.time=.4;idle.paused=false;idle.play();}
 lewisMixer.update(0);lewisName='';
 driverSit=1;boatDrive.helmAngle=0;
 if(boat.userData.helmWheel)boat.userData.helmWheel.rotation.z=0;
 syncBoatChar();
 const _jy=jumpY;jumpY=0;poseDriverSit(0);poseHelmHands(0);jumpY=_jy;
 const to=captureCharPose();
 applyCharPose(from,null,1);driverSit=0;syncBoatChar();
 driverFreeze={key,from,to,t:0,dur:.38,phase:'in'};}
function beginDriverStand(){
 if(!driverFreeze){driverSit=0;return;}
 driverFreeze={key:driverFreeze.key,from:driverFreeze.to,to:driverFreeze.from,
  t:0,dur:.34,phase:'out'};}
function updateDriverFreeze(dt){
 const driving=boatDrive.on&&boatDrive.mode==='drive';
 if(driving){
  const key=lewis?(lewis.userData.charId||0)+':'+boatTier():'';
  if(!driverFreeze||driverFreeze.key!==key||driverFreeze.phase==='out')beginDriverFreeze();
  if(!driverFreeze)return false;
  if(driverFreeze.phase==='in'){
   driverFreeze.t+=Math.min(rawDt||dt,.1);const k=Math.min(1,driverFreeze.t/driverFreeze.dur);
   driverSit=k*k*(3-2*k);applyCharPose(driverFreeze.to,driverFreeze.from,driverSit);
   if(k>=1){driverFreeze.phase='frozen';driverSit=1;applyCharPose(driverFreeze.to,null,1);}}
  else{driverSit=1;applyCharPose(driverFreeze.to,null,1);}
  boatDrive.helmAngle=0;
  if(boat&&boat.userData.helmWheel)boat.userData.helmWheel.rotation.z=0;
  syncBoatChar();updateRodAttach(tNow);return true;}
 if(driverFreeze&&driverFreeze.phase==='out'){
  const cfg=boatCfg(),moved=Math.hypot(boatDrive.deckX-cfg.helm[0],
   boatDrive.deckZ-cfg.driverZ)>.45;
  if(moved||jumpY>.02||!boatDrive.on){driverFreeze=null;driverSit=0;return false;}
  driverFreeze.t+=Math.min(rawDt||dt,.1);const k=Math.min(1,driverFreeze.t/driverFreeze.dur);
  driverSit=1-k*k*(3-2*k);
  applyCharPose(driverFreeze.to,driverFreeze.from,k*k*(3-2*k));
  syncBoatChar();
  if(k>=1){driverFreeze=null;driverSit=0;}
  return true;}
 if(driverFreeze){driverFreeze=null;driverSit=0;}
 return false;}
/* Cast swing / hook yank / reel struggle body pose (20 Dec Tuan).
   Absolute lean from bind pose + arm IK to moving grip targets every
   frame: nothing accumulates, all characters share the same pose. */
function poseFishingBody(dt){
 if(!lewis||showcase.on)return;
 const arms=lewis.userData.arms;if(!arms)return;
 const fwd=new THREE.Vector3(Math.sin(charHeading),0,Math.cos(charHeading));
 const right=new THREE.Vector3(Math.cos(charHeading),0,-Math.sin(charHeading));
 const base=charGroup.position.clone();let lean=0,lift=1.5,reach=.58,side=.3;
 if(state==='power'){const k=power;lean=-.2*k;lift=1.5+k*.55;reach=.5-k*.18;}
 else if(state==='cast'&&castAnim<.85){const k=castAnim/.85;
  lean=k<.32?-.24*Math.sin(k/.32*Math.PI/2):.3*Math.sin((k-.32)/.68*Math.PI);
  lift=1.55+Math.sin(k*Math.PI)*.75;reach=.42+Math.sin(k*Math.PI)*.5;}
 else if(state==='reel'){
  const yank=hookAnim<.55?Math.sin(hookAnim/.55*Math.PI):0;
  lean=-.34*yank+(reelHeld?-.1:.14)*(tension/100)+Math.sin(tNow*7)*.035*fishPull;
  lift=1.52+yank*.62+Math.sin(tNow*5.2)*.06*fishPull;
  reach=.56-yank*.22+(reelHeld?-.06:.1)*(tension/100);}
 else if(state==='wait'||state==='bite'){lean=.07;lift=1.5;reach=.58;}
 else return;
 leanTorso(lean);
 lewis.updateMatrixWorld(true);
 const gr=base.clone().addScaledVector(fwd,reach).addScaledVector(right,side);
 gr.y=base.y+lift;
 const gl=base.clone().addScaledVector(fwd,reach-.16).addScaledVector(right,-side*.55);
 gl.y=base.y+lift-.34;
 solveArmIK(arms.rUp,arms.rFore,lewis.userData.hand,gr,1);
 solveArmIK(arms.lUp,arms.lFore,lewis.userData.handL,gl,-1);}
function updateLewis(dt){
 if(!lewisMixer)return;
 if(updateDriverFreeze(dt))return; /* frozen seated: no mixer/IK/lean */
 const driving=boatDrive.on&&boatDrive.mode==='drive';
 const airborne=jumpY>.02||jumpVy>0;
 let want='Idle';
 if(airborne)want='JumpIdle';
 else if(driving)want='Idle'; /* seated at the helm — boat speed is NOT leg speed */
 else if(state==='cast')want='FishingCast';
 else if(state==='wait'||state==='bite'||state==='reel')want='FishingIdle';
 else if(lewisName==='Running'&&moveSpeedNow>3.2)want='Running';
 else if(moveSpeedNow>3.9)want='Running';
 else if(lewisName==='Walking'&&moveSpeedNow>.18)want='Walking';
 else if(moveSpeedNow>.25)want='Walking';
 else if(showcase.on)want='Idle';
 else if(save.rodEquipped!==false&&playing)want='FishingIdle';
 playLewis(want);
 const a=lewisActions[lewisName];
 if(a){a.timeScale=lewisName==='Walking'?clamp(moveSpeedNow/2.45,.6,1.7)
   :lewisName==='Running'?clamp(moveSpeedNow/4.3,.7,1.7)
   :lewisName==='FishingCast'?1:1;}
 lewisMixer.update(dt);
 /* no foot bind reset: clips key foot translation (see solveLegIK) */
 poseJumpAir(dt);
 poseDriverSit(dt);
 if(driving)poseHelmHands(dt);
 if(showcase.on)poseShowcaseHands();
 else poseFishingBody(dt);
 updateRodAttach(tNow);}
let tNow=0;
const _rq=new THREE.Quaternion(),_hq=new THREE.Quaternion(),
 _rm=new THREE.Matrix4(),_rx=new THREE.Vector3(),_ry=new THREE.Vector3(),
 _rz=new THREE.Vector3(),_rp=new THREE.Vector3();
let rodLatCur=ROD_BASE.z,rodPitchCur=ROD_BASE.x,rodLatT=0;
function updateRodAttach(t){
 const hand=lewis&&lewis.userData.hand;
 if(!hand||rodGroup.parent!==hand)return;
 /* swing belongs to the cast only: on low-FPS phones castAnim (game
    time) outlives the real-time bobber landing, and the leftover
    swing pitched the rod forward-down behind the body in wait. */
 const swing=state==='cast'&&castAnim<.85
  ?Math.sin(castAnim/.85*Math.PI)*1.25:0;
 const yank=state==='reel'&&hookAnim<.55
  ?Math.sin(hookAnim/.55*Math.PI)*.55:0;
 const bend=state==='reel'?tension/100*.68+yank:0;
 const waiting=state==='wait'||state==='bite';
 const latTarget=waiting?ROD_WAIT_LAT:ROD_BASE.z;
 const pitchTarget=waiting?ROD_WAIT_PITCH:ROD_BASE.x;
 const latDt=clamp(t-rodLatT,0,.1);rodLatT=t;
 const ease=1-Math.exp(-6*latDt);
 rodLatCur+=(latTarget-rodLatCur)*ease;
 rodPitchCur+=(pitchTarget-rodPitchCur)*ease;
 const pitch=rodPitchCur+swing-bend+Math.sin(t*1.3)*.015;
 const lat=rodLatCur+(state==='reel'
  ?clamp(reelLateral*.055,-.22,.22)+Math.sin(t*9)*.025*(tension/60):0);
 const h=camMode==='pov'?povYaw:charHeading;
 const fx=Math.sin(h),fz=Math.cos(h);
 /* rod blank (+Y) pitched forward over the water, slight lateral lean */
 _ry.set(fx*Math.sin(pitch)+fz*Math.sin(lat),Math.cos(pitch),
  fz*Math.sin(pitch)-fx*Math.sin(lat)).normalize();
 _rx.set(fz,0,-fx);                       /* character right */
 _rz.crossVectors(_rx,_ry).normalize();   /* reel underside */
 _rx.crossVectors(_ry,_rz).normalize();
 _rm.makeBasis(_rx,_ry,_rz);_rq.setFromRotationMatrix(_rm);
 hand.getWorldQuaternion(_hq);
 rodGroup.quaternion.copy(_hq.invert().multiply(_rq));
 /* fore-grip point exactly on the right-hand bone origin */
 _rp.set(0,.44*ROD_SCALE*rodGroup.scale.y,0).applyQuaternion(rodGroup.quaternion);
 rodGroup.position.copy(_rp.negate());}
/* sea swimmers in FIXED zones (never follow the character) */
const SWIM_DEFS=[
 {model:'bass',zone:'beach'},{model:'mackerel',zone:'pier'},
 {model:'clownfish',zone:'coral'},{model:'tuna',zone:'open'},
 {model:'mandarin',zone:'coral'},{model:'salmon',zone:'beach'},
 {model:'grouper',zone:'pier'},{model:'barracuda',zone:'open'},
 {model:'bluetang',zone:'coral'},{model:'trout',zone:'beach'},
 {model:'puffer',zone:'pier'},{model:'parrotfish',zone:'coral'}];
const _swimAdded={};
function addSwimmer(def){
 if(_swimAdded[def.model+def.zone])return;
 const src=fishModels[def.model];if(!src)return;
 _swimAdded[def.model+def.zone]=true;
 const zone=FISH_ZONES.find(z=>z.key===def.zone)||FISH_ZONES[0];
 const inner=src.scene.clone(true);
 if(FISH_YAW[def.model])inner.rotation.y=FISH_YAW[def.model];
 const sz=def.zone==='coral'?rand(1.9,2.5):rand(1.35,2.05);
 const m=fitModel(inner,sz,false);
 applyFishBend(m,sz,FISH_BEND_AMP[def.model]);
 const fb=new THREE.Box3().setFromObject(m);
 const halfH=Math.max(.12,(fb.max.y-fb.min.y)/2);
 m.renderOrder=1;m.traverse(o=>{if(o.isMesh){o.renderOrder=1;
  o.castShadow=false;o.receiveShadow=false;
  o.material.transparent=true;o.material.opacity=.96;o.material.depthWrite=false;
  if(o.material.emissive)o.material.emissive.setHex(0x14333d);}});
 m.userData={zone,r:rand(1.8,Math.max(2.2,zone.r-1.2)),halfH,
  h:-(halfH+rand(.55,.8)),
  sp:rand(.3,.52)*(Math.random()<.5?-1:1),ph:rand(0,9)};
 m.position.set(zone.x+Math.sin(m.userData.ph)*m.userData.r,m.userData.h,
  zone.z+Math.cos(m.userData.ph)*m.userData.r);
 world.add(m);swimmers.push(m);}
function addShark(){
 if(shark||!fishModels.greatwhite)return;
 shark=fitModel(fishModels.greatwhite.scene.clone(true),6.4,false);
 applyFishBend(shark,6.4,.8);
 shark.position.set(24,-1.2,40);shark.renderOrder=1;world.add(shark);}
function addBuoy(g){
 if(buoy||!g)return;
 buoy=fitModel(g.scene,3.2,false);buoy.position.set(-17,-.05,22);world.add(buoy);}
/* deferred GLB arrival: wire it into the live world immediately */
function onDeferredGLB(name,g){
 if(name==='buoy'){addBuoy(g);return;}
 if(name.startsWith('boat')){boatModels[name]=g;
  const tier=+name.slice(4);
  if(tier===save.boat){buildBoat();buildDisplayBoat(save.boat);}
  else if(boatPreviewTier===tier)buildDisplayBoat(tier);
  if(document.querySelector('#boatModal.on'))renderBoatShop();
  return;}
 fishModels[name]=g;
 SWIM_DEFS.forEach(d=>{if(d.model===name)addSwimmer(d);});
 if(name==='greatwhite')addShark();
 if(window.__deferredFish)window.__deferredFish=
  window.__deferredFish.filter(k=>k!==name);}
window.__bootTimes={t0:performance.now()};
const _bt=k=>{window.__bootTimes[k]=Math.round(performance.now()-window.__bootTimes.t0);};
async function buildWorld(){
 const FISH_KEYS=['bass','trout','salmon','pike','koi','mackerel','grouper',
  'tuna','marlin','catfish','angler','carp','barracuda','puffer',
  'clownfish','bluetang','yellowtang','lionfish','bluegill','perch','goldfish',
  'sunfish','sturgeon','parrotfish','mandarin','coelacanth','flounder',
  'seahorse','moray','swordfish','hammerhead','manta','arowana','betta',
  'piranha','redsnapper','moorishidol','angelfish','greatwhite'];
 const BOAT_KEYS=['boat1','boat2','boat3','boat4'];
 /* Fast entry v2 (17 Dec): START waits ONLY for Lewis + the boat and
    rod the player actually has equipped (3 GLBs, was 23). Swimmers,
    shark, buoy, other tiers and all other species stream in behind
    gameplay in priority order; shops/catch jump the queue via
    ensureGLB(name,true). Same models/textures -- just not blocking. */
 const curBoat=(BOAT_GLB[save.boat]||BOAT_GLB[1]).key;
 const swimFish=[...new Set(SWIM_DEFS.map(d=>d.model))];
 const deferred=[curBoat,...swimFish,'greatwhite','buoy',
  ...BOAT_KEYS.filter(k=>k!==curBoat),
  ...FISH_KEYS.filter(k=>!swimFish.includes(k)&&k!=='greatwhite')];
 window.__deferredFish=FISH_KEYS.slice();
 deferred.forEach(k=>ensureGLB(k));
 /* START waits only selected character + equipped rod; decode them
    IN PARALLEL with world building (was serial: GLB decode idle-wait
    then ~800ms world build). Same assets/detail, faster first load. */
 const _essentialP=Promise.all([loadGLB(charDef().key)]);
 buildPier();_bt('pier');buildExtras();_bt('extras');
 buildBoat();_bt('boat');
 const [lewisG]=await _essentialP;
 _bt('essentialGLB');
 setupCharacter(lewisG,charChoice().characterId);_bt('lewis');
 {const _si=islandByKey(currentSpot);
  if(_si&&!islandUnlocked(_si)){currentSpot='beach';save.spot='beach';persist();
   window.__lockedSpotFallback=_si.key;}}
 placeAtSpot(currentSpot,true);_bt('spot');
 /* display boat on stands beside the boat shop, resting on the sand */
 {const dx=19.5,dz=-7,dy=sandHeight(dx,dz);
  /* display boat builds when its GLB streams in (onDeferredGLB) */
  [-1.9,1.9].forEach(off=>{box(world,dx+Math.sin(-.5)*off,dy+.36,dz+Math.cos(-.5)*off,1.7,.72,.34,MAT(0x6b4e2e),-.5);});
  blobShadow(world,dx,dy+.04,dz,3.6,.5);}
 sharkFin=new THREE.Mesh(new THREE.ConeGeometry(.55,1.5,4),
  new THREE.MeshPhongMaterial({color:0x64748b,shininess:55,flatShading:true}));
 sharkFin.scale.set(.32,1,1);sharkFin.position.set(24,.45,40);world.add(sharkFin);
 _bt('display');
 /* hotbar thumbnail painting deferred behind START (icons pop in
    during first seconds, world entry not blocked) */
 setTimeout(()=>{const _paint=()=>{try{paintRod();paintBait();refreshHotbar();}catch(e){}};
   if(window.requestIdleCallback)requestIdleCallback(_paint,{timeout:9000});else setTimeout(_paint,4000);},5000);
 _bt('rod');_bt('bait');_bt('aq');refreshHotbar();_bt('world');
}

/* caught-fish display model (jumps out on catch) */
let catchFish=null,catchMixer=null,catchT=9;
function showCatchFish(sp){
 if(catchFish){world.remove(catchFish);catchFish=null;}
 if(sp.chest){catchFish=makeTreasureChest(1.15);catchMixer=null;
  catchFish.position.copy(bobber.position);world.add(catchFish);catchT=0;return;}
 const src=fishModels[sp.model];
 catchFish=makeSpeciesModel(sp,sp.rarity==='Legendary'?3.4:2.6);
 if(!catchFish){if(sp.model&&sp.model!=='squid3d'){
   ensureGLB(sp.model,true);streamDeferredGLBs();}
  return;}
 tintSpeciesModel(catchFish,sp,false);attachTierAura(catchFish,sp,sp.boss?1.5:1.05);
 catchMixer=new THREE.AnimationMixer(catchFish);
 if(src&&src.animations&&src.animations[0])catchMixer.clipAction(src.animations[0]).play();
 catchFish.position.copy(bobber.position);world.add(catchFish);catchT=0;}

/* ===== catch reveal: the actual GLB fish, swimming in its own viewport =====
   No emoji, no frame: transparent canvas over a rarity glow. */
let catchCardRenderer=null,catchCardScene=null,catchCardCam=null,
    catchCardFish=null,catchCardMixer=null,catchCardOpen=false,catchCardModel='';
const RARITY_HEX={Common:'#cbd5e1',Uncommon:'#4ade80',Rare:'#38bdf8',Epic:'#c084fc',Legendary:'#fbbf24'};
function initCatchCard3D(){
 if(catchCardRenderer)return true;
 try{
  const cvs=$('catchFish3d');
  catchCardRenderer=new THREE.WebGLRenderer({canvas:cvs,alpha:true,antialias:true});
  catchCardRenderer.setClearColor(0x000000,0);
  catchCardRenderer.toneMapping=THREE.ACESFilmicToneMapping;
  catchCardRenderer.toneMappingExposure=1.12;
  catchCardScene=new THREE.Scene();
  catchCardCam=new THREE.PerspectiveCamera(30,1.75,.1,50);
  catchCardCam.position.set(5.4,1.05,0);catchCardCam.lookAt(0,0,0);
  catchCardScene.add(new THREE.HemisphereLight(0xd8f4ff,0x0b3550,1.15));
  const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(4,5,3);catchCardScene.add(key);
  const rim=new THREE.DirectionalLight(0x7dd3fc,1.5);rim.position.set(-5,2,-4);catchCardScene.add(rim);
  const fill=new THREE.DirectionalLight(0xffe9c4,.7);fill.position.set(2,-3,4);catchCardScene.add(fill);
  return true;
 }catch(e){return false;}
}
function sizeCatchCard3D(){
 if(!catchCardRenderer)return;
 const cvs=$('catchFish3d'),w=cvs.clientWidth||340,h=cvs.clientHeight||200;
 catchCardRenderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
 catchCardRenderer.setSize(w,h,false);
 catchCardCam.aspect=w/h;catchCardCam.updateProjectionMatrix();
}
function clearCatchCardFish(){
 if(catchCardMixer){catchCardMixer.stopAllAction();catchCardMixer=null;}
 if(catchCardFish&&catchCardScene){
  catchCardFish.traverse(o=>{if(o.isMesh&&o.material&&o.material._catchClone)o.material.dispose();});
  catchCardScene.remove(catchCardFish);catchCardFish=null;}
}
function setupCatchCard3D(sp){
 catchCardModel=sp.model||sp.key||'';
 if(!initCatchCard3D())return;
 clearCatchCardFish();
 if(sp.chest){catchCardFish=makeTreasureChest(1.5);catchCardFish.position.y=-.4;
  catchCardScene.add(catchCardFish);return;}
 const src=fishModels[sp.model];
 const fish=makeSpeciesModel(sp,3.45);
 if(!fish){if(sp.model&&sp.model!=='squid3d'){
   ensureGLB(sp.model,true);streamDeferredGLBs();
   ensureGLB(sp.model).then(()=>{if(catchCardOpen&&catchCardModel===(sp.model||sp.key))
    setupCatchCard3D(sp);});}
  return;}
 tintSpeciesModel(fish,sp,true);attachTierAura(fish,sp,sp.boss?1.35:1);
 fish.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;
   if(o.material&&!o.material.transparent){o.material.opacity=1;o.material.depthWrite=true;}}});
 catchCardFish=fish;catchCardScene.add(fish);
 catchCardMixer=new THREE.AnimationMixer(fish);
 const clip=src?THREE.AnimationClip.findByName(src.animations||[],'Swim')||(src.animations&&src.animations[0]):null;
 if(clip)catchCardMixer.clipAction(clip).play();
}
function updateCatchCard3D(dt,t){
 if(!catchCardOpen||!catchCardRenderer||!catchCardFish)return;
 if(catchCardMixer)catchCardMixer.update(dt);
 /* slow turntable sway: side profile -> three-quarter -> side, never head-on */
 catchCardFish.rotation.y=(catchCardModel==='chest'?1.15:0)+Math.sin(t*.75)*.4;
 catchCardFish.rotation.z=Math.sin(t*1.6)*.045;
 catchCardFish.position.y=Math.sin(t*1.9)*.09;
 catchCardRenderer.render(catchCardScene,catchCardCam);
}
let lastCatch=null;
const showcase={on:false,t:0,fish:null,mixer:null,len:2,flat:false,halfH:.35,halfD:.22,hold:false};
function heldFishCenter(){
 const fwd=new THREE.Vector3(Math.sin(charHeading),0,Math.cos(charHeading));
 /* CHEST height, clear in front of face/body by the fish's own depth:
    old y=1.98 put the fish across the face (Tuan video 20:09). */
 const hipY=(lewis&&lewis.userData.hipY)||.77;
 return charGroup.position.clone().addScaledVector(fwd,.52+(showcase.halfD||.22))
  .add(new THREE.Vector3(0,hipY+.74+Math.sin(elapsed*2.2)*.03,0));}
function poseShowcaseHands(){
 const arms=lewis&&lewis.userData.arms;if(!arms||!showcase.fish)return;
 lewis.updateMatrixWorld(true);
 const c=heldFishCenter();
 const right=new THREE.Vector3(Math.cos(charHeading),0,-Math.sin(charHeading));
 /* both hands under the belly, spaced along the body */
 const gl=c.clone().addScaledVector(right,showcase.len*.18);gl.y=c.y-showcase.halfH-.02;
 const gr=c.clone().addScaledVector(right,-showcase.len*.18);gr.y=c.y-showcase.halfH-.02;
 solveArmIK(arms.lUp,arms.lFore,lewis.userData.handL,gl,-1);
 solveArmIK(arms.rUp,arms.rFore,lewis.userData.hand,gr,1);}
function startShowcase(holdOnly){
 if(!lastCatch)return;
 const sp=lastCatch.sp;
 if(sp.chest){closeModals();endShowcase(true);showcase.len=1.6;showcase.halfH=.42;showcase.halfD=.34;
  showcase.fish=makeTreasureChest(1.05);world.add(showcase.fish);
  showcase.mixer=null;showcase.on=true;showcase.t=0;
  $('showcaseLabel').textContent='🧰 Treasure Chest · 🪙 '+fmtCoins(lastCatch.coins)+' · '+fishUSDLabel(sp,lastCatch.kg,lastCatch.coins);
  $('showcaseBar').style.display='block';document.body.classList.add('showcaseOn');prompt('🧰 Treasure Chest!');return;}
 const src=fishModels[sp.model];
 closeModals();endShowcase(true);
 /* fish size grows with weight: 0.5kg ~1.8u, 5kg ~2.6u, 20kg+ ~3.4u */
 showcase.len=clamp(1.1+Math.cbrt(lastCatch.kg)*.85,1.35,3.4);
 const fish=makeSpeciesModel(sp,showcase.len);if(!fish)return;
 tintSpeciesModel(fish,sp,false);attachTierAura(fish,sp,showcase.len/2.4);
 showcase.fish=fish;world.add(fish);
 showcase.flat=(sp.model==='manta'||sp.model==='flounder');
 {const bb=new THREE.Box3().setFromObject(fish),sz=bb.getSize(new THREE.Vector3());
  showcase.halfH=clamp((showcase.flat?sz.x:sz.y)/2,.18,.6);
  showcase.halfD=clamp((showcase.flat?sz.y:sz.x)/2,.12,.45);}
 showcase.mixer=new THREE.AnimationMixer(fish);
 const clip=src?THREE.AnimationClip.findByName(src.animations||[],'Swim')||
  (src.animations&&src.animations[0]):null;
 if(clip){const a=showcase.mixer.clipAction(clip);a.timeScale=.55;a.play();}
 showcase.on=true;showcase.t=0;showcase.hold=!!holdOnly;
 if(holdOnly){$('showcaseBar').style.display='none';
  prompt('🐟 Holding '+sp.name+' · '+lastCatch.kg+' kg');return;}
 document.body.classList.add('showcaseOn');
 $('showcaseLabel').textContent='🐟 '+sp.name+' · '+lastCatch.kg+' kg · '+fishUSDLabel(sp,lastCatch.kg,lastCatch.coins);
 $('showcaseBar').style.display='block';
 prompt('📸 '+sp.name+' — '+lastCatch.kg+' kg · '+fishUSDLabel(sp,lastCatch.kg,lastCatch.coins)+'!');}
function endShowcase(silent){
 if(showcase.fish){world.remove(showcase.fish);showcase.fish=null;}
 showcase.mixer=null;showcase.on=false;showcase.hold=false;document.body.classList.remove('showcaseOn');
 const bar=$('showcaseBar');if(bar)bar.style.display='none';
 if(!silent)prompt('Hold CAST to fish again');}
function showcaseScreenshot(){
 try{renderer.render(scene,camera);
  const a=document.createElement('a');
  a.href=renderer.domElement.toDataURL('image/png');
  a.download='fishing-battle-catch.png';a.click();
  toast('📸 Screenshot saved');}
 catch(e){toast('📸 Screenshot not supported here');}}
function showCatchCard(sp,kg,coins,xp){
 lastCatch={sp,kg,coins};
 const fxC=sp.boss?RARITY_FX.Boss:(RARITY_FX[sp.rarity]||RARITY_FX.Common);
 $('catchCard').style.setProperty('--rar',fxC.css);
 $('catchCard').className='tier-'+(sp.boss?'Boss':sp.rarity);
 celebrateCatch(sp);
 $('catchRarity').textContent=sp.chest?'🧰 TREASURE':sp.boss?'👑 BOSS DEFEATED':sp.rarity.toUpperCase()+' CATCH';
 $('catchRarity').className='rarity r-'+sp.rarity;
 $('catchName').textContent=sp.name;
 const usd=fishUSDValue(sp,kg,coins);
 $('catchValue').innerHTML='<span>'+(sp.chest?'Treasure value':'Sell value · Fish Market')+'</span>'+
  '<b>'+formatUSD(usd)+'</b><small>'+coins.toLocaleString('en-US')+' coins when sold · '+USD_CONVERSION_LABEL+'</small>';
 $('catchStats').innerHTML=
  '<div class="cs"><small>Weight</small><b>'+kg+' kg</b></div>'+
  '<div class="cs"><small>'+(sp.chest?'Coins':'Sell value')+'</small><b class="gold">'+(sp.chest?'+':'🪙 ')+fmtCoins(coins)+'</b></div>'+
  (xp?'<div class="cs"><small>XP</small><b style="color:#facc15">+'+xp+'</b></div>':'');
 setupCatchCard3D(sp);
 openModal('catchModal');catchCardOpen=true;
 requestAnimationFrame(()=>{sizeCatchCard3D();updateCatchCard3D(.016,elapsed);});
}

/* 3D-model thumbnails for lists/hotbar (cached per species) */
const thumbCache={};
function fishThumbURL(sp){
 if(!window.__ready)return ''; /* thumb renderer creation must not block boot */
 if(!sp||!sp.model||(sp.model!=='squid3d'&&!fishModels[sp.model]))return '';
 const key=sp.key||sp.model;
 if(thumbCache[key])return thumbCache[key];
 if(!initCatchCard3D())return '';
 try{
  if(!thumbRenderer){
   thumbRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
   thumbRenderer.setClearColor(0x000000,0);
   thumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;
   thumbRenderer.toneMappingExposure=1.12;
   thumbRenderer.setSize(208,128,false);}
  thumbRenderer.setSize(208,128,false);
  setupCatchCard3D(sp);
  if(!catchCardFish)return '';
  catchCardFish.rotation.y=.42;catchCardFish.position.y=0;
  if(catchCardMixer)catchCardMixer.update(.35);
  const prevAspect=catchCardCam.aspect;
  catchCardCam.aspect=208/128;catchCardCam.updateProjectionMatrix();
  thumbRenderer.render(catchCardScene,catchCardCam);
  catchCardCam.aspect=prevAspect;catchCardCam.updateProjectionMatrix();
  const url=thumbRenderer.domElement.toDataURL('image/png');
  thumbCache[key]=url;return url;
 }catch(e){return '';}
}

/* 3D-model thumbnails for rods + bait (own scene, cached) — no emoji */
let itemScene=null,itemCam=null;const itemThumbCache={};
function itemThumbURL(kind,id){
 const key=kind+id;if(itemThumbCache[key])return itemThumbCache[key];
 if(!window.__ready)return ''; /* defer 2nd WebGL context off the boot path */
 try{
  if(!thumbRenderer){
   thumbRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
   thumbRenderer.setClearColor(0x000000,0);
   thumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;
   thumbRenderer.toneMappingExposure=1.12;
   thumbRenderer.setSize(208,128,false);}
  if(!itemScene){
   itemScene=new THREE.Scene();
   itemCam=new THREE.PerspectiveCamera(30,208/128,.1,60);
   itemScene.add(new THREE.HemisphereLight(0xd8f4ff,0x0b3550,1.2));
   const key2=new THREE.DirectionalLight(0xffffff,2.5);
   key2.position.set(4,6,5);itemScene.add(key2);
   const rim=new THREE.DirectionalLight(0x7dd3fc,1.4);
   rim.position.set(-5,2,-4);itemScene.add(rim);}
  thumbRenderer.setSize(208,128,false);
  while(itemScene.children.length>3)itemScene.remove(itemScene.children[3]);
  let model;
  if(kind==='rod'){model=makeRodModel(id);
   model.rotation.z=-1.12;model.rotation.y=.35;
   const _mid=(model.userData.tipY||5)*ROD_SCALE/2;
   model.position.set(-_mid*Math.sin(1.12),.1-_mid*Math.cos(1.12),0);
   itemCam.position.set(0,.1,1.55+model.userData.tipY*.52);itemCam.lookAt(0,.1,0);}
   /* 21 Dec: rod scale/cross-section up, thumbnail camera back so
      butt/tip decor does not clip the shop preview frame */
  else{model=makeBaitModel(id);
   model.rotation.y=(id==='golden'||id==='glow')?.5:-.45;model.rotation.z=id==='worm'?.35:id==='leech'?.08:.1;
   model.scale.setScalar(id==='squid'?1.15:(id==='glow'||id==='golden')?1.25:1.45);model.position.y=id==='squid'?.25:0;
   itemCam.position.set(0,.35,4.6);itemCam.lookAt(0,-.05,0);}
  model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  itemScene.add(model);
  thumbRenderer.render(itemScene,itemCam);
  const url=thumbRenderer.domElement.toDataURL('image/png');
  itemThumbCache[key]=url;return url;
 }catch(e){return '';}}
function rodThumbHTML(tier){const u=itemThumbURL('rod',tier);
 return u?'<img class="itemThumb rodThumb" alt="" src="'+u+'">':'';}
function baitThumbHTML(key){const u=itemThumbURL('bait',key);
 return u?'<img class="itemThumb" alt="" src="'+u+'">':'';}

/* ---------- camera orbit ---------- */
let camYaw=-.16,camPitch=.42,camDist=43,camVelYaw=0,camVelPitch=0,camDragging=false;
const camTargetVel=new THREE.Vector3();
const camTarget=new THREE.Vector3(0,2,3);
const camPos=new THREE.Vector3(-4.4,12.2,28.5); /* sea side: beach+house+sea in frame */
let pointers=new Map(),pinchD=0,lastTap=0;
const cvs=renderer.domElement;
cvs.addEventListener('contextmenu',e=>e.preventDefault());
cvs.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0&&e.button!==2)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 camDragging=true;camVelYaw=camVelPitch=0;
 if(state==='reel')dollyHold=true; /* never fight manual camera */
 const now=performance.now();
 if(now-lastTap<320&&pointers.size===1&&e.pointerType!=='mouse'){if(aqView){aqPan=0;aqLift=0;aqZoom=7;}
  else if(camMode==='pov'){povYaw=charHeading;povPitch=-.06;}else{camYaw=camMode==='third'?Math.PI:-.16;camPitch=camMode==='third'?.3:.34;camDist=camMode==='third'?9.5:20;}}lastTap=now;});
cvs.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;
 const prev=pointers.get(e.pointerId);
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2){const pts=[...pointers.values()];
  const d=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
  if(pinchD){if(aqView)aqZoom=clamp(aqZoom*pinchD/d,3.8,10.5);
   else{} /* fixed camera distance: pinch never zooms gameplay */}
  pinchD=d;return;}
 const ms=e.pointerType==='mouse'?.5:1;const dx=(e.clientX-prev.x)*ms,dy=(e.clientY-prev.y)*ms;
 if(aqView){ /* grab the tank: drag right/left slides along the glass */
  aqPan=clamp(aqPan+dx*.014,-3.4,3.4);
  aqLift=clamp(aqLift-dy*.006,-1.1,1.1);return;}
 if(camMode==='pov'&&playing){povYaw-=dx*.0046*lookSens;povPitch=clamp(povPitch-dy*.0038*lookSens,-.95,.75);
  camVelYaw=0;camVelPitch=0;return;}
 camYaw-=dx*.0048;camPitch=clamp(camPitch+dy*.0032,.1,.82);
 camVelYaw=0;camVelPitch=0; /* no inertia drift: camera stops with finger */});
function endPointer(e){pointers.delete(e.pointerId);pinchD=0;
 if(pointers.size===0)camDragging=false;}
cvs.addEventListener('pointerup',endPointer);addEventListener('pointerup',endPointer);addEventListener('pointercancel',endPointer);addEventListener('blur',()=>{pointers.clear();camDragging=false;pinchD=0;});
cvs.addEventListener('pointercancel',endPointer);
addEventListener('wheel',e=>{if(document.querySelector('.modal.on'))return;if(aqView)aqZoom=clamp(aqZoom+e.deltaY*.01,3.8,10.5);
 else e.preventDefault(); /* fixed camera distance: wheel never zooms gameplay */},{passive:false});

/* ---------- graphics settings ---------- */
let gfxMode=save.gfx||'auto',gfxTier='medium',dynPR=null,fpsNow=0;
const IS_PHONE=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<520;
/* quality tiers tuned per device: phone PR cap 1.35, PC cap 1.5,
   cheap shadows (512 medium), fog/LOD counts scale with tier */
/* Render scale is relative to CSS viewport (GPT audit 19 Dec): Auto
   previously fell to PR 0.40 = 614x345 on a 1536x864/DPR1.25 screen.
   Manual tiers are never overridden; Auto floor is Low 0.75, and only
   the explicit Emergency mode may go below it. */
const TIERS={emergency:{scale:.5,shadow:false,shadowSize:256,birds:1,foam:2,swim:2,fog:110},
 low:{scale:.75,shadow:false,shadowSize:256,birds:2,foam:3,swim:3,fog:125},
 medium:{scale:.95,shadow:true,shadowSize:IS_PHONE?512:1024,birds:3,foam:5,swim:5,fog:160},
 high:{scale:Math.min(devicePixelRatio||1,IS_PHONE?1.5:1.75),shadow:true,shadowSize:IS_PHONE?1024:2048,birds:6,foam:8,swim:8,fog:220}};
let autoScale=null;
function renderDiag(){const c=renderer.domElement;return{mode:gfxMode,tier:gfxTier,css:[innerWidth,innerHeight],dpr:devicePixelRatio||1,buffer:[c.width,c.height],pr:renderer.getPixelRatio(),fps:Math.round(fpsNow||0)};}
function applyGraphics(tier,announce){
 gfxTier=tier;const t=TIERS[tier];
 dynPR=(gfxMode==='auto'&&autoScale!=null)?autoScale:t.scale;renderer.setPixelRatio(dynPR);
 renderer.shadowMap.enabled=t.shadow;sun.castShadow=t.shadow;renderer.shadowMap.needsUpdate=true;
 if(sun.shadow.mapSize.x!==t.shadowSize){sun.shadow.mapSize.set(t.shadowSize,t.shadowSize);
  if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
 scene.fog.far=t.fog;
 birds.forEach((b,i)=>b.visible=i<t.birds);
 foamRings.forEach((r,i)=>r.visible=i<t.foam);
 swimmers.forEach((s,i)=>s.visible=i<t.swim);
 gulls.forEach((g,i)=>g.visible=i<[3,5,9,14][['emergency','low','medium','high'].indexOf(tier)]);
 crabs.forEach((c,i)=>c.visible=i<[2,4,8,14][['emergency','low','medium','high'].indexOf(tier)]);
 clouds.forEach((c,i)=>c.visible=i<[3,4,7,11][['emergency','low','medium','high'].indexOf(tier)]);
 document.querySelectorAll('[data-gfx]').forEach(b=>
  b.classList.toggle('on',b.dataset.gfx===gfxMode));
 const _d=renderDiag();$('gfxCurrent').textContent='Current: '+(gfxMode==='auto'?'Auto — currently ':'')+
  tier[0].toUpperCase()+tier.slice(1)+' · render '+_d.buffer[0]+'×'+_d.buffer[1]+' / CSS '+_d.css[0]+'×'+_d.css[1]+' · DPR '+_d.dpr;
 if(announce)toast('🎚️ Graphics: '+tier.toUpperCase()+(gfxMode==='auto'?' (Auto)':''));
 resize();}
function setGraphics(mode){gfxMode=mode;save.gfx=mode;persist();autoScale=null;
 applyGraphics(mode==='auto'?'medium':mode,true);}
document.querySelectorAll('[data-gfx]').forEach(b=>
 b.addEventListener('click',()=>setGraphics(b.dataset.gfx)));
function paintSens(){
 document.querySelectorAll('[data-looksens]').forEach(b=>
  b.classList.toggle('on',+b.dataset.looksens===lookSens));
 document.querySelectorAll('[data-joysens]').forEach(b=>
  b.classList.toggle('on',+b.dataset.joysens===joySens));}
document.querySelectorAll('[data-looksens]').forEach(b=>
 b.addEventListener('click',()=>{lookSens=+b.dataset.looksens;save.lookSens=lookSens;persist();paintSens();
  toast('👁️ Look sensitivity: '+b.textContent.trim());}));
document.querySelectorAll('[data-joysens]').forEach(b=>
 b.addEventListener('click',()=>{joySens=+b.dataset.joysens;save.joySens=joySens;persist();paintSens();
  toast('🕹️ Joystick sensitivity: '+b.textContent.trim());}));
paintSens();

/* ---------- water style picker (Settings) ---------- */
const WATER_STYLES={
 tropical:{label:'Tropical Turquoise',deep:0x046a8a,shallow:0x3aa79b,reflect:0x9fe8f2,
  sunColor:0xffe0a8,alpha:.97,waveAmp:.85,waveSpeed:.95,foam:.9,spec:1.5,normal:.62,
  caustic:.26,shoreFade:.35,fog:0xc7e6f2,sunPos:[-38,42,-30],sunLight:0xfff1d6,sunI:3.0,
  hemiSky:0xcfeaff,hemiGround:0x1d7a72,hemiI:.72,exposure:1.06,
  horizon:0xd9f3f8,zenith:0x1e6fd9,low:0xbfe6f2,glow:.34},
 deep:{label:'Deep Ocean',deep:0x021e3d,shallow:0x0a4a72,reflect:0x5d84a8,
  sunColor:0xdcecf5,alpha:.96,waveAmp:1.9,waveSpeed:1.25,foam:1.25,spec:1.1,normal:.85,
  caustic:.05,shoreFade:.05,fog:0x7d9db5,sunPos:[-30,55,-38],sunLight:0xf2f6ff,sunI:2.3,
  hemiSky:0xa9c6de,hemiGround:0x0a2e47,hemiI:.8,exposure:1.02,
  horizon:0xcfe0ea,zenith:0x2a5f9e,low:0xa9c8da,glow:.18},
 sunset:{label:'Sunset Golden',deep:0x1d2a5e,shallow:0x7a4a63,reflect:0xff9a4d,
  sunColor:0xffb347,alpha:.9,waveAmp:.65,waveSpeed:.7,foam:.45,spec:2.6,normal:.5,
  caustic:.12,shoreFade:.12,fog:0xd98a63,sunPos:[-52,13,-42],sunLight:0xff9a4d,sunI:2.4,
  hemiSky:0xffc49a,hemiGround:0x4a2c4e,hemiI:.75,exposure:1.08,
  horizon:0xffb36b,zenith:0x4a3a7d,low:0xe88a5e,glow:.85},
 crystal:{label:'Crystal Shallow',deep:0x2aa8b8,shallow:0xa8ecdf,reflect:0xd8f7f2,
  sunColor:0xfff3d0,alpha:.38,waveAmp:.4,waveSpeed:.65,foam:.55,spec:1.7,normal:.3,
  caustic:.95,shoreFade:.55,fog:0xbfe4e2,sunPos:[-34,48,-28],sunLight:0xfff0d0,sunI:2.7,
  hemiSky:0xd8f4ff,hemiGround:0x7ab8a0,hemiI:1.05,exposure:1.16,
  horizon:0xe6f7f2,zenith:0x2f9be8,low:0xcdeef0,glow:.34}};
function applyWater(key,announce){
 const w=WATER_STYLES[key]||WATER_STYLES.tropical;
 save.water=WATER_STYLES[key]?key:'tropical';
 waterU.uDeep.value.set(w.deep);waterU.uShallow.value.set(w.shallow);
 waterU.uSkyReflect.value.set(w.reflect);waterU.uSunColor.value.set(w.sunColor);
 waterU.uAlpha.value=w.alpha;
 if(typeof seabed!=='undefined')seabed.material.color.set(w.deep);waterU.uWaveAmp.value=w.waveAmp;
 waterU.uWaveSpeed.value=w.waveSpeed;waterU.uFoam.value=w.foam;
 waterU.uSpec.value=w.spec;waterU.uNormal.value=w.normal;
 waterU.uCaustic.value=w.caustic;waterU.uShoreFade.value=w.shoreFade;
 const sunDir=new THREE.Vector3(...w.sunPos).normalize();
 waterU.uSun.value.copy(sunDir);
 const su=sky.material.uniforms;
 su.uSun.value.copy(sunDir);su.uHorizon.value.set(w.horizon);
 su.uZenith.value.set(w.zenith);su.uLow.value.set(w.low);
 su.uSunColor.value.set(w.sunColor);su.uSunGlow.value=w.glow;
 scene.fog.color.set(w.fog);water.material.uniforms.uFog.value.set(w.fog);
 sun.position.set(...w.sunPos);sun.color.set(w.sunLight);sun.intensity=w.sunI;
 hemi.color.set(w.hemiSky);hemi.groundColor.set(w.hemiGround);hemi.intensity=w.hemiI;
 renderer.toneMappingExposure=w.exposure;
 envBase={sunI:w.sunI,hemiI:w.hemiI,exposure:w.exposure,fog:w.fog,
  sunLight:w.sunLight,zenith:w.zenith,horizon:w.horizon,low:w.low,
  glow:w.glow,waveAmp:w.waveAmp,foam:w.foam,hemiSky:w.hemiSky,
  hemiGround:w.hemiGround,reflect:w.reflect,sunColor:w.sunColor};
 document.querySelectorAll('[data-water]').forEach(b=>
  b.classList.toggle('on',b.dataset.water===save.water));
 const cur=$('waterCurrent');if(cur)cur.textContent='Current: '+w.label;
 if(announce)toast('🌊 Water: '+w.label);}
function setWater(key){applyWater(key,true);persist();}
document.querySelectorAll('[data-water]').forEach(b=>
 b.addEventListener('click',()=>setWater(b.dataset.water)));

/* ---------- UI helpers ---------- */
let toastTimer=null;
function toast(msg){const t=$('toast');t.textContent=String(msg==null?'':msg).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu,'').replace(/\s{2,}/g,' ').trim();t.className='glass on';
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className='glass',2600);}
let promptTimer=null;
function prompt(msg){const p=$('prompt');clearTimeout(promptTimer);
 if(msg){p.textContent=String(msg==null?'':msg).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu,'').replace(/\s{2,}/g,' ').trim();
  p.className='glass on';
  /* hint brief fade: show ~2.6s, fade out, never blocks the view */
  promptTimer=setTimeout(()=>{p.classList.add('fade');
   promptTimer=setTimeout(()=>{p.className='glass';},580);},2600);}
 else p.className='glass';}
function refreshHUD(){const b=currentBait();
 {const en=Math.round(save.energy==null?100:save.energy);
  const col=en<=20?'#ef4444':en<=45?'#f59e0b':'#4ade80';
  const li=levelInfo();
  const compact=innerWidth<560||innerHeight<520;
  const _hs='Lv.'+li.level+' <span class="xpBar"><i style="width:'+li.pct+'%"></i></span>'+(compact?'':' '+li.xp+'/'+li.need+' XP')+(BETA_MODE&&!compact?'<span class="dot">·</span><b style="color:#f5b84c">BETA</b>':'')+(envWeather==='rain'?'<span class="dot">·</span>Rain':envWeather==='storm'?'<span class="dot">·</span>Storm':'');
  if(refreshHUD._hs!==_hs){refreshHUD._hs=_hs;$('hudStats').innerHTML=_hs;}
  const cr=$('coinRow');if(cr){const ct=fmtCoinsCompact(save.coins);
   if(cr.dataset.v!==ct){cr.dataset.v=ct;cr.innerHTML='<span class="coinDot"></span> '+ct+' coins';
    cr.title=fmtCoins(save.coins)+' coins';}}
  const ef=$('energyFill'),ev=$('energyVal');
  if(ef){ef.style.width=en+'%';ef.style.background=col;}
  if(ev)ev.textContent=en+'%';
  const pn=$('profileName');if(pn)pn.textContent=charChoice().name;
  const qc=$('questCardText');
  if(qc){try{const m=ensureMissions();
   const _defs=m.ids.map(id=>MISSION_POOL.find(x=>x.id===id)).filter(d=>d&&!m.claimed[d.id]);const next=_defs.find(d=>(d.reqLevel||1)<=save.level)||_defs[0];
   qc.textContent=next?next.text+' · '+Math.min(m.prog[next.id]||0,next.goal)+'/'+next.goal
    :'All quests done — nice!';}catch(e){}}}
 const bestKg=save.caught&&save.caught.length?Math.max.apply(null,save.caught.map(f=>f.kg||0)):0;
 if($('statCoins'))$('statCoins').textContent=save.coins.toLocaleString('en-US');
 if($('statRod'))$('statRod').textContent='Lv. '+save.rod;
 if($('statLevel'))$('statLevel').textContent='Lv. '+save.level;
 if($('statBest'))$('statBest').textContent=bestKg?bestKg.toFixed(1)+'kg':'—';
 if(typeof refreshHotbar==='function')refreshHotbar();}
function uiBlocked(){return $('creatorScreen').classList.contains('on')||!!document.querySelector('.modal.on')||!!npcDialogState
 ||$('seasonGate').classList.contains('on')||(showcase.on&&!showcase.hold)||sleeping;}
function openModal(id){
 if(npcDialogState)return false;
 if(id!=='catchModal'&&state!=='idle'){
  toast('🎣 Finish this cast first!');return false;}
 document.querySelectorAll('.modal').forEach(m=>{if(m.id!==id)m.classList.remove('on');});
 if(id!=='aquariumModal')aqView=false;
 if(id!=='boatModal'&&boatView){boatView=false;buildDisplayBoat(save.boat);}
 $(id).classList.add('on');return true;}
function closeModals(){cancelNpcDialog();aqView=false;
 if(boatView){boatView=false;buildDisplayBoat(save.boat);}
 catchCardOpen=false;document.querySelectorAll('.modal').forEach(m=>m.classList.remove('on'));}
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',closeModals));
document.querySelectorAll('.modal').forEach(m=>m.addEventListener('click',e=>{
 if(e.target===m&&m.id!=='catchModal')closeModals();}));

/* Rod Shop and Bait Shop are SEPARATE shops (17 Dec): each POI opens
   only its own stock; tabs inside switch between them. */
let shopView='bait';
function openShop(view){shopView=view==='rod'?'rod':'bait';
 renderShop();openModal('shopModal');}
function renderShop(){
 const isRod=shopView==='rod';
 $('shopTitle').textContent=isRod?'Rod Shop · BETA FREE':'Bait Shop · BETA FREE';
 $('baitSection').style.display=isRod?'none':'';
 $('rodSection').style.display=isRod?'':'none';
 document.querySelectorAll('[data-shopview]').forEach(b=>
  b.classList.toggle('on',b.dataset.shopview===shopView));
 if(!renderShop._tabs){renderShop._tabs=1;
  document.querySelectorAll('[data-shopview]').forEach(b=>
   b.addEventListener('click',()=>{const v=b.dataset.shopview;
   if(v===shopView)return;closeModals();
   showNpcDialog(v==='rod'?'rodTent':'baitTent',()=>openShop(v));}));}
 $('shopCoins').innerHTML=(BETA_MODE?'<b style="color:#f59e0b">BETA — everything FREE</b> · ':'')+
  'Your coins: <b>🪙 '+fmtCoins(save.coins)+'</b> <small>('+coinsUSDLabel(save.coins)+' · '+USD_CONVERSION_LABEL+')</small> · Equipped bait: <b>'+
  baitThumbHTML(currentBait().key)+' '+currentBait().name+'</b>';
 $('baitList').innerHTML=BAITS.map(b=>{
  const count=BETA_MODE?'∞':(b.key==='worm'?'∞':(save.bait[b.key]||0));
  const equipped=save.baitEquipped===b.key;
  return '<div class="row"><div><b>'+baitThumbHTML(b.key)+' '+b.name+' <small style="display:inline">× '+count+'</small></b>'+
   '<small>'+b.desc+'</small></div><span style="display:flex;gap:6px">'+
   (equipped?'<button class="buy" data-tut="bait" style="background:#22c55e;color:#fff">Equipped</button>'
    :'<button class="buy" data-equip="'+b.key+'">Equip</button>')+
   '<button class="buy" data-bait="'+b.key+'">'+(BETA_MODE?'FREE':'🪙 '+fmtCoins(b.price))+'</button></span></div>';}).join('');
 document.querySelectorAll('[data-bait]').forEach(btn=>btn.addEventListener('click',()=>{
  const b=BAITS.find(x=>x.key===btn.dataset.bait);
  if(BETA_MODE||save.coins>=b.price){if(!BETA_MODE)save.coins-=b.price;
   save.bait[b.key]=BETA_MODE?999:(save.bait[b.key]||0)+b.pack;
   save.baitEquipped=b.key;persist();paintBait();refreshHUD();renderShop();sfx.coin();tutorialEvent('bait');
   toast(b.name+(BETA_MODE?' equipped — BETA FREE ×∞':' ×'+b.pack+' bought & equipped!'));}}));
 document.querySelectorAll('[data-equip]').forEach(btn=>btn.addEventListener('click',()=>{
  if(!BETA_MODE&&btn.dataset.equip!=='worm'&&!(save.bait[btn.dataset.equip]>0)){
   toast('🪱 No stock — buy this bait first');return;}
  save.baitEquipped=btn.dataset.equip;if(BETA_MODE)save.bait[save.baitEquipped]=999;persist();paintBait();refreshHUD();renderShop();tutorialEvent('bait');
  toast(currentBait().name+' equipped');}));
 $('rodList').innerHTML=RODS.map(r=>{const un=rodUnlocked(r);
  return '<div class="row"'+(un?'':' style="opacity:.55"')+'><div><b>'+rodThumbHTML(r.tier)+' '+r.name+
   (un?'':' 🔒')+'</b><small>'+(ROD_TEMP_UNLOCK_ALL?'TEMP unlocked (normally Lv.'+r.reqLevel+')':'Requires Level '+r.reqLevel)+' · Power x'+r.power+' - Reel x'+r.reel+
   ' - Luck +'+Math.round(r.luck*100)+'% · Specialist: '+r.spec+
   ' +'+Math.round(r.specBonus*100)+'% chance, matched reel lighter'+
   (r.tier===5?' + Boss':'')+'</small></div>'+
   (save.rod===r.tier?'<button class="buy" data-tut="rod" style="background:#22c55e;color:#fff">Equipped</button>'
    :un?'<button class="buy" data-rod="'+r.tier+'">'+(BETA_MODE?'FREE · Equip':'🪙 '+fmtCoins(r.price))+'</button>'
    :'<button class="buy" data-rod-locked="'+r.tier+'" style="background:#475569;color:#e2e8f0">🔒 Lv.'+r.reqLevel+'</button>')+'</div>';}).join('');
 document.querySelectorAll('[data-rod-locked]').forEach(b=>b.addEventListener('click',()=>{
  const r=RODS[+b.dataset.rodLocked-1];
  toast('🔒 '+r.name+' unlocks at Level '+r.reqLevel+' — you are Lv.'+save.level+
   ' ('+Math.floor(save.xp)+'/'+xpNeed(save.level)+' XP)');}));
 document.querySelectorAll('[data-rod]').forEach(b=>b.addEventListener('click',()=>{
  const r=RODS[+b.dataset.rod-1];
  if(!rodUnlocked(r)){toast('🔒 '+r.name+' unlocks at Level '+r.reqLevel);return;}
  if(BETA_MODE||save.ownedRods.includes(r.tier)||save.coins>=r.price){
   if(!BETA_MODE&&!save.ownedRods.includes(r.tier))save.coins-=r.price;
   if(!save.ownedRods.includes(r.tier))save.ownedRods.push(r.tier);save.rod=r.tier;
   save.rodEquipped=true;persist();paintRod();applyRodEquip();refreshHUD();renderShop();sfx.coin();
   toast(r.name+' equipped'+(BETA_MODE?' — BETA FREE':'!'));tutorialEvent('rod');}}));
 document.querySelectorAll('[data-tut]').forEach(b=>b.addEventListener('click',()=>tutorialEvent(b.dataset.tut)));}
/* boat shop */
function renderBoatShop(){
 $('boatCoins').innerHTML=(BETA_MODE?'<b style="color:#f59e0b">BETA — all boats FREE</b> · ':'')+
  'Your coins: <b>🪙 '+fmtCoins(save.coins)+'</b> <small>('+coinsUSDLabel(save.coins)+')</small> · Current: <b>'+
  currentBoat().emoji+' '+currentBoat().name+'</b> · tap a boat to preview it at the Boat Yard';
 $('boatList').innerHTML=BOATS.map(b=>{
  return '<div class="row'+(boatPreviewTier===b.tier?' previewSel':'')+
   '" data-preview="'+b.tier+'"><div><b>'+b.emoji+' '+b.name+
   ' <span style="color:'+(BOAT_RARITY_COLOR[b.rarity]||'#fff')+'">'+b.rarity+'</span>'+
   (boatPreviewTier===b.tier?' 👁️':'')+'</b><small>'+b.desc+'</small></div>'+
   (save.boat===b.tier?'<button class="buy" data-tut="boat" style="background:#22c55e;color:#fff">Sailing</button>'
    :'<button class="buy" data-boat="'+b.tier+'">'+(BETA_MODE?'FREE · Sail':'🪙 '+fmtCoins(b.price))+'</button>')+'</div>';}).join('');
 document.querySelectorAll('[data-preview]').forEach(row=>
  row.addEventListener('click',e=>{
   if(e.target.closest('[data-boat]'))return;
   boatPreviewTier=+row.dataset.preview;buildDisplayBoat(boatPreviewTier);
   renderBoatShop();toast('👁️ Preview: '+BOATS[boatPreviewTier-1].name+
    ' — exact in-game model');}));
 document.querySelectorAll('[data-boat]').forEach(btn=>btn.addEventListener('click',()=>{
  const b=BOATS[+btn.dataset.boat-1];
  if(BETA_MODE||save.ownedBoats.includes(b.tier)||save.coins>=b.price){
   if(!BETA_MODE&&!save.ownedBoats.includes(b.tier))save.coins-=b.price;
   if(!save.ownedBoats.includes(b.tier))save.ownedBoats.push(b.tier);save.boat=b.tier;
   boatPreviewTier=b.tier;persist();boatDrive.spawned=true;buildBoat();
   buildDisplayBoat(b.tier);if(boat)boat.visible=true;refreshHUD();renderBoatShop();sfx.coin();
   toast(b.emoji+' '+b.name+' launched'+(BETA_MODE?' — BETA FREE':' at the beach!'));tutorialEvent('boat');}}));
 document.querySelectorAll('[data-tut]').forEach(b=>b.addEventListener('click',()=>tutorialEvent(b.dataset.tut)));}
/* ===== Fishdex (Wyven style): per-island collection, silhouettes + ? for
   undiscovered, coloured 3D thumb + name/best/count for discovered ===== */
const FISHDEX_ISLANDS=[
 {key:'home',name:'🏖️ Home Island',hint:'Beach · Pier · Open sea',match:sp=>!sp.spots||sp.spots.some(x=>['beach','dock','boat'].includes(x))},
 {key:'coral',name:'🪸 Coral Island',hint:'Reef fish · Lv.5',match:sp=>!!(sp.spots&&sp.spots.includes('coral'))},
 {key:'deep',name:'🗼 Deep Sea Island',hint:'Rocky lighthouse isle · Lv.11',match:sp=>!!(sp.spots&&sp.spots.includes('deep'))},
 {key:'golden',name:'👑 Golden Island',hint:'Luxury resort · Lv.21',match:sp=>!!(sp.spots&&sp.spots.includes('golden'))},
 {key:'boss',name:'⚠️ BOSS Event',hint:'Limited event window · deep water only',match:sp=>!!sp.boss}];
function fishdexData(){
 const byKey=ensureDex();
 const sections=FISHDEX_ISLANDS.map(isl=>{
  const list=ALL_FISH().filter(sp=>isl.key==='boss'?sp.boss:(!sp.boss&&isl.match(sp)))
   .slice().sort((a,b)=>(RARITY_RANK[a.rarity]-RARITY_RANK[b.rarity])||a.name.localeCompare(b.name));
  const found=list.filter(sp=>byKey[sp.key]).length;
  return{key:isl.key,name:isl.name,hint:isl.hint,list,found,total:list.length,
   pct:list.length?Math.round(found/list.length*100):0};});
 const ci=collectionInfo();
 return{byKey,sections,owned:ci.owned,total:ci.total,
  pct:ci.total?Math.round(ci.owned/ci.total*100):0};}
function renderGallery(){
 const fd=fishdexData();
 const head='<div class="dexHead"><div class="dexHeadTop"><span>📖 FISHDEX</span>'+
  '<b>'+fd.owned+'/'+fd.total+' species · '+fd.pct+'%</b></div>'+
  '<div class="dexBar"><i style="width:'+fd.pct+'%"></i></div>'+
  '<small>38 species + 2 Boss = 40 unique · island sections overlap (fish live at multiple islands)<br>💵 Collection value <b style="color:#4ade80">'+
  formatUSD((save.caught||[]).reduce((sum,f)=>sum+fishUSDValue(f),0))+
  '</b> · '+USD_CONVERSION_LABEL+'<br>Dark silhouette + ? = not caught yet. '+
  'Catch it to reveal its colours!</small></div>';
 const sections=fd.sections.map(sec=>
  '<div class="dexIsland"><div class="dexIslTop"><b>'+sec.name+'</b>'+
  '<span>'+sec.found+'/'+sec.total+' · '+sec.pct+'%</span></div>'+
  '<div class="dexBar sm"><i style="width:'+sec.pct+'%"></i></div>'+
  '<small class="dexHint">'+sec.hint+'</small><div class="dexGrid">'+
  sec.list.map(sp=>{const d=fd.byKey[sp.key],found=!!d;
   const url=fishThumbURL(sp);
   const img=url?'<img class="dexFish'+(found?'':' sil')+'" alt="" src="'+url+'">':
    '<span class="dexFishFallback'+(found?'':' sil')+'">🐟</span>';
   const cond=[sp.night?'🌙 night':'',sp.rain?'🌧️ rain':''].filter(Boolean).join(' · ');
   return '<div class="dexCard tier-'+sp.rarity+(found?' found':' locked')+'">'+
    '<div class="dexImgWrap">'+img+(found?'':'<span class="dexQ">?</span>')+'</div>'+
    '<b class="dexName">'+(found?sp.name.replace(/^(👑|🦑) /,''):'???')+'</b>'+
    '<span class="rarity r-'+sp.rarity+'">'+(sp.boss?'BOSS':sp.rarity.toUpperCase())+'</span>'+
    '<small>'+(found?('×'+d.count+' caught · best '+d.best.toFixed(1)+' kg')
      :('Not discovered'+(cond?' · '+cond:'')))+'</small></div>';}).join('')+
  '</div></div>').join('');
 const recent=(save.caught||[]).slice().reverse().slice(0,8);
 const recentHtml=recent.length?'<h3 class="dexRecentH">🎣 Recent catches</h3>'+
  recent.map(f=>'<div class="row"><div><b>'+fishIconHTML(f)+' '+f.name+'</b>'+
   '<small><span class="rarity r-'+f.rarity+'">'+f.rarity.toUpperCase()+'</span> · '+
   f.kg+' kg · mock-NFT #'+f.token+'</small></div><b>🪙 '+fmtCoins(f.coins)+
   '<br><span style="color:#4ade80">'+fishUSDLabel(f)+'</span></b></div>').join(''):
  '<p style="text-align:center">No fish yet — cast your first line! 🎣</p>';
 $('galleryList').innerHTML=head+sections+recentHtml;}
/* Fish Market (all islands): sell fish for coins ONLY (Tuan 20 Dec 2026).
   Price = agreed baseValue (repo packages/shared) scaled by weight via
   fishCoinValue. Coin<->ETH/USD exchange lives ONLY at Coral Market
   (renderExchange below), still simulation/mock. */
function fishSellPrice(f){if(f&&isFinite(f.sellValue))return Math.max(0,Math.round(f.sellValue));return fishCoinValue(f);}
function sellFishAt(list,index){
 if(!Array.isArray(list)||index<0||index>=list.length)return null;
 const fish=list[index],price=fishSellPrice(fish);
 list.splice(index,1);return{fish,price};}
function sellAllFish(list){
 if(!Array.isArray(list)||!list.length)return{count:0,total:0};
 let total=0;const count=list.length;
 list.forEach(f=>{total+=fishSellPrice(f);});
 list.length=0;return{count,total};}
function renderMarket(){
 ensureDex(); /* migrate discovery before any sale can empty caught */
 const list=save.caught||[];
 list.forEach((f,i)=>{if(!f.id)f.id='c'+i+'-'+Math.random().toString(36).slice(2,8);});
 const total=list.reduce((sum,f)=>sum+fishSellPrice(f),0);
 $('marketList').innerHTML=
  '<div class="exPanel"><div class="exBal" style="grid-template-columns:1fr 1fr">'+
  '<div><small>Your coins</small><b>🪙 '+fmtCoins(save.coins)+'</b></div>'+
  '<div><small>Fish to sell</small><b>'+list.length+' fish · 🪙 '+fmtCoins(total)+'</b></div></div>'+
  (list.length?'<button class="buy" id="sellAllBtn" style="width:100%">Sell All · +🪙 '+fmtCoins(total)+'</button>':'')+
  '<p class="foot" style="text-align:center">Price = agreed base value scaled by weight. Heavier fish, more coins.</p></div>'+
  (list.length?list.slice().reverse().map(f=>{
   const idx=list.indexOf(f),price=fishSellPrice(f);
   return '<div class="row"><div><b>'+fishIconHTML(f)+' '+f.name+'</b><small><span class="rarity r-'+
    f.rarity+'">'+String(f.rarity).toUpperCase()+'</span> · '+f.kg+' kg</small></div>'+
    '<button class="buy" data-sell="'+idx+'">Sell · 🪙 '+fmtCoins(price)+'</button></div>';}).join('')
   :'<p style="text-align:center">No fish to sell yet — catch some first! 🎣</p>');
 document.querySelectorAll('[data-sell]').forEach(b=>b.addEventListener('click',()=>{
  const r=sellFishAt(save.caught,+b.dataset.sell);
  if(!r){renderMarket();return;}
  save.coins+=r.price;save.best+=r.price;persist();refreshHUD();renderMarket();sfx.coin();
  toast('🏪 Sold '+r.fish.name+' · +🪙 '+fmtCoins(r.price));tutorialEvent('sell');}));
 const allEl=$('sellAllBtn');
 if(allEl)allEl.addEventListener('click',()=>{
  const r=sellAllFish(save.caught);
  if(!r.count)return;
  save.coins+=r.total;save.best+=r.total;persist();refreshHUD();renderMarket();sfx.coin();
  toast('🏪 Sold '+r.count+' fish · +🪙 '+fmtCoins(r.total));tutorialEvent('sell');});}
/* Coral Market ONLY: coin <-> USD <-> ETH exchange SIMULATION.
   Mock ETH rate for simulation only -- not a live price, no real
   payout. Fixed game conversion stays 100,000 coins = $1. */
const ETH_USD_MOCK=3000;
let marketDir='coins2eth',marketAmt='';
function marketQuote(){
 const raw=parseFloat(marketAmt)||0;
 if(marketDir==='coins2eth'){const amt=Math.floor(raw); /* whole coins only: fractional amt deducted floor() but credited full ETH = free mint */
  const usd=amt/COINS_PER_USD;
  return{amt,usd,eth:usd/ETH_USD_MOCK,ok:amt>=1&&amt<=save.coins};}
 const usd=raw*ETH_USD_MOCK,coins=Math.floor(usd*COINS_PER_USD);
 return{amt:raw,usd,coins,ok:raw>0&&raw<=(save.mockETH||0)&&coins>=1};}
function renderExchange(){
 if(!marketUnlocked(save)){
  $('exchangeList').innerHTML='<div class="exPanel" style="text-align:center;padding:22px 14px">'+
   '<div style="font-size:40px">🔒</div><h3>Coral Market terkunci</h3>'+
   '<p>Tukar coin ke ETH terbuka di <b>Lv.20</b> (kamu Lv.'+save.level+').<br>'+
   'Coral Island sudah terbuka Lv.5 — lanjut mancing + quest sampai Lv.20.</p>'+
   '<p class="foot"><b>SIMULATION ONLY</b> — mock ETH, bukan ETH asli.</p></div>';
  return;}
 const q=marketQuote(),mockETH=save.mockETH||0;
 const quoteTxt=marketDir==='coins2eth'
  ?fmtCoins(q.amt)+' coins = <b>'+formatUSD(q.usd)+'</b> = <b>'+q.eth.toFixed(6)+' ETH</b>'
  :q.amt.toFixed(6)+' ETH = <b>'+formatUSD(q.usd)+'</b> = <b>'+fmtCoins(q.coins)+' coins</b>';
 $('exchangeList').innerHTML=
  '<div class="exPanel"><div class="exBal">'+
  '<div><small>Coins</small><b>🪙 '+fmtCoins(save.coins)+'</b></div>'+
  '<div><small>USD value</small><b>'+formatUSD(save.coins/COINS_PER_USD)+'</b></div>'+
  '<div><small>Mock ETH</small><b>'+mockETH.toFixed(6)+' ETH</b></div></div>'+
  '<div class="exDir"><button class="gfxOpt'+(marketDir==='coins2eth'?' on':'')+'" data-exdir="coins2eth">Coins → ETH</button>'+
  '<button class="gfxOpt'+(marketDir==='eth2coins'?' on':'')+'" data-exdir="eth2coins">ETH → Coins</button></div>'+
  '<div class="exRow"><input id="exAmt" type="number" min="0" step="any" inputmode="decimal" '+
  'placeholder="'+(marketDir==='coins2eth'?'Coins amount':'ETH amount')+'" value="'+marketAmt+'">'+
  '<button class="buy" id="exGo"'+(q.ok?'':' disabled')+'>Simulate Exchange</button></div>'+
  (marketDir==='coins2eth'?'<div class="exPresets">'+[10000,50000,100000,500000].map(v=>
   '<button class="gfxOpt" data-expreset="'+v+'">'+fmtCoins(v)+'</button>').join('')+
   '<button class="gfxOpt" data-expreset="all">All</button></div>':'')+
  '<p class="exQuote">'+quoteTxt+'</p>'+
  '<p class="foot" style="text-align:center"><b>Simulation only.</b> Rate: 100,000 coins = $1 · 1 ETH = $'+
  fmtCoins(ETH_USD_MOCK)+' (mock). No real ETH, USD or payout yet.</p></div>'+
  '<p class="foot" style="text-align:center">Sell fish for coins at any Fish Market. '+
  'Real exchange arrives with the Web3 phase.</p>';
 document.querySelectorAll('[data-exdir]').forEach(b=>b.addEventListener('click',()=>{
  marketDir=b.dataset.exdir;marketAmt='';renderExchange();}));
 document.querySelectorAll('[data-expreset]').forEach(b=>b.addEventListener('click',()=>{
  marketAmt=b.dataset.expreset==='all'?String(Math.floor(save.coins)):b.dataset.expreset;
  renderExchange();}));
 const amtEl=$('exAmt');
 if(amtEl)amtEl.addEventListener('input',()=>{marketAmt=amtEl.value;
  const qq=marketQuote(),go=$('exGo');
  document.querySelector('.exQuote').innerHTML=marketDir==='coins2eth'
   ?fmtCoins(qq.amt)+' coins = <b>'+formatUSD(qq.usd)+'</b> = <b>'+qq.eth.toFixed(6)+' ETH</b>'
   :qq.amt.toFixed(6)+' ETH = <b>'+formatUSD(qq.usd)+'</b> = <b>'+fmtCoins(qq.coins)+' coins</b>';
  if(go)go.disabled=!qq.ok;});
 const goEl=$('exGo');
 if(goEl)goEl.addEventListener('click',()=>{
  if(!marketUnlocked(save)){renderExchange();toast('🔒 Coral Market terbuka di Lv.20');return;}const qq=marketQuote();if(!qq.ok){toast('🏪 Enter a valid amount within your balance');return;}
  if(marketDir==='coins2eth'){save.coins-=Math.floor(qq.amt);
   save.mockETH=(save.mockETH||0)+qq.eth;
   toast('🏪 Simulation: '+fmtCoins(qq.amt)+' coins → '+qq.eth.toFixed(6)+' mock ETH');}
  else{save.mockETH=(save.mockETH||0)-qq.amt;
   save.coins+=Math.floor(qq.coins);
   toast('🏪 Simulation: '+qq.amt.toFixed(6)+' mock ETH → '+fmtCoins(qq.coins)+' coins');}
  marketAmt='';persist();refreshHUD();renderExchange();sfx.coin();if(marketDir==='coins2eth')tutorialEvent('exchange');});}
/* leaderboard */
function renderBoard(){
 const rows=RIVALS.map(r=>({name:r[0],score:r[1]}));
 rows.push({name:'⭐ You',score:save.best,me:true});
 rows.sort((a,b)=>b.score-a.score);
 $('boardList').innerHTML=rows.map((r,i)=>
  '<div class="lbRow'+(r.me?' me':'')+'"><span>'+(i+1)+'. '+r.name+'</span><span>'+
  r.score+' pts</span></div>').join('')+
  '<p class="foot" style="text-align:center">Score = total coin value of all your catches.</p>';}

/* wallet read-only */
async function connectWallet(){
 if(window.ethereum&&window.ethereum.request){
  try{const acc=await window.ethereum.request({method:'eth_requestAccounts'});
   if(acc&&acc[0]){save.wallet=acc[0];persist();
    $('walletBtn').textContent=acc[0].slice(0,6)+'…'+acc[0].slice(-4);
    toast('👛 Wallet connected (read-only)');return;}}
  catch(e){toast('Wallet connection cancelled');return;}}
 toast('👛 No wallet found — guest mode is fine for v1');}
$('walletBtn').addEventListener('click',connectWallet);
/* Token CA section on the start menu (replaces the old icon dock) */
(function(){
 const addr=$('tokenCaAddr'),copy=$('tokenCaCopy');
 if(!addr||!copy)return;
 if(TOKEN_CA){addr.textContent=TOKEN_CA;addr.title=TOKEN_CA;copy.disabled=false;}
 else{addr.textContent='Coming Soon';copy.disabled=true;}
 copy.addEventListener('click',async()=>{
  if(!TOKEN_CA)return;
  let ok=false;
  try{await navigator.clipboard.writeText(TOKEN_CA);ok=true;}
  catch(e){const ta=document.createElement('textarea');ta.value=TOKEN_CA;
   ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);
   ta.select();try{ok=document.execCommand('copy');}catch(_){}ta.remove();}
  const orig=copy.innerHTML;copy.textContent=ok?'✓':'!';
  copy.setAttribute('aria-label',ok?'Copied':'Copy failed');
  setTimeout(()=>{copy.innerHTML=orig;copy.setAttribute('aria-label','Copy token contract address');},1600);
  toast(ok?'Token CA copied':'Copy failed — long-press the address');});
})();
if(save.wallet)$('walletBtn').textContent=save.wallet.slice(0,6)+'…'+save.wallet.slice(-4);

/* sound setting */
function syncSound(){const st=$('soundToggle');
 if(st)st.textContent=!save.sound?'Sound: Off (muted)':(save.volume<=0?'Sound: On (volume 0)':'Sound: On');
 const vs=$('volumeSlider');if(vs)vs.value=Math.round(clamp(save.volume==null?.7:save.volume,0,1)*100);
 if(masterGain&&AC)masterGain.gain.setTargetAtTime(save.sound?clamp(save.volume,0,1):0,AC.currentTime,.03);}
$('soundToggle').addEventListener('click',()=>{save.sound=!save.sound;persist();
 if(save.sound){startAmbience();}else if(AC&&AC.suspend){AC.suspend();}
 syncSound();if(save.sound)sfx.coin();});
$('volumeSlider').addEventListener('input',e=>{save.volume=e.target.value/100;
 if(save.volume>0&&!save.sound)save.sound=true;
 persist();if(save.sound)startAmbience();syncSound();});
syncSound();

[['galleryBtn','galleryModal',renderGallery],['startGallery','galleryModal',renderGallery],
 ['boardBtn','boardModal',renderBoard],['startBoard','boardModal',renderBoard],
 ['settingsBtn','settingsModal',null],['startSettings','settingsModal',null]
].forEach(([btn,modal,fn])=>{const el=$(btn);if(el)el.addEventListener('click',()=>{
 if(fn)fn();openModal(modal);});});
[['shopBtn',()=>showNpcDialog(shopView==='rod'?'rodTent':'baitTent',()=>openShop(shopView))],
 ['startShop',()=>showNpcDialog(shopView==='rod'?'rodTent':'baitTent',()=>openShop(shopView))],
 ['boatBtn',()=>showNpcDialog('boatTent',openBoatShop)],
 ['startBoat',()=>showNpcDialog('boatTent',openBoatShop)],
 ['marketBtn',()=>showNpcDialog('market',()=>{renderMarket();openModal('marketModal');})],
 ['startMarket',()=>showNpcDialog('market',()=>{renderMarket();openModal('marketModal');})]
].forEach(([btn,fn])=>{const el=$(btn);if(el)el.addEventListener('click',fn);});


/* ===== v4 systems: spots, missions, environment, movement, cameras ===== */
let charHeading=0,travelAnim=null,walkPhase=0,moveSpeedNow=0;
let povYaw=0,povPitch=-.06,sleeping=false;
const joyVec={x:0,y:0,mag:0};
const keyVec={x:0,y:0,mag:0}; /* WASD/arrows feed the same movement path as joystick */
/* analog shaping: radial deadzone + expo curve so small tilts = slow precise
   steps, full tilt = run. Direction stays EXACTLY where the thumb points. */
let lookSens=save.lookSens||1,joySens=save.joySens||1;
const JOY_DZ=.07;
function joyShaped(){
 /* 1:1 analog: direction exactly where thumb points, magnitude LINEAR
    with tilt (no expo curve distorting speed feel) */
 const kbMag=Math.hypot(keyVec.x,keyVec.y);
 let vx=joyVec.x+keyVec.x,vy=joyVec.y+keyVec.y;
 let vmag=Math.hypot(vx,vy);if(vmag>1){vx/=vmag;vy/=vmag;vmag=1;}
 /* stick sensitivity applies to the thumb stick only, not WASD */
 const m=Math.min(1,kbMag>.01?vmag:vmag*joySens);
 if(m<=JOY_DZ||vmag<.001)return{x:0,y:0,mag:0};
 const mag=(m-JOY_DZ)/(1-JOY_DZ);
 const ux=vx/vmag,uy=vy/vmag;
 return{x:ux*mag,y:uy*mag,mag};}
const moveVel={x:0,z:0};let charGroundY=null; /* damped ground Y: smooth slope glide */ /* smoothed velocity (acceleration, no instant jumps) */
let camMode=save.camMode||'far';
const CAM_MODES=[['far','📷 Far'],['third','🎥 Third-person'],['pov','👁️ POV']];
function shoreZ(x){return 4+Math.sin(x*.045)*1.8+Math.cos(x*.013)*1.2;}
function onPier(x,z){/* real footprint: main planks 3.4 wide z1.9-26.5,
   end platform 5.2 wide z24.8-28.0 -- the wide end used to fall
   outside the old 1.85 collision and the character sank through it */
 return (Math.abs(x)<1.7&&z>1&&z<26.6)||(Math.abs(x)<2.6&&z>=24.7&&z<28.05);}
/* Wading: walk into the shallow sea (to reach the boat). Water surface is
   y=0; depth = how far the seabed sits below it. Wade up to chest depth
   (WADE_MAX), slower the deeper it gets; beyond that is deep water and
   movement is blocked (no swimming) with a prompt. */
const WADE_MAX=1.15;
function waterDepthAt(x,z){
 for(const isl of ISLANDS)if(islandDist(isl,x,z)<isl.r+12)
  return Math.max(0,-islandHeight(isl,x,z));
 return Math.max(0,-sandHeight(x,z));}
function isWading(x,z){return !boatDrive.on&&!onPier(x,z)&&!onDeckSurface(x,z)&&!onBoatDeck(x,z)&&
 waterDepthAt(x,z)>.12;}
let deepBlockAt=0;
function deepBlockNotify(){
 const now=performance.now();if(now-deepBlockAt<2600)return;deepBlockAt=now;
 prompt('🌊 Too deep to wade — JUMP onto your boat or use the pier');}
function onBoatDeck(x,z){if(!boat)return false;
 const dx=x-boat.position.x,dz=z-boat.position.z,h=boatDrive.heading;
 const lx=dx*Math.cos(h)-dz*Math.sin(h),lz=dx*Math.sin(h)+dz*Math.cos(h);
 return (lx/2.1)*(lx/2.1)+(lz/4.3)*(lz/4.3)<1;}
function groundY(x,z){
 if(boatDrive.on)return charGroup.position.y; /* soles already on deck */
 /* MAX of every candidate surface: early returns let a lower surface
    (sand/pier) win under a higher visual mesh (apron ring, plaza,
    paths) and the character sank through it. Highest walkable top
    under the feet always wins. */
 let best=-.85; /* swim height in deep water */
 for(const isl of ISLANDS){
  if(onIslandDock(isl,x,z))best=Math.max(best,1.21,islandHeight(isl,x,z));
  if(islandDist(isl,x,z)<isl.r+10){
   const vy=v5SurfaceY(isl,x,z);if(vy!=null)best=Math.max(best,vy);
   let y=islandHeight(isl,x,z);
   if(Math.abs(z-isl.dockZ)<2.4&&x>isl.dockX&&x<isl.x-isl.r+7){
    const k=clamp((x-(isl.x-isl.r+1.8))/5.2,0,1);
    y=Math.max(y,1.21*(1-k)+y*k);}
   best=Math.max(best,y);}}
 const dy=deckSurfaceAt(x,z);if(dy!=null)best=Math.max(best,dy);
 if(Math.abs(x)<1.95&&z>2.92&&z<5.4) /* plaza -> pier ramp */
  best=Math.max(best,1.84+(1.21-1.84)*clamp((z-2.92)/2.48,0,1));
 if(onPier(x,z))best=Math.max(best,1.21);
 if(onBoatDeck(x,z)){const dx=x-boat.position.x,dz=z-boat.position.z,h=boatDrive.heading;
  best=Math.max(best,deckSurfaceY(dx*Math.cos(h)-dz*Math.sin(h),dx*Math.sin(h)+dz*Math.cos(h)));}
 const sy=sandHeight(x,z);
 /* windmill stone stair step tops: sand+.27 (mesh top), register +.28 */
 if(Math.abs(x)<1.55&&z<-11.6&&z>-19.4)best=Math.max(best,sy+.28);
 return Math.max(best,sy);}
function spotPos(key){
 if(key==='dock')return new THREE.Vector3(0,1.21,24.6);
 const islS=islandByKey(key);
 if(islS)return new THREE.Vector3(islS.dockX,1.21,islS.dockZ);
 if(key==='boat')return new THREE.Vector3(-10,2.35,16.8);
 return new THREE.Vector3(-3.6,1.84,.8);}
function placeAtSpot(key,instant){
 currentSpot=key;save.spot=key;persist();
 if(key==='boat'&&boat&&!boatDrive.on){boatDrive.spawned=true;boat.visible=true;
  boatDrive.x=-7.2;boatDrive.z=shoreZ(-7.2)+6.8;boatDrive.heading=.55;
  boat.position.x=-7.2;boat.position.z=boatDrive.z;boat.rotation.y=.55;}
 const p=spotPos(key);
 if(instant){charGroup.position.copy(p);travelAnim=null;}
 else travelAnim={t:0,from:charGroup.position.clone(),to:p};
 charHeading=key==='boat'?.55:islandByKey(key)?-Math.PI/2:0;
 povYaw=charHeading;povPitch=-.06;
 charGroup.rotation.y=charHeading;
 refreshHUD();}
function travelTo(key){
 const islT=islandByKey(key);
 if(islT){closeModals();
  toast((islandUnlocked(islT)?'':'🔒 ')+islT.emoji+' '+islT.name+(islandUnlocked(islT)?' is boat-only: board your boat and follow the buoys + compass':' locked — needs '+islandGateText(islT)+' (you Lv.'+save.level+')'));
  prompt('🧭 Sail to '+islT.name+' — follow the buoys + compass');return;}
 if(boatDrive.on){toast('⚓ Jump ashore first — stop near shore, then JUMP');return;}
 if(state!=='idle'){toast('🎣 Finish this cast first!');return;}
 closeModals();placeAtSpot(key,false);
 const sp=spotCfg();toast('📍 Traveling to '+sp.name+'…');
 prompt(sp.name+' — '+sp.desc);sfx.splash();}
function renderSpots(){
 $('spotList').innerHTML=SPOTS.map(sp=>
  '<div class="row"><div><b>'+sp.name+'</b><small>'+sp.desc+'</small></div>'+
  (currentSpot===sp.key?'<span class="buy" style="background:#22c55e;color:#fff">You are here</span>'
   :'<button class="buy" data-spot="'+sp.key+'">'+(islandByKey(sp.key)?'🧭 Sail there':'Travel')+'</button>')+'</div>').join('')+
  '<p class="foot" style="text-align:center">🗺️ Map: 🏖️ Home Island here · 🪸 Coral NE (Lv.5) · 🗼 Deep Sea NW (Lv.11) · 👑 Golden far N (Lv.21) — outer islands boat-only, follow the buoys + compass.</p>';
 document.querySelectorAll('[data-spot]').forEach(b=>
  b.addEventListener('click',()=>travelTo(b.dataset.spot)));}
const NPC_LINES=[
 '🧓 Pak Tua: "Rain fish bite faster, kid. Storm fish are legends!"',
 '🧓 Pak Tua: "Night fish glow. Bring a good bait after dark."',
 '🧓 Pak Tua: "Grouper hides under the pier. Tuna runs in open sea."',
 '🧓 Pak Tua: "Finish my missions, claim coins, upgrade that rod!"'];
const WARUNG_MENU=[
 {name:'Kopi Tubruk',desc:'Strong beach coffee',price:5,energy:25},
 {name:'Mie Goreng',desc:'Fried noodles with egg',price:12,energy:55},
 {name:'Ikan Bakar',desc:'Grilled fish, rice and sambal',price:25,energy:100}];
function cookFish(idx){
 const f=(save.caught||[])[idx];if(!f)return;
 if((save.energy==null?100:save.energy)>=99){toast('⚡ Energy already full — fish not cooked');return;}
 save.caught.splice(idx,1);save.cooked=(save.cooked||0)+1;
 const energy=Math.min(100,Math.round(20+(f.kg||1)*4+({Common:0,Uncommon:5,Rare:10,Epic:20,Legendary:35}[f.rarity]||0)));
 save.energy=clamp((save.energy==null?100:save.energy)+energy,0,100);
 const luck={Common:.05,Uncommon:.075,Rare:.1,Epic:.15,Legendary:.25}[f.rarity]||.05;
 save.buff={luck,coins:(f.rarity==='Epic'||f.rarity==='Legendary')?.2:0,
  until:Date.now()+10*60*1000,label:f.name};
 persist();refreshHUD();renderWarung();refreshAquarium();sfx.coin();
 toast('🍳 Cooked '+f.name+' · ⚡+'+energy+' · 🍀 +'+Math.round(luck*100)+'% luck 10 min'+
  (save.buff.coins?' · 🪙 +20% coins':''));}
function renderWarung(){
 $('warungInfo').innerHTML=(BETA_MODE?'<b style="color:#f59e0b">BETA — all food FREE</b> · ':'')+
  '<b>'+fmtCoins(save.coins)+'</b> coins ('+coinsUSDLabel(save.coins)+') · energy <b>'+
  Math.round(save.energy==null?100:save.energy)+'%</b>';
 $('warungList').innerHTML=WARUNG_MENU.map((m,i)=>{
  return '<div class="row"><div><b>'+m.name+'</b><small>'+m.desc+' · +'+m.energy+
   ' energy</small></div><button class="buy" data-food="'+i+'">'+
   (BETA_MODE?'FREE · Eat':fmtCoins(m.price)+' coins')+'</button></div>';}).join('');
 const cookEl=$('cookList');
 if(cookEl){const list=(save.caught||[]).map((f,i)=>({f,i})).slice(-6).reverse();
  const bf=activeBuff();
  cookEl.innerHTML=(bf?'<p style="text-align:center;color:#a7f3d0;font-weight:900">🍀 Buff active: +'+
    Math.round(bf.luck*100)+'% luck'+(bf.coins?' · +20% coins':'')+' · '+
    Math.max(0,Math.ceil((bf.until-Date.now())/60000))+' min left</p>':'')+
   (list.length?list.map(({f,i})=>'<div class="row"><div><b>🍳 '+f.name+'</b><small>'+
    f.rarity+' · '+f.kg+' kg · cook = ⚡ energy + 🍀 luck buff 10 min</small></div>'+
    '<button class="buy" data-cook="'+i+'">Cook</button></div>').join('')
   :'<p class="foot" style="text-align:center">No fish to cook yet — catch some first!</p>');
  document.querySelectorAll('[data-cook]').forEach(b=>b.onclick=()=>cookFish(+b.dataset.cook));}
 document.querySelectorAll('[data-food]').forEach(b=>b.onclick=()=>{
  const m=WARUNG_MENU[+b.dataset.food];
  if((save.energy==null?100:save.energy)>=99){toast('⚡ Energy already full');return;}
  if(!BETA_MODE&&save.coins<m.price){toast('🪙 Need '+fmtCoins(m.price)+' coins for '+m.name);return;}
  if(!BETA_MODE)save.coins-=m.price;
  save.energy=clamp((save.energy==null?100:save.energy)+m.energy,0,100);
  persist();refreshHUD();renderWarung();sfx.coin();
  toast(m.name+(BETA_MODE?' — BETA FREE':'')+' · energy now '+Math.round(save.energy)+'%');});
}
function renderQuests(){
 const m=ensureMissions();
 $('npcLine').textContent=NPC_LINES[(new Date().getDate())%NPC_LINES.length];
 $('questList').innerHTML=m.ids.map(id=>{
  const def=MISSION_POOL.find(x=>x.id===id),prog=Math.min(m.prog[id]||0,def.goal);
  const done=prog>=def.goal,claimed=m.claimed[id];
  const locked=save.level<(def.reqLevel||1);
  return '<div class="row"><div><b>'+(claimed?'✅':done?'🎁':locked?'🔒':'📜')+' '+def.text+'</b>'+
   '<small>Progress '+prog+' / '+def.goal+' · reward 🪙 '+fmtCoins(def.reward)+' + ⭐50 XP'+
   (locked?' · Requires Lv.'+def.reqLevel+' (you Lv.'+save.level+')'+(BETA_MODE?' · BETA open':''):' · Lv.'+(def.reqLevel||1)+'+')+'</small></div>'+
   (claimed?'<span class="buy" style="background:#22c55e;color:#fff">Claimed</span>'
    :'<button class="buy" data-claim="'+id+'" '+(done?'':'disabled')+'>Claim 🪙'+def.reward+'</button>')+
   '</div>';}).join('');
 const im=islandMissionState();
 $('questList').innerHTML+='<h3 style="margin:14px 0 4px">🏝️ Island Missions</h3>'+
  ISLANDS.map(isl=>{const stages=ISLAND_MISSIONS[isl.key],st=im[isl.key];
   if(st.stage>=stages.length)return '<div class="row"><div><b>✅ '+isl.emoji+' '+
    isl.name+'</b><small>All 3 stages complete — island legend!</small></div>'+
    '<span class="buy" style="background:#22c55e;color:#fff">Done</span></div>';
   const def=stages[st.stage],prog=Math.min(st.prog,def.goal),done=prog>=def.goal;
   const locked=save.level<isl.level;
   return '<div class="row"><div><b>'+(done?'🎁':locked?'🔒':'🏝️')+' '+isl.emoji+' '+isl.name+
    ' · Stage '+(st.stage+1)+'/3</b><small>Catch '+def.goal+' '+
    (def.boss?'BOSS fish':def.rarity+'+ fish')+' at '+isl.name+' · '+prog+'/'+def.goal+
    ' · reward 🪙 '+fmtCoins(def.reward)+' + ⭐'+def.xp+' XP · Requires '+islandGateText(isl)+' (you Lv.'+save.level+')'+(locked?' · 🔒 Locked':'')+'</small></div>'+
    '<button class="buy" data-island-claim="'+isl.key+'" '+(done?'':'disabled')+
    '>Claim 🪙'+def.reward+'</button></div>';}).join('');
 document.querySelectorAll('[data-island-claim]').forEach(b=>b.addEventListener('click',()=>{
  const key=b.dataset.islandClaim,st=islandMissionState()[key];
  const def=ISLAND_MISSIONS[key][st.stage];
  if(def&&st.prog>=def.goal&&islandUnlocked(ISLANDS.find(i=>i.key===key))){st.stage++;st.prog=0;
   save.coins+=def.reward;save.questsClaimed=(save.questsClaimed||0)+1;persist();
   gainXP(def.xp,'island mission');refreshHUD();renderQuests();sfx.coin();
   toast('🏝️ Island stage claimed: 🪙 '+fmtCoins(def.reward)+
    (st.stage<3?' · Stage '+(st.stage+1)+' unlocked!':' · Island complete!'));}}));
 document.querySelectorAll('[data-claim]').forEach(b=>b.addEventListener('click',()=>{
  const def=MISSION_POOL.find(x=>x.id===b.dataset.claim),mm=ensureMissions();
  if((mm.prog[def.id]||0)>=def.goal&&!mm.claimed[def.id]&&(BETA_MODE||save.level>=(def.reqLevel||1))){
   mm.claimed[def.id]=true;save.coins+=def.reward;save.questsClaimed=(save.questsClaimed||0)+1;persist();gainXP(50,'quest complete');
   refreshHUD();renderQuests();sfx.coin();
   toast('📜 Mission reward claimed: 🪙 '+fmtCoins(def.reward));}}));}
[['spotBtn','spotModal',renderSpots],['startSpot','spotModal',renderSpots]
].forEach(([btn,modal,fn])=>{const el=$(btn);if(el)el.addEventListener('click',()=>{
 fn();openModal(modal);});});
['questBtn','startQuest','startNpc'].forEach(btn=>{const el=$(btn);
 if(el)el.addEventListener('click',()=>showNpcDialog('questBoard',
  ()=>{renderQuests();openModal('questModal');}));});

/* joystick movement */
(function(){
 const joy=$('joy'),knob=$('joyKnob');let joyId=null;
 function setKnob(dx,dy){knob.style.transform=
  'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px))';}
 function handle(e){const r=joy.getBoundingClientRect();
  let dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
  const d=Math.hypot(dx,dy),max=Math.min(33,r.width/2-26);
  if(d>max){dx*=max/d;dy*=max/d;}
  setKnob(dx,dy);joyVec.x=dx/max;joyVec.y=dy/max;
  joyVec.mag=Math.min(1,d/max);}
 joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;
  joy.setPointerCapture(e.pointerId);handle(e);e.preventDefault();});
 joy.addEventListener('pointermove',e=>{if(e.pointerId!==joyId)return;
  const evs=e.getCoalescedEvents?e.getCoalescedEvents():null;
  handle(evs&&evs.length?evs[evs.length-1]:e);});
 const end=e=>{if(e.pointerId!==joyId)return;joyId=null;
  joyVec.x=joyVec.y=joyVec.mag=0;setKnob(0,0);};
 joy.addEventListener('pointerup',end);joy.addEventListener('pointercancel',end);
})();
const OBSTACLES=[[0,-22.2,2.95],[0,-2.4,2.95],[8.6,2.2,1.0]]; /* fountain basin 2.58 + body margin */ /* windmill, plaza ornament, Pak Tua; shops via SOLID_RECTS */
/* HOUSE_RECTS old-house collision DELETED 17 Dec: footprint overlapped Bait/Fish shops and blocked entry */
function tryMove(nx,nz){
 for(const isl of ISLANDS)if(!islandUnlocked(isl)&&
  (onIslandLand(isl,nx,nz)||onIslandDock(isl,nx,nz))&&
  !(onIslandLand(isl,charGroup.position.x,charGroup.position.z)||
    onIslandDock(isl,charGroup.position.x,charGroup.position.z)))return null;
 if(deckCabinBlocked(nx,nz)&&!deckCabinBlocked(charGroup.position.x,charGroup.position.z))return null;
 /* solid BUILDINGS only (lighthouse/huts/stalls + tents/warung):
    rocks, trees and supporting props are pass-through (lighter).
    Mid-jump clears low objects; if a landing put us inside one,
    moves that escape stay allowed. */
 {const bd=boundaryDist(nx,nz);
  if(bd<.34&&bd<boundaryDist(charGroup.position.x,charGroup.position.z)-.001)return null;}
 if(jumpY<.55||Math.hypot(nx,nz+2.4)<2.5){const sd=solidDist(nx,nz);
  if(sd<.34&&sd<solidDist(charGroup.position.x,charGroup.position.z)-.001)return null;
  for(const[ox,oz,orad]of OBSTACLES){
   if(Math.hypot(nx-ox,nz-oz)<orad&&
    Math.hypot(nx-ox,nz-oz)<Math.hypot(charGroup.position.x-ox,charGroup.position.z-oz)-.001)
    return null;}}
 /* pier rails are solid: walking off the side/end into deep water is
    blocked (jump over the rail if you really want in); exiting at the
    beach end into shallow sand stays open */
 if(onPier(charGroup.position.x,charGroup.position.z)&&!onPier(nx,nz)&&
    !onDeckSurface(nx,nz)&&waterDepthAt(nx,nz)>WADE_MAX)return null;
 /* rails/lamps are solid while grounded: walkable centre stays inside
    rail minus body radius; escaping an already-clipped spot stays open */
 if(jumpY<.55&&onPier(nx,nz)){
  const pierWalk=(x,z)=>(Math.abs(x)<1.26&&z>1&&z<26.6)||
   (Math.abs(x)<1.96&&z>=24.7&&z<27.56);
  if(!pierWalk(nx,nz)&&pierWalk(charGroup.position.x,charGroup.position.z))return null;
  for(const[lx,lz]of[[-1.55,9],[1.55,9],[-1.55,14],[1.55,14],[-1.55,22],[1.55,22],[-1.55,26.4],[1.55,26.4]]){
   const nd=Math.hypot(nx-lx,nz-lz),cd=Math.hypot(charGroup.position.x-lx,charGroup.position.z-lz);
   if(nd<.48&&nd<cd-.001)return null;}}
 if(onDeckSurface(nx,nz))return[nx,nz]; /* solid pier/boardwalk/bungalow deck */
 /* wading beside the hull must not climb onto the deck: JUMP aboard */
 if(onBoatDeck(nx,nz)&&!onBoatDeck(charGroup.position.x,charGroup.position.z)){
  const now=performance.now();
  if(now-deepBlockAt>2600){deepBlockAt=now;
   prompt('⛵ JUMP to climb aboard');}
  return null;}
 /* Golden canal: cross on the marble bridges, don't walk on water */
 {const gisl=islandByKey('golden');
  if(Math.hypot(nx-gisl.x,nz-gisl.z)<gisl.r+4&&jumpY<.55){
   const[lx,lz]=v5Local(gisl,nx,nz);
   const onBridge=Math.abs(lx)<=4.5&&(Math.abs(lz-6.2)<=1.3||Math.abs(lz+2.6)<=1.3);
   if(Math.abs(lx)<3.1&&lz>-11.6&&lz<15.2&&!onBridge){
    const[clx,clz]=v5Local(gisl,charGroup.position.x,charGroup.position.z);
    if(!(Math.abs(clx)<3.1&&clz>-11.6&&clz<15.2))return null;}}}
 for(const isl of ISLANDS){
  if(onIslandDock(isl,nx,nz)||onIslandLand(isl,nx,nz))return[nx,nz];
  if(nearIsland(isl,nx,nz,10)){ /* island shallows: wade ring only */
   if(waterDepthAt(nx,nz)<=WADE_MAX)return[nx,nz];
   deepBlockNotify();return null;}}
 nx=clamp(nx,-34.5,34.5);nz=clamp(nz,-27.5,27.6);
 if(!onPier(nx,nz)&&!onDeckSurface(nx,nz)&&!onBoatDeck(nx,nz)&&waterDepthAt(nx,nz)>WADE_MAX){
  /* already in deep water (jumped off the boat): swim toward
     shallower water or back to the boat, never stuck */
  const cx0=charGroup.position.x,cz0=charGroup.position.z;
  const curD=waterDepthAt(cx0,cz0);
  const toBoat=boat&&Math.hypot(nx-boat.position.x,nz-boat.position.z)<
   Math.hypot(cx0-boat.position.x,cz0-boat.position.z);
  if(!(curD>WADE_MAX&&(waterDepthAt(nx,nz)<=curD+.02||toBoat))){
   deepBlockNotify();return null;}}
 /* old-house wall/furniture collision DELETED 17 Dec (blocked shop entry) */
 for(const [ox,oz,orad] of OBSTACLES){
  if(Math.hypot(nx-ox,nz-oz)<orad&&!onPier(nx,nz)){
   /* landed inside an obstacle: allow moves that escape it */
   const cur=Math.hypot(charGroup.position.x-ox,charGroup.position.z-oz);
   if(!(cur<orad&&Math.hypot(nx-ox,nz-oz)>cur))return null;}}
 return [nx,nz];}
function updateBoatDrive(dt){
 if(!boat)return;
 const fishing=state!=='idle';
 const js=fishing?{x:0,y:0,mag:0}:joyShaped();
 const maxF=(6.5+save.boat*1.1)*((BOATS[save.boat-1]||BOATS[0]).speed||1);
 let target=0,steerVis=0;
 if(gasHeld)target=maxF; /* GAS = bow direction only, never camera/screen */
 if(brakeHeld||keysDown.has('KeyS')||keysDown.has('ArrowDown'))target=boatDrive.speed>.5?0:-maxF*.35; /* brake then reverse */
 const keySteer=(keysDown.has('KeyD')||keysDown.has('ArrowRight')?1:0)-(keysDown.has('KeyA')||keysDown.has('ArrowLeft')?1:0);
 if(steerHeld||keySteer){steerHeld=steerHeld||keySteer; /* arrow steer: turn rate scales with way on the boat */
  const turnRate=.75*clamp(Math.abs(boatDrive.speed)/3,.3,1);
  const effSteer=steerHeld*(boatDrive.speed<-.2?-1:1); /* reversing flips rudder response */
  boatDrive.heading-=effSteer*turnRate*dt;steerVis=effSteer;} /* R arrow = screen right */
 if(js.mag>.02&&!gasHeld&&!brakeHeld){
  /* desired heading = exact joystick direction on screen (camera-relative):
     stick up = screen up/forward, stick right = screen right */
  let fx,fz,rx,rz;
  if(camMode==='pov'){fx=Math.sin(povYaw);fz=Math.cos(povYaw);
   rx=-Math.cos(povYaw);rz=Math.sin(povYaw);}
  else{fx=-Math.sin(camYaw);fz=-Math.cos(camYaw);rx=-fz;rz=fx;}
  const mx=fx*(-js.y)+rx*js.x,mz=fz*(-js.y)+rz*js.x;
  const desired=Math.atan2(mx,mz);
  let dh=desired-boatDrive.heading;
  while(dh>Math.PI)dh-=Math.PI*2;while(dh<-Math.PI)dh+=Math.PI*2;
  const turn=clamp(dh,-1.55*dt,1.55*dt);
  boatDrive.heading+=turn;steerVis=clamp(dh,-1,1);
  /* full speed when aligned, slower while still turning onto the stick line */
  if(!gasHeld)target=js.mag*maxF*clamp(Math.cos(dh),.22,1);
 }
 boatDrive.speed+=(target-boatDrive.speed)*(1-Math.exp(-dt*(fishing?3:(brakeHeld&&target===0?7:4.2))));
 if(Math.abs(boatDrive.speed)<.02&&!js.mag&&!gasHeld)boatDrive.speed=0;
 if(Math.abs(boatDrive.speed)>1)boatDrive.moved=true;
 /* Stopping NEVER releases the helm (17 Dec): release GAS and the
    boat just stops, you stay driving. Only JUMP exits drive mode
    (doJump anchors, then free-jumps). No auto-anchor timer at all. */
 boatDrive.stopT=0;
 boatDrive.lean+=((-steerVis*Math.min(1,Math.abs(boatDrive.speed)/7)*.13)-boatDrive.lean)*
  Math.min(1,dt*4);
 const h=boatDrive.heading;
 let nx=boat.position.x+Math.sin(h)*boatDrive.speed*dt;
 let nz=boat.position.z+Math.cos(h)*boatDrive.speed*dt;
 nx=clamp(nx,-175,160);nz=clamp(nz,-52,212);
 /* pier collision = plank half-width 1.7 + hull half-beam ~2.3;
    old 5.6 box trapped boats spawned beside pier (speed*=.55/frame) */
 {const pw=nz>24.7?4.9:4.0;
  if(nx>-pw&&nx<pw&&nz>0&&nz<30){nx=nx<0?-pw:pw;boatDrive.speed*=Math.exp(-dt*1.6); /* slide along hull obstacle: frame-rate independent, no speed collapse */}}
 {const hq3=homeQ(nx,nz); /* Home hull collision: sail all around */
  if(hq3<1.26&&hq3>.01){const k=1.26/hq3;nx*=k;nz=-10+(nz+10)*k;boatDrive.speed*=Math.exp(-dt*1.6); /* slide along hull obstacle: frame-rate independent, no speed collapse */}}
 /* island hull collision: island disc + dock, approach from the west */
 for(const isl of ISLANDS){
  const dc=Math.hypot(nx-isl.x,nz-isl.z),minD=isl.r+6;
  if(dc<minD&&dc>.01){nx=isl.x+(nx-isl.x)/dc*minD;nz=isl.z+(nz-isl.z)/dc*minD;
   boatDrive.speed*=Math.exp(-dt*1.6); /* slide along hull obstacle: frame-rate independent, no speed collapse */}
  if(nx>isl.dockX-4&&nx<isl.x-isl.r+4&&Math.abs(nz-isl.dockZ)<4.6&&
     Math.abs(boat.position.z-isl.dockZ)>=4.6){
   nz=isl.dockZ+(nz>isl.dockZ?4.6:-4.6);boatDrive.speed*=Math.exp(-dt*1.6); /* slide along hull obstacle: frame-rate independent, no speed collapse */}}
 /* compass: nearest island dock (or Home) while sailing */
 boatDrive.compassT=(boatDrive.compassT||0)-dt;
 if(boatDrive.compassT<=0){boatDrive.compassT=.6;
  const targets=ISLANDS.map(i=>({name:i.name,emoji:i.emoji,x:i.dockX,z:i.dockZ,isl:i}))
   .concat([{name:'Home Island',emoji:'🏖️',x:-7.4,z:14,isl:null}]);
  let best=null,bd=1e9;
  for(const tg of targets){const d=Math.hypot(tg.x-nx,tg.z-nz);if(d<bd){bd=d;best=tg;}}
  if(typeof mapTarget!=='undefined'&&mapTarget){
   const mi=MAP_ISLANDS.find(i=>i.key===mapSelected);
   if(mi){best={name:mi.name,emoji:mi.emoji,x:mi.dockX,z:mi.dockZ,
    isl:mi.key==='home'?null:islandByKey(mi.key)};
    bd=Math.hypot(best.x-nx,best.z-nz);}}
  if(bd<16)prompt(best.emoji+' '+best.name+' dock — stop, then JUMP ashore'+
   (best.isl&&!islandUnlocked(best.isl)?' · 🔒 needs '+islandGateText(best.isl):''));
  else{const dirs=['N','NE','E','SE','S','SW','W','NW'];
   const di=Math.round(((Math.atan2(best.x-nx,best.z-nz)*180/Math.PI)+360)%360/45)%8;
   prompt('🧭 '+best.name+' '+dirs[di]+' · '+Math.round(bd)+'m — follow the buoys');}}
 boat.position.x=nx;boat.position.z=nz;boat.rotation.y=h;
 boatDrive.x=nx;boatDrive.z=nz;
 charHeading=h;if(camMode==='pov')povYaw=h;
 /* camera settles behind the boat only on a mostly-forward stick;
    sideways/diagonal sticks keep a fixed screen direction to turn onto */
 if(camMode!=='pov'&&!camDragging&&Math.abs(boatDrive.speed)>.4&&
   js.y<-.68&&Math.abs(js.x)<.42){
  let dy=(h+Math.PI)-camYaw;
  while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;
  camYaw+=dy*Math.min(1,dt*.85);}
 syncBoatChar();moveSpeedNow=0;boatDrive.steer=steerVis; /* legs still at helm */
 if(boatWake){boatWake.position.set(nx,0,nz);boatWake.rotation.y=h;
  boatWake.userData.u.uK.value=clamp(Math.abs(boatDrive.speed)/9,0,1);}}
let jumpY=0,jumpVy=0,jumpCoyote=0,jumpBuffer=0,jumpPeak=0,wadeSplashT=0,jumpVX=0,jumpVZ=0;
let jumpT=0,jumpHeld=false,jumpCut=false;
function releaseJump(){jumpHeld=false;
 /* variable height: let go early while rising = short hop */
 if(jumpVy>2.2&&!jumpCut){jumpVy*=.42;jumpCut=true;}}
function turnHeading(target,dt,rate){
 let d=target-charHeading;
 while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;
 charHeading+=d*(1-Math.exp(-dt*(rate||13)));
 charGroup.rotation.y=charHeading;}
function doJump(){
 if(!playing||sleeping||uiBlocked()||(showcase.on&&!showcase.hold))return;
 if(state!=='idle'&&boatDrive.on){toast('🎣 Finish this cast first');return;}
 if(boatDrive.on&&boatDrive.mode==='drive'){ /* JUMP while driving = stop driving (anchor), then free jump */
  gasHeld=false;steerHeld=0;toggleBoatMode();}
 if(jumpY>0&&jumpCoyote<=0){jumpBuffer=.11;return;}
 /* FREE-DIRECTION JUMP (17 Dec): no snap/arc onto the boat, ever.
    Direction = current movement, or facing when standing still.
    You land where physics puts you; landing on the deck boards you,
    landing off the deck leaves the boat. */
 let mvx=moveVel.x,mvz=moveVel.z;
 if(boatDrive.on&&boatDrive.mode==='deck'){const h=boatDrive.heading;
  mvx=(boatDrive.deckVX||0)*Math.cos(h)+(boatDrive.deckVZ||0)*Math.sin(h);
  mvz=-(boatDrive.deckVX||0)*Math.sin(h)+(boatDrive.deckVZ||0)*Math.cos(h);}
 const sp=Math.hypot(mvx,mvz);
 /* flexible jump: keep the exact run/walk momentum you jumped with;
    standing still = a forward hop you can still steer in the air */
 if(sp>.4){jumpVX=mvx;jumpVZ=mvz;}
 else{jumpVX=Math.sin(charHeading)*3.4;jumpVZ=Math.cos(charHeading)*3.4;}
 jumpVy=7;jumpY=Math.max(jumpY,.01);jumpCoyote=0;jumpBuffer=0;jumpPeak=0;
 jumpT=0;jumpCut=false;
 if(boatDrive.on)boatDrive.air=true;}
function landJump(){
 /* land running: keep horizontal momentum so walk/run flows straight
    out of the jump instead of stopping dead; squash sells the landing */
 moveVel.x=jumpVX;moveVel.z=jumpVZ;landSquash=1;jumpT=0;
 const px=charGroup.position.x,pz=charGroup.position.z;
 if(boat&&boatDrive.spawned){
  const h=boatDrive.heading,dx=px-boat.position.x,dz=pz-boat.position.z;
  const lx=dx*Math.cos(h)-dz*Math.sin(h),lz=dx*Math.sin(h)+dz*Math.cos(h);
  if(onDeckEllipse(lx,lz)){
   /* landed on the deck by physics -> board at the landing spot;
      no leftover momentum, helm cannot re-grab until you step away */
   if(!boatDrive.on){boardBoat();}
   boatDrive.air=false;boatDrive.deckX=lx;boatDrive.deckZ=lz;clampDeck();
   moveVel.x=moveVel.z=0;boatDrive.deckVX=boatDrive.deckVZ=0;
   boatDrive.helmGate=true;syncBoatChar();
   jumpVX=jumpVZ=0;return;}}
 if(boatDrive.on){const _li=ISLANDS.find(i=>!islandUnlocked(i)&&
   (onIslandLand(i,px,pz)||onIslandDock(i,px,pz)));
  if(_li){boatDrive.air=false;clampDeck();syncBoatChar();
   toast('🔒 '+_li.name+' needs '+islandGateText(_li)+' — level up first');
   jumpVX=jumpVZ=0;return;}
  /* jumped off: now ashore / pier / water, where you landed */
  boatDrive.on=false;boatDrive.air=false;boatDrive.mode='deck';boatDrive.speed=0;
  charGroup.position.y=groundY(px,pz);
  currentSpot=(onPier(px,pz)||onDeckSurface(px,pz))?'dock':'beach';save.spot=currentSpot;persist();
  applyRodEquip();refreshHUD();updateEngineSound();
  prompt((onPier(px,pz)||onDeckSurface(px,pz))?'🪵 On the pier — hold CAST to fish 🎣':waterDepthAt(px,pz)>.3?'🌊 In the water · swim/wade ashore or jump back on deck':'🏖️ Ashore — hold CAST to fish 🎣');
  jumpVX=jumpVZ=0;return;}
 {const fd=Math.hypot(px,pz+2.4); /* never land inside the fountain */
  if(fd<2.95){const k=fd>.01?2.95/fd:0;
   charGroup.position.x=fd>.01?px*k:3.6;
   charGroup.position.z=fd>.01?-2.4+(pz+2.4)*k:-2.4;}}
 charGroundY=groundY(charGroup.position.x,charGroup.position.z);
 charGroup.position.y=charGroundY;jumpVX=jumpVZ=0;}
function updateJump(dt){
 if(jumpBuffer>0)jumpBuffer-=dt;
 if(jumpY>0||jumpVy>0){
  jumpT+=dt;
  /* AIR CONTROL (17 Dec): the stick steers you mid-air — accelerate
     toward the stick's camera-relative velocity, keep momentum with
     no input. Jump while running, bend the arc, land still moving. */
  const js=joyShaped();
  if(js.mag>.02&&playing&&!sleeping){
   let fx,fz,rx2,rz2;
   if(camMode==='pov'){fx=Math.sin(povYaw);fz=Math.cos(povYaw);
    rx2=-Math.cos(povYaw);rz2=Math.sin(povYaw);}
   else{fx=-Math.sin(camYaw);fz=-Math.cos(camYaw);rx2=-fz;rz2=fx;}
   let mx=fx*(-js.y)+rx2*js.x,mz=fz*(-js.y)+rz2*js.x;
   const ml=Math.hypot(mx,mz)||1,asp=js.mag*7.2;
   const tx=mx/ml*asp,tz=mz/ml*asp,acc=1-Math.exp(-dt*7.5);
   jumpVX+=(tx-jumpVX)*acc;jumpVZ+=(tz-jumpVZ)*acc;}
  else{const drag=Math.exp(-dt*.35);jumpVX*=drag;jumpVZ*=drag;}
  const hs=Math.hypot(jumpVX,jumpVZ);
  if(hs>8.6){jumpVX*=8.6/hs;jumpVZ*=8.6/hs;}
  moveVel.x=jumpVX;moveVel.z=jumpVZ;moveSpeedNow=hs;
  if(hs>.6&&camMode!=='pov')turnHeading(Math.atan2(jumpVX,jumpVZ),dt,10);
  walkPhase+=dt*(5+hs*1.5); /* legs keep cycling through the arc */
  if(boatDrive.on&&boatDrive.air){
   const h=boatDrive.heading;
   boatDrive.deckX+=(jumpVX*Math.cos(h)-jumpVZ*Math.sin(h))*dt;
   boatDrive.deckZ+=(jumpVX*Math.sin(h)+jumpVZ*Math.cos(h))*dt;
   syncBoatChar();charGroup.position.y+=jumpY;}
  else if(!boatDrive.on){
   const _jx=clamp(charGroup.position.x+jumpVX*dt,-165,155);
   const _jz=clamp(charGroup.position.z+jumpVZ*dt,-30,205);
   const _bd0=boundaryDist(charGroup.position.x,charGroup.position.z);
   const _jumpBlocked=(x,z)=>{
    for(const isl of ISLANDS)if(!islandUnlocked(isl)&&
     (onIslandLand(isl,x,z)||onIslandDock(isl,x,z))&&
     !(onIslandLand(isl,charGroup.position.x,charGroup.position.z)||
       onIslandDock(isl,charGroup.position.x,charGroup.position.z)))return true;
    if(boundaryDist(x,z)<.34&&boundaryDist(x,z)<_bd0-.001)return true;
    if(jumpY<1.05){const fd=Math.hypot(x,z+2.4),cd=Math.hypot(charGroup.position.x,charGroup.position.z+2.4);
     if(fd<2.95&&fd<cd-.001)return true;}
    if(jumpY<.55&&onPier(charGroup.position.x,charGroup.position.z)&&onPier(x,z)){
     const pw=(a,b)=>(Math.abs(a)<1.26&&b>1&&b<26.6)||(Math.abs(a)<1.96&&b>=24.7&&b<27.56);
     if(!pw(x,z)&&pw(charGroup.position.x,charGroup.position.z))return true;}
    return false;};
   if(!_jumpBlocked(_jx,_jz)){charGroup.position.x=_jx;charGroup.position.z=_jz;}
   else if(!_jumpBlocked(_jx,charGroup.position.z))charGroup.position.x=_jx;
   else if(!_jumpBlocked(charGroup.position.x,_jz))charGroup.position.z=_jz;}
  const grav=jumpVy>0?19:24; /* snappier rise, faster fall, same height */
  jumpY+=jumpVy*dt-.5*grav*dt*dt;jumpVy-=grav*dt;jumpPeak=Math.max(jumpPeak,jumpY);
  if(jumpY<=0){jumpY=0;jumpVy=0;jumpCoyote=.12;landJump();
   if(jumpBuffer>0){jumpBuffer=0;doJump();}}}
 else if(jumpCoyote>0)jumpCoyote-=dt;}
function updateMovement(dt){
 updateJump(dt);
 if(jumpY>0||jumpVy>0){ /* airborne: updateJump owns the position;
   ground walk / deck clamp would double-move and fight the arc */
  if(boatDrive.on){syncBoatChar();charGroup.position.y+=jumpY;}
  else charGroup.position.y=groundY(charGroup.position.x,charGroup.position.z)+jumpY;
  return;}
 if(uiBlocked()&&!showcase.on){moveSpeedNow=0;moveVel.x=moveVel.z=0;if(boatDrive.on)syncBoatChar();return;}
 if(showcase.on&&!showcase.hold){moveSpeedNow=0;if(boatDrive.on)syncBoatChar();return;}
 if(boatDrive.on&&boatDrive.mode==='drive'&&!travelAnim){updateBoatDrive(dt);return;}
 if(boatDrive.on&&boatDrive.mode==='deck'&&!travelAnim){
  moveSpeedNow=0;
  if(!playing||sleeping||state==='reel'||state==='cast'){boatDrive.deckVX=boatDrive.deckVZ=0;syncBoatChar();return;}
  const js=joyShaped();
  let tvx=0,tvz=0;
  if(js.mag>.02){
   const speed=js.mag*4.2; /* speed strictly proportional to tilt, cap 4.2 */
   let fx,fz,rx,rz;
   if(camMode==='pov'){fx=Math.sin(povYaw);fz=Math.cos(povYaw);
    rx=-Math.cos(povYaw);rz=Math.sin(povYaw);} /* screen-right when facing +z is -x */
   else{fx=-Math.sin(camYaw);fz=-Math.cos(camYaw);rx=-fz;rz=fx;}
   let mx=fx*(-js.y)+rx*js.x,mz=fz*(-js.y)+rz*js.x;
   const ml=Math.hypot(mx,mz)||1;mx/=ml;mz/=ml;
   const h=boatDrive.heading;
   /* world move -> boat-local deck velocity target */
   tvx=(mx*Math.cos(h)-mz*Math.sin(h))*speed;
   tvz=(mx*Math.sin(h)+mz*Math.cos(h))*speed;
   if(camMode==='pov'){charHeading=povYaw;charGroup.rotation.y=povYaw;}
   else turnHeading(Math.atan2(mx,mz),dt,13);}
  /* exp-smoothed deck velocity: starts/stops/direction changes glide
     instead of snapping (18 Dec smoothness defect) */
  const dk=1-Math.exp(-dt*10);
  boatDrive.deckVX=(boatDrive.deckVX||0)+(tvx-(boatDrive.deckVX||0))*dk;
  boatDrive.deckVZ=(boatDrive.deckVZ||0)+(tvz-(boatDrive.deckVZ||0))*dk;
  let dsp=Math.hypot(boatDrive.deckVX,boatDrive.deckVZ);
  if(dsp>4.2){boatDrive.deckVX*=4.2/dsp;boatDrive.deckVZ*=4.2/dsp;dsp=4.2;}
  if(!tvx&&!tvz&&dsp<.05){boatDrive.deckVX=boatDrive.deckVZ=0;dsp=0;}
  const _pdx=boatDrive.deckX,_pdz=boatDrive.deckZ;
  boatDrive.deckX+=boatDrive.deckVX*dt;
  boatDrive.deckZ+=boatDrive.deckVZ*dt;
  clampDeck(); /* strict: slide along rail, never off the boat */
  /* ACTUAL displacement speed: pushing stick into console/rail clamp
     gave dsp 3.31 while standing still, so helm entry (speed<.9)
     never fired (Tuan video 18:06). Blocked = not moving. */
  dsp=dt>0?Math.hypot(boatDrive.deckX-_pdx,boatDrive.deckZ-_pdz)/dt:0;
  moveSpeedNow=dsp;
  if(dsp>.05)walkPhase+=dt*(4+dsp*1.9);
  /* Easy, reliable helm grab (17 Dec): generous zone around the
     driver spot (was a tight 0.55x0.65 ellipse + moved/armed gates
     + 0.3s dwell = too hard to enter). Stand anywhere near the
     wheel and stop for a beat (0.12s) = driving. Walking THROUGH
     the zone with the stick held still does not grab it. */
  {const cfg=boatCfg(),dx=boatDrive.deckX-cfg.helm[0],
     dz=boatDrive.deckZ-cfg.driverZ,hd=Math.hypot(dx,dz);
   const atWheel=(dx/1.6)*(dx/1.6)+(dz/1.9)*(dz/1.9)<1;
   /* Gate (anti re-grab after jump landing) must expire on its own:
      rearm >2m never happens on small boats while player stands at
      the wheel pushing the stick (Tuan video 18:06, boat Lv1).
      Expire after 1.2s or stepping 1.2m away. */
   if(boatDrive.helmGate){if(!boatDrive.helmGateAt)boatDrive.helmGateAt=performance.now();
    if(hd>1.2){
     boatDrive.helmGate=false;boatDrive.helmGateAt=0;}}
   /* Entry: at wheel + actually not moving (dsp low). Stick may stay
      held against the console clamp; walking THROUGH has dsp high
      so it never grabs. Dwell .25s = intentional. */
   /* Core zone (hd<.95, seat block holds player at hd~.52) dwell .45s
      regardless of stick/speed: pushing toward wheel IS intent.
      Walking through core at full speed crosses in <.45s, no grab. */
   /* Accumulating wall-clock dwell with decay, never hard reset:
      seat-block sliding oscillates hd in/out of core zone and reset
      dwell forever (measured). In zone hd<1.4 accumulate, out decay. */
   {const nowMs=performance.now();
    const elapsed=Math.max(dt*1000,
     Math.min(100,nowMs-(boatDrive.helmTickAt||nowMs)));
    boatDrive.helmTickAt=nowMs;
    const inZone=!boatDrive.helmGate&&state==='idle'&&!travelAnim&&
     !boatDrive.air&&hd<1.4;
    if(hd>2.0)boatDrive.helmDwellMs=0;
    else if(inZone)boatDrive.helmDwellMs=(boatDrive.helmDwellMs||0)+elapsed;
    if(inZone&&boatDrive.helmDwellMs>=500){
     boatDrive.helmDwellMs=0;toggleBoatMode();return;}
    if(!inZone&&hd<3.2&&state==='idle')
     prompt('🚢 At the wheel — stop here to drive');}}
  syncBoatChar();charGroup.position.y+=jumpY;return;}
 if(travelAnim){travelAnim.t+=dt/(travelAnim.dur||1.5);
  const k=Math.min(1,travelAnim.t),e=k*k*(3-2*k);
  charGroup.position.lerpVectors(travelAnim.from,travelAnim.to,e);
  charGroup.position.y+=Math.sin(k*Math.PI)*(travelAnim.landExact?1.35:1.6);
  walkPhase+=dt*9;moveSpeedNow=4;
  if(k>=1){const exact=travelAnim.landExact,to=travelAnim.to.clone(),
    onLand=travelAnim.onLand;
   travelAnim=null;
   charGroup.position.copy(exact?to:spotPos(currentSpot)); /* feet on surface */
   if(onLand==='board')boardBoat();
   else if(exact)prompt('🏖️ Ashore — hold CAST to fish 🎣');}
  return;}
 moveSpeedNow=0;
 if(!playing||sleeping||state==='reel'||state==='cast'){moveVel.x=moveVel.z=0;return;}
 const js=joyShaped();
 /* target velocity from shaped analog stick, exact camera-relative direction */
 let tx=0,tz=0,run=false;
 const wadeDepth=isWading(charGroup.position.x,charGroup.position.z)?
  waterDepthAt(charGroup.position.x,charGroup.position.z):0;
 if(js.mag>.02){
  run=js.mag>.72&&wadeDepth<.35;
  /* wading drag: ankle-deep barely slows you, chest-deep is a slog */
  const wadeF=wadeDepth<=.12?1:clamp(1-wadeDepth*.38,.52,.92);
  const speed=js.mag*7.2*wadeF; /* strictly proportional: half tilt = half speed */
  let fx,fz,rx,rz;
  if(camMode==='pov'){fx=Math.sin(povYaw);fz=Math.cos(povYaw);
   rx=-Math.cos(povYaw);rz=Math.sin(povYaw);} /* screen-right facing +z is -x */
  else{fx=-Math.sin(camYaw);fz=-Math.cos(camYaw);
   rx=-fz;rz=fx;}
  let mx=fx*(-js.y)+rx*js.x,mz=fz*(-js.y)+rz*js.x;
  const ml=Math.hypot(mx,mz)||1;
  tx=mx/ml*speed;tz=mz/ml*speed;}
 /* Smooth acceleration (17 Dec, no jeda): velocity eases to the
    stick target fast (accel 16/s, stop 20/s) so starts, stops and
    direction changes glide instead of snapping, with no input lag
    feel. Substepped at 60Hz by the main loop. */
 {const rate=(tx||tz)?16:20,k=1-Math.exp(-rate*dt);
  moveVel.x+=(tx-moveVel.x)*k;moveVel.z+=(tz-moveVel.z)*k;
  if(!tx&&!tz&&Math.hypot(moveVel.x,moveVel.z)<.08)moveVel.x=moveVel.z=0;}
 const speed=Math.hypot(moveVel.x,moveVel.z);
 if(speed<.05){moveVel.x=moveVel.z=0;smoothGroundY(dt);
  if((onPier(charGroup.position.x,charGroup.position.z)||onDeckSurface(charGroup.position.x,charGroup.position.z))&&currentSpot!=='dock'){
   currentSpot='dock';save.spot='dock';persist();refreshHUD();}
  return;}
 const mx=moveVel.x/speed,mz=moveVel.z/speed;
 const px=charGroup.position.x,pz=charGroup.position.z;
 /* substep so low-FPS phones don't jump into furniture rects and stick */
 let dest=null;const steps=Math.max(1,Math.ceil(speed*dt/.15));
 let cx2=px,cz2=pz;
 for(let i=0;i<steps;i++){
  const sx=mx*speed*dt/steps,sz=mz*speed*dt/steps;
  let d=tryMove(cx2+sx,cz2+sz);
  if(!d)d=tryMove(cx2+sx,cz2);
  if(!d)d=tryMove(cx2,cz2+sz);
  if(!d)break;cx2=d[0];cz2=d[1];dest=d;}
 if(dest){charGroup.position.x=dest[0];charGroup.position.z=dest[1];
  moveSpeedNow=speed; /* walking/running/idle: NO energy drain */
  /* wading splashes: entry splash with sound, then quiet step splashes */
  const dNow=waterDepthAt(dest[0],dest[1]);
  if(dNow>.15&&!onPier(dest[0],dest[1])&&!onDeckSurface(dest[0],dest[1])&&!onBoatDeck(dest[0],dest[1])){
   wadeSplashT-=dt;
   if(wadeDepth<=.12){doSplash(charGroup.position,false);wadeSplashT=.4;}
   else if(wadeSplashT<=0){doSplash(charGroup.position,false,true);wadeSplashT=.42;}}
  if(camMode==='pov'){charHeading=povYaw;charGroup.rotation.y=povYaw;}
  else turnHeading(Math.atan2(mx,mz),dt,13);
  walkPhase+=dt*(4+speed*1.35);
  const detected=(onCoralDock(dest[0],dest[1])||onCoralLand(dest[0],dest[1]))?'coral':
   onBoatDeck(dest[0],dest[1])?'boat':
   (onPier(dest[0],dest[1])||onDeckSurface(dest[0],dest[1]))?'dock':'beach';
  if(detected!==currentSpot){currentSpot=detected;save.spot=detected;persist();
   toast('📍 '+spotCfg().name);refreshHUD();}}
 smoothGroundY(dt);
}
/* Damped ground height: climb/descend glide with no jeda. Only a
   teleport-sized gap (>2.2, e.g. deck/interior change) snaps. */
function dampGroundY(dt){
 const gyT=groundY(charGroup.position.x,charGroup.position.z);
 if(charGroundY==null||Math.abs(gyT-charGroundY)>2.2){charGroundY=gyT;return;}
 /* proportional glide with a vertical-speed cap: stair/deck steps
    spread over several frames instead of one jeda snap */
 /* rising ground: snap up NOW -- damped lag sank feet into
    slopes/stairs while climbing. Only descending glides. */
 if(gyT>=charGroundY){charGroundY=gyT;return;}
 const d=(gyT-charGroundY)*(1-Math.exp(-30*dt)),cap=7*dt;
 charGroundY+=Math.max(-cap,d);}
function smoothGroundY(dt){dampGroundY(dt);
 charGroup.position.y=charGroundY+.045+jumpY;} /* sole offset */
/* walk/run animation: bob, lean, boots + legs swing */
function animateWalk(dt,t){
 tNow=t;updateLewis(dt);
 const moving=moveSpeedNow>0,run=moveSpeedNow>5;
 const amp=moving?(run?.16:.1):0;
 const bobY=lewis?0:(moving?Math.abs(Math.sin(walkPhase))*amp:Math.sin(t*1.6)*.012);
 if(!travelAnim&&!boatDrive.on){
  if(jumpY<=.02)dampGroundY(dt);
  charGroup.position.y=charGroundY+.045+bobY+jumpY;}
 /* contact shadow hugs the ground surface (slope-aligned on sand) */
 {const cx=charGroup.position.x,cz=charGroup.position.z,gy=groundY(cx,cz);
  contact.position.set(cx,gy+.035,cz);
  contact.visible=camMode!=='pov'&&!boatDrive.on;
  const onSand=!onPier(cx,cz)&&!onDeckSurface(cx,cz)&&!onBoatDeck(cx,cz);
  if(onSand){const e=.55,gx=(sandHeight(cx+e,cz)-sandHeight(cx-e,cz))/(2*e),
    gz=(sandHeight(cx,cz+e)-sandHeight(cx,cz-e))/(2*e);
   contact.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),
    new THREE.Vector3(-gx,1,-gz).normalize());}
  else contact.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),
   new THREE.Vector3(0,1,0));}
 const airNow=jumpY>.02||jumpVy>0;
 if(!(driverFreeze&&(boatDrive.mode==='drive'||driverFreeze.phase==='out'))){
  charGroup.rotation.order='YXZ';
  charGroup.rotation.x=(boatDrive.on&&boat?boat.rotation.x:0)+
   (airNow?clamp(-jumpVy*.022,-.06,.06):(lewis?0:(moving?(run?.13:.07):0)));
  charGroup.rotation.z=(boatDrive.on&&boat?boat.rotation.z:0)+
   (lewis?0:(moving?Math.sin(walkPhase)*.045:0));}
 charBoots.forEach((b,i)=>{const ph=walkPhase+(i?Math.PI:0);
  b.position.z=.1+(moving?Math.sin(ph)*(run?.34:.24):0);
  b.position.y=.09+(moving?Math.max(0,Math.cos(ph))*(run?.2:.13):0);});
 charLegs.forEach((l,i)=>{const ph=walkPhase+(i?Math.PI:0);
  l.rotation.x=airNow?(i?-.75:.85)+Math.sin(jumpT*10.5+(i?Math.PI:0))*.45
   :(moving?Math.sin(ph)*(run?.55:.4):0);});
 /* arms: blend fishing pose <-> normal swing opposite the legs */
 const armTarget=save.rodEquipped===false?0:1;
 armBlend+=(armTarget-armBlend)*Math.min(1,dt*7);
 if(Math.abs(armTarget-armBlend)<.01)armBlend=armTarget;
 const swingAmp=moving?(run?.75:.55):0;
 [charArmL,charArmR].forEach((arm,i)=>{
  const ph=walkPhase+(i?0:Math.PI); /* arm opposite same-side leg */
  const swingX=moving?-Math.sin(ph)*swingAmp:Math.sin(t*1.6+i*Math.PI)*.045;
  const fishX=i?-0.92:-1.02, fishZ=i?-0.18:0.42, fishElbow=i?-0.62:-0.5;
  arm.shoulder.rotation.x=swingX*(1-armBlend)+fishX*armBlend;
  arm.shoulder.rotation.z=(arm.side*.09)*(1-armBlend)+fishZ*armBlend;
  arm.elbow.rotation.x=(-0.16-(moving?Math.max(0,Math.sin(ph))*.25:0))*(1-armBlend)
   +fishElbow*armBlend;});
}
/* camera modes */
function setCamMode(mode,announce){
 camMode=mode;save.camMode=mode;persist();
 if(mode==='far'){camDist=20;camPitch=.34;}
 if(mode==='third'){camDist=9.5;camPitch=.3;}
 if(mode==='pov'){povYaw=charHeading;povPitch=-.06;camVelYaw=0;camVelPitch=0;}
 const label=CAM_MODES.find(c=>c[0]===mode)[1];
 charGroup.traverse(o=>{if(o.isMesh){
   let inRod=false,inLewis=false,node=o;
   while(node){if(node===rodGroup)inRod=true;if(lewis&&node===lewis)inLewis=true;node=node.parent;}
   if(lewis&&!inRod&&!inLewis){o.visible=false;return;} /* legacy fallback hidden */
   o.visible=mode!=='pov'||inRod||(!lewis&&!!o.userData.povKeep);}});
 bobber.scale.setScalar(mode==='pov'?.4:.48);
 if(announce)toast(label+' camera'+(mode==='pov'?' — drag to look around':
  mode==='third'?' — follows your character':' — orbit the beach'));}
$('camBtn').addEventListener('click',()=>{
 const i=CAM_MODES.findIndex(c=>c[0]===camMode);
 setCamMode(CAM_MODES[(i+1)%CAM_MODES.length][0],true);});
/* environment: day cycle + weather */
let envBase=null,thunderT=0;
function setTimeMode(mode){envTimeMode=mode;save.envTimeMode=mode;persist();
 if(mode==='day')envHour=10.5;else if(mode==='sunset')envHour=18.1;
 else if(mode==='night')envHour=21.5;
 document.querySelectorAll('[data-time]').forEach(b=>
  b.classList.toggle('on',b.dataset.time===mode));
 toast('🌅 Time: '+phaseName()+(mode==='auto'?' (auto cycle)':''));}
function setWeatherMode(mode){envWeatherMode=mode;save.envWeatherMode=mode;persist();if(mode==='auto')weatherTimer=Math.min(weatherTimer,2);refreshHUD();
 if(mode!=='auto')envWeather=mode;
 document.querySelectorAll('[data-weather]').forEach(b=>
  b.classList.toggle('on',b.dataset.weather===mode));
 toast('🌦️ Weather: '+envWeather+(mode==='auto'?' (auto)':''));}
document.querySelectorAll('[data-time]').forEach(b=>
 b.addEventListener('click',()=>setTimeMode(b.dataset.time)));
document.querySelectorAll('[data-weather]').forEach(b=>
 b.addEventListener('click',()=>setWeatherMode(b.dataset.weather)));
const _c1=new THREE.Color(),_c2=new THREE.Color();
function updateEnvironment(dt,t){
 if(envTimeMode==='auto'){const dayH=envHour>=6&&envHour<18; /* slow cycle, long day */
  envHour=(envHour+dt*24/(dayH?1800:900))%24;}
 if(envWeatherMode==='auto'){weatherTimer-=dt;
  if(weatherTimer<=0){weatherTimer=rand(70,130);
   const r=Math.random();
   envWeather=r<.55?'clear':r<.85?'rain':'storm';
   if(playing)toast(envWeather==='clear'?'🌤️ Weather cleared up':
    envWeather==='rain'?'🌧️ Rain! Rain fish are biting…':
    '⛈️ Storm! Legendary storm fish may appear…');}}
 const elev=Math.sin((envHour-6)/12*Math.PI);       /* -1..1 */
 const dayF=clamp(elev*1.6+.25,0,1);
 let sunsetF=clamp(1-Math.abs(elev)*3.2,0,1)*(envHour>12?1:.7);
 sunsetF*=clamp((elev+.18)/.18,0,1); /* sunset colours die below horizon: night is blue, never red */
 const nightF=1-dayF;
 const weatherDim=envWeather==='storm'?.87:envWeather==='rain'?.94:1; /* gentle, bright rain */
 if(envBase){
  sun.intensity=envBase.sunI*(.16+.84*dayF)*weatherDim;
  hemi.intensity=envBase.hemiI*(.45+.55*dayF)*Math.max(weatherDim,.92);
  renderer.toneMappingExposure=envBase.exposure*(.8+.2*dayF)*Math.max(weatherDim,.93);
  const az=(envHour-6)/12*Math.PI;
  const _sox=Math.cos(az)*-52,_soy=Math.max(6,Math.sin(az)*58),_soz=-38;
  const _stx=charGroup.position.x,_stz=charGroup.position.z;window.__sunOffset=[_sox,_soy,_soz]; /* continuous follow: 4u quantization stepped the shadow rectangle behind driver (P1 jitter) */
  sun.target.position.set(_stx,0,_stz);sun.target.updateMatrixWorld();
  sun.position.set(_stx+_sox,_soy,_stz+_soz);
  _c1.set(envBase.sunLight);_c2.set(0xff8a3d);
  sun.color.copy(_c1.lerp(_c2,sunsetF*.75));
  if(nightF>.6)sun.color.set(0x9db8e8);
  const sd=(updateEnvironment._sd||(updateEnvironment._sd=new THREE.Vector3())).set(_sox,_soy,_soz).normalize();
  waterU.uSun.value.copy(sd);sky.material.uniforms.uSun.value.copy(sd);
  const su=sky.material.uniforms;
  su.uZenith.value.set(envBase.zenith).lerp(_c2.set(0x0a1430),nightF)
   .lerp(_c2.set(0x4a3a7d),sunsetF*.45);
  su.uHorizon.value.set(envBase.horizon).lerp(_c2.set(0x16263f),nightF)
   .lerp(_c2.set(0xff9a4d),sunsetF*.6);
  su.uLow.value.set(envBase.low).lerp(_c2.set(0x0d1c30),nightF);
  su.uSunGlow.value=envBase.glow*(.25+sunsetF*1.5)*dayF;
  if(su.uDay)su.uDay.value=dayF;
  su.uSunColor.value.set(envBase.sunColor).lerp(_c2.set(0xff8a3d),sunsetF*.6)
   .lerp(_c2.set(0x9db8e8),nightF);
  hemi.color.set(envBase.hemiSky).lerp(_c2.set(0xffc49a),sunsetF*.35)
   .lerp(_c2.set(0x24365e),nightF*.85);
  hemi.groundColor.set(envBase.hemiGround).lerp(_c2.set(0x14263f),nightF*.85);
  waterU.uSkyReflect.value.set(envBase.reflect)
   .lerp(_c2.set(0xff9a4d),sunsetF*.45).lerp(_c2.set(0x16283f),nightF*.9);
  waterU.uSunColor.value.set(envBase.sunColor)
   .lerp(_c2.set(0xff8a3d),sunsetF*.6).lerp(_c2.set(0x9db8e8),nightF);
  scene.fog.color.set(envBase.fog).lerp(_c2.set(0x101f33),nightF)
   .lerp(_c2.set(0xd98a63),sunsetF*.4);
  if(envWeather!=='clear')scene.fog.color.lerp(_c2.set(0xb9cdd9),envWeather==='storm'?.3:.2);
  water.material.uniforms.uFog.value.copy(scene.fog.color);
  waterU.uWaveAmp.value=envBase.waveAmp*
   (envWeather==='storm'?1.6:envWeather==='rain'?1.25:1);
  waterU.uFoam.value=envBase.foam*(envWeather==='storm'?1.35:1);
  waterU.uDim.value=(.3+.7*dayF)*(envWeather==='storm'?.9:envWeather==='rain'?.96:1);
 }
 if(stars)stars.material.opacity=nightF*.95*(envWeather==='clear'?1:.5);
 if(moonMesh)moonMesh.material.opacity=nightF*(envWeather==='clear'?1:.55);
 const lampI=.2+nightF*1.7;
 if(Math.abs((updateEnvironment._lampI??-9)-lampI)>.02||updateEnvironment._lampN!==lampBulbs.length){updateEnvironment._lampI=lampI;updateEnvironment._lampN=lampBulbs.length;
  lampBulbs.forEach(m=>{if(m.emissiveIntensity!==undefined)m.emissiveIntensity=lampI;});}
 /* rain */
 if(rainPts){const raining=envWeather!=='clear';
  rainPts.visible=raining;
  if(raining){const pos=rainPts.geometry.attributes.position;
   const fall=(envWeather==='storm'?26:18)*dt,slant=envWeather==='storm'?4*dt:1.2*dt;
   for(let i=0;i<pos.count;i++){let y=pos.getY(i)-fall;
    if(y<0)y=34;pos.setY(i,y);
    let x=pos.getX(i)+slant;if(x>48)x=-48;pos.setX(i,x);}
   pos.needsUpdate=true;
   rainPts.position.set(charGroup.position.x,0,charGroup.position.z);}}
 /* thunder */
 if(envWeather==='storm'){thunderT-=dt;
  if(thunderT<=0){thunderT=rand(6,16);
   if(envBase)renderer.toneMappingExposure*=1.22;
   setTimeout(()=>{if(playing)noise(.9,.07,220);},rand(300,1200));}}
 /* clouds drift + darken */
 clouds.forEach(c=>{c.position.x+=c.userData.sp*dt*(envWeather==='storm'?2:1);
  if(c.position.x>140)c.position.x=-140;});
 clouds.forEach(c=>{c.userData.mat.color.set(
   envWeather==='storm'?0xa9bcc9:envWeather==='rain'?0xd7e6ef:0xffffff)
   .lerp(_c2.set(0xffb98a),sunsetF*.55).lerp(_c2.set(0x2a3550),nightF*.8);
  c.userData.mat.emissive.set(0xdcecf7)
   .lerp(_c2.set(0xff9a5e),sunsetF*.5).lerp(_c2.set(0x141c2e),nightF*.85);});
 const ec=updateEnvironment._ec||(updateEnvironment._ec=$('envCurrent'));
 const _et='Now: '+phaseName()+(envTimeMode==='auto'?' (auto cycle)':' (fixed)')+' · '+(envWeather==='clear'?'🌤️ Clear':envWeather==='rain'?'🌧️ Rain':'⛈️ Storm')+(envWeatherMode==='auto'?' (auto weather)':'');
 if(ec&&updateEnvironment._et!==_et){updateEnvironment._et=_et;ec.textContent=_et;}
}

/* ---------- gameplay state machine ---------- */
let playing=false,state='idle',castStartMs=0; /* idle|power|cast|wait|bite|reel */
let power=0,powerDir=1,castDist=0,biteTimer=0,biteWindow=0,hooked=null;
let tension=0,progress=0,reelHeld=false,sharkTimer=0,fishPull=0,castAnim=9,hookAnim=9;
const castFrom=new THREE.Vector3();let castDur=.9;
let reelDist0=12,reelLateral=0,reelDistNow=12,strugglePh=0; /* tug-of-war */
/* mechanics 16 Dec: nibble telegraph, two-sided tension + combo, fish
   behaviour phases, hold-release sweet-spot cast, reel camera dolly,
   staged shark warning. Economy untouched except tiny combo bonus. */
let perfectCast=false,castHolding=false,castHoldT=0,castHoldStart=0,waitT=0,nibbleAt=[],nibbleT=0,nibblesSeen=0;
let combo=1,comboT=0,comboBest=1,comboOutT=0,fishPhase='tired',phaseT=0,sharkWarn=0,dolly=0,dollyHold=false;
const SAFE_LO=32,SAFE_HI=78,SWEET_LO=.70,SWEET_HI=.86;
function fishCue(msg,warn){const el=$('fishCue');if(!el)return;
 el.textContent=msg||'';el.className=msg?('on'+(warn?' warn':'')):'';}
function rarityRank(sp){return !sp?0:sp.boss?5:sp.chest?1:
 ({Common:0,Uncommon:1,Rare:2,Epic:3,Legendary:4}[sp.rarity]||0);}
/* Catch difficulty (Tuan, 17 Dec): higher-tier fish are harder, and a
   rod whose tier matches the fish makes it easier. Fish tier =
   Common 1, Uncommon 2, Rare 3, Epic 4, Legendary 5; Boss also counts
   as tier 5 for rod matching (still harder via base pull, phase
   aggression and its landing factor), chest as tier 2.
   gap = fishTier - rodTier: gap>0 under-rodded (stronger pull, faster
   tension needle, slower landing, faster escape, more run/headshake),
   gap=0 matched (baseline for that rarity — still harder as rarity
   rises via basePull/tScale/phase weights), gap<0 rod advantage.
   Coefficients tuned by simulation (pulse-reel controller): matched
   ladder lands Common ~6.5s -> Legendary ~15.6s; Legendary one rod
   tier under ~29s, two under ~65s, three+ under practically needs a
   rod upgrade. Over-rodded Common still needs ~3s of reeling. */
function catchDifficulty(sp,rodTier){
 const fishTier=Math.min(rarityRank(sp)+1,5),rt=clamp(rodTier||save.rod||1,1,5);
 const gap=fishTier-rt;
 /* v2: gap>0 tension jauh lebih berat + mudah lepas; gap=0 spesialis
    (bukan chest) reel ringan; gap<0 ikan kecil cepat naik, tanpa bonus
    spesialis di roll (pickSpecies hanya rarity persis = rod.spec). */
 const specialist=gap===0&&!(sp&&sp.chest);
 const pullMul=specialist?.94:gap>0?clamp(1+gap*.1,1,1.4):clamp(1+gap*.08,.68,1);
 const tensionMul=specialist?.92:gap>0?clamp(1+gap*.09,1,1.36):clamp(1+gap*.06,.76,1);
 const progressMul=specialist?1.1:gap>0?clamp(1-gap*.07,.72,1):clamp(1-gap*.1,1,1.4);
 const escapeMul=specialist?.94:gap>0?clamp(1+gap*.07,1,1.28):clamp(1+gap*.06,.76,1);
 /* phase aggression: rarity, shifted by the rod gap */
 const phaseK=clamp((rarityRank(sp)+gap*.2)/5,0,1);
 /* single comparable score (matched Common ~1): pull x needle x
    escape / landing speed, on top of the rarity base pull */
 const basePull=sp&&sp.chest?.9:.72+rarityRank(sp)*.17;
 const score=basePull*pullMul*tensionMul*escapeMul/progressMul;
 const label=gap>=2?'⚠️ Rod underpowered for this fish — upgrade rod!':
  gap===1?'Rod slightly under this fish — careful!':
  specialist?'🎯 Specialist rod — matched rarity, reel lighter':
  gap===0?'Rod matched to this fish':
  'Rod advantage — small fish, fast landing';
 return{fishTier,rodTier:rt,gap,specialist,pullMul,tensionMul,progressMul,
  escapeMul,phaseK,score,label};}
function phaseLabel(){return fishPhase==='run'?'💨 Running!':
 fishPhase==='shake'?'⚠️ Headshake — ease off!':'💤 Tired — reel!';}
function nextPhase(first){const k=catchDifficulty(hooked,save.rod).phaseK;
 const wRun=.22+.30*k,wShake=.13+.19*k;let p='tired';const x=Math.random();
 if(!first&&x<wRun)p='run';else if(!first&&x<wRun+wShake)p='shake';
 if(!first&&p===fishPhase&&Math.random()<.7)p=p==='tired'?'run':'tired';
 fishPhase=p;
 phaseT=first?.9:p==='run'?rand(1.1,1.9)+k*.5:p==='shake'?rand(.65,1.05):
  Math.max(.8,rand(1.5,2.6)-k*.7);}
function comboBonus(){return comboBest>=2?Math.min(16,(comboBest-1)*4):0;}
function resetMech(){combo=1;comboT=0;comboBest=1;comboOutT=0;
 perfectCast=false;dollyHold=false;fishCue('');}
const bobTarget=new THREE.Vector3();
const actionBtn=$('actionBtn');

function setAction(label,cls){document.body.classList.toggle('fishing',state!=='idle');actionBtn.textContent=String(label).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu,'').replace(/\s{2,}/g,' ').trim();
 actionBtn.className=cls||'';}
function meter(show,label){$('meterWrap').className=show?
 ('on '+(state==='reel'?'reel':'power')):'';
 if(label)$('meterLabel').textContent=label;}
function rodTip(){charGroup.updateMatrixWorld(true);
 return rodGroup.localToWorld(new THREE.Vector3(0,ROD_TIP_Y[save.rod-1]*ROD_SCALE,.08*ROD_SCALE));}
function updateLine(){const tip=rodTip();
 const mid=tip.clone().lerp(bobber.position,.5);mid.y-=state==='reel'? .55-(tension/100)*.5:1.6; /* taut line under tension */
 const pts=[];for(let i=0;i<=14;i++){const t=i/14;
  const a=tip.clone().lerp(mid,t),b=mid.clone().lerp(bobber.position,t);
  pts.push(a.lerp(b,t));}
 lineGeo.setFromPoints(pts);}

function startPower(){
 if((save.caught||[]).length>=60){ /* bag cap: never silently discard fish (coin only from selling) */
  toast('🎒 Fish bag full (60/60) — sell fish at the Fish Market first');return;}
 if((save.energy==null?100:save.energy)<=0){
  toast('⚡ No energy — eat, or rest at the windmill to refill energy');return;}
 state='power';power=0;powerDir=1;castHolding=true;castHoldT=0;castHoldStart=performance.now();
 setAction('🎯 RELEASE IN GOLD!');
 meter(true,'CAST: hold-release OR tap-tap — gold zone = Perfect Cast');
 prompt('Hold CAST and release in gold, or quick-tap then tap again in gold');}
function doCast(){if(showcase.on&&showcase.hold)endShowcase(true);castHolding=false;perfectCast=power>=SWEET_LO&&power<=SWEET_HI;petAlerted=false;state='cast';castAnim=0;castStartMs=performance.now();castFrom.copy(rodTip());castDur=.72+power*.38;sfx.cast();save.casts=(save.casts||0)+1;/* no XP for casting: cancel-farm P0 */save.energy=clamp((save.energy==null?100:save.energy)-1,0,100);persist();
 if(save.energy<=12)toast('⚡ Low energy — rest at the windmill to refill energy!');
 const rod=RODS[save.rod-1],bait=currentBait();
 if(!BETA_MODE&&bait.key!=='worm'){if(save.bait[bait.key]>0){save.bait[bait.key]--;
   if(save.bait[bait.key]<=0){save.baitEquipped='worm';paintBait();
    toast('🪱 Out of '+bait.name+' - back to Earthworm');}
   persist();refreshHUD();}
  else{save.baitEquipped='worm';paintBait();}}
 /* Cast in the direction the character is facing — toward open sea,
    an island, or back toward shore. No forced seaward heading
    (restriction removed 16 Dec). On the boat deck the walk heading
    is kept; only while driving does the boat heading apply. */
 if(boatDrive.on&&boatDrive.mode==='drive')charHeading=boatDrive.heading;
 if(camMode==='pov')charHeading=povYaw;
 charGroup.rotation.y=charHeading;
 castDist=(6.5+power*8)*(.88+rod.power*.2)+
  (currentSpot==='dock'?4.5:currentSpot==='boat'?6.5:islandByKey(currentSpot)?4.5:0);
 const spread=power>.92?.55:.3; /* overpower: wilder, no bonus */
 const ang=charHeading+rand(-spread,spread);
 bobTarget.set(charGroup.position.x+Math.sin(ang)*castDist,0,
  charGroup.position.z+Math.cos(ang)*castDist);
 { /* bobber ONLY lands on water — never island/home land, pier or deck.
      Walk the cast ray back to the farthest water point; if the whole
      ray is land (facing inland), swing the angle until it finds water. */
  const isWater=(x,z)=>waterDepthAt(x,z)>.08&&!onPier(x,z)&&!onDeckSurface(x,z)&&!onBoatDeck(x,z)&&
   !ISLANDS.some(i=>onIslandDock(i,x,z));
  const px0=charGroup.position.x,pz0=charGroup.position.z;
  if(!isWater(bobTarget.x,bobTarget.z)){
   let found=null;
   for(let d=castDist;d>=2.2&&!found;d-=.4){
    const x=px0+Math.sin(ang)*d,z=pz0+Math.cos(ang)*d;
    if(isWater(x,z))found=[x,z];}
   for(const off of[.35,-.35,.7,-.7,1.05,-1.05,1.5,-1.5,2.1,-2.1,Math.PI]){
    if(found)break;
    for(let d=castDist;d>=3;d-=.6){
     const x=px0+Math.sin(ang+off)*d,z=pz0+Math.cos(ang+off)*d;
     if(isWater(x,z)){found=[x,z];break;}}}
   if(found)bobTarget.set(found[0],0,found[1]);}}
 bobber.visible=true;line.visible=true;
 bobber.position.copy(rodTip());
 setAction('…');meter(false);
 prompt(perfectCast?'🎯 PERFECT CAST! Faster bite + luck up!':
  power>.92?'💪 Overpowered — wild cast, no bonus':'Casting…');
 if(perfectCast){fishCue('🎯 Perfect Cast!');tone(1180,.16,'triangle',.09);}}
function landBobber(){state='wait';doSplash(bobber.position,false);
 biteTimer=Math.max(.9,(rand(1.6,4.2)-Math.min(1,castDist/60))*currentBait().bite*(isRainy()?.72:1)*(isNight()?.85:1)*(perfectCast?.65:1));
 waitT=0;nibbleT=0;nibblesSeen=0;
 const nNib=1+Math.floor(Math.random()*3); /* 1-3 nibbles before the bite */
 nibbleAt=[.28,.55,.8].slice(0,nNib).map(f=>Math.max(.15,biteTimer*f+rand(-.08,.08)));
 fishCue('');
 setAction('👀 WAIT — DO NOT TAP');
 prompt('Wait… nibbles are not a bite. Tap HOOK only on ⚡ BITE!');}
function startBite(){if(navigator.vibrate)navigator.vibrate(30);state='bite';nibbleT=0;nibbleAt=[];fishCue('');biteWindow=petAlerted?2.8:2.4; /* readable hook window */sfx.bite();
 doSplash(bobber.position,true);
 setAction('⚡ TAP HOOK!','hook');prompt('❗ BITE! Tap HOOK now — do not hold yet');}
function effectiveSpot(){
 if(boatDrive.on&&boat){const islE=islandAt(boat.position.x,boat.position.z,18);
  if(islE&&islandUnlocked(islE))return islE.key;if(islE)return 'dock';}
 const curI=islandByKey(currentSpot);
 return curI&&!islandUnlocked(curI)?'dock':currentSpot;}
function pickSpecies(){
 const eff=effectiveSpot();
 const rod=RODS[save.rod-1],far=clamp((castDist-6.5)/9,0,1),
  extraLuck=currentBait().luck+currentBoat().luck+(perfectCast?.03:0)+(activeBuff()?activeBuff().luck:0)+
   (SPOTS.find(x=>x.key===eff)||SPOTS[0]).luck;
 let total=0;const weights=SPECIES.map(sp=>{
  if(islandByKey(eff)&&!(sp.spots&&sp.spots.includes(eff)))return 0;
  if(sp.spots&&!sp.spots.includes(eff))return 0;
  if(sp.night&&!isNight())return 0;
  if(sp.rain&&!isRainy())return 0;
  let w=sp.w;
  if(sp.spots)w*=1.5;if(sp.night||sp.rain)w*=1.6;
  const attract=BAIT_ATTRACT[save.baitEquipped]||[];
  if(attract.includes(sp.key))w*=(save.baitEquipped==='golden'?4:3); /* bait-specific attraction */
  if(sp.rarity==='Uncommon')w*=0.85+far*0.8+(rod.luck+extraLuck)*2;
  if(sp.rarity==='Rare')w*=1+far*1.6+(rod.luck+extraLuck)*4;
  if(sp.rarity==='Epic')w*=0.35+far*2.2+(rod.luck+extraLuck)*7;
  if(sp.rarity==='Legendary')w*=0.12+far*3+(rod.luck+extraLuck)*10;
  if(sp.rarity===rod.spec)w*=1+rod.specBonus; /* spesialis: rarity persis saja */
  total+=w;return w;});
 /* controlled RNG: no endless dry streaks. After 17 hooks without
    Rare+, the next hook is guaranteed Rare+ from the local pool. */
 if((save.dryStreak||0)>=17){
  let pt=0;const pw=SPECIES.map((sp,i)=>{
   const w=weights[i]>0&&(RARITY_RANK[sp.rarity]||0)>=RARITY_RANK.Rare?weights[i]:0;
   pt+=w;return w;});
  if(pt>0){let pr=Math.random()*pt;
   for(let i=0;i<SPECIES.length;i++){pr-=pw[i];if(pr<=0)return SPECIES[i];}}}
 /* BOSS event: during the window the boss can bite in deep spots,
    golden bait pulls it much harder */
 if(bossActive()&&(eff==='boat'||eff==='dock'||islandByKey(eff))){
  const bw=(save.baitEquipped==='golden'?34:save.baitEquipped==='glow'?20:9)
   *(rod.tier===5?1+rod.specBonus:1); /* Golden Fly spesialis Legendary+Boss */
  if(Math.random()*(total+bw)<bw)
   return Math.random()<.45?SQUID_BOSS:BOSS_FISH;}
 let r=Math.random()*total;
 for(let i=0;i<SPECIES.length;i++){r-=weights[i];if(r<=0)return SPECIES[i];}
 return SPECIES[0];}
function hookFish(forced){state='reel';hookAnim=0;duckAmbience(.16);sfx.hook();
 hooked=forced||(Math.random()<.07?CHEST:pickSpecies()); /* 7% treasure chest */
 hooked.kgRoll=hooked.chest?4:forced?+((hooked.kg[0]+hooked.kg[1])/2).toFixed(2)
  :+rand(hooked.kg[0],hooked.kg[1]).toFixed(2);
 if(!hooked.chest){save.dryStreak=(RARITY_RANK[hooked.rarity]||0)>=RARITY_RANK.Rare?0:(save.dryStreak||0)+1;persist();}
 petAlerted=false;
 tension=45;progress=0;fishPull=rand(.7,1.3);strugglePh=rand(0,9);
 combo=1;comboT=0;comboBest=1;comboOutT=0;sharkWarn=0;dollyHold=false;
 fishCue('');nextPhase(true); /* grace: fish starts tired */
 reelDist0=Math.max(6,Math.hypot(bobber.position.x-charGroup.position.x,
  bobber.position.z-charGroup.position.z));reelDistNow=reelDist0;reelLateral=0;
 {const _rank=rarityRank(hooked),_gap=Math.max(0,catchDifficulty(hooked,save.rod).gap||0);
  sharkTimer=[30,34,40,48,58][Math.min(4,_rank)]+rand(0,5)+(hooked.boss?35:0)+_gap*6+
   currentBoat().shark-(effectiveSpot()==='boat'?3:islandByKey(effectiveSpot())?2:effectiveSpot()==='dock'?1:0);}
 setAction('🧵 HOLD REEL');meter(true,'Hold REEL in green — release in red');
 const diff=catchDifficulty(hooked,save.rod);
 prompt((hooked.chest?'🧰 Something heavy… a TREASURE CHEST?! Reel it in!'
  :hooked.boss?'👑 BOSS FISH ON THE LINE! Hold REEL, ease off in the red!'
  :'🎣 '+hooked.rarity+' fish on! Hold REEL, ease off in the red!')
  +' · '+diff.label);}
function cancelFishing(){if(state==='idle')return;
 endCast('✕ Cast cancelled — hold CAST to fish again');toast('✕ Fishing cancelled');}
function endCast(msg,cls){duckAmbience(.4);state='idle';hooked=null;resetReelSources();petAlerted=false;resetMech();persist();
 bobber.visible=true;line.visible=true;meter(false);
 setAction('🎣 HOLD CAST');prompt(msg||'Hold CAST to fish again');
 if(cls)sfx[cls]();}
function landCatch(){duckAmbience(.4);
 const sp=hooked,kg=+rand(sp.kg[0],sp.kg[1]).toFixed(2);
 const cb=comboBonus(),cbest=comboBest;
 if(sp.chest){ /* treasure chest: coins + XP, not a fish */
  const loot=Math.round(rand(100,400))+cb;
  save.coins+=loot;save.chests=(save.chests||0)+1;persist();
  gainXP(60,'treasure chest');refreshHUD();showCatchFish(sp);
  doSplash(bobber.position,true);sfx.catch();setTimeout(()=>sfx.coin(),420);
  state='idle';hooked=null;resetReelSources();meter(false);setAction('🎣 HOLD CAST');
  prompt('🧰 Treasure! +🪙 '+fmtCoins(loot)+(cb?' (🔥 combo x'+cbest+' +'+cb+')':'')+' · '+fishUSDLabel(sp,kg,loot));resetMech();
  setTimeout(()=>showCatchCard(sp,kg,loot,60),650);return;}
 const buffCoins=activeBuff()&&activeBuff().coins?1+activeBuff().coins:1;
 /* Coin ONLY from selling at Fish Market (Tuan option 1, 20 Dec 2026):
    catch pays XP only; sellValue = agreed base scaled by weight, with
    bait/boat/buff/combo multipliers folded in, paid when sold. */
 const sellValue=Math.round(fishCoinValue(sp,kg)*currentBait().coins*currentBoat().coins*buffCoins)+cb;
 const coins=sellValue;
 if(sp.boss){save.bossKills=(save.bossKills||0)+1;persist();
  setTimeout(()=>toast('👑 BOSS DEFEATED! '+sp.name.replace(/^[👑🦑] BOSS /,'')+' '+kg+' kg · sell value 🪙 '+fmtCoins(coins)+' at Fish Market'),800);}
 const token=Math.floor(rand(1000,999999));
 save.total++;
 save.caught.push({key:sp.key,name:sp.name,emoji:sp.emoji,rarity:sp.rarity,kg,coins,sellValue,token});dexRecord(sp,kg);
 if(save.caught.length>=55)setTimeout(()=>toast('🎒 Fish bag '+save.caught.length+'/60 — sell at the Fish Market before it fills up'),900);
 persist();missionProgress(sp,kg);gainXP(catchXP(sp,kg),sp.rarity+' catch');tutorialEvent('catch');refreshHUD();refreshAquarium();showCatchFish(sp);doSplash(bobber.position,true);
 sfx.catch();
 state='idle';hooked=null;resetReelSources();meter(false);setAction('🎣 HOLD CAST');
 prompt(cb?'🔥 Combo x'+cbest+' bonus +🪙 '+cb+' sell value! Sell at Fish Market · Hold CAST to fish again'
  :'Hold CAST to fish again');resetMech();
 setTimeout(()=>showCatchCard(sp,kg,coins,catchXP(sp,kg)),650);}
$('catchOk').addEventListener('click',closeModals);
{const cb=$('cancelBtn');if(cb)cb.addEventListener('click',cancelFishing);}
$('catchShow').addEventListener('click',startShowcase);
$('showcaseDone').addEventListener('click',()=>endShowcase());
$('showcaseShot').addEventListener('click',showcaseScreenshot);

let reelPointerId=null,reelKeyHeld=false,actionPointerId=null;
function refreshReelHeld(){reelHeld=reelPointerId!==null||reelKeyHeld;}
function resetReelSources(){reelPointerId=null;reelKeyHeld=false;actionPointerId=null;reelHeld=false;}
actionBtn.addEventListener('pointerdown',e=>{e.preventDefault();actionPointerId=e.pointerId;
 try{actionBtn.setPointerCapture(e.pointerId);}catch(_){}
 if(!playing||uiBlocked())return;
 if(boatDrive.on&&boatDrive.mode==='drive')return; /* no fishing while driving */
 if(state==='idle'&&save.rodEquipped===false){save.rodEquipped=true;persist();applyRodEquip();toast('🎣 Rod equipped');}
 else if(state==='idle')startPower();
 else if(state==='power'&&!castHolding)doCast();
 else if(state==='wait'&&nibbleT>0){ /* hooked a nibble: fish backs off,
   cast continues, no extra bait loss */
  nibbleT=0;petAlerted=false;biteTimer+=rand(1.4,2.4);waitT=0;
  nibbleAt=[biteTimer*.45];doSplash(bobber.position,false,true);
  tone(300,.18,'sine',.05,180);fishCue('💨 Too soon — it backed off…',true);
  prompt('That was just a nibble! Wait for the ⚡ BITE!');}
 else if(state==='bite'){hookFish();if(e.pointerId===-1)reelKeyHeld=true;else reelPointerId=e.pointerId;refreshReelHeld();if(navigator.vibrate)navigator.vibrate(30);}
 else if(state==='reel'){if(e.pointerId===-1)reelKeyHeld=true;else reelPointerId=e.pointerId;refreshReelHeld();}});
['pointerup','pointercancel'].forEach(ev=>
 actionBtn.addEventListener(ev,e=>{
  if(e.pointerId===-1)reelKeyHeld=false;
  else if(reelPointerId===e.pointerId)reelPointerId=null;
  refreshReelHeld();
  const _sameAction=actionPointerId===e.pointerId;
  if(_sameAction)actionPointerId=null;
  if(_sameAction&&state==='power'&&castHolding){
   if(performance.now()-castHoldStart>=180)doCast(); /* hold-release */
   else{castHolding=false; /* quick tap: tap-tap, meter ping-pongs */
    setAction('🎯 TAP IN GOLD!');meter(true,'Tap CAST in the gold zone = Perfect Cast');
    prompt('Tap CAST again in the gold zone for a Perfect Cast!');}}}));
/* ---------- PC keyboard controls (WASD + shortcuts) ---------- */
const keysDown=new Set();
function updateKeyVec(){
 const f=(keysDown.has('KeyW')||keysDown.has('ArrowUp')?1:0)
  -(keysDown.has('KeyS')||keysDown.has('ArrowDown')?1:0);
 const r=(keysDown.has('KeyD')||keysDown.has('ArrowRight')?1:0)
  -(keysDown.has('KeyA')||keysDown.has('ArrowLeft')?1:0);
 const run=keysDown.has('ShiftLeft')||keysDown.has('ShiftRight');
 const len=Math.hypot(r,f);
 if(!len){keyVec.x=keyVec.y=keyVec.mag=0;return;}
 const mag=run?1:.62; /* walk by default, Shift = run (full tilt) */
 keyVec.x=r/len*mag;keyVec.y=-f/len*mag;keyVec.mag=mag;}
addEventListener('keydown',e=>{
 const tag=(e.target&&e.target.tagName)||'';
 if(tag==='INPUT'||tag==='TEXTAREA'||e.metaKey||e.ctrlKey||e.altKey)return;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 const gateOn=$('seasonGate').classList.contains('on');
 const modalOn=!!document.querySelector('.modal.on');
 if(!gateOn&&!modalOn&&!showcase.on&&!npcDialogState){keysDown.add(e.code);updateKeyVec();}
 else{keysDown.clear();updateKeyVec();}
 if(e.repeat)return;
 if(npcDialogState){
  if(e.code==='KeyE'||e.code==='Enter'||e.code==='Space')npcDialogNext();
  else if(e.code==='Escape')cancelNpcDialog();
  return;}
 if(e.code==='Escape'){
  if(showcase.on)endShowcase();
  else if(gateOn)$('seasonGate').classList.remove('on');
  else if(modalOn)closeModals();}
 else if(gateOn||showcase.on)return;
 else if(e.code==='KeyM'&&playing){
  if($('mapModal').classList.contains('on'))closeModals();
  else if(!modalOn)openMap();}
 else if((e.code==='KeyI'||e.code==='KeyB')&&playing){
  if($('inventoryModal').classList.contains('on'))closeModals();
  else if(!modalOn)$('bagBtn').click();}
 else if(modalOn)return;
 else if(e.code==='Space'){if(playing){jumpHeld=true;doJump();}
  else $('startBtn').click();}
 else if(e.code==='KeyF'){
  if(playing)actionBtn.dispatchEvent(new PointerEvent('pointerdown',{pointerId:-1}));
  else $('startBtn').click();}
 else if(e.code==='Enter'&&!playing)$('startBtn').click();
 else if(e.code==='KeyQ'&&playing&&boatDrive.on){gasHeld=false;brakeHeld=false;if(boatDrive.mode==='drive')toggleBoatMode();disembarkBoat(true);} /* Q = disembark */
 else if(e.code==='KeyE'&&playing){
  if($('interactBtn').classList.contains('on')&&!boatDrive.on)doInteract();
  else if(boatDrive.on){jumpHeld=true;doJump();}} /* only JUMP exits drive */
 else if(e.code==='KeyC'&&playing)$('camBtn').click();
 else if(playing&&/^Digit[1-6]$/.test(e.code)){
  const slot=document.querySelectorAll('#hotbar .slot')[+e.code.slice(5)-1];
  if(slot)slot.click();}});
addEventListener('keyup',e=>{keysDown.delete(e.code);updateKeyVec();
 if(e.code==='Space'||e.code==='KeyQ'||e.code==='KeyE')releaseJump();
 if(e.code==='KeyF'){
  actionBtn.dispatchEvent(new PointerEvent('pointerup',{pointerId:-1}));}});
addEventListener('blur',()=>{keysDown.clear();updateKeyVec();resetReelSources();castHolding=false;});

function updateGame(dt,t){
 const rdt=dt; /* substeps already partition real time: using rawDt here ran bite/tension timers up to 6x fast at low FPS = 'got away' instantly */
 /* rod swing */
 castAnim+=dt;hookAnim+=dt;
 const swing=state==='cast'&&castAnim<.55?Math.sin(castAnim/.55*Math.PI)*.85:0;
 const bend=state==='reel'?tension/100*.68:0;
 if(!lewis){rodGroup.rotation.x=((state==='wait'||state==='bite')
   ?ROD_WAIT_PITCH:ROD_BASE.x)+swing-bend+Math.sin(t*1.3)*.015;
  rodGroup.rotation.z=((state==='wait'||state==='bite')
   ?ROD_WAIT_LAT:ROD_BASE.z)+(state==='reel'
   ?clamp(reelLateral*.055,-.22,.22)+Math.sin(t*9)*.025*(tension/60):0);}
 if(reelSpin)reelSpin.rotation.x+=reelHeld?dt*14:0;

 if(state==='power'){castHoldT+=Math.min(rawDt||rdt,2); /* real time: tap vs hold */
  const pdt=Math.min(rdt,.08); /* low FPS: never jump over the sweet spot */
  if(castHolding)power=Math.min(1,power+pdt*.78); /* ~1.28s to full */
  else{power+=powerDir*pdt*.85;
   if(power>=1){power=1;powerDir=-1;}if(power<=0){power=0;powerDir=1;}}
  $('meterFill').style.width=(power*100)+'%';
  $('progressLabel').textContent=power>=SWEET_LO&&power<=SWEET_HI?
   '🎯 PERFECT zone — release!':power>SWEET_HI?
   '💪 Overpower — no bonus':'Charge… gold zone = Perfect Cast';}
 else if(state==='cast'){
  /* visible throwing arc: rod tip -> high apex -> splash point */
  const k=clamp(castAnim/castDur,0,1),e=k*k*(3-2*k);
  bobber.position.lerpVectors(castFrom,bobTarget,e);
  bobber.position.y+=Math.sin(k*Math.PI)*(2.6+castDist*.22);
  bobber.rotation.x+=dt*9;
  if(k>=1||performance.now()-castStartMs>2400){
   bobber.position.copy(bobTarget);landBobber();}}
 else if(state==='wait'||state==='bite'){
  if(nibbleT>0)nibbleT-=rdt;
  const dip=state==='bite'?.34:nibbleT>0?
   Math.sin(clamp(nibbleT/.45,0,1)*Math.PI)*.13:0; /* nibble << bite dip */
  bobber.position.y=Math.sin(t*2.6)*.14-dip;
  bobber.rotation.x=Math.sin(t*2.2)*.25+(nibbleT>0?Math.sin(t*22)*.18:0);
  if(state==='wait'){waitT+=rdt;biteTimer-=rdt;
   if(nibbleAt.length&&waitT>=nibbleAt[0]){nibbleAt.shift();nibblesSeen++;
    nibbleT=.45;doSplash(bobber.position,false,true);
    tone(540,.07,'sine',.035,420);
    if(navigator.vibrate)navigator.vibrate(8);
    fishCue('👀 nibble… wait for it');}
   if(biteTimer<=0)startBite();}
  else{biteWindow-=rdt;
   if(biteWindow<=0)endCast('💨 It got away… hold CAST to try again','fail');}}
 else if(state==='reel'){
  /* energy drains only while fishing: cast (doCast) + reeling here */
  save.energy=clamp((save.energy==null?100:save.energy)-rdt*(reelHeld?.35:.15),0,100);
  updateGame._energyHudT=(updateGame._energyHudT||0)+rdt;
  if(updateGame._energyHudT>=.25){updateGame._energyHudT=0;refreshHUD();}
  const rod=RODS[save.rod-1];
  const diff=catchDifficulty(hooked,save.rod); /* rod-vs-fish tier match */
  phaseT-=rdt;if(phaseT<=0)nextPhase(false);
  const basePull=hooked.chest?.9:.72+rarityRank(hooked)*.17;
  const phasePull=fishPhase==='run'?1.55:fishPhase==='shake'?1.18:.55;
  fishPull=clamp(basePull*phasePull*diff.pullMul+Math.sin(t*2.7+strugglePh)*.08,.3,3.2);
  const inSafe=tension>=SAFE_LO&&tension<=SAFE_HI;
  if(reelHeld&&inSafe){comboT+=rdt;comboOutT=0;
   combo=Math.min(5,1+Math.floor(comboT/1.6));
   comboBest=Math.max(comboBest,combo);}
  else if(!inSafe){comboOutT+=rdt;
   if(comboOutT>.6){combo=1;comboT=0;}} /* .6s grace out of the green */
  else comboOutT=0;
  const phaseProg=fishPhase==='tired'?1.45:fishPhase==='run'?.7:.5;
  if(reelHeld){progress+=Math.min(rdt*16,8)*rod.reel*diff.progressMul*(1+(combo-1)*.18)*
    phaseProg*(tension>82?.45:1)*(hooked.boss?.65:hooked.chest?.85:1);
   const tScale=(.62+rarityRank(hooked)*.16+Math.min(1.1,(hooked.kgRoll||1)/14))*diff.tensionMul;
   tension+=clamp(rdt*tScale*((11*fishPull-3)+(fishPhase==='shake'?10:0)),-4.2,4.2); /* needle: rarity+weight+rod gap, still readable */
   if(Math.random()<dt*(6+tension*.14))sfx.reelTense(tension,fishPhase);
   if(tension>80&&Math.random()<dt*2.2)sfx.lineStrain();}
  else{tension-=Math.min(rdt*(fishPhase==='shake'?22:16)/diff.tensionMul,5);
   progress-=rdt*(tension<18?4.5:1.6)*fishPull*diff.escapeMul*(fishPhase==='run'?1.5:1);}
  tension=clamp(tension,0,100);progress=clamp(progress,0,100);
  /* TUG-OF-WAR: bobber distance is locked to the Landing % diagram —
     progress up = fish pulled closer; ease off = progress drops and the
     fish drags the bobber back out. Plus left/right struggle swimming. */
  const p=progress/100;
  const rarityAmp=hooked.rarity==='Legendary'?1.5:hooked.rarity==='Epic'?1.3:
   hooked.rarity==='Rare'?1.15:hooked.rarity==='Uncommon'?1.07:1;
  const burst=.55+.45*Math.sin(t*1.7+strugglePh);      /* struggle bursts */
  const tug=Math.sin(t*2.3+strugglePh*2)*.55*burst*(1-p*.6)
   +(reelHeld?-.18:.5*fishPull);                        /* fish pulls back when you ease off */
  reelDistNow=clamp(reelDist0*(1-p)+3.3*p+tug,3.1,reelDist0+1.2);
  reelLateral=(Math.sin(t*3.6+strugglePh)*1.95+Math.sin(t*6.1+strugglePh*3)*.65)
   *rarityAmp*fishPull*burst*(1-p*.55);
  const fwdX=Math.sin(charHeading),fwdZ=Math.cos(charHeading);
  const perpX=fwdZ,perpZ=-fwdX;                          /* left/right of cast line */
  bobber.position.set(
   charGroup.position.x+fwdX*reelDistNow+perpX*reelLateral,
   Math.sin(t*(fishPhase==='shake'?19:11))*.16-Math.max(0,Math.sin(t*3.7+strugglePh))*.22*(tension/100),
   charGroup.position.z+fwdZ*reelDistNow+perpZ*reelLateral);
  bobber.rotation.x=Math.sin(t*7)*.4;bobber.rotation.z=Math.sin(t*5.6+strugglePh)*.45;
  /* fish thrashing at the surface near the bobber */
  if(Math.random()<dt*(fishPhase==='tired'?1.5:5+burst*4))doSplash(bobber.position,Math.random()<.25,true);
  updateStruggleRings(dt,t);
  $('meterFill').style.width=tension+'%';
  $('progressLabel').textContent='Landing '+Math.round(progress)+'% · '+
   phaseLabel()+(combo>1?' · 🔥 Combo x'+combo:'')+
   (tension>88?' · ⚠️ SNAP RISK!':tension<18?' · ⚠️ Too slack!':'');
  if(progress>=100){landCatch();return;} /* landed this frame beats shark/snap */
  /* shark steal: staged fair warning 9s / 6s / 3.5s countdown */
  sharkTimer-=rdt;
  const sw=sharkTimer<=3.5?3:sharkTimer<=6?2:sharkTimer<=9?1:0;
  if(sw>sharkWarn){sharkWarn=sw;
   if(sw===1){prompt('🦈 A shark is circling… land it soon!');
    tone(196,.35,'sawtooth',.05,147);}
   if(sw===2){prompt('🦈 SHARK CLOSING IN — reel fast, keep the needle green!');
    sfx.shark();}}
  if(sharkWarn===3&&sharkTimer>0)
   prompt('🦈 SHARK IN '+Math.ceil(sharkTimer)+'s — LAND IT NOW!');
  if(sharkTimer<=0){sfx.shark();doSplash(bobber.position,true);
   endCast('🦈 The shark stole your '+hooked.name+'!','fail');return;}
  if(tension>=100){endCast('💥 Line snapped! Ease off in the red zone','fail');return;}}
 if(state==='idle'){save.energy=clamp((save.energy==null?100:save.energy)+rdt*.25,0,100);}
 if(state==='idle'||state==='power'){
  const tip=rodTip();
  bobber.position.set(tip.x,tip.y-.62+Math.sin(t*2.1)*.05,tip.z+.18);
  bobber.rotation.x=Math.sin(t*1.8)*.18;}
 if(state!=='reel')struggleRings.forEach(r=>r.visible=false);
 if(bobber.visible)updateLine();
 /* catch fish arc */
 if(catchFish&&catchT<2.6){catchT+=dt;
  if(catchMixer)catchMixer.update(dt);
  const k=catchT/2.6;
  catchFish.position.lerpVectors(bobber.position,new THREE.Vector3(charGroup.position.x,charGroup.position.y+3.2,charGroup.position.z+2.2),Math.min(1,k*1.6));
  catchFish.position.y+=Math.sin(Math.min(1,k)*Math.PI)*2.6;
  catchFish.rotation.y+=dt*2.4;
  if(catchT>=2.6){world.remove(catchFish);catchFish=null;}}
}

/* ---------- ambient animation ---------- */
function waveHeightJS(x,z,t){ /* mirror of the water vertex shader */
 const tt=t*waterU.uWaveSpeed.value;
 const h=(Math.sin(x*.32+tt*1.15)*.14+Math.sin(z*.41-tt*.9)*.11
  +Math.sin((x+z)*.18+tt*.6)*.17+Math.sin(Math.hypot(x,z)*.22-tt*1.3)*.07)
  *waterU.uWaveAmp.value;
 const damp=clamp((homeShoreDist(x,z)+2)/16,0,1),sm=damp*damp*(3-2*damp);
 return h*(.16+.84*sm);}
function updateBoatBuoyancy(dt,t){
 if(!boat)return;
 const bh=boatDrive.heading,bs=Math.sin(bh),bc=Math.cos(bh);
 const wAt=(lx,lz)=>waveHeightJS(boat.position.x+lx*bc+lz*bs,
   boat.position.z-lx*bs+lz*bc,t);
 const wBow=wAt(0,4.2),wStern=wAt(0,-4.2),wPort=wAt(-1.8,0),wStar=wAt(1.8,0);
 const lift=Math.min(.16,Math.abs(boatDrive.speed)*.014);
 const targetY=boatBaseY+clamp((wBow+wStern+wPort+wStar)/4,-.12,.24)*.62+lift;
 const ky=1-Math.exp(-dt*3.2),kr=1-Math.exp(-dt*2.6);
 boat.position.y+=(targetY-boat.position.y)*ky;
 const pitchT=clamp((wStern-wBow)/8.4,-1,1)*.55-Math.abs(boatDrive.speed)*.0045;
 const rollT=clamp((wPort-wStar)/3.6,-1,1)*.4+boatDrive.lean;
 boat.rotation.x+=(pitchT-boat.rotation.x)*kr;
 boat.rotation.z+=(rollT-boat.rotation.z)*kr;
 waterU.uBoat.value.set(boat.position.x,boat.position.z,6.8);
 if(boatDrive.on){syncBoatChar();if(boatDrive.air)charGroup.position.y+=jumpY;}
 if(boatWake){boatWake.position.set(boat.position.x,.07,boat.position.z);
  boatWake.rotation.y=bh;
  const spK=clamp(Math.abs(boatDrive.speed)/9,0,1);
  boatWake.userData.u.uK.value=boatDrive.on?spK:
   boatWake.userData.u.uK.value*Math.exp(-dt*2.4);
  boatWake.userData.u.uTime.value=t;
  boatWake.scale.set(1+spK*.25,1,1+Math.abs(boatDrive.speed)*.07);}}
function updateAmbient(dt,t){
 waterU.uTime.value=t;
 const _aqNear=Math.hypot(camera.position.x+7.5,camera.position.z+16.7)<45;
 if(_aqNear)aquariumFish.forEach(m=>{const u=m.userData;if(u.mixer)u.mixer.update(dt);
  const ph=t*u.sp+u.ph,zz=Math.sin(ph)*u.range;
  m.position.set(u.xOff+Math.sin(t*.9+u.ph)*.14,u.y+Math.sin(t*1.7+u.ph)*.17,zz);
  const targetRot=Math.cos(ph)>=0?0:Math.PI;
  let dr=targetRot-m.rotation.y;while(dr>Math.PI)dr-=Math.PI*2;while(dr<-Math.PI)dr+=Math.PI*2;
  m.rotation.y+=dr*Math.min(1,dt*2.6);
  m.rotation.x=Math.sin(t*2.2+u.ph)*.07;
  m.rotation.z=Math.sin(t*3+u.ph)*.06;});
 if(_aqNear)aquariumPlants.forEach(cl=>{cl.rotation.x=Math.sin(t*1.15+cl.userData.ph)*.045;
  cl.rotation.z=Math.cos(t*.9+cl.userData.ph)*.03;});
 if(_aqNear)aquariumCaustics.forEach(tx=>{tx.offset.x=(t*.016)%1;tx.offset.y=(t*.011)%1;});
 /* pool/canal/fountain/waterfall water flows (textured, animated) */
 ANIM_WATER.forEach(w=>{w.tex.offset.x=(t*w.sx)%1;w.tex.offset.y=(t*w.sy)%1;});
 ANIM_JETS.forEach(j=>{j.m.position.y=j.y+Math.sin(t*3.2+j.ph)*.14;
  if(j.jet)j.m.scale.y=1+Math.sin(t*4.1)*.16;});
 if(aquariumBubbles&&_aqNear){const pos=aquariumBubbles.geometry.attributes.position;
  const base=aquariumBubbles.userData.base||[];
  for(let i=0;i<pos.count;i++){let y=pos.getY(i)+dt*(.42+((i*37)%5)*.09);
   if(y>4.12)y=1.55;pos.setY(i,y);
   if(base[i]){pos.setX(i,base[i][0]+Math.sin(t*2.6+base[i][2])*.045);
    pos.setZ(i,base[i][1]+Math.cos(t*2.2+base[i][2])*.045);}}
  pos.needsUpdate=true;}
 /* buoyancy/wake run every rendered frame in updateBoatBuoyancy
    BEFORE the camera (was 30Hz ambient AFTER camera: hull stepped
    against a stale camera = high-frequency shake, Tuan 19 Dec) */
 updateEngineSound();
 if(buoy){buoy.position.y=-.05+Math.sin(t*1.25+2)*.12;
  buoy.rotation.x=Math.sin(t*.9)*.14;buoy.rotation.z=Math.cos(t*.8)*.12;}
 /* shark: deep water ONLY (z>=SHARK_MIN_Z). It steers toward a target in
    the deep zone and turns back at the boundary — it can never reach the
    sand, shoreline or pier shallows, even while reeling near shore. */
 {const st=sharkState;
  if(state==='reel'||state==='wait'||state==='bite'){
   const warnK=state==='reel'&&sharkWarn?1:0;
   st.tx=clamp(bobber.position.x+Math.sin(t*.45)*(warnK?3:9),-130,140);
   st.tz=clamp(Math.max(SHARK_MIN_Z+3,bobber.position.z+(warnK?4:7))+Math.cos(t*.45)*3,
    SHARK_MIN_Z+3,190);}
  else{st.retarget-=dt;
   if(st.retarget<=0||Math.hypot(st.tx-st.x,st.tz-st.z)<4){
    const rr=Math.random();
    if(rr<.25){st.tx=rand(72,102);st.tz=rand(104,144);} /* coral deep */
    else if(rr<.45){st.tx=rand(-130,-70);st.tz=rand(70,130);} /* deep-sea isle */
    else if(rr<.6){st.tx=rand(-40,50);st.tz=rand(120,185);} /* golden deep */
    else{st.tx=rand(-34,34);st.tz=rand(SHARK_MIN_Z+3,54);}
    st.retarget=rand(7,13);}}
  const want=Math.atan2(st.tx-st.x,st.tz-st.z);
  let dh=want-st.heading;while(dh>Math.PI)dh-=Math.PI*2;while(dh<-Math.PI)dh+=Math.PI*2;
  st.heading+=clamp(dh,-.55*dt,.55*dt); /* smooth turn, incl. boundary turn-back */
  const spd=state==='reel'?3.4:2.1;
  st.x+=Math.sin(st.heading)*spd*dt;st.z+=Math.cos(st.heading)*spd*dt;
  if(st.z<SHARK_MIN_Z){st.z=SHARK_MIN_Z; /* hard wall: reflect back to deep */
   if(Math.cos(st.heading)<0)st.heading=Math.PI-st.heading;}
  if(st.z>200){st.z=200;if(Math.cos(st.heading)>0)st.heading=Math.PI-st.heading;}
  if(st.x<-165){st.x=-165;if(Math.sin(st.heading)<0)st.heading=-st.heading;}
  if(st.x>155){st.x=155;if(Math.sin(st.heading)>0)st.heading=-st.heading;}
  /* never into Coral Island shallows/reef or onto its dock */
  for(const isl of ISLANDS){const di=Math.hypot(st.x-isl.x,st.z-isl.z);
   if(di<isl.r+5&&di>.01){st.x=isl.x+(st.x-isl.x)/di*(isl.r+5);
    st.z=isl.z+(st.z-isl.z)/di*(isl.r+5);st.heading+=Math.PI*.7;}}
  if(shark){shark.position.set(st.x,-1.2+Math.sin(t*1.4)*.14,st.z);
   shark.rotation.y=st.heading+Math.PI/2;
   shark.rotation.z=Math.sin(t*2.6)*.07;}
  if(sharkFin){sharkFin.position.set(st.x,.42+Math.sin(t*2.2)*.14,st.z);
   sharkFin.rotation.y=st.heading+Math.PI/2;
   const fw=state==='reel'&&sharkWarn?1+sharkWarn*.35+Math.sin(t*6)*.12:1;
   sharkFin.scale.set(.32*fw,fw,fw);}}
 /* fish schools: each fish circles its OWN fixed zone centre forever.
    No character/bobber input at all — walking the shore cannot drag them. */
 swimmers.forEach(s=>{if(!s.visible)return;const u=s.userData;
  if(u.mixer)u.mixer.update(dt);
  const a=t*u.sp+u.ph;
  const fx=u.zone.x+Math.sin(a)*u.r;
  const fz=u.zone.z+Math.cos(a)*u.r;
  s.position.set(fx,Math.min(u.h+Math.sin(t*1.6+u.ph)*.05,
   -((u.halfH||.3)+.5)),fz); /* top stays below wave trough */
  const dx=Math.cos(a)*u.sp,dz=-Math.sin(a)*u.sp;
  s.rotation.y=Math.atan2(dx,dz);});
 updateTierFx(t);updateRodTrail(t);updateFishBend(t);
 palmCrowns.forEach(c=>{c.g.rotation.z=Math.sin(t*.9+c.ph)*.045;
  c.g.rotation.x=Math.cos(t*.7+c.ph)*.035;});
 birds.forEach(b=>{if(!b.visible)return;const u=b.userData,a=t*u.sp+u.ph;
  b.position.set(Math.sin(a)*u.r,u.h+Math.sin(t*.8+u.ph)*1.4,-14+Math.cos(a)*u.r*.7);
  b.rotation.y=a+Math.PI/2;
  const flap=Math.sin(t*7+u.ph)*.65;u.w1.rotation.z=flap;u.w2.rotation.z=-flap;});
 foamRings.forEach(r=>{if(!r.visible)return;
  const k=(t*.22+r.userData.ph)%1;r.scale.setScalar(.7+k*2.6);
  r.material.opacity=.3*(1-k);
  r.position.z=r.userData.baseZ+Math.sin(t*.9+r.userData.ph)*.55;});
 crabs.forEach(c=>{if(!c.visible)return;const u=c.userData;
  const a=t*u.sp+u.ph;
  c.position.x=u.cx+Math.sin(a)*u.r;c.position.z=u.cz+Math.cos(a*1.3)*u.r*.55;
  c.position.y=(u.baseY!=null?u.baseY:sandHeight(c.position.x,c.position.z))+.02+Math.abs(Math.sin(t*9+u.ph))*.05;
  c.rotation.y=Math.cos(a)>0?Math.PI/2:-Math.PI/2;});
 gulls.forEach(g=>{if(!g.visible)return;const u=g.userData,a=t*u.sp+u.ph;
  g.position.set((u.cx||0)+Math.sin(a)*u.r,u.h+Math.sin(t*.9+u.ph)*1.6,(u.cz==null?16:u.cz)+Math.cos(a)*u.r*.6);
  g.rotation.y=a+Math.PI;g.rotation.z=Math.sin(t*1.3+u.ph)*.18;
  const flap=Math.sin(t*8+u.ph)*.7;
  u.w1.rotation.z=flap;u.w2.rotation.z=-flap;});
 for(const n of SHOP_NPC_MODELS){
  const dx=charGroup.position.x-n.position.x,dz=charGroup.position.z-n.position.z;
  n.visible=(dx*dx+dz*dz)<110*110;
  if(n.visible){n.position.y=n.userData.baseY+.02+Math.sin(t*1.8+n.userData.ph)*.02;
   n.rotation.y=n.userData.ry+Math.sin(t*.55+n.userData.ph)*.16;}}
 if(npcGroup){npcGroup.position.y=npcGroundY(8.6,2.2);
  npcGroup.rotation.y=-2.0+Math.sin(t*.6)*.22; /* idle sway/look */
  npcGroup.rotation.z=Math.sin(t*1.4)*.02;}
 updateWanderNpcs(dt,t);
 islandNpcs.forEach(g=>{g.position.y=g.userData.baseY+Math.abs(Math.sin(t*1.7+g.userData.ph))*.05;
  g.rotation.y=g.userData.ry+Math.sin(t*.55+g.userData.ph)*.18;});
 if(splashT<1){splashT+=dt;
  for(let i=0;i<splashN;i++){splashVel[i].y-=9.8*dt;
   splashPos[i*3]+=splashVel[i].x*dt;splashPos[i*3+1]+=splashVel[i].y*dt;
   splashPos[i*3+2]+=splashVel[i].z*dt;
   if(splashPos[i*3+1]<0)splashPos[i*3+1]=0;}
  splashGeo.attributes.position.needsUpdate=true;
  if(splashT>=1)splash.visible=false;}
}

/* ---------- main loop / resize ---------- */
function resize(){const w=innerWidth,h=innerHeight;setTimeout(()=>{try{const el=$('gfxCurrent');if(el&&typeof renderDiag==='function'){const d=renderDiag();el.textContent='Graphics: '+d.mode.toUpperCase()+' · render '+d.buffer[0]+'×'+d.buffer[1]+' · screen '+d.css[0]+'×'+d.css[1]+' · DPR '+d.dpr;}}catch(e){}},0);
 renderer.setSize(w,h);camera.aspect=w/h;
 /* portrait phone: wider vertical FOV; PC landscape: standard 55 */
 camera.fov=w<h?62:(w/h>1.9?52:55);camera.updateProjectionMatrix();
 const pc=matchMedia('(pointer:fine)').matches&&w>=900;
 document.body.classList.toggle('pc',pc);
 document.body.classList.toggle('playing',!!playing);}
addEventListener('resize',resize);

let last=performance.now(),elapsed=0,fpsFrames=0,fpsTime=0,rawDt=0;
function animate(now){requestAnimationFrame(animate);
 rawDt=(now-last)/1000;last=now;const dt=Math.min(.1,Math.max(.001,rawDt)); /* real-time dt, fixed 60Hz substeps below: EMA dt made displacement/frame vary against the camera = vibration */
 const _drv=!!(playing&&boatDrive.on&&boatDrive.mode==='drive');
 if(animate._drv!==_drv){animate._drv=_drv;document.body.classList.toggle('driving',_drv);}
 const _fsh=!!(playing&&state!=='idle');
 if(animate._fsh!==_fsh){animate._fsh=_fsh;document.body.classList.toggle('fishing',_fsh);}
 if(!playing||(animate._creator||(animate._creator=$('creatorScreen'))).classList.contains('on'))return; /* plain menu/creator: zero 3D render until START */
 elapsed+=dt;const t=elapsed;
 if(camMode!=='pov'&&!camDragging&&(Math.abs(camVelYaw)>.01||Math.abs(camVelPitch)>.01)){
  camYaw+=camVelYaw*dt;camPitch=clamp(camPitch+camVelPitch*dt,.1,.82);
  const damp=Math.exp(-4.5*dt);camVelYaw*=damp;camVelPitch*=damp;}
 if(!playing&&!camDragging)camYaw=-.16+Math.sin(t*.07)*.2; /* gentle sea-side menu sway, never behind house */
 {const steps=Math.min(6,Math.max(1,Math.ceil(dt/(1/60)))),sd=dt/steps;
  for(let i=0;i<steps;i++)updateMovement(sd);}
 updateBoatBuoyancy(dt,elapsed); /* hull+driver settled before camera */
 if(boatDrive.on&&boat){syncBoatChar();
  if(boatDrive.air)charGroup.position.y+=jumpY;} /* hull sync before IK/camera */
 animateWalk(dt,t);
 animate._env=(animate._env||0)+dt;
 if(animate._env>=.1){updateEnvironment(animate._env,t);animate._env=0;}
 updateInteract(dt);updateFeatures(dt,t);updateDestMarker();updateTutorialHud();
 shoreRibbonU.uTime.value=t;
 if(showcase.on&&showcase.hold){
  if(showcase.mixer)showcase.mixer.update(dt);
  if(showcase.fish){const fwdH=new THREE.Vector3(Math.sin(charHeading),0,Math.cos(charHeading));
   showcase.fish.position.copy(heldFishCenter());
   const rightH=new THREE.Vector3(Math.cos(charHeading),0,-Math.sin(charHeading));
   const upH=new THREE.Vector3(0,1,0);
   const basisH=showcase.flat?new THREE.Matrix4().makeBasis(upH,fwdH,rightH)
     :new THREE.Matrix4().makeBasis(fwdH.clone().negate(),upH,rightH);
   showcase.fish.quaternion.setFromRotationMatrix(basisH);
   showcase.fish.rotateOnWorldAxis(fwdH,Math.sin(t*3.1)*.05);}
 }
 if(showcase.on&&!showcase.hold){
  showcase.t+=dt;
  if(showcase.mixer)showcase.mixer.update(dt);
  const fwd=new THREE.Vector3(Math.sin(charHeading),0,Math.cos(charHeading));
  if(showcase.fish){const c=heldFishCenter();showcase.fish.position.copy(c);
   /* Upright side profile, held two-handed facing the camera:
      fish length (local +Z) across the body, belly down.
      Normal fish: local Y up. Flat fish (manta/flounder): local X
      (wingspan) up so the flat body stands upright, not horizontal. */
   const right=new THREE.Vector3(Math.cos(charHeading),0,-Math.sin(charHeading));
   const up=new THREE.Vector3(0,1,0);
   const basis=showcase.flat
     ?new THREE.Matrix4().makeBasis(up,fwd,right)
     :new THREE.Matrix4().makeBasis(fwd.clone().negate(),up,right);
   showcase.fish.quaternion.setFromRotationMatrix(basis);
   showcase.fish.rotateOnWorldAxis(fwd,Math.sin(t*3.1)*.05);}
  const dist=5.2+showcase.len*.85;
  const sc=charGroup.position.clone().addScaledVector(fwd,dist)
   .add(new THREE.Vector3(0,2.0,0));
  camPos.lerp(sc,1-Math.exp(-dt*4.5));camera.position.copy(camPos);
  camera.lookAt(charGroup.position.x,charGroup.position.y+1.78,charGroup.position.z);
  if(showcase.t>9)endShowcase();
 }else if(boatView){
  const bc=new THREE.Vector3(23.6+Math.sin(t*.22)*.8,6.0,7.0);
  camPos.lerp(bc,1-Math.exp(-dt*3.2));camera.position.copy(camPos);
  camera.lookAt(19.5,2.9,-7);
 }else if(aqView){
  /* clean front-tank view, drag to pan/orbit along the glass, pinch to zoom */
  const aqCam=new THREE.Vector3(-7.55+aqZoom,5.62+aqLift,
   -16.7+aqPan*.55+Math.sin(t*.22)*.12);
  camPos.lerp(aqCam,1-Math.exp(-dt*(camDragging?18:3.6)));camera.position.copy(camPos);
  camera.lookAt(-7.55,5.32+aqLift*.6,-16.7+aqPan);
 }else if(camMode==='pov'&&playing){
  const headY=charGroup.position.y+2.62;
  const eye=new THREE.Vector3(
   charGroup.position.x+Math.sin(povYaw)*.22,headY,
   charGroup.position.z+Math.cos(povYaw)*.22);
  camPos.copy(eye); /* exact eye position: zero camera lag in POV */
  camera.position.copy(camPos);
  const lookYaw=povYaw,lookPitch=povPitch;
  camera.lookAt(camPos.x+Math.sin(lookYaw)*Math.cos(lookPitch)*10,
   camPos.y+Math.sin(lookPitch)*10,
   camPos.z+Math.cos(lookYaw)*Math.cos(lookPitch)*10);
 }else{
  const fishing=playing&&(state==='wait'||state==='bite'||state==='reel'||state==='cast');
  /* far from home (Coral Island / open sea) the camera must centre the
     character, not a weighted point back toward the home beach */
  const farFromHome=Math.hypot(charGroup.position.x,charGroup.position.z)>38;
  /* normal-game follow: camera target IS the character (far + third),
     plus a small velocity look-ahead so movement feels led, not dragged */
  const lead=animate._lead||(animate._lead=new THREE.Vector3());
  const tgt=animate._tgt||(animate._tgt=new THREE.Vector3());
  if(!playing)tgt.set(0,1.2,10);
  else if(fishing)tgt.set(charGroup.position.x*.82+bobber.position.x*.18,1.9,
     charGroup.position.z*.82+bobber.position.z*.18);
  /* 21 Dec: 62/38 pushed the character+rod out of frame in third mode
     once the bobber landed ~18u away, leaving only the line visible */
  else tgt.set(charGroup.position.x+lead.x,
     charGroup.position.y+2.1,charGroup.position.z+lead.z);
  /* FIXED DISTANCE (17 Dec video): target locked to character, rigid
     orbit offset. Smoothing only in yaw/pitch drag, never distance.
     No dolly on reel, no follow lag = no zoom while walking. */
  camDist=camMode==='third'?9.5:20;
  if(boatDrive.on&&boatDrive.mode==='drive'&&camTarget.lengthSq()>0&&
     camTarget.distanceToSquared(tgt)<100){
   /* FULLY RIGID with hull: lerping any axis while boat+driver move
      rigidly = relative judder at variable phone fps (lag .97u x/z,
      .05-.07u y at tier4; Tuan 19 Dec 02:52). Bob moves boat, driver
      and camera together = no relative vibration. */
   camTarget.copy(tgt);}
  else camTarget.copy(tgt);
  camTargetVel.set(0,0,0);dolly=0;
  const effDist=camDist;
  const cp=Math.cos(camPitch);
  const desired=(animate._des||(animate._des=new THREE.Vector3())).set(
   camTarget.x+Math.sin(camYaw)*cp*effDist,
   camTarget.y+Math.sin(camPitch)*effDist,
   camTarget.z+Math.cos(camYaw)*cp*effDist);
  /* no y-clamp/auto-rise: clamping changed the orbit distance */
  camPos.copy(desired);
  camera.position.copy(camPos);camera.lookAt(camTarget);
 }
 waterU.uTime.value=t;sky.position.copy(camera.position);updateDistanceCulling(dt);updateOcclusion(dt);
 if(v5WindmillBlades)v5WindmillBlades.rotation.z+=dt*.55;
 animate._amb=(animate._amb||0)+dt;
 if(animate._amb>=1/20){updateAmbient(animate._amb,t);animate._amb=0;}
 if(playing){const steps=Math.min(6,Math.max(1,Math.ceil(dt/(1/60)))),sd=dt/steps;
  for(let i=0;i<steps;i++)updateGame(sd,t);}
 /* Auto: sustained frame-time percentiles only. Loading, shader
    compile and background island building are excluded; manual modes
    are never touched. Floor = Low scale .75 (Emergency is explicit). */
 fpsFrames++;fpsTime+=(now-(animate._p||now))/1000;animate._p=now;
 if(rawDt>0&&rawDt<.25)(animate._ft||(animate._ft=[])).push(rawDt*1000);
 if(fpsTime>=2){const fps=fpsFrames/fpsTime;fpsFrames=0;fpsTime=0;
  window.__fps=Math.round(fps);fpsNow=fps;
  const ft=(animate._ft||[]).slice().sort((a,b)=>a-b);animate._ft=[];
  const p95=ft.length?ft[Math.min(ft.length-1,Math.floor(ft.length*.95))]:0;
  window.__frameP95=Math.round(p95*10)/10;
  const playMs=window.__playStartedAt?performance.now()-window.__playStartedAt:0;
  const settled=playing&&playMs>15000&&
   ((window.__farIslandsDone&&window.__mergeInfo)||playMs>45000);
  if(gfxMode==='auto'&&settled){
   if(autoScale==null)autoScale=TIERS[gfxTier].scale;
   const order=['low','medium','high'];
   if(p95>34||!ft.length){animate._good=0;animate._bad=(animate._bad||0)+1;
    if(animate._bad>=2){animate._bad=0;const step=(p95>50||!ft.length)?.14:.07;
     if(autoScale>.76){autoScale=Math.max(.75,autoScale-step);applyGraphics(gfxTier,false);}
     else if(gfxTier!=='low'){const nt=order[order.indexOf(gfxTier)-1];
      applyGraphics(nt,false);}}} /* tier down keeps scale: no bounce up */
   else if(p95>0&&p95<19){animate._bad=0;animate._good=(animate._good||0)+1;
    if(animate._good>=4){animate._good=0;const cap=TIERS.high.scale;
     if(autoScale<Math.min(cap,TIERS[gfxTier].scale+.14)){autoScale=Math.min(cap,autoScale+.07);applyGraphics(gfxTier,false);}
     else if(gfxTier!=='high'){const nt=order[order.indexOf(gfxTier)+1];
      autoScale=Math.min(cap,autoScale+.05);applyGraphics(nt,false);}}}
   else{animate._bad=0;animate._good=0;}}}
 const targetFov=aqView?46:(innerWidth<innerHeight?62:55);
 if(camera.fov!==targetFov){camera.fov=targetFov;camera.updateProjectionMatrix();}
 if(animate._aq!==aqView){animate._aq=aqView;
  document.body.classList.toggle('aqView',aqView);
}
 /* aquarium view: clean full tank — character (rod is its child), contact
    shadow, bobber and line must never block the glass */
 const _cv=!aqView;if(charGroup.visible!==_cv)charGroup.visible=_cv;
 const _ctv=!aqView&&camMode!=='pov'&&!boatDrive.on;
 if(contact.visible!==_ctv)contact.visible=_ctv;
 const _bv=!aqView&&!showcase.on&&save.rodEquipped!==false&&!(boatDrive.on&&boatDrive.mode==='drive');
 if(bobber.visible!==_bv){bobber.visible=_bv;line.visible=_bv;}
 const _rv=!showcase.on&&save.rodEquipped!==false&&!(boatDrive.on&&boatDrive.mode==='drive');
 if(rodGroup.visible!==_rv)rodGroup.visible=_rv;
 if(aqView&&splash.visible)splash.visible=false;
 animate._frame=(animate._frame||0)+1;
 /* ONE authoritative final boat visual transform before render:
    graphics presets never write boat/driver/camera transforms. */
 if(boatDrive.on&&boat){syncBoatChar();
  if(window.__sunOffset){const o=window.__sunOffset;
   sun.target.position.set(charGroup.position.x,0,charGroup.position.z);
   sun.position.set(charGroup.position.x+o[0],o[1],charGroup.position.z+o[2]);
   sun.target.updateMatrixWorld();}}
 if(renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=
  (boatDrive.on&&boatDrive.mode==='drive')||animate._frame%3===0;
 placeInteractPrompt();
 renderer.render(scene,camera);updateCatchCard3D(dt,t);}

window.__startGame=function(){
 if(playing)return;
 if(needsCharacterCreation()){openCreator({startAfter:true});return;}
 playing=true;window.__playStartedAt=performance.now();
 envHour=10.5;envTimeMode='auto'; /* bright comfortable day for gameplay */
 try{updateEnvironment(.1,elapsed);}catch(e){}
 /* spawn on the beach facing the sea; camera CLOSE behind the
    character looking out to sea — nothing between camera and player */
 placeAtSpot('beach',true);charHeading=0;povYaw=0;charGroup.rotation.y=0;
 camMode='third';camYaw=Math.PI;camPitch=.3;camDist=9.5;camVelYaw=camVelPitch=0;
 camTarget.set(charGroup.position.x,charGroup.position.y+2.1,charGroup.position.z);
 camPos.set(camTarget.x,camTarget.y+Math.sin(.3)*9.5,
  camTarget.z-Math.cos(.3)*9.5);camera.position.copy(camPos);
 camera.lookAt(camTarget);
 $('startScreen').style.display='none';document.body.classList.add('playing');resize();
 $('hud').className='on';$('actionWrap').className='on';$('hotbar').className='on';applyRodEquip();
 $('joy').className='on';setCamMode(camMode,false);
 refreshHUD();prompt('Hold CAST to fish 🎣');
 audio();};

window.__game={glbLoaded:()=>glbLoaded,state:()=>state,save:()=>save,tokenCA:()=>TOKEN_CA,
 start:()=>window.__startGame(),
 paintRod,rebuildBoat:()=>{buildBoat();buildDisplayBoat(save.boat);},
 forceBite:()=>{if(state==='wait')startBite();},
 setGraphics,renderDiag,predictIsland:inp=>predictIslandDestination(inp),tryMoveAt:(x,z,nx,nz)=>{const ox=charGroup.position.x,oz=charGroup.position.z;charGroup.position.x=x;charGroup.position.z=z;const r=tryMove(nx,nz);charGroup.position.x=ox;charGroup.position.z=oz;return r;},boundaryDist:(x,z)=>boundaryDist(x,z),islandBuild:()=>({prediction:window.__islandPrediction||null,state:window.__islandBuild||{},stages:window.__islandStages||[],done:!!window.__farIslandsDone,lod:Object.fromEntries(Object.entries(ISLAND_LOD).map(([k,g])=>[k,g.visible]))}),driverAnchor:()=>{if(!boat)return null;boat.updateMatrixWorld(true);const local=boat.worldToLocal(charGroup.position.clone());return{local:local.toArray().map(v=>+v.toFixed(4)),char:charGroup.position.toArray(),boat:boat.position.toArray(),quat:charGroup.quaternion.toArray(),scale:charGroup.scale.x,mode:boatDrive.mode,gfx:{mode:gfxMode,tier:gfxTier,pr:renderer.getPixelRatio()}};},gfx:()=>({mode:gfxMode,tier:gfxTier,pr:renderer.getPixelRatio()}),perf:()=>({merge:window.__mergeInfo||null,fps:window.__fps||0,pr:renderer.getPixelRatio(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures}),
 sceneStats:()=>{let meshes=0,vis=0,tris=0,casters=0,transp=0;
  scene.traverse(o=>{if(!o.isMesh)return;meshes++;
   let n=o,v=true;while(n){if(!n.visible){v=false;break;}n=n.parent;}
   if(!v)return;vis++;if(o.castShadow)casters++;
   if(o.material&&o.material.transparent)transp++;
   const geo=o.geometry;if(geo)tris+=(geo.index?geo.index.count:geo.attributes.position.count)/3;});
  const by={};scene.traverse(o=>{if(!o.isMesh)return;
   let n=o,v=true;while(n){if(!n.visible){v=false;break;}n=n.parent;}
   if(!v)return;const m=o.material||{};
   const k=(m.type||'?')+(m.map?'+map':'')+(m.transparent?'+transp':'')+
    (m.alphaTest?'+alpha':'')+(o.castShadow?'+cast':'');
   by[k]=(by[k]||0)+1;});
  return{meshes,visibleMeshes:vis,sceneTris:Math.round(tris),casters,transparent:transp,cullCells:cullCells.length,by};},
 setWater,water:()=>save.water,
 camSet:(yaw,pitch,dist)=>{camYaw=yaw;camPitch=pitch;camDist=dist;
  camVelYaw=0;camVelPitch=0;},
 cam:()=>({yaw:camYaw,pitch:camPitch,dist:camDist,mode:camMode,
  pos:camera.position.toArray().map(v=>+v.toFixed(2)),target:camTarget.toArray().map(v=>+v.toFixed(2))}),
 setCamMode,camMode:()=>camMode,
 setSpot:(k)=>{placeAtSpot(k,true);return currentSpot;},
 spot:()=>currentSpot,travelTo,deckInfo:()=>({charY:+charGroup.position.y.toFixed(3),deck:[+boatDrive.deckX.toFixed(2),+boatDrive.deckZ.toFixed(2)],surface:+deckSurfaceY(boatDrive.deckX,boatDrive.deckZ).toFixed(3),boatY:boat?+boat.position.y.toFixed(3):null,boatBaseY:+boatBaseY.toFixed(3)}),boatDrive:()=>({on:boatDrive.on,mode:boatDrive.mode,deck:[+boatDrive.deckX.toFixed(2),+boatDrive.deckZ.toFixed(2)],spawned:boatDrive.spawned,heading:+boatDrive.heading.toFixed(2),speed:+boatDrive.speed.toFixed(2),boat:boat?boat.position.toArray().map(v=>+v.toFixed(2)):null}),spawnBoat:spawnBoatNearPlayer,boardBoat,jumpOntoBoat,disembarkBoat,toggleBoatMode,openBoatShop,previewBoat:(t)=>{boatPreviewTier=t;buildDisplayBoat(t);renderBoatShop();return t;},
 charPos:()=>charGroup.position.toArray().map(v=>+v.toFixed(2)),
 pierInfo:(x,z)=>({onPier:onPier(x,z),deckY:deckSurfaceAt(x,z),groundY:+groundY(x,z).toFixed(2),cabin:deckCabinBlocked(x,z),decks:DECK_SURFACES.length}),
 solidCounts:()=>({circles:SOLID.length,rects:SOLID_RECTS.length,obstacles:OBSTACLES.length}),
 sleepCd:()=>sleepCooldownLeft(),
 wade:()=>{const x=charGroup.position.x,z=charGroup.position.z;
  return{depth:+waterDepthAt(x,z).toFixed(2),wading:isWading(x,z),max:WADE_MAX,
   depthAt:(a,b)=>+waterDepthAt(a,b).toFixed(2)};},
 sharkPos:()=>({x:+sharkState.x.toFixed(2),z:+sharkState.z.toFixed(2),minZ:SHARK_MIN_Z,heading:+sharkState.heading.toFixed(2)}),
 fishPos:()=>swimmers.filter(s=>s.visible).map(s=>s.position.toArray().map(v=>+v.toFixed(2))),
 swimInfo:()=>swimmers.map(s=>({y:+s.position.y.toFixed(2),
  top:+(s.position.y+(s.userData.halfH||0)).toFixed(2),vis:s.visible})),
 fishAnchor:()=>fishAnchor.toArray().map(v=>+v.toFixed(2)),
 fishZones:()=>FISH_ZONES.map(z=>({key:z.key,x:z.x,z:z.z,r:z.r})),
 coral:()=>({x:CORAL.x,z:CORAL.z,dock:[CORAL.dockX,CORAL.dockZ],
  spot:currentSpot,eff:effectiveSpot()}),
 islands:()=>ISLANDS.map(i=>({key:i.key,name:i.name,x:i.x,z:i.z,r:i.r,
  dock:[i.dockX,i.dockZ],level:i.level,
  unlocked:islandUnlocked(i),spot:currentSpot,eff:effectiveSpot()})),
 showFish:startShowcase,showcase:()=>({on:showcase.on,hold:showcase.hold,len:+showcase.len.toFixed(2),flat:showcase.flat,
  fish:showcase.fish?showcase.fish.position.toArray().map(v=>+v.toFixed(2)):null,
  fishUp:showcase.fish?new THREE.Vector3(0,1,0).applyQuaternion(showcase.fish.quaternion).toArray().map(v=>+v.toFixed(2)):null,
  fishSideAxis:showcase.fish?new THREE.Vector3(1,0,0).applyQuaternion(showcase.fish.quaternion).toArray().map(v=>+v.toFixed(2)):null,
  fishLenAxis:showcase.fish?new THREE.Vector3(0,0,1).applyQuaternion(showcase.fish.quaternion).toArray().map(v=>+v.toFixed(2)):null,
  hands:(lewis&&lewis.userData.hand&&lewis.userData.handL)?{
   r:lewis.userData.hand.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)),
   l:lewis.userData.handL.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)),
   center:heldFishCenter().toArray().map(v=>+v.toFixed(2))}:null,
  last:lastCatch?{name:lastCatch.sp.name,kg:lastCatch.kg,coins:lastCatch.coins,usd:fishUSDValue(lastCatch.sp,lastCatch.kg,lastCatch.coins)}:null}),contact:()=>({pos:contact.position.toArray().map(v=>+v.toFixed(2)),vis:contact.visible}),
 heading:()=>+charHeading.toFixed(3),
 openMap,openShop,destMarker:()=>destMarkerState(),setDest:k=>{const i=MAP_ISLANDS.find(x=>x.key===k);if(i)mapIslandInfo(i);return destMarkerState();},clearDest:()=>{clearDestMarker(true);return destMarkerState();},mapInfo:()=>({selected:mapSelected,target:mapTarget,boss:bossInfo(),you:neonXY(charGroup.position.x,charGroup.position.z).map(v=>+v.toFixed(1))}),poster:{THREE,makeBoatModel,boats:()=>BOATS,makeRodModel,makeBaitModel,makeSpeciesModel,tintSpeciesModel,attachTierAura,updateTierFx,species:()=>SPECIES,boss:()=>BOSS_SPECIES,rarityFx:RARITY_FX},
 pov:()=>({yaw:+povYaw.toFixed(3),pitch:+povPitch.toFixed(3)}),
 setPov:(yaw,pitch)=>{povYaw=yaw;if(pitch!=null)povPitch=pitch;},
 teleport:(x,z,heading)=>{travelAnim=null;charGroundY=null;moveVel.x=moveVel.z=0;charGroup.position.set(x,groundY(x,z),z);
  if(heading!=null){charHeading=heading;povYaw=heading;charGroup.rotation.y=heading;}
  return charGroup.position.toArray();},
 insideHouse:()=>insideHouse(charGroup.position.x,charGroup.position.z),
 shopNpcs:()=>SHOP_NPC_MODELS.map(n=>({key:n.userData.key,pos:n.position.toArray().map(v=>+v.toFixed(2)),visible:n.visible})),npcDialog:()=>npcDialogState?{key:npcDialogState.npc.key,name:npcDialogState.npc.name,idx:npcDialogState.idx,lines:npcDialogState.lines}:null,interact:()=>interactAction,interactRefresh:()=>{updateInteract(0,true);return interactAction;},doInteract,goHome,sleep:sleepInBed,
 animWater:()=>ANIM_WATER.map(w=>({x:+w.tex.offset.x.toFixed(3),y:+w.tex.offset.y.toFixed(3)})),
 wanderNpcs:()=>WANDER_NPCS.map(n=>({pos:n.g.position.toArray().map(v=>+v.toFixed(2)),mode:n.mode,visible:n.g.visible,gesture:n.gesture})),
 aquarium:()=>({stored:(save.caught||[]).length,swimming:aquariumFish.length,view:aqView,
  pan:+aqPan.toFixed(2),lift:+aqLift.toFixed(2),zoom:+aqZoom.toFixed(2),
  camPos:camera.position.toArray().map(v=>+v.toFixed(2)),
  charVisible:charGroup.visible,rodVisible:rodGroup.visible&&charGroup.visible,
  bobberVisible:bobber.visible,contactVisible:contact.visible}),openAquarium,
 rodEquipped:()=>save.rodEquipped!==false,sleeping:()=>sleeping,
 armPose:()=>({blend:+armBlend.toFixed(3),
  lShX:+charArmL.shoulder.rotation.x.toFixed(3),rShX:+charArmR.shoulder.rotation.x.toFixed(3),
  lShZ:+charArmL.shoulder.rotation.z.toFixed(3),rShZ:+charArmR.shoulder.rotation.z.toFixed(3),
  lElX:+charArmL.elbow.rotation.x.toFixed(3),rElX:+charArmR.elbow.rotation.x.toFixed(3)}),raycastCenter:()=>{const rc=new THREE.Raycaster();rc.setFromCamera(new THREE.Vector2(0,-.25),camera);
  return rc.intersectObjects(scene.children,true).slice(0,8).map(h=>({dist:+h.distance.toFixed(2),
   geo:h.object.geometry&&h.object.geometry.type,col:h.object.material&&h.object.material.color?h.object.material.color.getHexString():'',
   pos:h.object.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)),
   scale:h.object.getWorldScale(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)),vis:h.object.visible}));},
 charMeshes:()=>{const a=[];charGroup.traverse(o=>{if(o.isMesh)a.push({vis:o.visible,col:o.material&&o.material.color?o.material.color.getHexString():'',keep:!!o.userData.povKeep,head:!!o.userData.head});});return a;},
 /* floating-object audit: small visible meshes whose underside sits well
    above the sand/water with nothing beneath in the same column */
 floatAudit:()=>{const out=[];scene.updateMatrixWorld(true);
  const boxes=[];
  scene.traverse(o=>{if(o.isMesh&&o.visible){const bb=new THREE.Box3().setFromObject(o);
   if(isFinite(bb.min.y))boxes.push({o,bb});}});
  boxes.forEach(({o,bb})=>{const cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;
   const h=bb.max.y-bb.min.y,w=Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z);
   const ground=Math.max(sandHeight(cx,cz),0);
   if(h>1.1||w>2.2||bb.min.y<ground+1.6||bb.min.y>16)return;
   const supported=boxes.some(q=>q.o!==o&&q.bb.max.y<=bb.min.y+.12&&q.bb.max.y>bb.min.y-2.6&&
    cx>q.bb.min.x-.25&&cx<q.bb.max.x+.25&&cz>q.bb.min.z-.25&&cz<q.bb.max.z+.25);
   if(!supported)out.push({geo:o.geometry.type,
    col:o.material&&o.material.color?o.material.color.getHexString():'',
    pos:[+cx.toFixed(1),+bb.min.y.toFixed(2),+cz.toFixed(1)],
    size:[+(bb.max.x-bb.min.x).toFixed(2),+h.toFixed(2),+(bb.max.z-bb.min.z).toFixed(2)],
    gap:+(bb.min.y-ground).toFixed(2)});});
  return out;},renderInventory,refreshHotbar,
 fishUSD:(f,kg,coins)=>fishUSDValue(f,kg,coins),formatUSD,coinsPerUSD:COINS_PER_USD,
 species:()=>ALL_FISH().map(sp=>({key:sp.key,name:sp.name,rarity:sp.rarity,kg:sp.kg,coins:sp.coins,model:sp.model,spots:sp.spots||null,boss:!!sp.boss,
  usdMin:+(sp.coins*(0.7+sp.kg[0]/sp.kg[1]*0.9)/COINS_PER_USD).toFixed(6),
  usdMax:+(sp.coins*1.6/COINS_PER_USD).toFixed(6)})),
 collection:()=>collectionInfo(),fishdex:()=>{const fd=fishdexData();return{owned:fd.owned,total:fd.total,pct:fd.pct,sections:fd.sections.map(x=>({key:x.key,found:x.found,total:x.total,pct:x.pct,names:x.list.map(sp=>sp.name)}))};},renderGallery,baitAttract:()=>JSON.parse(JSON.stringify(BAIT_ATTRACT)),
 thumb:(key)=>{const sp=ALL_FISH().find(x=>x.key===key);return sp?fishThumbURL(sp):'';},
 features:()=>({boss:bossInfo(),chests:save.chests,pet:save.pet,
  petPos:petGroup?petGroup.position.toArray().map(v=>+v.toFixed(2)):null,
  race:raceInfo(),buff:activeBuff(),cooked:save.cooked,bossKills:save.bossKills}),
 startBoss:()=>{bossForceUntil=Date.now()+180000;updateBossBanner(true);return bossInfo();},
 startRace,cookFish,renderWarung2:renderWarung,
 forceChest:()=>{if(state==='reel'){hooked=CHEST;landCatch();}return save.chests;},
 forceBossCatch:(which)=>{if(state==='reel'){hooked=which==='squid'?SQUID_BOSS:BOSS_FISH;landCatch();}return save.bossKills;},
 forceHook:(key,rodTier)=>{if(rodTier)save.rod=clamp(rodTier,1,5);
  const sp=key==='boss'?BOSS_FISH:key==='squidboss'?SQUID_BOSS:key==='chest'?CHEST
   :(SPECIES.find(x=>x.key===key)||SPECIES[0]);
  hookFish(sp);sharkTimer=999;return sp.name;},
 joy:(x,y)=>{joyVec.x=x;joyVec.y=y;joyVec.mag=Math.min(1,Math.hypot(x,y));},
 moveSpeed:()=>moveSpeedNow,
 setTime:(h)=>{envTimeMode='manual';envHour=h;return phaseName();},
 setWeather:(w)=>{envWeatherMode='manual';envWeather=w;return envWeather;},
 env:()=>({hour:+envHour.toFixed(2),phase:phaseName(),weather:envWeather,weatherMode:envWeatherMode,timeMode:envTimeMode,
  night:isNight(),rain:isRainy()}),
 missions:()=>JSON.parse(JSON.stringify(ensureMissions())),
 islandMissions:()=>JSON.parse(JSON.stringify(islandMissionState())),
 character:()=>JSON.parse(JSON.stringify(charChoice())),openCreator,applyCharacter,needsCharacter:needsCharacterCreation,playing:()=>playing,
 setDeck:(x,z)=>{boatDrive.deckX=x;boatDrive.deckZ=z;syncBoatChar();},validateNickname,presets:()=>CHARACTERS.map(p=>p.name),characters:()=>CHARACTERS.map(p=>({id:p.id,name:p.name,style:p.style})),setCharacter:(i)=>{charChoice().characterId=clamp(i|0,0,CHARACTERS.length-1);persist();applyCharacter();buildCreatorOpts();return charDef().name;},
 portraits:()=>Object.keys(_portraitCache).map(Number),charDetail:()=>lewis?{charId:lewis.userData.charId,propsRemoved:lewis.userData.propsRemoved,actions:Object.keys(lewisActions)}:null,
 renderQuests,renderWarung,renderSpots,refreshHUD,engine:()=>({on:!!engineNodes,speed:+boatDrive.speed.toFixed(2),mode:boatDrive.mode}),castInfo:()=>({heading:+charHeading.toFixed(2),bob:[+bobTarget.x.toFixed(1),+bobTarget.z.toFixed(1)],state}),hotbar:()=>normalizeHotbar().slice(),setHotbarSlot,invGrid:()=>normalizeInvGrid().slice(),ownedInv:()=>[...ownedInvItems().keys()],pickSpecies:()=>pickSpecies().name,debugCatch:()=>{if(state==='reel')landCatch();},showCatch:(key,kg,coins)=>{const sp=key==='boss'?BOSS_FISH:key==='squidboss'?SQUID_BOSS:key==='chest'?CHEST:(SPECIES.find(x=>x.key===key)||SPECIES[0]);showCatchCard(sp,kg==null?4.67:kg,coins==null?30:coins);return sp.name;},level:()=>levelInfo(),gainXP:(n)=>{gainXP(n||10);return levelInfo();},beta:()=>({on:BETA_MODE,rod:save.rod,level:save.level,xp:Math.floor(save.xp),boat:save.boat,bait:save.baitEquipped,baitCounts:{...save.bait},coins:save.coins,energy:Math.round(save.energy==null?100:save.energy)}),renderShop,renderBoatShop,renderMarket,renderExchange,fishSellPrice,tutorial:()=>tutorialState(),tutorialEvent,daily:()=>dailyState(save),renderDaily,claimDailyUi,marketUnlocked:()=>marketUnlocked(save),
 lewis:()=>({active:!!lewis,action:lewisName,actions:Object.keys(lewisActions)}),
 boatState:()=>({on:boatDrive.on,mode:boatDrive.mode,deckX:+boatDrive.deckX.toFixed(2),
  deckZ:+boatDrive.deckZ.toFixed(2),helmGate:!!boatDrive.helmGate,state,
  moveSpeed:+moveSpeedNow.toFixed(2),air:!!boatDrive.air,tier:boatTier(),dwellMs:Math.round(boatDrive.helmDwellMs||0),travel:!!travelAnim,playing,ui:uiBlocked(),jumpY:+jumpY.toFixed(2),now:Math.round(performance.now())}),
 feet:()=>{if(!lewis||!lewis.userData.legs)return null;lewis.updateMatrixWorld(true);
  return{action:lewisName,legs:lewis.userData.legs.map(l=>{
   const hip=l.up.getWorldPosition(new THREE.Vector3()),
    knee=l.low.getWorldPosition(new THREE.Vector3()),
    foot=l.foot.getWorldPosition(new THREE.Vector3()),
    sc=l.foot.getWorldScale(new THREE.Vector3());
   return{thigh:+hip.distanceTo(knee).toFixed(3),
    shin:+knee.distanceTo(foot).toFixed(3),
    footY:+foot.y.toFixed(3),charY:+charGroup.position.y.toFixed(3),
    footScale:sc.toArray().map(v=>+v.toFixed(3))};})};},
 seatInfo:()=>{if(!lewis||!boat)return null;boat.updateMatrixWorld(true);
  lewis.updateMatrixWorld(true);const b=lewis.userData.bones;
  const loc=o=>o?boat.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
   .toArray().map(v=>+v.toFixed(3)):null;
  const bb=new THREE.Box3().setFromObject(lewis);
  return{sit:+driverSit.toFixed(3),seat:boatCfg().seat,
   seatTopY:+(((boatCfg().seatDeckY!=null?boatCfg().seatDeckY:deckBaseY(boatTier(),boatCfg().seat.z)))+boatCfg().seat.y).toFixed(3),
   deckY:+((boatCfg().seatDeckY!=null?boatCfg().seatDeckY:deckBaseY(boatTier(),boatCfg().seat.z))).toFixed(3),
   hip:loc(b.Hips),head:loc(b.Head),kneeL:loc(b.LeftLeg),footL:loc(b.LeftFoot),
   kneeR:loc(b.RightLeg),footR:loc(b.RightFoot),
   headHipDy:+(b.Head.getWorldPosition(new THREE.Vector3()).y-
    b.Hips.getWorldPosition(new THREE.Vector3()).y).toFixed(3),
   bboxMinY:+boat.worldToLocal(new THREE.Vector3(0,bb.min.y,0)).y.toFixed(3),
   bboxMaxY:+boat.worldToLocal(new THREE.Vector3(0,bb.max.y,0)).y.toFixed(3)};},
 driverPose:()=>{if(!lewis||!boat)return null;boat.updateMatrixWorld(true);
  lewis.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(boat.matrixWorld).invert();
  const bones=[];lewis.traverse(o=>{if(!o.isBone)return;
   const m=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);
   const pos=new THREE.Vector3(),quat=new THREE.Quaternion(),scl=new THREE.Vector3();
   m.decompose(pos,quat,scl);
   bones.push({name:o.name,pos:pos.toArray(),quat:quat.toArray(),scale:scl.toArray()});});
  const cm=new THREE.Matrix4().multiplyMatrices(inv,charGroup.matrixWorld);
  const cp=new THREE.Vector3(),cq=new THREE.Quaternion(),cs=new THREE.Vector3();cm.decompose(cp,cq,cs);
  const w=boat.userData.helmWheel;
  return{mode:boatDrive.mode,sit:driverSit,speed:boatDrive.speed,steer:boatDrive.steer,
   heading:boatDrive.heading,boatPos:boat.position.toArray(),
   boatRot:[boat.rotation.x,boat.rotation.y,boat.rotation.z],
   charLocal:{pos:cp.toArray(),quat:cq.toArray(),scale:cs.toArray()},
   wheelAngle:w?w.rotation.z:null,frozen:!!(typeof driverFreeze!=='undefined'&&driverFreeze&&driverFreeze.phase==='frozen'),phase:driverFreeze?driverFreeze.phase:null,
   bones};},
 helm:()=>{const w=boat&&boat.userData.helmWheel,a=lewis&&lewis.userData.arms;
  if(!w||!a)return null;
  const gl=w.localToWorld(new THREE.Vector3(.44,.20,-.04));
  const gr=w.localToWorld(new THREE.Vector3(-.44,.20,-.04));
  const hl=lewis.userData.handL.getWorldPosition(new THREE.Vector3());
  const hr=lewis.userData.hand.getWorldPosition(new THREE.Vector3());
  return{action:lewisName,moveSpeed:+moveSpeedNow.toFixed(2),boatSpeed:+boatDrive.speed.toFixed(2),
   steer:+boatDrive.steer.toFixed(2),helmAngle:+boatDrive.helmAngle.toFixed(2),
   gripDistL:+gl.distanceTo(hl).toFixed(3),gripDistR:+gr.distanceTo(hr).toFixed(3),
   rodVisible:rodGroup.visible,sit:+driverSit.toFixed(3),
   charY:+charGroup.position.y.toFixed(3),
   deckY:+deckSurfaceY(boatCfg().seat.x,boatCfg().seat.z).toFixed(3),
   seat:boatCfg().seat,
   thighL:lewis.userData.bones?+lewis.userData.bones.LeftUpLeg.rotation.x.toFixed(3):null,
   kneeL:lewis.userData.bones?+lewis.userData.bones.LeftLeg.rotation.x.toFixed(3):null,
   footL:lewis.userData.bones&&lewis.userData.bones.LeftFoot?
    lewis.userData.bones.LeftFoot.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)):null,
   kneePos:lewis.userData.bones&&lewis.userData.bones.LeftLeg?
    lewis.userData.bones.LeftLeg.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)):null,
   spineAng:lewis.userData.bones&&lewis.userData.bones.Spine&&lewis.userData.bones.Spine.userData.bindQ?
    +lewis.userData.bones.Spine.quaternion.angleTo(lewis.userData.bones.Spine.userData.bindQ).toFixed(3):null,
   headHipDy:(lewis.userData.bones&&lewis.userData.bones.Head&&lewis.userData.bones.Hips)?
    +(lewis.userData.bones.Head.getWorldPosition(new THREE.Vector3()).y-
      lewis.userData.bones.Hips.getWorldPosition(new THREE.Vector3()).y).toFixed(3):null,
   hip:lewis.userData.bones&&lewis.userData.bones.Hips?
    lewis.userData.bones.Hips.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)):null};},
 rodInfo:()=>{scene.updateMatrixWorld(true);
  const wp=o=>o?o.getWorldPosition(new THREE.Vector3()).toArray().map(v=>+v.toFixed(2)):null;
  const grip=rodGroup.localToWorld(new THREE.Vector3(0,.44*ROD_SCALE,0));
  return{action:lewisName,handR:wp(lewis&&lewis.userData.hand),
   handL:wp(lewis&&lewis.userData.handL),
   grip:grip.toArray().map(v=>+v.toFixed(2)),
   gripDistR:lewis&&lewis.userData.hand?+grip.distanceTo(lewis.userData.hand.getWorldPosition(new THREE.Vector3())).toFixed(3):null,
   rodTip:rodTip().toArray().map(v=>+v.toFixed(2)),
   bobberScale:bobber.scale.x,char:wp(charGroup)};},audioState:()=>({started:ambStarted,volume:save.volume,sound:save.sound,ctx:AC?AC.state:'none',samples:Object.keys(sampleBufs),ambLoop:!!ambNodes}),catchCard:()=>({open:catchCardOpen,model:catchCardModel,hasFish:!!catchCardFish,canvas:!!$('catchFish3d'),emoji:!!$('catchEmoji')}),
 occDebug:()=>{_occT=0;updateOcclusion(.25);
  return{cam:camera.position.toArray().map(v=>+v.toFixed(2)),
   char:charGroup.position.toArray().map(v=>+v.toFixed(2)),camMode,
   occ:occluders.map(o=>({name:o.name,blocking:o.blocking,
    fade:+o.fade.toFixed(2),mats:o.mats.length,
    center:o.center?o.center.toArray().map(v=>+v.toFixed(1)):null,
    radius:+o.radius.toFixed(1)}))};},
 frame:()=>{animate(performance.now()+16);return camera.position.toArray();},
 animStep:(dt,n)=>{for(let i=0;i<(n||1);i++){elapsed+=dt;animateWalk(dt,elapsed);}
  return lewisName;},
 occHide:(i,v)=>{occluders[i].g.visible=v;return v;},
 occMats:(i)=>occluders[i].mats.map(e=>({op:+e.m.opacity.toFixed(3),
   trans:e.m.transparent,dw:e.m.depthWrite,map:e.m.map?1:0})),
 occlusion:()=>occluders.map(o=>({name:o.name,blocking:o.blocking,
   fade:+o.fade.toFixed(2),
   minOpacity:o.mats.length?+Math.min(...o.mats.map(e=>e.m.opacity)).toFixed(2):null})),
 doJump,releaseJump,jumpInfo:()=>{const B=lewis&&lewis.userData.bones;
  const br=n=>B&&B[n]?+B[n].rotation.x.toFixed(3):null;
  return{jumpY:+jumpY.toFixed(3),jumpVy:+jumpVy.toFixed(2),
   vx:+jumpVX.toFixed(2),vz:+jumpVZ.toFixed(2),jumpT:+jumpT.toFixed(2),
   peak:+jumpPeak.toFixed(2),air:jumpY>0||jumpVy>0,airBlend:+airBlend.toFixed(2),
   landSquash:+landSquash.toFixed(2),action:lewisName,
   moveSpeed:+moveSpeedNow.toFixed(2),heading:+charHeading.toFixed(2),
   bones:{lThigh:br('LeftUpLeg'),rThigh:br('RightUpLeg'),
    lShin:br('LeftLeg'),rShin:br('RightLeg'),
    lArm:br('LeftArm'),rArm:br('RightArm'),spine:br('Spine')}};},
 cast:(p)=>{if(state==='idle'){startPower();power=p==null?.85:p;doCast();}},
 hook:()=>{if(state==='bite')hookFish();},
 reel:(v)=>{reelHeld=!!v;},
 progress:()=>({progress,tension,hooked:hooked&&hooked.name}),
 mech:()=>({dryStreak:save.dryStreak||0,jumpBuffer:+jumpBuffer.toFixed(3),state,power:+power.toFixed(3),perfectCast,castHolding,
  castHoldT:+castHoldT.toFixed(2),nibblesSeen,nibblesLeft:nibbleAt.length,
  nibbleT:+nibbleT.toFixed(2),biteTimer:+biteTimer.toFixed(2),combo,comboBest,
  phase:fishPhase,phaseT:+phaseT.toFixed(2),tension:+tension.toFixed(1),
  progress:+progress.toFixed(1),sharkTimer:+sharkTimer.toFixed(2),sharkWarn,
  dolly:+dolly.toFixed(3),dollyHold,jumpY:+jumpY.toFixed(2),jumpPeak:+jumpPeak.toFixed(2),hooked:hooked&&hooked.name,
  rarity:hooked&&hooked.rarity,
  difficulty:hooked?(()=>{const d=catchDifficulty(hooked,save.rod);
   return{fishTier:d.fishTier,rodTier:d.rodTier,gap:d.gap,
    pullMul:+d.pullMul.toFixed(3),tensionMul:+d.tensionMul.toFixed(3),
    progressMul:+d.progressMul.toFixed(3),escapeMul:+d.escapeMul.toFixed(3),
    phaseK:+d.phaseK.toFixed(3),score:+d.score.toFixed(3),label:d.label};})():null}),
 difficultyTable:()=>{const rows={};
  ['Common','Uncommon','Rare','Epic','Legendary'].forEach(rar=>{
   rows[rar]={};for(let rt=1;rt<=5;rt++){
    const d=catchDifficulty({rarity:rar},rt);
    rows[rar]['rod'+rt]={gap:d.gap,score:+d.score.toFixed(3),
     pullMul:+d.pullMul.toFixed(3),tensionMul:+d.tensionMul.toFixed(3),
     progressMul:+d.progressMul.toFixed(3),escapeMul:+d.escapeMul.toFixed(3)};}});
  rows.Boss={};for(let rt=1;rt<=5;rt++){
   const d=catchDifficulty({rarity:'Legendary',boss:true},rt);
   rows.Boss['rod'+rt]={gap:d.gap,score:+d.score.toFixed(3)};}
  return rows;},
 forcePhase:(p)=>{if(['run','shake','tired'].includes(p)){fishPhase=p;phaseT=3;}
  return fishPhase;},
 setShark:(sec)=>{sharkTimer=sec;sharkWarn=0;return sharkTimer;},
 step:(dt,n)=>{for(let i=0;i<(n||1);i++){elapsed+=dt;rawDt=dt;updateMovement(dt);updateGame(dt,elapsed);updateAmbient(dt,elapsed);updateLewis(dt);}
  return state;}, /* deterministic mechanics stepping for headless tests */
 reelInfo:()=>({dist:+reelDistNow.toFixed(2),dist0:+reelDist0.toFixed(2),
  lateral:+reelLateral.toFixed(2),progress:+progress.toFixed(1),tension:+tension.toFixed(1),
  bobber:bobber.position.toArray().map(v=>+v.toFixed(2)),
  charDist:+Math.hypot(bobber.position.x-charGroup.position.x,bobber.position.z-charGroup.position.z).toFixed(2)}),
 keyVec:()=>({...keyVec}),isPC:()=>document.body.classList.contains('pc'),
 joyInfo:()=>({raw:{...joyVec},shaped:joyShaped(),vel:{x:+moveVel.x.toFixed(2),z:+moveVel.z.toFixed(2)},
  lookSens,joySens,speed:+moveSpeedNow.toFixed(2)}),
 setSens:(l,j)=>{if(l)lookSens=l;if(j)joySens=j;paintSens();},
 sceneInfo:()=>{const bb=boat?new THREE.Box3().setFromObject(boat):null;
  return{charY:charGroup.position.y,sandY:sandHeight(0,.8),
   boatMinY:bb?+bb.min.y.toFixed(2):null,boatMaxY:bb?+bb.max.y.toFixed(2):null,
   bobberVisible:bobber.visible,baitVisible:baitGroup.visible,
   bobber:bobber.position.toArray().map(v=>+v.toFixed(2)),
   rodTip:rodTip().toArray().map(v=>+v.toFixed(2)),rodScale:ROD_SCALE,
   rodLen:+((ROD_TIP_Y[save.rod-1]+1.2)*ROD_SCALE).toFixed(2),rodTier:save.rod,
   bait:save.baitEquipped,boatTier:save.boat};}};



/* ================================================================
   FEATURES v30: 1 boss fish event · 2 treasure chests ·
   5 bait-specific attraction (in pickSpecies) · 6 pet companion ·
   7 boat race buoy time trial · 8 cook fish at warung (buff)
   ================================================================ */
function activeBuff(){return save.buff&&save.buff.until>Date.now()?save.buff:null;}
/* luck from cook buff folds into species weights via extraLuck patch below */

/* ---- 1. BOSS FISH EVENT: 3-minute window every 15 minutes ---- */
let bossForceUntil=0,bossBannerT=0,bossWasActive=false;
function bossInfo(){
 const now=Date.now(),cycle=15*60*1000,win=3*60*1000;
 const phase=now%cycle;
 const forced=now<bossForceUntil;
 const active=forced||phase<win;
 return{active,leftMs:active?(forced?bossForceUntil-now:win-phase):0,
  nextMs:active?0:cycle-phase};}
function bossActive(){return bossInfo().active;}
function fmtMs(ms){const s=Math.max(0,Math.ceil(ms/1000));
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}

/* ---- WORLD MAP: minimap + full map, islands/routes/boss/tap info ---- */
let mapTarget=null,mapSelected='home'; /* default: current/start island, no stale target */
/* Map 5 Neon Harbor HUD (17 Dec, Tuan picked #5): island centres are
   the sample's exact 950x590 positions; live player/boat markers are
   mapped through IDW-corrected affine so islands sit pixel-identical
   to the sample while YOU moves smoothly with real world position. */
const MAP_ISLANDS=[{key:'home',name:'Home Island',emoji:'\u{1F3D6}\uFE0F',x:0,z:-6,sx:475,sy:428,level:1,fish:'Common + Uncommon',gate:'Start island \u00B7 Lv.1',dockX:0,dockZ:18},
 {key:'coral',name:'Coral Island',emoji:'\u{1FAB8}',x:118,z:124,sx:750,sy:240,level:5,fish:'Reef Rare + Epic',gate:'Lv.5',dockX:90.5,dockZ:124},
 {key:'deep',name:'Deep Sea Island',emoji:'\u{1F5FC}',x:-118,z:148,sx:150,sy:165,level:11,fish:'Epic + Legendary',gate:'Lv.11',dockX:-147.5,dockZ:148},
 {key:'golden',name:'Golden Island',emoji:'\u{1F451}',x:6,z:158,sx:490,sy:108,level:21,fish:'Legendary + BOSS event',gate:'Lv.21',dockX:-22.5,dockZ:158}];
const NEON_ANCHORS=MAP_ISLANDS.map(i=>[i.x,i.z,i.sx,i.sy]).concat([[0,18,475,360]]);
function neonXY(x,z){
 let sx=475+2.85*x,sy=418-1.9*z,ws=0,rx=0,ry=0;
 for(const[ax,az,tx,ty]of NEON_ANCHORS){
  const bx=475+2.85*ax,by=418-1.9*az,d2=(x-ax)*(x-ax)+(z-az)*(z-az);
  const w=1/(d2+36);ws+=w;rx+=w*(tx-bx);ry+=w*(ty-by);}
 sx+=rx/ws;sy+=ry/ws;
 return[Math.max(24,Math.min(926,sx)),Math.max(24,Math.min(500,sy))];}
function drawMap(){
 const you=$('mapYou');if(!you)return;
 const px=charGroup.position.x,pz=charGroup.position.z;
 const[mx,my]=neonXY(px,pz);
 const driving=boatDrive.on;
 const headDeg=((driving?boatDrive.heading:charHeading)*180/Math.PI%360+360)%360;
 you.setAttribute('transform','translate('+mx.toFixed(1)+' '+my.toFixed(1)+')');
 $('mapYouArrow').setAttribute('transform','rotate('+headDeg.toFixed(1)+')');
 const lab=$('mapYouLabel');
 lab.style.left=(Math.max(4,Math.min(88,(mx+37)/950*100)))+'%';lab.style.top=(Math.max(3,Math.min(92,my/590*100)))+'%';
 /* boat marker only when spawned away from the player */
 const bm=$('mapBoatMark');
 if(boat&&boatDrive.spawned&&Math.hypot(boat.position.x-px,boat.position.z-pz)>6){
  const[bx,by]=neonXY(boat.position.x,boat.position.z);
  bm.style.display='';
  bm.setAttribute('transform','translate('+bx.toFixed(1)+' '+by.toFixed(1)+') rotate('+((boatDrive.heading*180/Math.PI%360+360)%360).toFixed(1)+')');
 }else bm.style.display='none';
 /* telemetry: live heading / wind / depth / sea (boss overrides sea) */
 $('telHeading').textContent=String(Math.round(headDeg)).padStart(3,'0')+'\u00B0 '+compassDir(Math.sin(headDeg*Math.PI/180),Math.cos(headDeg*Math.PI/180));
 $('telWind').textContent=(envWeather==='storm'?28:envWeather==='rain'?18:12)+' KT';
 let nd=1e9;MAP_ISLANDS.forEach(i=>{nd=Math.min(nd,Math.hypot(px-i.x,pz-i.z));});
 $('telDepth').textContent=Math.round(Math.max(8,Math.min(68,14+nd)))+' M';
 const b=bossInfo(),sea=$('telSea');
 if(b.active){$('telSeaLab').textContent='BOSS';sea.textContent=fmtMs(b.leftMs);sea.className='boss';}
 else{$('telSeaLab').textContent='SEA';sea.className='';
  sea.textContent=envWeather==='storm'?'ROUGH':envWeather==='rain'?'CHOPPY':'CALM';}
 /* selection: chip + tag highlight, target ring, route emphasis */
 document.querySelectorAll('.neonChip').forEach(c=>c.classList.toggle('sel',c.dataset.mapkey===mapSelected));
 document.querySelectorAll('.neonTag').forEach(c=>c.classList.toggle('sel',c.dataset.mapkey===mapSelected&&!!mapTarget));
 const ring=$('mapTargetRing'),sel=MAP_ISLANDS.find(i=>i.key===mapSelected);
 if(mapTarget&&sel){const[tx,ty]=neonXY(sel.dockX,sel.dockZ);ring.style.display='';
  ring.setAttribute('transform','translate('+tx.toFixed(1)+' '+ty.toFixed(1)+')');}
 else ring.style.display='none';
 document.querySelectorAll('[data-route]').forEach(p=>{
  const on=mapTarget&&p.dataset.route===mapSelected;
  const ri=MAP_ISLANDS.find(i=>i.key===p.dataset.route);
  if(ri){const[tx,ty]=neonXY(ri.dockX,ri.dockZ);
   p.setAttribute('d','M'+mx.toFixed(1)+','+my.toFixed(1)+' L'+tx.toFixed(1)+','+ty.toFixed(1));}
  p.setAttribute('stroke-width',on?5:3);p.setAttribute('opacity',!mapTarget||on?1:.45);});
}
function compassDir(dx,dz){const a=Math.atan2(dx,dz)*180/Math.PI;
 const dirs=['N','NE','E','SE','S','SW','W','NW'];
 return dirs[Math.round(((a+360)%360)/45)%8];}
function mapIslandInfo(isl){
 mapSelected=isl.key;mapTarget={x:isl.dockX,z:isl.dockZ};
 const dx=isl.dockX-charGroup.position.x,dz=isl.dockZ-charGroup.position.z;
 const dist=Math.round(Math.hypot(dx,dz)),dir=compassDir(dx,dz);
 document.querySelectorAll('.neonChip').forEach(c=>{
  const sp=c.querySelector('span');if(!sp)return;
  if(!sp.dataset.orig)sp.dataset.orig=sp.textContent;
  const ci=MAP_ISLANDS.find(i=>i.key===c.dataset.mapkey);
  sp.textContent=c.dataset.mapkey===isl.key
   ?'Lv.'+ci.level+' \u00B7 '+dist+'m '+dir:sp.dataset.orig;});
 const _locked=isl.key!=='home'&&!islandUnlocked(islandByKey(isl.key));$('mapInfo').hidden=false;$('mapInfo').textContent=isl.name+' \u00B7 '+isl.fish+' \u00B7 '+isl.gate+' \u00B7 Dock '+dist+'m '+dir+(_locked?' \u00B7 🔒 Locked: needs Lv.'+isl.level+' (you Lv.'+save.level+') — map does not teleport, sail by boat':' \u00B7 Sail by boat — map does not teleport');if(_locked)toast('🔒 '+isl.name+' locked — needs '+islandGateText(islandByKey(isl.key))+' (you Lv.'+save.level+')');
 drawMap();updateDestMarker();}
/* Destination marker HUD: arrow+name+dock distance, cancel/arrival */
function destMarkerState(){
 if(!mapTarget)return null;
 const isl=MAP_ISLANDS.find(i=>i.key===mapSelected);if(!isl)return null;
 const dx=mapTarget.x-charGroup.position.x,dz=mapTarget.z-charGroup.position.z;
 const dist=Math.hypot(dx,dz);
 const bearing=Math.atan2(dx,dz);
 const heading=boatDrive.on?boatDrive.heading:charHeading;
 let rel=bearing-heading;
 while(rel>Math.PI)rel-=Math.PI*2;while(rel<-Math.PI)rel+=Math.PI*2;
 const locked=isl.key!=='home'&&!islandUnlocked(islandByKey(isl.key));
 return{key:isl.key,name:isl.name,dist:Math.round(dist),bearing,rel,
  relDeg:Math.round(rel*180/Math.PI),arrowDeg:Math.round(-rel*180/Math.PI),dir:compassDir(dx,dz),locked,
  level:isl.level};}
function clearDestMarker(silent){
 if(!mapTarget)return;const st=destMarkerState();mapTarget=null;
 const el=$('destMarker');if(el)el.classList.remove('on');
 if(!silent&&st)toast('📍 Arrived: '+st.name);
 if($('mapModal')&&$('mapModal').classList.contains('on'))drawMap();}
function updateDestMarker(){
 const el=$('destMarker');if(!el)return;
 const st=destMarkerState();
 if(!st||!playing){el.classList.remove('on');return;}
 if(st.dist<=6){clearDestMarker(false);return;}
 el.classList.add('on');
 $('destArrow').style.transform='rotate('+st.arrowDeg+'deg)';
 $('destText').textContent='📍 '+st.name+' · '+st.dist+'m '+st.dir+
  (st.locked?' · 🔒 Lv.'+st.level:'');}
$('destCancel').addEventListener('click',e=>{e.stopPropagation();
 clearDestMarker(true);toast('📍 Destination marker cancelled');});

/* Tutorial HUD objective + arah, dan panel Daily Reward */
function tutorialState(){
 const t=tutorialInit(save,false);
 const step=(!t.done&&!t.skipped&&t.step<TUTORIAL_STEPS.length)
  ?TUTORIAL_STEPS[t.step]:null;
 if(!step)return{step:t.step,done:t.done,skipped:t.skipped,current:null};
 const dx=step.x-charGroup.position.x,dz=step.z-charGroup.position.z;
 const bearing=Math.atan2(dx,dz);
 const heading=boatDrive.on?boatDrive.heading:charHeading;
 let rel=bearing-heading;
 while(rel>Math.PI)rel-=Math.PI*2;while(rel<-Math.PI)rel+=Math.PI*2;
 return{step:t.step,done:false,skipped:false,
  current:{key:step.key,title:step.title,desc:step.desc,place:step.place,
   reward:step.reward,dist:Math.round(Math.hypot(dx,dz)),
   dir:compassDir(dx,dz),arrowDeg:Math.round(-rel*180/Math.PI)}};}
let _tutHudTxt='';
function updateTutorialHud(){
 const el=$('tutorialHud');if(!el)return;
 /* level steps also complete when level already met via save/server,
    not only on the level-up moment */
 const _t=save.tutorial;
 if(_t&&!_t.done&&!_t.skipped&&TUTORIAL_STEPS[_t.step]&&
    TUTORIAL_STEPS[_t.step].needLevel&&save.level>=TUTORIAL_STEPS[_t.step].needLevel){
  tutorialEvent('level');return;}
 const st=tutorialState();
 if(!st.current||!playing){el.classList.remove('on');_tutHudTxt='';return;}
 el.classList.add('on');
 const c=st.current;
 $('tutArrow').style.transform='rotate('+c.arrowDeg+'deg)';
 const txt='Tutorial '+(st.step+1)+'/'+TUTORIAL_STEPS.length+' · '+c.title+
  '<small>'+c.desc+' · '+c.place+' '+c.dist+'m '+c.dir+' · reward '+c.reward+' coins</small>';
 if(txt!==_tutHudTxt){_tutHudTxt=txt;$('tutText').innerHTML=txt;}}
$('tutSkip').addEventListener('click',e=>{e.stopPropagation();
 save.tutorial.skipped=true;persist();updateTutorialHud();
 toast('Tutorial di-skip — main bebas, progress kesimpan');});
function renderDaily(){
 const st=dailyState(save);
 const claimedDay=st.canClaim?st.nextStreak-1:st.streak;
 $('dailyList').innerHTML=
  '<p style="text-align:center">Streak: <b>'+st.streak+' hari</b> · total klaim '+st.total+
  (st.canClaim?' · hari ini <b>Hari '+((st.nextStreak-1)%7+1)+'</b> siap diklaim'
   :' · sudah klaim hari ini, balik besok')+'</p>'+
  '<div class="dailyGrid">'+DAILY_REWARDS.map((r,i)=>{
   const dayNum=i+1,cycleDay=(Math.max(1,st.nextStreak)-1)%7+1;
   const cls=st.canClaim&&dayNum===cycleDay?' today'
    :(!st.canClaim&&dayNum===((Math.max(1,st.streak)-1)%7+1)?' claimed':'');
   return '<div class="dailyDay'+cls+'"><b>'+dayNum+'</b>Hari '+dayNum+
    '<small class="dc">'+r.coins+' coins</small><small>+'+r.xp+' XP</small>'+
    '<small>'+r.bait.name+' x'+r.bait.n+'</small>'+
    (cls===' claimed'?'<small>✓ diklaim</small>':cls===' today'?'<small>HARI INI</small>':'')+
    '</div>';}).join('')+'</div>'+
  '<button class="btn primary" id="dailyClaimBtn" style="width:100%"'+
  (st.canClaim?'':' disabled')+'>'+
  (st.canClaim?'KLAIM HARI '+((st.nextStreak-1)%7+1)+' · +'+st.reward.coins+
   ' coins · +'+st.reward.xp+' XP · '+st.reward.bait.name+' x'+st.reward.bait.n
   :'Sudah diklaim hari ini — reset 00.00 WIB')+'</button>'+
  '<p class="foot" style="text-align:center">Lewat sehari = streak reset ke Hari 1.</p>';
 const btn=$('dailyClaimBtn');
 if(btn)btn.addEventListener('click',claimDailyUi);
 const db=$('dailyBtn');if(db)db.classList.toggle('hasReward',st.canClaim);
 return st;}
function claimDailyUi(){
 const r=claimDaily(save);
 if(!r.ok){toast('Daily reward sudah diklaim hari ini — balik besok (reset 00.00 WIB)');
  renderDaily();return r;}
 save.bait[r.reward.bait.key]=(save.bait[r.reward.bait.key]||0)+r.reward.bait.n;
 persist();gainXP(r.reward.xp,'daily reward');refreshHUD();renderDaily();
 try{sfx.coin();}catch(e){}
 toast('Daily Reward Hari '+((r.streak-1)%7+1)+' · +'+r.reward.coins+
  ' coins · +'+r.reward.xp+' XP · '+r.reward.bait.name+' x'+r.reward.bait.n);
 return r;}
$('dailyBtn').addEventListener('click',()=>{renderDaily();openModal('dailyModal');});
function openMap(){openModal('mapModal');drawMap();}

function updateBossBanner(force){
 /* clean HUD: no permanent boss banner — one contextual toast when the
    event starts; timer/markers live in the full map (map button) */
 const b=bossInfo();
 if(b.active&&!bossWasActive&&playing)
  toast('👑 BOSS FISH EVENT! Megalodon / Giant Squid · '+fmtMs(b.leftMs)+' left — sail to deep water!');
 bossWasActive=b.active;}

/* ---- 2. TREASURE CHEST 3D model ---- */
function makeTreasureChest(sc){
 const g=new THREE.Group();
 const wood=new THREE.MeshPhongMaterial({color:0x7c4a21,shininess:18});
 const woodD=new THREE.MeshPhongMaterial({color:0x5d3715,shininess:14});
 const gold=new THREE.MeshPhongMaterial({color:0xf5c542,shininess:90,emissive:0x6b4a00});
 const base=new THREE.Mesh(new THREE.BoxGeometry(1.5,.85,1),wood);base.position.y=.1;g.add(base);
 const lid=new THREE.Mesh(new THREE.CylinderGeometry(.52,.52,1.5,14,1,false,0,Math.PI),woodD);
 lid.rotation.z=Math.PI/2;lid.rotation.y=Math.PI/2;lid.position.y=.52;g.add(lid);
 [-.55,0,.55].forEach(x=>{const band=new THREE.Mesh(new THREE.BoxGeometry(.16,.95,1.04),gold);
  band.position.set(x,.12,0);g.add(band);});
 const lock=new THREE.Mesh(new THREE.BoxGeometry(.3,.38,.12),gold);
 lock.position.set(0,.32,.54);g.add(lock);
 const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.13),
  new THREE.MeshPhongMaterial({color:0x22d3ee,shininess:120,emissive:0x0e5a6b}));
 gem.position.set(0,.32,.64);g.add(gem);
 for(let i=0;i<7;i++){const coin=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.035,12),gold);
  coin.position.set(rand(-.55,.55),.58+Math.random()*.12,rand(-.3,.3));
  coin.rotation.set(rand(0,3),rand(0,3),0);g.add(coin);}
 g.traverse(o=>{if(o.isMesh){o.castShadow=true;}});
 g.scale.setScalar(sc||1);return g;}

/* pet companion removed entirely (16 Dec): no cat, no dog */
let petGroup=null,petAlerted=false;
/* ---- 7. BOAT RACE: buoy checkpoint time trial ---- */
const RACE_GATES=[[-14,22],[-24,40],[-2,52],[20,46],[28,28],[10,15]];
let race={on:false,t:0,gate:0,best:0},raceGateMeshes=[];
function buildRaceGates(){
 raceGateMeshes.forEach(m=>world.remove(m));raceGateMeshes=[];
 RACE_GATES.forEach(([x,z],i)=>{
  const g=new THREE.Group();g.position.set(x,0,z);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(3.4,.32,12,28),
   new THREE.MeshPhongMaterial({color:0xef4444,shininess:50,emissive:0x450a0a}));
  ring.rotation.x=Math.PI/2;ring.position.y=.25;g.add(ring);
  for(let k=0;k<4;k++){const a=k*Math.PI/2;
   const buoyM=new THREE.Mesh(new THREE.CylinderGeometry(.42,.55,1.5,12),
    new THREE.MeshPhongMaterial({color:k%2?0xffffff:0xef4444,shininess:40}));
   buoyM.position.set(Math.sin(a)*3.4,.55,Math.cos(a)*3.4);g.add(buoyM);
   const lamp=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),
    new THREE.MeshPhongMaterial({color:0xfde68a,emissive:0x92600a,shininess:80}));
   lamp.position.set(Math.sin(a)*3.4,1.45,Math.cos(a)*3.4);g.add(lamp);}
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,3.4,8),
   new THREE.MeshPhongMaterial({color:0x8a5a30}));
  pole.position.y=1.9;g.add(pole);
  const flag=new THREE.Mesh(new THREE.BoxGeometry(1.15,.62,.05),
   new THREE.MeshPhongMaterial({color:i===RACE_GATES.length-1?0xf5c542:0x38bdf8,
    emissive:i===RACE_GATES.length-1?0x6b4a00:0x0b3a52}));
  flag.position.set(.6,3.25,0);g.add(flag);
  g.userData={ring,flag,idx:i};
  world.add(g);raceGateMeshes.push(g);});}
function raceInfo(){return{on:race.on,t:+race.t.toFixed(1),gate:race.gate,
 gates:RACE_GATES.length,best:save.raceBest||0};}
function startRace(){
 if(!playing){toast('🏁 Start the game first');return false;}
 if(sleeping||showcase.on){toast('🏁 Finish resting first, then race');return false;}
 closeModals();
 if(!boat){toast('⛵ Boat is still loading…');return false;}
 if(state!=='idle'){toast('🎣 Finish this cast first!');return false;}
 boatDrive.spawned=true;boat.visible=true;
 boat.position.set(-7.4,boat.position.y,13);
 boatDrive.heading=0;boatDrive.speed=0;boat.rotation.y=0;
 boatDrive.on=true;boatDrive.mode='drive';beginDriverFreeze();
 currentSpot='boat';save.spot='boat';persist();
 charHeading=0;syncBoatChar();applyRodEquip();refreshHUD();
 race={on:true,t:0,gate:0};
 toast('🏁 Boat Race! Hit every buoy gate — gold flag is the finish');
 prompt('🏁 Race started! Gate 1/'+RACE_GATES.length+' — follow the gold ring');
 return true;}
function finishRace(){
 race.on=false;
 const t=race.t,best=save.raceBest||0;
 const isBest=!best||t<best;
 if(isBest){save.raceBest=+t.toFixed(1);}
 const cooled=Date.now()-(save.raceRewardAt||0)>5*60*1000;
 const reward=cooled?Math.max(40,Math.round(300-t*3))+(isBest?100:0):0;
 if(cooled)save.raceRewardAt=Date.now();
 save.coins+=reward;persist();if(cooled)gainXP(40,'boat race');refreshHUD();
 toast('🏁 Finish '+fmtMs(t*1000)+'! '+(cooled?'+🪙 '+fmtCoins(reward):'reward cooldown 5 min')+(isBest?' · ⭐ NEW BEST!':' · best '+fmtMs(best*1000)));
 prompt('🏁 Race done in '+fmtMs(t*1000)+' — race again from 🎒 Inventory');
 sfx.coin();}
function updateRace(dt,t){
 const hud=$('raceHud');
 raceGateMeshes.forEach((m,i)=>{m.visible=race.on;
  const active=race.on&&i===race.gate;
  m.position.y=Math.sin(t*1.8+i)*.14;
  m.userData.ring.material.color.setHex(active?0xf5c542:0xef4444);
  m.userData.ring.material.emissive.setHex(active?0x8a5a00:0x450a0a);
  const s=active?1+Math.sin(t*5)*.07:1;m.scale.set(s,1,s);});
 if(!race.on){if(hud)hud.className='';return;}
 if(!boatDrive.on){race.on=false;if(hud)hud.className='';
  toast('🏁 Race cancelled — you left the boat');return;}
 race.t+=dt;
 const [gx,gz]=RACE_GATES[race.gate];
 const dist=Math.hypot(boat.position.x-gx,boat.position.z-gz);
 if(hud){hud.className='on';
  hud.textContent='🏁 '+fmtMs(race.t*1000)+' · Gate '+(race.gate+1)+'/'+RACE_GATES.length+
   ' · '+Math.round(dist)+'m'+(save.raceBest?' · best '+fmtMs(save.raceBest*1000):'');}
 if(dist<5.2){race.gate++;sfx.coin&&sfx.coin();
  if(race.gate>=RACE_GATES.length){finishRace();return;}
  toast('🏁 Gate '+race.gate+'/'+RACE_GATES.length+' cleared!');
  prompt('🏁 Next gate '+(race.gate+1)+'/'+RACE_GATES.length);}}

function updateFeatures(dt,t){
 bossBannerT-=dt;
 if(bossBannerT<=0){bossBannerT=.5;updateBossBanner();if($('mapModal').classList.contains('on'))drawMap();}
 updateRace(dt,t);}

/* ===== PERF: merge static opaque world meshes by material signature,
   INDEXED (vertex count stays low — toNonIndexed tripled it), plus
   merge inside animated groups (palm crowns 20 meshes -> ~3, clouds
   ~8 -> 1, gull/crab bodies) and distance-cull merged cells.
   Same geometry/materials/shadows — just far fewer draw calls. ===== */
const cullCells=[]; /* {mesh,x,z,r} merged static cells, hidden when far */
function mergePartsIndexed(items,matrixOf,bake,groundAO){
 let vTotal=0,iTotal=0;const parts=[];
 for(const o of items){
  const geo=o.geometry.clone();
  geo.applyMatrix4(matrixOf(o));
  if(!geo.attributes.normal)geo.computeVertexNormals();
  const n=geo.attributes.position.count;
  if(!geo.attributes.uv)geo.setAttribute('uv',
   new THREE.BufferAttribute(new Float32Array(n*2),2));
  if(!geo.index){const idx=new Uint32Array(n);
   for(let i=0;i<n;i++)idx[i]=i;geo.setIndex(new THREE.BufferAttribute(idx,1));}
  parts.push(geo);vTotal+=n;iTotal+=geo.index.count;}
 const P=new Float32Array(vTotal*3),N=new Float32Array(vTotal*3),
  U=new Float32Array(vTotal*2),I=new Uint32Array(iTotal);
 const hasColor=bake||parts.some(x=>x.attributes.color);
 const C=hasColor?new Float32Array(vTotal*3).fill(1):null;
 let vo=0,io=0,pi=0;
 for(const geo of parts){
  const n=geo.attributes.position.count;
  P.set(geo.attributes.position.array,vo*3);
  N.set(geo.attributes.normal.array,vo*3);
  U.set(geo.attributes.uv.array,vo*2);
  if(C&&geo.attributes.color){const ca=geo.attributes.color;
   const div=ca.array instanceof Uint8Array?255:1;
   for(let i=0;i<n*3;i++)C[vo*3+i]=ca.array[i]/div;}
  if(bake){const mc=items[pi].material.color||{r:1,g:1,b:1};
   const pa=geo.attributes.position.array;
   for(let i=0;i<n;i++){
    /* baked AO: gentle ground-contact darkening, no extra lights */
    const ao=groundAO?.76+.24*Math.min(1,Math.max(0,(pa[i*3+1]+.25)/1.7)):1;
    C[(vo+i)*3]*=mc.r*ao;C[(vo+i)*3+1]*=mc.g*ao;C[(vo+i)*3+2]*=mc.b*ao;}}
  pi++;
  const ia=geo.index.array;
  for(let i=0;i<ia.length;i++)I[io+i]=ia[i]+vo;
  vo+=n;io+=ia.length;geo.dispose();}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(P,3));
 geo.setAttribute('normal',new THREE.BufferAttribute(N,3));
 geo.setAttribute('uv',new THREE.BufferAttribute(U,2));
 if(C)geo.setAttribute('color',new THREE.BufferAttribute(C,3));
 geo.setIndex(new THREE.BufferAttribute(I,1));
 geo.computeBoundingSphere();
 return geo;}
/* cached V5 textures: clones share one canvas; group by cache key +
   repeat so identical sample textures merge into one draw call */
const _mapKey=t=>!t?'-':(t.userData&&t.userData.cacheKey?
 t.userData.cacheKey+'|'+t.repeat.x+','+t.repeat.y:t.uuid);
const _matSig=m=>{const c=m.color?m.color.getHexString():'-';
 const e=m.emissive?m.emissive.getHexString():'-';
 return [m.type,c,e,m.emissiveIntensity||0,_mapKey(m.map),
  _mapKey(m.bumpMap),m.bumpScale||0,m.shininess||0,m.side,
  m.vertexColors?1:0,m.alphaTest||0,m.flatShading?1:0,
  m.roughness==null?'-':m.roughness,m.metalness==null?'-':m.metalness,
  m.transparent?1:0,m.opacity==null?1:m.opacity,m.blending||0,
  m.depthWrite===false?0:1].join('|');};
const _bakeable=m=>!!m&&
 ((m.isMeshPhongMaterial&&!m.transparent)||
  (m.isMeshStandardMaterial&&!m.transparent&&!m.emissiveMap)||
  (m.isMeshBasicMaterial&&!m.map&&!m.alphaTest&&!m.transparent)||
  (m.isMeshBasicMaterial&&m.transparent&&m.map===blobTex));
/* standard materials (V5 sample) bake ONLY with identical map,
   roughness, metalness, emissive and side: gold stays gold, crystals
   keep glowing, glass-adjacent trims keep their finish -- no downgrade */
const _bakeKey=m=>m.isMeshStandardMaterial?
 'BAKEstd|'+_mapKey(m.map)+'|'+(m.roughness==null?.85:m.roughness)+'|'+
  (m.metalness||0)+'|'+(m.emissive?m.emissive.getHexString():'-')+'|'+
  (m.emissiveIntensity||0)+'|'+m.side+'|'+(m.alphaTest||0):
 m.map===frondTex?'BAKEFROND':
 m.map===blobTex?'BAKEBLOB':
 (m.emissive&&m.emissive.getHex()!==0)?'BAKEEMIT':
 'BAKE'+m.type+_mapKey(m.map);
let _bakePhong=null,_bakeBasic=null,_bakeFrond=null,_bakeEmit=null,_bakeBlob=null;
const _bakeByMap=new Map();
const _bakeMat=m=>{
 if(m.map===blobTex){
  if(!_bakeBlob)_bakeBlob=new THREE.MeshBasicMaterial({map:blobTex,
   transparent:true,opacity:.82,depthWrite:false,vertexColors:true,
   polygonOffset:true,polygonOffsetFactor:-2});
  return _bakeBlob;}
 if(m.isMeshStandardMaterial){
  const k=_bakeKey(m);
  if(!_bakeByMap.has(k))_bakeByMap.set(k,
   new THREE.MeshStandardMaterial({map:m.map||null,vertexColors:true,
    normalMap:m.normalMap||null,roughnessMap:m.roughnessMap||null,
    metalnessMap:m.metalnessMap||null,
    roughness:m.roughness==null?.85:m.roughness,
    metalness:m.metalnessMap?(m.metalness||0):Math.min(m.metalness||0,.25),
    envMapIntensity:m.envMapIntensity==null?1:m.envMapIntensity,
    emissive:m.emissive?m.emissive.getHex():0,
    emissiveIntensity:m.emissiveIntensity||0,
    alphaTest:m.alphaTest||0,side:m.side}));
  return _bakeByMap.get(k);}
 if(m.isMeshPhongMaterial&&m.map&&m.map!==grainTex&&m.map!==frondTex&&
   !(m.emissive&&m.emissive.getHex()!==0)){
  if(!_bakeByMap.has(_mapKey(m.map)))_bakeByMap.set(_mapKey(m.map),
   new THREE.MeshPhongMaterial({map:m.map,bumpMap:m.bumpMap||null,
    bumpScale:m.bumpScale||0,vertexColors:true,shininess:m.shininess||24,
    alphaTest:m.alphaTest||0,side:m.side}));
  return _bakeByMap.get(_mapKey(m.map));}
 if(m.map===frondTex){
  if(!_bakeFrond)_bakeFrond=new THREE.MeshPhongMaterial({map:frondTex,
   alphaTest:.4,side:THREE.DoubleSide,vertexColors:true,shininess:18});
  return _bakeFrond;}
 if(m.emissive&&m.emissive.getHex()!==0){
  if(!_bakeEmit){_bakeEmit=new THREE.MeshPhongMaterial({map:grainTex,
   bumpMap:grainTex,bumpScale:.4,vertexColors:true,shininess:40,
   emissive:0xffb347,emissiveIntensity:.35});
   lampBulbs.push(_bakeEmit);}
  return _bakeEmit;}
 if(m.isMeshBasicMaterial){
  if(!_bakeBasic)_bakeBasic=new THREE.MeshBasicMaterial({vertexColors:true});
  return _bakeBasic;}
 if(!_bakePhong)_bakePhong=new THREE.MeshPhongMaterial({map:grainTex,
  bumpMap:grainTex,bumpScale:.6,shininess:36,vertexColors:true});
 return _bakePhong;};
/* merge direct+descendant meshes of an animated group by material,
   keeping transforms relative to the group (sway/drift still works) */
function mergeWithin(group,exclude,coarse){
 group.updateMatrixWorld(true);
 const inv=new THREE.Matrix4().copy(group.matrixWorld).invert();
 const groups=new Map();const victims=[];
 group.traverse(o=>{
  if(o===group||!o.isMesh||o.isSkinnedMesh)return;
  if(exclude){let n=o;while(n&&n!==group){if(exclude.has(n))return;n=n.parent;}}
  const m=o.material;if(!m||Array.isArray(m))return;
  if(!o.geometry||!o.geometry.attributes.position)return;
  const bake=_bakeable(m);
  const key=coarse?(bake?_bakeKey(m):_matSig(m))+'|'+(o.castShadow?1:0)
   :(bake?_bakeKey(m):_matSig(m))+'|'+(o.castShadow?1:0)+(o.receiveShadow?1:0)+'|'+o.renderOrder;
  if(!groups.has(key))groups.set(key,{mat:bake?_bakeMat(m):m,bake,cast:o.castShadow,
   recv:o.receiveShadow,ro:o.renderOrder,items:[]});
  groups.get(key).items.push(o);victims.push(o);});
 let merged=0;
 groups.forEach(gr=>{
  if(gr.items.length<2)return;
  const geo=mergePartsIndexed(gr.items,
   o=>new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld),gr.bake,false);
  const mesh=new THREE.Mesh(geo,gr.mat);
  mesh.castShadow=gr.cast&&geo.boundingSphere&&geo.boundingSphere.radius>1.1;
  mesh.receiveShadow=gr.recv;mesh.renderOrder=gr.ro;
  mesh.matrixAutoUpdate=false;mesh.updateMatrix();
  group.add(mesh);merged+=gr.items.length;
  gr.items.forEach(o=>{o.visible=false;if(o.parent)o.parent.remove(o);});});
 return merged;}
async function mergeStaticWorld(){
 /* animated groups first: crowns/clouds/gulls/crabs collapse hard */
 let groupMerged=0;
 /* palm crowns stay in the static merge (shared per cell = fewest calls) */
 clouds.forEach(c=>groupMerged+=mergeWithin(c));
 if(boat)groupMerged+=mergeWithin(boat);
 if(displayBoat)groupMerged+=mergeWithin(displayBoat);
 if(npcGroup)groupMerged+=mergeWithin(npcGroup);
 SHOP_NPC_MODELS.forEach(n=>groupMerged+=mergeWithin(n));
 islandNpcs.forEach(n=>groupMerged+=mergeWithin(n));
 if(shark)groupMerged+=mergeWithin(shark);
 gulls.forEach(gl=>groupMerged+=mergeWithin(gl,
  new Set([gl.userData.w1,gl.userData.w2].filter(Boolean))));
 crabs.forEach(c=>groupMerged+=mergeWithin(c));
 if(v5WindmillBlades)groupMerged+=mergeWithin(v5WindmillBlades);
 occluders.forEach(o=>groupMerged+=mergeWithin(o.g,
  new Set([v5WindmillBlades].filter(Boolean)),true));
 finalizeOccluders();
 const dyn=new Set([charGroup,boat,displayBoat,bobber,line,splash,shark,sharkFin,buoy,
  npcGroup,rainPts,stars,moonMesh,...SHOP_NPC_MODELS,
  ...occluders.map(o=>o.g),
  aquariumFishGroup,aquariumBubbles,contact,boatWake,...islandNpcs,
  ...swimmers,...birds,...gulls,...crabs,...clouds,
  ...lampBulbs,...foamRings,...struggleRings,
  ...ANIM_JETS.map(j=>j.m),...WANDER_NPCS.map(n=>n.g)]);
 const isDyn=o=>{let n=o;while(n){if(dyn.has(n))return true;n=n.parent;}return false;};
 world.updateMatrixWorld(true);
 const groups=new Map();let merged=0;
 const victims=[];
 world.traverse(o=>{
  if(!o.isMesh||o.isSkinnedMesh||isDyn(o)||!o.visible||o.userData._merged)return;
  const m=o.material;if(!m||Array.isArray(m))return;
  if(o.geometry&&o.geometry.attributes&&o.geometry.attributes.position){
   const wp=new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
   const cell=Math.floor(wp.x/52)+','+Math.floor(wp.z/52);
   if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere(); /* speed: reuse cached sphere */
   const rad=(o.geometry.boundingSphere?o.geometry.boundingSphere.radius:1)*
    Math.max(Math.abs(o.scale.x),Math.abs(o.scale.y),Math.abs(o.scale.z));
   const cast=o.castShadow&&rad>=1.6; /* big casters everywhere; shadow camera follows the character and frustum-culls the rest */
   const bake=_bakeable(m);
   /* baked groups merge per island region (not per cell): far fewer
      calls, still distance-culled as one island chunk */
   let region=cell;
   if(bake){region='home';
    for(const isl of ISLANDS)if(Math.hypot(wp.x-isl.x,wp.z-isl.z)<isl.r+28){region=isl.key;break;}
    if(region==='home'&&Math.hypot(wp.x,wp.z)>62)region='sea';
    /* subdivide baked regions into 34-unit cells: frustum/distance
       culling can skip whole chunks instead of one island-sized mesh */
    region+=':'+Math.floor(wp.x/34)+','+Math.floor(wp.z/34);}
   const key=bake?_bakeKey(m)+'|'+(cast?1:0)+'|'+o.renderOrder+'|'+region
    :_matSig(m)+'|'+(cast?1:0)+(o.receiveShadow?1:0)+'|'+o.renderOrder+'|'+cell;
   if(!groups.has(key))groups.set(key,{mat:bake?_bakeMat(m):m,bake,cast,recv:bake?true:o.receiveShadow,
    ro:o.renderOrder,items:[]});
   groups.get(key).items.push(o);victims.push(o);}});
 /* disposal bookkeeping: only geometries/materials used exclusively
    by merged victims are freed (shared GLB/dynamic resources untouched) */
 const geoUse=new Map(),matUse=new Map();
 world.traverse(o=>{if(!o.isMesh)return;
  geoUse.set(o.geometry,(geoUse.get(o.geometry)||0)+1);
  if(o.material&&!Array.isArray(o.material))
   matUse.set(o.material,(matUse.get(o.material)||0)+1);});
 const vGeoUse=new Map(),vMatUse=new Map();
 groups.forEach(gr=>{if(gr.items.length<2)return;
  gr.items.forEach(o=>{
   vGeoUse.set(o.geometry,(vGeoUse.get(o.geometry)||0)+1);
   if(o.material&&!Array.isArray(o.material))
    vMatUse.set(o.material,(vMatUse.get(o.material)||0)+1);});});
 const disposed=new Set();let disposedCount=0;
 let _mergeT=performance.now();
 for(const gr of groups.values()){
  if(performance.now()-_mergeT>3){await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
   _mergeT=performance.now();}
  if(gr.items.length<2)continue;
  const geo=mergePartsIndexed(gr.items,o=>o.matrixWorld,gr.bake,true);
  const mesh=new THREE.Mesh(geo,gr.mat);
  mesh.castShadow=gr.cast;mesh.receiveShadow=gr.recv;mesh.renderOrder=gr.ro;mesh.userData._merged=true;
  mesh.matrixAutoUpdate=false;mesh.updateMatrix();
  world.add(mesh);merged+=gr.items.length;
  const bs=geo.boundingSphere;
  if(bs)cullCells.push({mesh,x:bs.center.x,z:bs.center.z,r:bs.radius});
  gr.items.forEach(o=>{o.visible=false;if(o.parent)o.parent.remove(o);
   if(o.geometry&&geoUse.get(o.geometry)===vGeoUse.get(o.geometry)&&
      !disposed.has(o.geometry)){disposed.add(o.geometry);
    o.geometry.dispose();disposedCount++;}
   const m=o.material;
   if(m&&!Array.isArray(m)&&m!==gr.mat&&!lampBulbs.includes(m)&&
      matUse.get(m)===vMatUse.get(m)&&!disposed.has(m)){
    disposed.add(m);m.dispose();disposedCount++;}});}
 return{merged,groups:groups.size,groupMerged,cells:cullCells.length,
  disposed:disposedCount};}
/* hide merged cells fully beyond fog+margin from the camera (2Hz) */
let _cullT=0;
function updateDistanceCulling(dt){
 _cullT-=dt;if(_cullT>0)return;_cullT=.5;
 const limit=Math.min((scene.fog?scene.fog.far:160)+10,135); /* speed: beyond fog = invisible, don't draw */ /* far islands: zero calls, fog hides the pop-in */
 const cx=camera.position.x,cz=camera.position.z;
 for(let i=0;i<cullCells.length;i++){const c=cullCells[i];
  const dx=c.x-cx,dz=c.z-cz;
  const vis=(dx*dx+dz*dz)<(limit+c.r)*(limit+c.r);
  if(c.mesh.visible!==vis)c.mesh.visible=vis;}
 /* LOD: small ambient life only near the camera, tier caps respected */
 const ti=['emergency','low','medium','high'].indexOf(gfxTier),T=TIERS[gfxTier];
 const lod=(arr,max,dist)=>{for(let i=0;i<arr.length;i++){const o=arr[i];
   const p=o.position||(o.g&&o.g.position);if(!p)continue;
   const dx=p.x-cx,dz=p.z-cz;
   o.visible=i<max&&(dx*dx+dz*dz)<dist*dist;}};
 lod(birds,T.birds,120);lod(foamRings,T.foam,70);lod(swimmers,T.swim,95);
 lod(gulls,[3,5,9,14][ti],120);lod(crabs,[2,4,8,14][ti],55);
 lod(clouds,[3,4,7,11][ti],400);
 for(let i=0;i<islandNpcs.length;i++){const o=islandNpcs[i];
  const dx=o.position.x-cx,dz=o.position.z-cz;
  o.visible=(dx*dx+dz*dz)<110*110;}
 /* Far-island LOD (20 Dec Tuan): spawn/Home pier renders Home only --
    no far silhouettes left/right. LOD appears only on approach (dock <110m,
    inside fog so no pop-in), hides again past 125m, and stays off
    once real terrain built (ISLAND_LOD_DONE). */
 for(const isl of ISLANDS){const g=ISLAND_LOD[isl.key];if(!g)continue;
  if(ISLAND_LOD_DONE[isl.key]){g.visible=false;continue;}
  const dockDist=Math.hypot(charGroup.position.x-isl.dockX,
   charGroup.position.z-isl.dockZ);
  g.visible=g.visible?dockDist<125:dockDist<110;}
 /* V5 buildings: far islands cost zero draw calls (house interior exempt) */
 for(const o of occluders){if(!o.center)continue;
  const dx=o.center.x-cx,dz=o.center.z-cz,lim=limit+o.radius;
  o.culled=(dx*dx+dz*dz)>lim*lim;
  if(o.culled)o.g.visible=false;
  else if(!o.hiddenByOcc)o.g.visible=true;}}


/* Destination prediction for staged island building: position, heading,
   velocity vector, turn rate, closing ETA, map target and quest target
   score every island; hysteresis keeps the incumbent unless another
   island wins clearly, so priority does not thrash on course wobble. */
let _predIncumbent=null;
function predictIslandDestination(inp){
 inp=inp||{};
 const px=inp.x!==undefined?inp.x:charGroup.position.x;
 const pz=inp.z!==undefined?inp.z:charGroup.position.z;
 const heading=inp.heading!==undefined?inp.heading:
  (boatDrive.on?boatDrive.heading:charHeading);
 const vx=inp.vx||0,vz=inp.vz||0,speed=Math.hypot(vx,vz);
 const turnRate=inp.turnRate||0;
 const mapKey=inp.mapKey!==undefined?inp.mapKey:
  (typeof mapTarget!=='undefined'&&mapTarget?mapSelected:null);
 let questKey=inp.questKey;
 if(questKey===undefined){questKey=null;
  try{const m=ensureMissions();
   for(const id of m.ids){if(m.claimed[id])continue;
    const def=MISSION_POOL.find(x=>x.id===id);
    if(def&&def.kind==='spot'&&ISLANDS.some(i=>i.key===def.spot)){questKey=def.spot;break;}}}catch(e){}}
 const hx=Math.sin(heading),hz=Math.cos(heading);
 const ranked=ISLANDS.map(isl=>{
  const dx=isl.dockX-px,dz=isl.dockZ-pz,d=Math.hypot(dx,dz);
  const ux=dx/Math.max(d,1),uz=dz/Math.max(d,1);
  const align=hx*ux+hz*uz;
  const closing=vx*ux+vz*uz;
  const eta=closing>1?d/closing:d/Math.max(speed,4)+30;
  const projH=heading+turnRate*Math.min(eta,20)*.5;
  const alignProj=Math.sin(projH)*ux+Math.cos(projH)*uz;
  let score=eta*3+d*.15-align*55-alignProj*35-closing*10;
  if(mapKey===isl.key)score-=400; /* explicit map selection is decisive */
  if(questKey===isl.key)score-=220;
  if(currentSpot===isl.key)score-=500;
  if(_predIncumbent===isl.key)score-=28; /* hysteresis */
  return{key:isl.key,dockDist:Math.round(d),eta:Math.round(eta),
   align:+align.toFixed(2),closing:+closing.toFixed(1),score:Math.round(score)};})
  .sort((a,b)=>a.score-b.score);
 if(!inp.keepIncumbent)_predIncumbent=ranked[0].key;
 return{predicted:ranked[0].key,ranked,mapKey,questKey,
  speed:+speed.toFixed(1),heading:+heading.toFixed(2),turnRate:+turnRate.toFixed(3)};}

buildWorld().then(async()=>{
 /* speed: START opens before static merge; merge runs chunked in
    background (already yields every 12ms) behind gameplay */
 const _mergeP=(async()=>{ /* Tuan rule: far island may stay plain LOD,
    but building must progress on approach and be COMPLETE before the
    dock/arrival radius, without dropping FPS. Distance+heading
    priority, staged builders yield over a 6ms frame budget, low FPS
    pauses work unless arrival is imminent (dock distance <55). */
  while(!playing)await new Promise(r=>setTimeout(r,250));
  const jobs=new Map(window.__farIslandQueue||[]);
  const state=window.__islandBuild={};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
  const run=async k=>{if(!jobs.has(k))return;const fn=jobs.get(k);jobs.delete(k);
   state[k]={started:performance.now()};await fn();
   state[k].done=performance.now();_bt('far_'+k);};
  await run('homeDecor');await run('ambient');
  /* merge Home/static world NOW: draw calls drop before sailing;
     far islands merge again incrementally when they complete */
  mergeStaticWorld().then(m=>{window.__mergeInfo=m;_bt('mergeHome');}).catch(()=>{});
  const dockDist=isl=>Math.hypot(charGroup.position.x-isl.dockX,
   charGroup.position.z-isl.dockZ);
  const pending=()=>ISLANDS.filter(i=>jobs.has(i.key)||jobs.has(i.key+'Terrain'));
  /* velocity/turn tracking for prediction, sampled while islands pend */
  let _pp={x:charGroup.position.x,z:charGroup.position.z,
   h:boatDrive.on?boatDrive.heading:charHeading,t:performance.now()};
  let _vel={vx:0,vz:0,turnRate:0};
  const _monitor=setInterval(()=>{const now=performance.now(),
    dt=Math.max((now-_pp.t)/1000,.05);
   const h=boatDrive.on?boatDrive.heading:charHeading;
   let dh=h-_pp.h;while(dh>Math.PI)dh-=Math.PI*2;while(dh<-Math.PI)dh+=Math.PI*2;
   _vel={vx:(charGroup.position.x-_pp.x)/dt,
    vz:(charGroup.position.z-_pp.z)/dt,turnRate:dh/dt};
   _pp={x:charGroup.position.x,z:charGroup.position.z,h,t:now};
   window.__islandPrediction=predictIslandDestination(_vel);},250);
  while(pending().length){
   const pred=predictIslandDestination(_vel);
   window.__islandPrediction=pred;
   const byKey=Object.fromEntries(pred.ranked.map(r=>[r.key,r]));
   const ranked=pending().map(isl=>({isl,d:dockDist(isl),
     score:byKey[isl.key].score,eta:byKey[isl.key].eta,
     predicted:pred.predicted===isl.key}))
    .sort((a,b)=>a.score-b.score);
   const imminent=ranked.filter(r=>currentSpot===r.isl.key||r.d<55||(r.predicted&&r.d<95))
    .sort((a,b)=>a.d-b.d)[0];
   const next=imminent||ranked[0];
   /* predicted island starts early (ETA<75s or dock<210m, map/quest
      target<260m); non-predicted islands are deprioritised until
      dock<120m so course changes reprioritise before work starts */
   const closing=byKey[next.isl.key].closing;
   const startNow=currentSpot===next.isl.key||next.d<55||
    (closing>.5&&next.predicted&&((next.eta<75||next.d<190)||
     ((pred.mapKey===next.isl.key||pred.questKey===next.isl.key)&&next.d<230)));
   if(!startNow){await sleep(500);continue;}
   if(fpsNow>0&&fpsNow<30&&next.d>=95){await sleep(400);continue;}
   await run(next.isl.key+'Terrain');
   await run(next.isl.key);
   state[next.isl.key+'CompleteAtDockDist']=Math.round(dockDist(next.isl));
   mergeStaticWorld().then(m=>{window.__mergeInfo=m;}).catch(()=>{});
   await frame();}
  clearInterval(_monitor);
  window.__farIslandsDone=true;_bt('farDone');
  await new Promise(r=>setTimeout(r,600));
  const m=await mergeStaticWorld();window.__mergeInfo=m;_bt('merge');buildRaceGates();return m;})();
 /* perf pass (potato phones, same visuals): tiny props don't cast shadows
    (shadow pass is half the draw calls), static matrices frozen */
 {const dyn=new Set([charGroup,boat,displayBoat,bobber,shark,sharkFin,buoy,
   ...swimmers,...birds,...gulls,...crabs,...clouds,...palmCrowns]);
  const isDyn=o=>{let n=o;while(n){if(dyn.has(n))return true;n=n.parent;}return false;};
  world.traverse(o=>{if(o.isMesh&&!isDyn(o)){
   if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere(); /* speed: reuse cached sphere */
   const r=(o.geometry.boundingSphere?o.geometry.boundingSphere.radius:1)*
     Math.max(Math.abs(o.scale.x),Math.abs(o.scale.y),Math.abs(o.scale.z));
   if(r<.42)o.castShadow=false;
   o.updateMatrix();o.matrixAutoUpdate=false;}});}_bt('freeze');
 applyWater(save.water||'tropical',false);
 applyGraphics(gfxMode==='auto'?'medium':gfxMode,false); /* Auto starts Medium; sustained frame-time decides, loading excluded */_bt('gfx');
 refreshHUD();resize();ensureMissions();_bt('hud');
 document.querySelectorAll('[data-time]').forEach(b=>
  b.classList.toggle('on',b.dataset.time==='auto'));
 document.querySelectorAll('[data-weather]').forEach(b=>
  b.classList.toggle('on',b.dataset.weather===envWeatherMode));
 setCamMode(camMode,false);
 requestAnimationFrame(animate);
 _bt('ready');window.__ready=true;window.__boot.ready();
 applyCharacter(); /* HUD/creator portrait = actual 3D character */
 if($('creatorScreen').classList.contains('on'))buildCreatorOpts();
 /* shader/texture warm-up on idle so first gameplay frames don't hitch */
 const warm=()=>{try{if(renderer.compileAsync)renderer.compileAsync(scene,camera);
  else renderer.compile(scene,camera);}catch(e){}};
 if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:2500});
 else setTimeout(warm,600);
 /* hotbar thumbs painted once on idle above, not in opening frames */
 /* deferred GLBs stream in behind gameplay (priority queue) */
 streamDeferredGLBs();
}).catch(e=>{window.__boot.fail(e&&e.message);});

/* tutorial objectives: always one clear next goal */
function currentObjective(){
 if(!save.casts)return '🎯 Hold CAST, release in gold';
 if(!save.total)return '🎯 Nibbles first — HOOK on ⚡ BITE';
 if(save.total<5)return '🎯 Catch 5 fish ('+save.total+'/5) · earn coins + XP';
 if(save.level<5)return '🎯 Reach Lv.5 to unlock Coral Island (Lv.'+save.level+')';
 if(!save.bossKills)return '🎯 Sail to Coral Island · watch for 👑 Boss events';
 return '🎯 Complete daily quests · fill the Fishdex · chase Legendary fish';}
/* clean HUD: no always-on objective banner; currentObjective() is kept
   for quests/help, contextual guidance goes through the single prompt */

/* ===== MULTIPLAYER FULL BETA (18 Dec, Tuan option 2) =====
   Real accounts + server save + realtime sync + real chat + shared
   market/quest. Single-player fallback: if server unreachable the game
   plays exactly as before. No ETH/token/payout. */
const MP={ws:null,user:null,token:localStorage.getItem('shToken')||'',
 remotes:new Map(),online:false,lastSend:0,lastSave:0,retry:0};
function mpApi(path,body){return fetch(path,{method:body?'POST':'GET',
 headers:{'Content-Type':'application/json',...(MP.token?{Authorization:'Bearer '+MP.token}:{})},
 body:body?JSON.stringify(body):undefined}).then(async r=>{
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||r.status);return j;});}
function mpNameSprite(name){const cv=document.createElement('canvas');cv.width=512;cv.height=96;
 const g=cv.getContext('2d');let fs=44;g.textAlign='center';g.textBaseline='middle';
 do{g.font='800 '+fs+'px system-ui';fs-=2;}while(g.measureText(name).width>452&&fs>20);
 const tw=Math.min(476,g.measureText(name).width+44);
 g.fillStyle='rgba(3,24,40,.72)';g.strokeStyle='rgba(125,211,252,.75)';g.lineWidth=3;
 g.beginPath();g.roundRect((512-tw)/2,18,tw,60,30);g.fill();g.stroke();
 g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=5;g.fillStyle='#fff';
 g.fillText(name,256,49);const sp=new THREE.Sprite(new THREE.SpriteMaterial(
 {map:new THREE.CanvasTexture(cv),transparent:true,depthTest:true}));
 const w=Math.max(1.25,Math.min(2.65,tw/190));
 sp.scale.set(w/1.12,(w*96/512)/1.12,1);sp.position.y=3.15;sp.renderOrder=10;sp.material.depthWrite=false;if(sp.material.map)sp.material.map.needsUpdate=true;return sp;}
const MP_CHAR_ORIGIN=[[-.26,-.94,.77],[-.13,-.40,.72],[-.19,-.65,.74],
 [-.08,-.97,.82],[-.06,-.76,.75],[-.01,-1.19,.81]];
function mpDisplayName(name,st){return (st&&st.nick)||name;}
async function mpSpawnRemote(name,st){
 if(MP.remotes.has(name)||name===MP.user)return;
 const grp=new THREE.Group();grp.position.set(st.x,st.y,st.z);
 grp.scale.setScalar(1.12); /* same as local charGroup standing scale */
 world.add(grp);
 const rec={grp,target:{...st},mixer:null,actions:{},cur:'',boatMesh:null,
  char:st.char,nick:mpDisplayName(name,st),height:null};
 MP.remotes.set(name,rec);rec.sprite=mpNameSprite(rec.nick);grp.add(rec.sprite);
 try{const d=CHARACTERS[st.char==null?1:st.char],gltf=await loadGLB(d.key);
  if(gltf&&MP.remotes.get(name)===rec){const root=gltf.scene;
   const props=[];root.traverse(o=>{if(/^Weapon_/.test(o.name||''))props.push(o);});
   props.forEach(o=>{if(o.parent)o.parent.remove(o);});
   root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}});
   /* mirror setupCharacter exactly: same fitted height, per-character
      scale and hips-origin centring, so remote == local height */
   root.position.set(0,0,0);root.rotation.y=0;root.scale.setScalar(1);
   root.updateMatrixWorld(true);
   const bb=new THREE.Box3().setFromObject(root);
   const hgt=Math.max(.1,bb.max.y-bb.min.y),sc=(2.85*d.scale)/hgt;
   root.scale.setScalar(sc);
   const org=MP_CHAR_ORIGIN[d.id]||[0,0,.77];
   root.position.set(-org[0],-bb.min.y*sc,-org[1]);
   grp.add(root);grp.updateMatrixWorld(true);
   rec.height=2.85*d.scale*1.12;rec.root=root;
   if(rec.sprite)rec.sprite.position.y=rec.height/1.12+.35;
   rec.mixer=new THREE.AnimationMixer(root);
   (gltf.animations||[]).forEach(c=>{rec.actions[c.name]=rec.mixer.clipAction(c);});
   const idle=rec.actions.Idle||Object.values(rec.actions)[0];
   if(idle){idle.play();rec.cur='Idle';}}}catch(e){}}
function mpDisposeSprite(sp){if(sp&&sp.material){if(sp.material.map)sp.material.map.dispose();sp.material.dispose();}}
function mpRemoveRemote(name){const r=MP.remotes.get(name);if(!r)return;
 mpDisposeSprite(r.sprite);world.remove(r.grp);MP.remotes.delete(name);}
function mpApplyState(name,st){const r=MP.remotes.get(name);
 if(!r){mpSpawnRemote(name,st);return;}r.target=st;
 const nick=mpDisplayName(name,st);
 if(nick!==r.nick){r.nick=nick;
  if(r.sprite){r.grp.remove(r.sprite);mpDisposeSprite(r.sprite);r.sprite=mpNameSprite(nick);
   if(r.height)r.sprite.position.y=r.height/1.12+.35;r.grp.add(r.sprite);}}
 if(st.char!==r.char){mpRemoveRemote(name);mpSpawnRemote(name,st);}}
function mpConnect(){
 if(!MP.token||MP.ws)return;
 const proto=location.protocol==='https:'?'wss:':'ws:';
 let ws;try{ws=new WebSocket(proto+'//'+location.host+'/ws?token='+encodeURIComponent(MP.token));}
 catch(e){return;}
 MP.ws=ws;
 ws.onopen=()=>{MP.online=true;MP.retry=0;
  chatAdd(null,'🌐 Online — multiplayer beta connected.','sys');};
 ws.onmessage=ev=>{let m;try{m=JSON.parse(ev.data);}catch(e){return;}
  if(m.t==='welcome'){MP.user=m.name;
   (m.players||[]).forEach(p=>{if(p.name!==MP.user)mpSpawnRemote(p.name,p);});
   (m.chat||[]).slice(-10).forEach(c=>chatAdd(c.name,c.text));
   chatAdd(null,'👥 '+(m.players||[]).length+' player online · quest bersama '+
    m.quest.progress+'/'+m.quest.goal,'sys');}
  else if(m.t==='join'){mpSpawnRemote(m.name,m.state);chatAdd(null,'👋 '+mpDisplayName(m.name,m.state)+' joined','sys');}
  else if(m.t==='leave'){const _r=MP.remotes.get(m.name);chatAdd(null,'👋 '+(_r?_r.nick:m.name)+' left','sys');mpRemoveRemote(m.name);}
  else if(m.t==='state')mpApplyState(m.name,m.state);
  else if(m.t==='chat'){if(m.user!==MP.user&&m.name!==MP.user)chatAdd(m.name,m.text);}
  else if(m.t==='catch')chatAdd(null,'🎣 '+((MP.remotes.get(m.name)||{}).nick||m.name)+' caught '+m.fish+' (sell value '+m.coins+' coins) · quest '+
    m.quest.progress+'/'+m.quest.goal,'sys');
  else if(m.t==='market'&&m.sold)chatAdd(null,'🛒 '+m.sold.fish+' sold to '+((MP.remotes.get(m.buyer)||{}).nick||m.buyer),'sys');
  else if(m.t==='correct'&&m.state){/* server anti-cheat correction */}
 };
 ws.onclose=()=>{MP.online=false;MP.ws=null;
  MP.remotes.forEach((r,n)=>mpRemoveRemote(n));
  if(MP.token&&MP.retry<8){MP.retry++;setTimeout(mpConnect,2000*MP.retry);}};
 ws.onerror=()=>{try{ws.close();}catch(e){}};}
async function mpLogin(register){
 const user=prompt('Username multiplayer (3-20 karakter):',charChoice().name||'');
 if(!user)return;const pw=prompt('Password (min 6 karakter):');if(!pw)return;
 try{const j=await mpApi(register?'/api/register':'/api/login',{username:user,password:pw});
  MP.token=j.token;MP.user=j.username;localStorage.setItem('shToken',MP.token);
  const s=await mpApi('/api/save');
  if(s.save&&s.save.level){const _lt=save.tutorial,_ld=save.daily;Object.assign(save,s.save);mergeTutorialDaily(save,_lt,_ld);tutorialInit(save,save.total>0||save.level>1||save.xp>0);dailyInit(save);persist();paintRod();applyRodEquip();paintBait();refreshHUD();refreshHotbar();renderDaily();updateTutorialHud();
   toast('☁️ Save server dimuat, Lv.'+save.level);}
  else await mpApi('/api/save',{save});
  toast('🌐 Login multiplayer: '+MP.user);mpConnect();}
 catch(e){toast('⚠️ Multiplayer: '+e.message+' (main offline tetap bisa)');}}
/* START PLAYING = online (18 Dec): no separate ONLINE button.
   Auto guest account from nickname, token reused, offline fallback. */
async function mpAutoStart(){
 if(MP.online||MP.ws||MP._starting)return;MP._starting=true;
 try{
  if(MP.token){mpConnect();return;}
  if(location.protocol==='file:')return;
  let user=localStorage.getItem('shUser'),pw=localStorage.getItem('shPw');
  if(!user){const base=((charChoice()&&charChoice().name)||'Player').replace(/[^A-Za-z0-9_]/g,'').slice(0,12)||'Player';
   user=base+'_'+Math.random().toString(36).slice(2,6);
   pw=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
   localStorage.setItem('shUser',user);localStorage.setItem('shPw',pw);}
  let j;
  try{j=await mpApi('/api/register',{username:user,password:pw});}
  catch(e){j=await mpApi('/api/login',{username:user,password:pw});}
  MP.token=j.token;MP.user=j.username;localStorage.setItem('shToken',MP.token);
  const sv=await mpApi('/api/save');
  if(sv.save&&sv.save.level&&(sv.save.level>save.level||sv.save.total>save.total)){
   const _lt=save.tutorial,_ld=save.daily;Object.assign(save,sv.save);mergeTutorialDaily(save,_lt,_ld);tutorialInit(save,save.total>0||save.level>1||save.xp>0);dailyInit(save);persist();paintRod();applyRodEquip();paintBait();refreshHUD();refreshHotbar();renderDaily();updateTutorialHud();}
  else await mpApi('/api/save',{save});
  mpConnect();
 }catch(e){/* server down: single-player fallback, retry next START */}
 finally{MP._starting=false;}}
window.__mpAutoStart=mpAutoStart;
(function(){const b=$('startBtn');
 if(b)b.addEventListener('click',()=>{setTimeout(mpAutoStart,600);setTimeout(()=>{const st=renderDaily();updateTutorialHud();if(st.canClaim)toast('Daily Reward siap diklaim — tap ikon hadiah di kanan atas');},900);});
 const cd=$('creatorDone');
 if(cd)cd.addEventListener('click',()=>setTimeout(mpAutoStart,900));})();
/* real chat when online; simulated only offline */
const _chatSendLocal=chatSend;
chatSend=function(){const inp=$('chatInput'),text=inp.value.trim();if(!text)return;
 if(MP.online&&MP.ws){chatAdd(charChoice().name,text,'me');inp.value='';
  MP.ws.send(JSON.stringify({t:'chat',text}));}
 else _chatSendLocal();};
/* sync loop: state 10Hz, remote interpolation, server save 30s */
let _mpLast=performance.now();
setInterval(()=>{const now=performance.now(),dt=Math.min(.1,(now-_mpLast)/1000);_mpLast=now;
 MP.remotes.forEach(r=>{const t=r.target,g=r.grp;
  const _rdx=g.position.x-charGroup.position.x,_rdz=g.position.z-charGroup.position.z;
  const _rd2=_rdx*_rdx+_rdz*_rdz;g.visible=_rd2<4900;if(!g.visible)return;
  if(r.sprite)r.sprite.material.opacity=Math.max(.18,Math.min(1,1.15-Math.sqrt(_rd2)/70));
  g.position.x+=(t.x-g.position.x)*Math.min(1,dt*8);
  g.position.y+=(t.y-g.position.y)*Math.min(1,dt*8);
  g.position.z+=(t.z-g.position.z)*Math.min(1,dt*8);
  let dh=(t.h||0)-g.rotation.y;while(dh>Math.PI)dh-=6.283;while(dh<-Math.PI)dh+=6.283;
  g.rotation.y+=dh*Math.min(1,dt*8);
  if(r.mixer){r.mixer.update(dt);
   const want=t.fish&&t.fish!=='idle'?'Idle':(t.anim||'Idle');
   const act=r.actions[want]||r.actions.Idle;
   if(act&&r.cur!==want){Object.values(r.actions).forEach(a=>a.fadeOut(.15));
    act.reset().fadeIn(.15).play();r.cur=want;}}
  if(t.boat&&!r.boatMesh&&typeof makeBoatModel==='function'){
   try{r.boatMesh=makeBoatModel(t.boat);r.boatMesh.scale.setScalar(1/1.12);r.boatMesh.position.y=-.4/1.12;g.add(r.boatMesh);}catch(e){}}
  if(!t.boat&&r.boatMesh){g.remove(r.boatMesh);r.boatMesh=null;}});
 if(!MP.online||!MP.ws||typeof playing==='undefined'||!playing)return;
 if(now-MP.lastSend>100){MP.lastSend=now;
  MP.ws.send(JSON.stringify({t:'state',x:charGroup.position.x,y:charGroup.position.y,
   z:charGroup.position.z,h:charHeading,anim:lewisName||'Idle',
   char:charChoice().characterId,nick:charChoice().name,boat:boatDrive&&boatDrive.on?save.boat:0,
   fish:state,spot:currentSpot}));}
 if(now-MP.lastSave>30000){MP.lastSave=now;
  mpApi('/api/save',{save}).catch(()=>{});}
},50);
window.__mp=MP;
