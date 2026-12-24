/* Boot guard — extracted verbatim from fishing-battle__2.html (inline script 1/5).
   Binds START immediately, before the 3D bundle; exposes window.__boot. */
/* Boot guard: binds START immediately, before the 3D bundle. */
(function(){
 var queued=false,ready=false,failed=false,bootStart=Date.now(),hideTimer=null;
 function show(t,x,spin){var m=document.getElementById('bootMsg');
  if(hideTimer){clearTimeout(hideTimer);hideTimer=null;}
  m.className='on'+(spin?'':' err');
  document.getElementById('bootTitle').textContent=t;
  document.getElementById('bootText').innerHTML=x;}
 function hide(){var m=document.getElementById('bootMsg');
  if(m.className.indexOf('on')<0)return;
  m.className='on done';
  hideTimer=setTimeout(function(){hideTimer=null;
   if(m.className==='on done')m.className='';},60);}
 window.__boot={
  queueStart:function(){if(failed){show('Could not start the 3D engine',
    'Try opening this file in <b>Chrome</b> (⋮ menu → Open in Chrome), or restart the browser.',false);return;}
   queued=true;show('Loading the ocean…','Preparing islands, boats and fish.',true);
   if(ready)window.__boot.startNow();},
  ready:function(){ready=true;if(queued)window.__boot.startNow();
   else hide(); /* no artificial loading minimum */},
  startNow:function(){queued=false;hide();
   if(window.__startGame)window.__startGame();},
  fail:function(msg){failed=true;show('Could not start the 3D engine',
   'Error: '+String(msg||'unknown').slice(0,220)+'<br><br>Try opening this file in <b>Chrome</b> (⋮ menu → Open in Chrome), or restart the browser.',false);}
 };
 /* Fullscreen on START (user gesture): hides browser address/status
    bars. Plain requestFullscreen() FIRST — the {navigationUI} options
    form rejects on some Android Chrome builds and an async retry then
    has no user gesture left. If it still does not stick, every later
    tap during play retries (until the user exits fullscreen on
    purpose), and the labelled Fullscreen pill stays as fallback. */
 var fsWanted=false,fsWasOn=false,fsFailed=false;
 function fsOn(){return !!(document.fullscreenElement||document.webkitFullscreenElement);}
 function enterFullscreen(){
  if(fsOn())return Promise.resolve(true);
  var els=[document.documentElement,document.body];
  for(var i=0;i<els.length;i++){
   var el=els[i];if(!el)continue;
   var req=el.requestFullscreen||el.webkitRequestFullscreen;
   if(!req)continue;
   try{
    var pr=req.call(el);
    if(pr&&pr.then)return pr.then(function(){return fsOn();},
     function(){return false;});
    return Promise.resolve(fsOn());
   }catch(e){/* try next element */}
  }
  return Promise.resolve(false);
 }
 function lockLandscape(){
  /* orientation.lock only works in fullscreen (and wallet webviews
     reject it anyway) — call it after fullscreen is confirmed. */
  if(!fsOn())return;
  try{if(screen.orientation&&screen.orientation.lock){
   var pr=screen.orientation.lock('landscape');
   if(pr&&pr.catch)pr.catch(function(){});}}catch(e){}
 }
 /* Wallet in-app browsers (Rabby/Bitget/MetaMask) often reject
    fullscreen and stay portrait-locked. No prompt, no portrait mode:
    the force-rotate stage below turns the web itself landscape. */
 window.__enterFullscreen=function(){
  fsWanted=true;
  return enterFullscreen().then(function(ok){
   if(ok||fsOn()){lockLandscape();return true;}
   fsFailed=true; /* force-rotate stage already shows landscape */
   return false;
  });
 };
 function onFsChange(){
  var on=!!(document.fullscreenElement||document.webkitFullscreenElement);
  document.body.classList.toggle('isFullscreen',on);
  if(on){fsWasOn=true;lockLandscape();}
  else if(fsWasOn){fsWasOn=false;/* exited (keyboard/back/browser): keep
   fsWanted so the next tap during play re-enters fullscreen */}
  window.dispatchEvent(new Event('resize'));
  if(window.visualViewport)setTimeout(function(){
   window.dispatchEvent(new Event('resize'));},120);
 }
 document.addEventListener('fullscreenchange',onFsChange);
 document.addEventListener('webkitfullscreenchange',onFsChange);
 document.addEventListener('pointerdown',function(){
  /* option1: first tap anywhere (incl START) = fullscreen+landscape;
     later taps re-enter if exited. No special tap needed. */
  fsWanted=true;
  if(!fsOn()&&!fsFailed)enterFullscreen();
 },true);
 if(window.visualViewport)visualViewport.addEventListener('resize',function(){
  window.dispatchEvent(new Event('resize'));});
 document.getElementById('startBtn').addEventListener('click',function(){
  window.__enterFullscreen();window.__boot.queueStart();});
 var fsBtn=document.getElementById('fsBtn');
 if(fsBtn)fsBtn.addEventListener('click',function(){
  fsFailed=false;window.__enterFullscreen();});
 /* long-press: no text selection, copy/paste callout or context menu on
    game UI (hold CAST etc.) — text inputs keep normal behaviour */
 function isTextField(t){return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA');}
 document.addEventListener('contextmenu',function(e){
  if(!isTextField(e.target))e.preventDefault();});
 document.addEventListener('selectstart',function(e){
  if(!isTextField(e.target))e.preventDefault();});
 document.addEventListener('dragstart',function(e){
  if(!isTextField(e.target))e.preventDefault();});
 /* Force-rotate landscape (dul: "gausa minta rotate, langsung paksa
    rotasi aja, webnya dipaksa rotase gausa suruh"). No prompt: when a
    coarse-pointer viewport is portrait — incl. portrait-locked wallet
    webviews (Rabby/Bitget/MetaMask) that reject fullscreen and
    orientation.lock — rotate the whole body 90deg into a landscape
    stage (main.css body.shForceRotate). Desktop / real landscape are
    untouched; turning the phone to real landscape drops the stage.
    Three remaps keep the game correct while rotated:
    1. innerWidth/innerHeight swap, so the bundle renderer setSize,
       camera aspect/FOV and interact-prompt projection use landscape.
    2. Pointer clientX/Y (capture phase) map screen -> stage-local:
       localX = screenY, localY = realW - screenX. Camera-drag deltas
       and tap positions then read in landscape axes.
    3. getBoundingClientRect returns stage-local rects, consistent
       with (2) for joystick centre, map tap and drag ghost. */
 var shRot={on:false,w:0,h:0};
 function shRealDims(){
  var w=document.documentElement.clientWidth,
      h=document.documentElement.clientHeight;
  if(window.visualViewport&&visualViewport.width&&visualViewport.height){
   w=Math.round(visualViewport.width);h=Math.round(visualViewport.height);}
  return [w,h];
 }
 try{
  Object.defineProperty(window,'innerWidth',{configurable:true,
   get:function(){var d=shRealDims();return shRot.on?d[1]:d[0];}});
  Object.defineProperty(window,'innerHeight',{configurable:true,
   get:function(){var d=shRealDims();return shRot.on?d[0]:d[1];}});
 }catch(e){/* renderer keeps portrait size; CSS stage still rotates */}
 var shOrigRect=Element.prototype.getBoundingClientRect;
 Element.prototype.getBoundingClientRect=function(){
  var r=shOrigRect.call(this);
  if(!shRot.on)return r;
  var left=r.top,top=shRot.w-r.right;
  return {x:left,y:top,left:left,top:top,right:left+r.height,
   bottom:top+r.width,width:r.height,height:r.width,
   toJSON:function(){return this;}};
 };
 function shRemapPointer(e){
  if(!shRot.on||e.__shMapped)return;
  try{
   var sx=e.clientX,sy=e.clientY;
   Object.defineProperty(e,'clientX',{value:sy});
   Object.defineProperty(e,'clientY',{value:shRot.w-sx});
   Object.defineProperty(e,'pageX',{value:sy});
   Object.defineProperty(e,'pageY',{value:shRot.w-sx});
   e.__shMapped=true;
   /* joystick reads getCoalescedEvents() — map those too */
   if(e.getCoalescedEvents){
    var coal=e.getCoalescedEvents().map(function(c){
     shRemapPointer(c);return c;});
    Object.defineProperty(e,'getCoalescedEvents',
     {value:function(){return coal;}});
   }
  }catch(err){}
 }
 ['pointerdown','pointermove','pointerup','pointercancel',
  'mousedown','mousemove','mouseup','click','dblclick'].forEach(function(t){
  window.addEventListener(t,shRemapPointer,true);});
 function shOrientation(){
  var d=shRealDims(),w=d[0],h=d[1],coarse=false;
  try{coarse=!!(window.matchMedia&&(matchMedia('(pointer: coarse)').matches||
    matchMedia('(hover: none)').matches))||navigator.maxTouchPoints>0;}catch(e){}
  var portrait=coarse&&h>w;
  var changed=portrait!==shRot.on||w!==shRot.w||h!==shRot.h;
  shRot.on=portrait;shRot.w=w;shRot.h=h;
  document.body.classList.toggle('shPortrait',portrait);
  document.body.classList.toggle('shForceRotate',portrait);
  if(portrait){
   document.body.style.setProperty('--shVW',w+'px');
   document.body.style.setProperty('--shVH',h+'px');
  }
  if(changed)window.dispatchEvent(new Event('resize'));
  return {portrait:portrait,landscape:!portrait,coarse:coarse,dims:[d]};
 }
 window.__shOrientation=shOrientation;
 window.__shForceRotate=shRot;
 shOrientation();
 window.addEventListener('resize',shOrientation);
 window.addEventListener('orientationchange',function(){
  shOrientation();setTimeout(shOrientation,150);setTimeout(shOrientation,500);});
 document.addEventListener('visibilitychange',shOrientation);
 if(window.visualViewport)visualViewport.addEventListener('resize',shOrientation);
 try{
  if(screen.orientation&&screen.orientation.addEventListener)
   screen.orientation.addEventListener('change',shOrientation);
 }catch(e){}
 setInterval(shOrientation,700);
 window.addEventListener('error',function(e){if(!ready)window.__boot.fail(e.message);});
 setTimeout(function(){if(!ready)show('Still loading…',
  'The 3D engine is taking long. If this stays, open the file in <b>Chrome</b> (⋮ menu → Open in Chrome).',true);},20000);

 var creditsBtn=document.getElementById('creditsBtn');
 var creditsModal=document.getElementById('creditsModal');
 var creditsClose=document.getElementById('creditsClose');
 if(creditsBtn&&creditsModal&&creditsClose){
  var focusCredits=function(){
   return Array.prototype.slice.call(creditsModal.querySelectorAll('a[href],button:not([disabled])'));
  };
  var openCredits=function(){
   creditsModal.hidden=false;
   creditsClose.focus({preventScroll:true});
  };
  var closeCredits=function(){
   if(creditsModal.hidden)return;
   creditsModal.hidden=true;
   creditsBtn.focus({preventScroll:true});
  };
  creditsBtn.addEventListener('click',openCredits);
  creditsClose.addEventListener('click',closeCredits);
  creditsModal.addEventListener('click',function(e){
   if(e.target===creditsModal)closeCredits();
  });
  document.addEventListener('keydown',function(e){
   if(creditsModal.hidden)return;
   if(e.key==='Escape'){e.preventDefault();closeCredits();return;}
   if(e.key!=='Tab')return;
   var list=focusCredits();
   if(!list.length){e.preventDefault();return;}
   var first=list[0],last=list[list.length-1];
   if(!creditsModal.contains(document.activeElement)){e.preventDefault();first.focus();}
   else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
 }
})();
