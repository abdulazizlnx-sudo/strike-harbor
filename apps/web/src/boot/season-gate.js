/* Season gate — extracted verbatim from fishing-battle__2.html (inline script 2/5).
   Beta -> Season 1 mock-payment gate; exposes window.__season. */
/* ===== Beta (5 days, progress saved) -> Season 1 ($2 in ETH, Robinhood Chain, mock payment) ===== */
(function(){
 var KEY='fishingBattleSeasonV1', BETA_MS=5*24*60*60*1000;
 var S=null;
 try{ S=JSON.parse(localStorage.getItem(KEY)||'null'); }catch(e){}
 if(!S||!S.betaStart){
   S={betaStart:Date.now(),betaPlayer:true,season1Paid:false,paidAt:null,wallet:'',tx:''};
   save();
 }
 function save(){ try{ localStorage.setItem(KEY,JSON.stringify(S)); }catch(e){} }
 function phase(){ return S.season1Paid?'season1':(Date.now()<S.betaStart+BETA_MS?'beta':'locked'); }
 function fmtLeft(ms){
   if(ms<=0) return '0m';
   var d=Math.floor(ms/864e5), h=Math.floor(ms%864e5/36e5), m=Math.floor(ms%36e5/6e4), sec=Math.floor(ms%6e4/1e3);
   return d>0 ? d+'d '+h+'h '+m+'m' : h>0 ? h+'h '+m+'m '+sec+'s' : m+'m '+sec+'s';
 }
 function $(id){ return document.getElementById(id); }
 var gateStep=S.season1Paid?'done':(S.wallet?'pay':'connect');
 function serverGateManaged(){
   return !!(window.__shWalletGate&&window.__shWalletGate.managed&&window.__shWalletGate.managed());
 }
 function render(){
   if(serverGateManaged())return;
   var ph=phase(), left=S.betaStart+BETA_MS-Date.now();
   var badge=$('seasonBadge'), cd=$('betaCountdown'), early=$('betaEarly'),
       sBtn=$('seasonBtn'), start=$('startBtn'), wBtn=$('walletBtn');
   if(early){ early.hidden=!S.betaPlayer; early.className=S.betaPlayer?'on':''; }
   if(sBtn) sBtn.hidden=false;
   if(wBtn) wBtn.hidden=false;
   var walletLocked=!!(window.__shWalletGate&&window.__shWalletGate.locked());
   if(ph==='beta'){
     if(badge){ badge.textContent='Beta · All items free'; badge.dataset.state='active'; }
     if(cd){ cd.hidden=false; cd.textContent='Beta ends in '+fmtLeft(left)+' · progress saved'; }
     if(sBtn) sBtn.textContent='Entry $2 in ETH (Robinhood Chain)';
     if(start) start.textContent=walletLocked?'CONNECT WALLET TO PLAY':'START PLAYING';
   }else if(ph==='locked'){
     if(badge){ badge.textContent='Season 1 · Locked'; badge.dataset.state='locked'; }
     if(cd){ cd.hidden=false; cd.textContent='Beta ended · Season 1 entry: $2 in ETH'; }
     if(sBtn) sBtn.textContent='Pay $2 in ETH for Season 1';
     if(start) start.textContent=walletLocked?'CONNECT WALLET TO PLAY':'ENTER SEASON 1';
   }else{
     if(badge){ badge.textContent='Season 1 · Pass active'; badge.dataset.state='active'; }
     if(cd){ cd.hidden=false; cd.textContent='Season 1 pass active · Beta progress kept'; }
     if(sBtn) sBtn.textContent='Season 1 pass active';
     if(start) start.textContent=walletLocked?'CONNECT WALLET TO PLAY':'START PLAYING';
   }
   var gw=$('gateWallet');
   if(gw) gw.textContent=S.wallet?S.wallet.slice(0,6)+'…'+S.wallet.slice(-4):'Not connected';
   var gp=$('gatePass');
   if(gp) gp.textContent=S.season1Paid?'Active':'Season 1 Island Pass';
   var pay=$('gatePayBtn');
   if(pay){
     pay.disabled=false;
     pay.textContent=S.season1Paid?'Enter Island':(gateStep==='pay'?'Pay $2 in ETH (Mock)':'Connect Mock Wallet');
   }
   var sub=$('gateSub');
   if(sub){
     sub.innerHTML = S.season1Paid
       ? 'Your Season 1 pass is active. Beta progress kept. See you on the island.'
       : (ph==='beta'
         ? 'Beta is still running ('+fmtLeft(left)+' left) and items are free. You can grab the Season 1 pass early with no progress reset.'
         : 'Beta has ended. Your Beta progress (level, fish &amp; coins) carries into Season 1 with no reset. Pay the island entry to keep playing.');
   }
 }
 function showGate(){ if(serverGateManaged())return; render(); $('seasonGate').className='on'; }
 function hideGate(){ $('seasonGate').className=''; }
 function mockHex(n){ var h=''; for(var i=0;i<n;i++) h+='0123456789abcdef'[Math.floor(Math.random()*16)]; return h; }
 function setStatus(t){ var el=$('gateStatus'); if(el) el.textContent=t||''; }

 document.addEventListener('click',function(e){
   if(serverGateManaged())return;
   if(e.target&&e.target.id==='startBtn'&&phase()==='locked'){
     e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
     showGate();
   }
 },true);
 var sBtn=$('seasonBtn');
 if(sBtn) sBtn.addEventListener('click',showGate);
 var close=$('gateClose');
 if(close) close.addEventListener('click',hideGate);
 var payBtn=$('gatePayBtn');
 if(payBtn) payBtn.addEventListener('click',function(){
   if(S.season1Paid){ hideGate(); if(window.__boot) window.__boot.queueStart(); return; }
   if(gateStep==='connect'){
     payBtn.disabled=true; setStatus('Connecting mock wallet…');
     setTimeout(function(){
       if(!S.wallet) S.wallet='0x'+mockHex(40);
       save(); gateStep='pay'; render();
       setStatus('Mock wallet connected · Robinhood Chain (4663)');
     },700);
     return;
   }
   payBtn.disabled=true; payBtn.textContent='Confirm in wallet… (mock)';
   setStatus('Sending $2 worth of ETH on Robinhood Chain… (mock)');
   setTimeout(function(){
     S.season1Paid=true; S.paidAt=Date.now(); S.tx='0x'+mockHex(64);
     save(); gateStep='done'; render();
     setStatus('Season 1 pass active. Mock tx '+S.tx.slice(0,10)+'…');
   },1400);
 });
 var gateDismissed=false,gateShownForLock=false;
 var _close=$('gateClose');
 if(_close)_close.addEventListener('click',function(){gateDismissed=true;});
 setInterval(function(){
   if(serverGateManaged())return;
   render();
   if(phase()==='locked'&&!gateShownForLock&&!gateDismissed){
     var hud=$('hud');
     if(hud&&hud.className==='on'){gateShownForLock=true;showGate();}
   }
 },1000);
 if(!serverGateManaged())render();
 window.__season={
   state:function(){ return {betaStart:S.betaStart,betaEndsAt:S.betaStart+BETA_MS,betaPlayer:S.betaPlayer,season1Paid:S.season1Paid,wallet:S.wallet,phase:phase()}; },
   openGate:showGate,
   expireBeta:function(){ S.betaStart=Date.now()-BETA_MS-1000; save(); render(); },
   reset:function(){ try{localStorage.removeItem(KEY);}catch(e){} location.reload(); }
 };
})();
