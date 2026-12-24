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
 var fsWanted=false,fsWasOn=false;
 function enterFullscreen(){
  var el=document.documentElement;
  var req=el.requestFullscreen||el.webkitRequestFullscreen;
  if(!req||document.fullscreenElement||document.webkitFullscreenElement)return;
  try{var pr=req.call(el);
   if(pr&&pr.catch)pr.catch(function(){});
  }catch(e){}
 }
 function lockLandscape(){
  try{if(screen.orientation&&screen.orientation.lock){
   var pr=screen.orientation.lock('landscape');
   if(pr&&pr.catch)pr.catch(function(){});}}catch(e){}
 }
 window.__enterFullscreen=function(){fsWanted=true;enterFullscreen();
  setTimeout(lockLandscape,350);};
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
  if(!document.fullscreenElement&&!document.webkitFullscreenElement)
   enterFullscreen();
 },true);
 if(window.visualViewport)visualViewport.addEventListener('resize',function(){
  window.dispatchEvent(new Event('resize'));});
 document.getElementById('startBtn').addEventListener('click',function(){
  window.__enterFullscreen();window.__boot.queueStart();});
 var fsBtn=document.getElementById('fsBtn');
 if(fsBtn)fsBtn.addEventListener('click',function(){
  window.__enterFullscreen();});
 /* long-press: no text selection, copy/paste callout or context menu on
    game UI (hold CAST etc.) — text inputs keep normal behaviour */
 function isTextField(t){return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA');}
 document.addEventListener('contextmenu',function(e){
  if(!isTextField(e.target))e.preventDefault();});
 document.addEventListener('selectstart',function(e){
  if(!isTextField(e.target))e.preventDefault();});
 document.addEventListener('dragstart',function(e){
  if(!isTextField(e.target))e.preventDefault();});
 /* Rotate gate controller. Pure CSS (orientation:portrait) got stuck in
    wallet in-app browsers (MetaMask/Bitget/Rabby): their webview stays
    portrait-locked / reports stale dimensions even with the phone held
    landscape, and desktop mode does not help. So decide in JS from every
    signal available — any source saying width>height means landscape —
    recheck on resize/orientation/visualViewport AND poll (locked webviews
    may fire no event at all). CSS shows the prompt only while actually
    playing (body.playing), so wallet connect / entry pass in portrait is
    never blocked; a Continue button escapes a truly locked webview. */
 function shOrientation(){
  var dims=[[window.innerWidth,window.innerHeight],
            [document.documentElement.clientWidth,document.documentElement.clientHeight]];
  if(window.visualViewport)dims.push([visualViewport.width,visualViewport.height]);
  var landscape=dims.some(function(d){return d[0]>d[1];});
  try{
   if(screen.orientation&&/landscape/.test(screen.orientation.type||''))landscape=true;
   if(window.matchMedia&&matchMedia('(orientation: landscape)').matches&&
      dims.some(function(d){return d[0]>=d[1];}))landscape=true;
  }catch(e){}
  var coarse=false;
  try{coarse=!!(window.matchMedia&&(matchMedia('(pointer: coarse)').matches||
    matchMedia('(hover: none)').matches))||navigator.maxTouchPoints>0;}catch(e){}
  var portrait=coarse&&!landscape;
  document.body.classList.toggle('shPortrait',portrait);
  return {portrait:portrait,landscape:landscape,coarse:coarse,dims:dims};
 }
 window.__shOrientation=shOrientation;
 shOrientation();
 window.addEventListener('resize',shOrientation);
 window.addEventListener('orientationchange',function(){
  shOrientation();setTimeout(shOrientation,150);setTimeout(shOrientation,500);});
 document.addEventListener('visibilitychange',shOrientation);
 if(window.visualViewport)visualViewport.addEventListener('resize',shOrientation);
 try{
  if(screen.orientation&&screen.orientation.addEventListener)
   screen.orientation.addEventListener('change',shOrientation);
  if(window.matchMedia){
   var mq=matchMedia('(orientation: portrait)');
   if(mq.addEventListener)mq.addEventListener('change',shOrientation);
   else if(mq.addListener)mq.addListener(shOrientation);
  }
 }catch(e){}
 setInterval(shOrientation,700);
 var rc=document.getElementById('rotateContinue');
 if(rc)rc.addEventListener('click',function(){
  document.body.classList.add('shRotateDismissed');});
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
