/**
 * Gerbang login wajib wallet + panel status entry.
 *
 * Mode wajib (server AUTH_REQUIRE_WALLET=true, default): tiket "entry pass"
 * di tengah layar sebelum main. Langkah nyata: 1 pilih wallet (MetaMask /
 * OKX / Phantom / EIP-6963), 2 sign pesan login, 3 bayar entry ETH di
 * Robinhood Chain bila wallet belum punya entry. START PLAYING terkunci
 * sampai gerbang lolos; klik START saat terkunci membuka tiket. Escape atau
 * tombol tutup menutup tiket sementara (START tetap terkunci) dan fokus
 * kembali ke tombol START. Setelah lolos, tiket hilang dan status wallet
 * jadi label kecil kiri-bawah. Di layar landscape pendek tiket pecah jadi
 * dua kolom (langkah di kiri, aksi di kanan) supaya tombol utama tidak
 * tenggelam di bawah lipatan.
 *
 * Browser HP (Chrome/Safari mobile) tidak punya ekstensi wallet, jadi tidak
 * ada provider yang di-inject. Bila tidak ada wallet terdeteksi di HP, tiket
 * menampilkan pilihan MetaMask / OKX Wallet / Phantom yang membuka halaman
 * ini di browser dalam aplikasi wallet lewat deep link; di sana provider
 * terdeteksi dan tombol Connect muncul seperti di desktop.
 *
 * Beta lama (AUTH_REQUIRE_WALLET=false): label kecil saja, connect
 * wallet opsional, game jalan offline.
 */

const LABELS = {
  free_beta: "Free beta",
  owner: "Entry pass active",
  paid: "Entry paid",
  pending: "Payment pending verification",
  unpaid: "Entry not paid yet",
};

/* Short badge text for the in-game wallet pill (full LABELS stay in
   the gate card where there is room to read them). */
const PILL_LABELS = {
  free_beta: "Free beta",
  owner: "Entry pass active",
  paid: "Entry pass active",
  pending: "Payment pending",
  unpaid: "Entry not paid",
};

function short(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}

function formatUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "";
  const text = Number.isInteger(n) ? String(n) : String(Number(n.toFixed(4)));
  return `$${text}`;
}

function seasonName(season) {
  const m = /^season[-_ ]?(\d+)$/i.exec(String(season ?? ""));
  return m ? `Season ${m[1]} entry pass` : "entry pass";
}

function seasonLabel(season) {
  const name = seasonName(season);
  return name[0].toUpperCase() + name.slice(1);
}

const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile/i;

function isPhone() {
  if (typeof navigator === "undefined") return false;
  return MOBILE_UA.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent));
}

/** Deep link ke browser dalam aplikasi wallet (hanya untuk browser HP tanpa provider). */
function walletAppLinks() {
  if (typeof location === "undefined" || !/^https?:$/.test(location.protocol)) return [];
  const pageUrl = location.href;
  const bare = `${location.host}${location.pathname}${location.search}${location.hash}`;
  return [
    {
      id: "io.metamask",
      name: "MetaMask",
      href: `https://link.metamask.io/dapp/${bare}`,
    },
    {
      id: "com.okex.wallet",
      name: "OKX Wallet",
      href: `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(pageUrl)}`,
    },
    {
      id: "app.phantom",
      name: "Phantom",
      href: `https://phantom.com/ul/browse/${encodeURIComponent(pageUrl)}?ref=${encodeURIComponent(location.origin)}`,
    },
  ];
}

const CSS = `
#shGateOverlay{position:fixed;inset:0;z-index:300;display:flex;align-items:center;
 justify-content:center;padding:16px;background:rgba(3,21,34,.82);
 -webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);
 font:500 14.5px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#12242f}
#shGateOverlay[hidden]{display:none}
#shGateCard{width:min(430px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);
 overflow:auto;overscroll-behavior:contain;box-sizing:border-box;background:#f7efdd;
 border:2px solid #12242f;border-radius:14px;text-align:left;
 box-shadow:0 6px 0 #03131f,0 22px 48px rgba(0,0,0,.42);
 scrollbar-width:thin;scrollbar-color:#c9b790 transparent}
#shGateCard::-webkit-scrollbar{width:8px}
#shGateCard::-webkit-scrollbar-thumb{background:#c9b790;border-radius:4px}
.shTicketHead{position:relative;display:flex;flex-wrap:wrap;justify-content:space-between;
 align-items:baseline;gap:2px 12px;padding:12px 56px 12px 20px;background:#072c42;
 border-bottom:2px dashed #c9b790;color:#f7efdd}
.shTicketBrand{font:900 16px/1.1 "Arial Black","Arial Bold",Arial,system-ui,sans-serif;
 letter-spacing:.02em;color:#ffc84d}
.shTicketKind{font-size:11.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;
 color:#f7efdd;text-align:right}
#shGateClose{position:absolute;top:50%;right:8px;transform:translateY(-50%);width:44px;height:44px;
 padding:0;border:0;background:transparent;color:#f7efdd;cursor:pointer;
 display:grid;place-items:center;font:700 22px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#shGateClose span{display:grid;place-items:center;width:30px;height:30px;border:1.5px solid #c9b790;
 border-radius:8px}
#shGateClose:hover span{background:#ffc84d;border-color:#ffc84d;color:#072c42}
#shGateClose:active span{transform:translateY(1px)}
#shGateClose:focus-visible{outline:none}
#shGateClose:focus-visible span{outline:3px solid #ffc84d;outline-offset:2px}
.shTicketBody{padding:18px 20px 16px}
#shGateCard h2{margin:0 0 6px;font:900 26px/1.08 "Arial Black","Arial Bold",Arial,system-ui,sans-serif;
 letter-spacing:-.01em;color:#12242f;text-wrap:balance}
#shGateCard .shSub{margin:0 0 16px;font-size:14px;line-height:1.45;color:#4d4433}
#shGateSteps{list-style:none;margin:0 0 14px;padding:0;border-top:1px solid #d9c9a8}
#shGateSteps li{display:flex;align-items:flex-start;gap:10px;padding:9px 0;
 border-bottom:1px solid #d9c9a8;line-height:1.35;font-size:14px;color:#12242f}
#shGateSteps .n{flex:0 0 auto;width:24px;height:24px;border:1.5px solid #12242f;border-radius:6px;
 background:#f7efdd;color:#12242f;font:900 12px/21px "Arial Black",Arial,sans-serif;text-align:center}
#shGateSteps .t{flex:1;min-width:0}
#shGateSteps .t small{display:block;font-size:12.5px;line-height:1.35;color:#5a4d38}
#shGateSteps .st{display:none;flex:0 0 auto;margin-top:1px;padding:3px 5px;border:1.5px solid #12242f;
 border-radius:4px;font:800 10px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
 letter-spacing:.05em;text-transform:uppercase;color:#12242f}
#shGateSteps li.done .n{background:#12242f;color:#ffc84d;font-size:0}
#shGateSteps li.done .n::before{content:"✓";font-size:14px;line-height:21px}
#shGateSteps li.done .st{display:inline-block}
#shGateSteps li.done .t{color:#4d4433}
#shGateSteps li.now:not(.done) .n{background:#ffc84d;box-shadow:2px 2px 0 #12242f}
.shStatus{margin:0 0 8px;padding:9px 11px;background:#efe2c6;border:1px solid #c9b790;border-radius:8px;
 font-size:13.5px;font-weight:600;line-height:1.4;color:#12242f;overflow-wrap:anywhere}
.shStatus.err{background:#f8e1d6;border-color:#8f2415;color:#8f2415}
#shQuoteStatus{margin:0 0 8px;font-size:13px;font-weight:700;line-height:1.4;color:#12242f;
 overflow-wrap:anywhere}
#shQuoteStatus[hidden]{display:none}
.shTicketActions{padding:14px 20px 18px;border-top:2px dashed #c9b790;background:#f2e6cd}
#shGateBtns{display:grid;gap:10px}
#shWalletList{display:grid;gap:10px}
.shWalletBtn,#shEntryPayBtn{box-sizing:border-box;width:100%;min-height:48px;padding:12px 16px;border:2px solid #12242f;
 border-radius:10px;font:800 15px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
 cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;
 background:#ffc84d;color:#12242f;box-shadow:0 3px 0 #12242f;text-decoration:none;
 transition:transform .08s ease,box-shadow .08s ease,background-color .12s ease}
.shWalletBtn.secondary{background:#f7efdd}
.shWalletBtn:hover:not(:disabled),#shEntryPayBtn:hover:not(:disabled){background:#ffd470}
.shWalletBtn.secondary:hover:not(:disabled){background:#fff8e8}
.shWalletBtn:active:not(:disabled),#shEntryPayBtn:active:not(:disabled){
 transform:translateY(2px);box-shadow:0 1px 0 #12242f}
.shWalletBtn:focus-visible,#shEntryPayBtn:focus-visible{outline:3px solid #06283d;outline-offset:3px}
.shWalletBtn:disabled,#shEntryPayBtn:disabled{opacity:1;cursor:not-allowed;background:#e4d7bb;
 color:#5a4d38;border-color:#8a7b60;box-shadow:none}
#shEntryPayBtn[hidden]{display:none}
.shWalletBtn img{width:22px;height:22px;border-radius:5px;flex:0 0 auto}
#shGateNote{margin:12px 0 0;font-size:12.5px;line-height:1.45;color:#5a4d38}
/* Wallet pill: top-right account cluster under the daily button, clear
   of the joystick (bottom-left) and quest card (top-left). Tap copies
   the full address, so it is a real 44px button, not a label. */
#shWalletPill{position:fixed;right:calc(10px + env(safe-area-inset-right));
 top:calc(122px + env(safe-area-inset-top));z-index:70;
 display:flex;align-items:center;gap:7px;min-height:44px;
 max-width:min(228px,58vw);box-sizing:border-box;
 background:rgba(6,32,50,.94);border:1px solid rgba(140,220,255,.32);
 border-radius:14px;padding:6px 10px;color:#f4fbff;
 font:700 12px system-ui,sans-serif;cursor:pointer;
 box-shadow:0 8px 24px rgba(2,12,22,.36);
 -webkit-tap-highlight-color:transparent;touch-action:manipulation}
#shWalletPill:active{transform:scale(.96);background:rgba(245,184,76,.22)}
#shWalletPill:focus-visible{outline:2px solid #f5b84c;outline-offset:2px}
#shWalletPill .shDot{flex:none;width:8px;height:8px;border-radius:50%;
 background:#4ade80}
#shWalletPill.warn .shDot{background:#f5b84c}
#shWalletPill code{font:700 12px ui-monospace,SFMono-Regular,Menlo,monospace;
 letter-spacing:.01em;white-space:nowrap}
#shWalletPill .shPass{flex:none;padding:3px 7px;border-radius:999px;
 background:rgba(74,222,128,.16);color:#bbf7d0;
 font-size:10.5px;font-weight:850;white-space:nowrap}
#shWalletPill.warn .shPass{background:rgba(245,184,76,.18);color:#fde68a}
#shWalletPill[hidden]{display:none}
@media (orientation:landscape) and (max-height:520px){
 #shWalletPill{top:calc(118px + env(safe-area-inset-top))}}
body.shForceRotate #shWalletPill{top:118px;right:10px;
 max-width:min(228px,calc(var(--shVH)*.3))}
@media (max-width:480px){
 #shGateOverlay{padding:12px}
 #shGateCard{max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px)}
 .shTicketBody{padding:14px 16px 12px}.shTicketActions{padding:12px 16px 14px}
 #shGateCard h2{font-size:24px}#shGateCard .shSub{margin-bottom:12px;font-size:13.5px}
 #shGateSteps{margin-bottom:12px}#shGateSteps li{padding:7px 0}
 #shGateBtns,#shWalletList{gap:8px}#shGateNote{margin-top:10px}}
@media (max-width:380px){#shGateSteps li{padding:5px 0}}
@media (max-height:600px){#shGateOverlay{padding:10px}
 #shGateCard{max-height:calc(100vh - 20px);max-height:calc(100dvh - 20px)}
 .shTicketHead{padding:9px 52px 9px 16px}
 .shTicketBody{padding:12px 16px 10px}.shTicketActions{padding:12px 16px 14px}
 #shGateCard h2{font-size:21px}#shGateCard .shSub{margin-bottom:10px;font-size:13px}
 #shGateSteps li{padding:6px 0}
 .shWalletBtn,#shEntryPayBtn{min-height:44px;padding:9px 12px}}
@media (max-height:520px) and (min-width:640px){
 #shGateCard{width:min(760px,100%);display:grid;
  grid-template-columns:minmax(0,1.3fr) minmax(236px,.8fr);grid-template-rows:auto 1fr;
  grid-template-areas:"head act" "body act";overflow:hidden}
 .shTicketHead{grid-area:head;padding:10px 52px 10px 18px}
 .shTicketBody{grid-area:body;padding:12px 18px;overflow:auto;overscroll-behavior:contain}
 #shGateCard h2{font-size:21px}
 #shGateSteps li{padding:5px 0}
 .shTicketActions{grid-area:act;display:flex;flex-direction:column;justify-content:center;
  justify-content:safe center;padding:12px 16px;border-top:0;border-left:2px dashed #c9b790;
  overflow:auto;overscroll-behavior:contain}
 #shGateNote{margin-top:10px}}
@media (prefers-reduced-motion:reduce){.shWalletBtn,#shEntryPayBtn{transition:none}}
`;

export function initWalletUi() {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (document.getElementById("shGateOverlay")) return null;

  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const overlay = document.createElement("div");
  overlay.id = "shGateOverlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "shGateTitle");
  overlay.setAttribute("aria-describedby", "shGateSub");
  overlay.innerHTML = `
    <div id="shGateCard">
      <header class="shTicketHead">
        <span class="shTicketBrand">Strike Harbor</span>
        <span class="shTicketKind">Entry pass</span>
        <button id="shGateClose" type="button" aria-label="Close wallet pass"><span aria-hidden="true">×</span></button>
      </header>
      <div class="shTicketBody">
        <h2 id="shGateTitle">Connect your wallet to play</h2>
        <p class="shSub" id="shGateSub">Pick a wallet to sign in. MetaMask, OKX Wallet, Phantom, and other browser wallets work here.</p>
        <ol id="shGateSteps" aria-label="Entry steps">
          <li id="shStep1"><span class="n" aria-hidden="true">1</span><span class="t">Connect your wallet</span><span class="st">Done</span></li>
          <li id="shStep2"><span class="n" aria-hidden="true">2</span><span class="t">Sign the login message<small>Free, no gas.</small></span><span class="st">Done</span></li>
          <li id="shStep3"><span class="n" aria-hidden="true">3</span><span class="t">Pay the <b class="shEntryPrice">entry fee</b> in ETH on Robinhood Chain.</span><span class="st">Done</span></li>
        </ol>
        <p id="shWalletStatus" class="shStatus" role="status">Checking your wallet…</p>
        <p id="shQuoteStatus" class="shQuote" hidden></p>
      </div>
      <div class="shTicketActions">
        <div id="shGateBtns">
          <button id="shEntryPayBtn" type="button" hidden>Pay the entry in ETH</button>
          <div id="shWalletList"></div>
        </div>
        <p id="shGateNote">Network gas is extra and paid by your wallet.</p>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const pill = document.createElement("button");
  pill.id = "shWalletPill";
  pill.type = "button";
  pill.hidden = true;
  pill.setAttribute("aria-label", "Wallet address, tap to copy");
  document.body.appendChild(pill);
  let pillCopiedUntil = 0;
  pill.addEventListener("click", async () => {
    if (!entry?.walletAddress) return;
    try {
      await navigator.clipboard.writeText(entry.walletAddress);
      pillCopiedUntil = Date.now() + 1400;
      render();
      setTimeout(render, 1450);
    } catch { /* clipboard blocked in some wallet webviews: pill stays */ }
  });

  const statusEl = overlay.querySelector("#shWalletStatus");
  const walletListEl = overlay.querySelector("#shWalletList");
  const payBtn = overlay.querySelector("#shEntryPayBtn");
  const quoteEl = overlay.querySelector("#shQuoteStatus");
  const priceEl = overlay.querySelector(".shEntryPrice");
  const kindEl = overlay.querySelector(".shTicketKind");
  const titleEl = overlay.querySelector("#shGateTitle");
  const subEl = overlay.querySelector("#shGateSub");
  const closeBtn = overlay.querySelector("#shGateClose");
  const stepEls = [1, 2, 3].map((n) => overlay.querySelector(`#shStep${n}`));
  let authCfg = null;
  let entry = null;
  let quoteTimer = null;
  let required = null;
  let passed = false;
  let dismissed = false;
  let startQueued = false;
  let wallets = [];
  let connecting = false;
  let notice = null;

  const net = () => window.StrikeHarborNet;
  const gateLocked = () => required !== false && !passed;
  const gateShown = () => gateLocked() && !dismissed;
  const priceUsd = () => authCfg?.entryPriceUsd ?? entry?.payment?.priceUsd;
  const priceText = () => {
    const usd = formatUsd(priceUsd());
    return usd ? `${usd} entry` : "entry fee";
  };

  function focusables() {
    return [...overlay.querySelectorAll(
      'button:not([disabled]):not([hidden]), a[href], input:not([disabled]):not([hidden]), select, textarea, [tabindex]:not([tabindex="-1"])',
    )].filter((el) => el.offsetParent !== null);
  }

  function focusFirst() {
    const primary = overlay.querySelector(
      '#shEntryPayBtn:not([hidden]):not([disabled]), #shWalletList button:not([disabled]), #shWalletList a[href]',
    );
    (primary ?? focusables()[0])?.focus({ preventScroll: true });
  }

  function syncStartLock() {
    const locked = gateLocked();
    window.__shWalletGate = {
      locked: () => gateLocked(),
      managed: () => required !== false,
      required: () => required === true,
      passed: () => passed,
    };
    const start = document.getElementById("startBtn");
    if (start) {
      start.setAttribute("aria-disabled", locked ? "true" : "false");
      start.dataset.locked = locked ? "true" : "false";
      if (locked) {
        start.textContent = entry?.status === "pending"
          ? "CHECK ENTRY PASS"
          : entry?.walletAddress && !entry?.canPlay
            ? "PAY ENTRY TO PLAY"
            : "CONNECT WALLET TO PLAY";
      } else {
        start.textContent = "START PLAYING";
      }
    }
    if (required !== false) {
      const seasonBtn = document.getElementById("seasonBtn");
      if (seasonBtn) { seasonBtn.hidden = true; seasonBtn.style.display = "none"; }
      const walletBtn = document.getElementById("walletBtn");
      if (walletBtn) { walletBtn.hidden = true; walletBtn.style.display = "none"; }
      const early = document.getElementById("betaEarly");
      if (early) { early.hidden = true; early.className = ""; }
      const badge = document.getElementById("seasonBadge");
      const seasonRaw = String(authCfg?.entrySeason ?? entry?.season ?? "");
      const seasonMatch = /^season[-_ ]?(\d+)$/i.exec(seasonRaw);
      const sCap = seasonMatch ? `Season ${seasonMatch[1]}` : "Season 1";
      if (badge) {
        if (passed) {
          badge.textContent = `${sCap} · Entry pass active`;
          badge.dataset.state = "active";
        } else if (entry?.status === "pending") {
          badge.textContent = `${sCap} · Payment pending`;
          badge.dataset.state = "pending";
        } else if (entry?.walletAddress && !entry?.canPlay) {
          badge.textContent = `${sCap} · Pass unpaid`;
          badge.dataset.state = "unpaid";
        } else {
          badge.textContent = sCap;
          badge.dataset.state = "locked";
        }
      }
      const cd = document.getElementById("betaCountdown");
      if (cd) {
        if (passed) {
          cd.hidden = true;
        } else {
          cd.hidden = false;
          cd.textContent = required === null
            ? "Checking entry pass..."
            : entry?.status === "pending"
              ? "Your entry payment is waiting for confirmation."
              : entry?.walletAddress && !entry?.canPlay
                ? "Wallet connected. Pay the entry fee in ETH to play."
                : "Wallet login and entry pass required to enter.";
        }
      }
      const foot = document.querySelector(".foot");
      if (foot && foot.textContent.includes("Guest mode")) {
        foot.textContent = "Wallet login · Server save · Simulated marketplace";
      }
    } else {
      const foot = document.querySelector(".foot");
      if (foot && foot.textContent.includes("Wallet login")) {
        foot.textContent = "Guest mode · Device save · Simulated marketplace";
      }
    }
  }

  function syncOwnerFlag() {
    const ownerNow = Boolean(entry?.isOwner);
    const prevOwner = window.__shOwner;
    window.__shEntry = entry ?? null;
    window.__shOwner = ownerNow;
    if (prevOwner !== ownerNow) {
      window.dispatchEvent(new CustomEvent("strike-harbor:owner-changed", {
        detail: { isOwner: ownerNow, entry: entry ?? null },
      }));
    }
  }

  function render() {
    syncOwnerFlag();
    overlay.hidden = !gateShown();
    const shownSeason = authCfg?.entrySeason ?? entry?.season;
    const shownKind = seasonLabel(shownSeason);
    if (kindEl.textContent !== shownKind) kindEl.textContent = shownKind;
    const usd = formatUsd(priceUsd());
    const priceLabel = usd ? `${usd} entry` : "entry fee";
    if (priceEl.textContent !== priceLabel) priceEl.textContent = priceLabel;
    const payLabel = usd ? `Pay the ${usd} entry in ETH` : "Pay the entry in ETH";
    if (payBtn.textContent !== payLabel) payBtn.textContent = payLabel;
    pill.hidden = gateShown() || !entry?.walletAddress;
    if (!pill.hidden) {
      const badge = Date.now() < pillCopiedUntil
        ? "Copied"
        : (PILL_LABELS[entry.status] ?? entry.status);
      pill.classList.toggle("warn", !entry.canPlay);
      pill.innerHTML = "";
      const dot = document.createElement("span");
      dot.className = "shDot"; dot.setAttribute("aria-hidden", "true");
      const addr = document.createElement("code");
      addr.textContent = short(entry.walletAddress);
      const pass = document.createElement("span");
      pass.className = "shPass"; pass.textContent = badge;
      pill.append(dot, addr, pass);
      pill.title = `${entry.walletAddress} · ${LABELS[entry.status] ?? entry.status} · tap to copy`;
    }
    syncStartLock();
    const connected = !!entry?.walletAddress;
    const canPlay = !!entry?.canPlay;
    const needEntry = connected && !canPlay;
    const title = needEntry
      ? (entry.status === "pending" ? "Payment under review" : "Pay the entry to play")
      : "Connect your wallet to play";
    if (titleEl.textContent !== title) titleEl.textContent = title;
    const openInApp = required !== null && isPhone() && !wallets.length;
    const sub = needEntry
      ? `The ${seasonName(shownSeason)} is a one-time payment in ETH on Robinhood Chain.`
      : openInApp
        ? "Pick a wallet to open this page inside its app."
        : "Pick a wallet to sign in. MetaMask, OKX Wallet, Phantom, and other browser wallets work here.";
    if (subEl.textContent !== sub) subEl.textContent = sub;
    stepEls[0].classList.toggle("done", connected);
    stepEls[1].classList.toggle("done", connected);
    stepEls[2].classList.toggle("done", canPlay);
    stepEls.forEach((el) => el.classList.remove("now"));
    if (!connected) stepEls[0].classList.add("now");
    else if (!canPlay) stepEls[2].classList.add("now");
    renderWalletButtons(connected);

    let status = "";
    let isError = false;
    if (!entry) {
      status = required === null
        ? "Checking your wallet…"
        : wallets.length
          ? "No wallet connected yet. Pick one below."
          : isPhone()
            ? "No wallet found in this browser."
            : "No browser wallet found. Install MetaMask, OKX Wallet, or Phantom, then reload the page.";
      payBtn.hidden = true;
    } else {
      status = `${short(entry.walletAddress)} · ${LABELS[entry.status] ?? entry.status}`;
      const canPay = entry.gateEnabled && entry.status === "unpaid"
        && entry.payment?.configured && entry.walletAddress;
      payBtn.hidden = !canPay;
      if (entry.gateEnabled && entry.status === "unpaid" && !entry.payment?.configured) {
        status += ". Entry payments are not set up on the server yet. Add the entry settings to apps/api/.env, then restart the API.";
      }
      if (required && entry.status === "pending") {
        status += ". Reconnect to check again.";
      }
    }
    if (connecting) {
      status = "Waiting for your wallet. Approve the request in the wallet window.";
      isError = false;
    } else if (notice) {
      status = notice.text;
      isError = notice.error;
    }
    statusEl.textContent = status;
    statusEl.classList.toggle("err", isError);

    const loadingWallets = required === null && !wallets.length;
    if (!overlay.hidden && !loadingWallets) {
      const active = document.activeElement;
      const lost = !overlay.contains(active) || active.disabled || active.hidden
        || active.offsetParent === null;
      if (lost) {
        setTimeout(() => {
          if (overlay.hidden) return;
          const now = document.activeElement;
          if (!overlay.contains(now) || now.disabled || now.hidden || now.offsetParent === null) {
            focusFirst();
          }
        }, 0);
      }
    }
  }

  function renderWalletButtons(connected) {
    walletListEl.innerHTML = "";
    if (connected && entry?.canPlay) return;
    if (required === null && !wallets.length) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "shWalletBtn"; b.disabled = true;
      b.textContent = "Looking for wallets…";
      walletListEl.appendChild(b);
      return;
    }
    if (!wallets.length) {
      if (isPhone()) {
        for (const app of walletAppLinks()) {
          const a = document.createElement("a");
          a.className = "shWalletBtn";
          a.href = app.href;
          a.dataset.wallet = app.id;
          a.textContent = `Open ${app.name}`;
          a.addEventListener("click", () => {
            const text = `Opening ${app.name}. Approve the connection inside the app.`;
            notice = { text, error: false };
            statusEl.textContent = text;
            statusEl.classList.remove("err");
          });
          walletListEl.appendChild(a);
        }
        return;
      }
      const b = document.createElement("button");
      b.type = "button"; b.className = "shWalletBtn"; b.disabled = true;
      b.textContent = "No wallet detected";
      walletListEl.appendChild(b);
      return;
    }
    const secondary = connected;
    for (const wallet of wallets) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = secondary ? "shWalletBtn secondary" : "shWalletBtn";
      b.disabled = connecting;
      if (wallet.info.icon) {
        const img = document.createElement("img");
        img.src = wallet.info.icon; img.alt = ""; img.width = 22; img.height = 22;
        b.appendChild(img);
      }
      b.appendChild(document.createTextNode(
        connected ? `Reconnect ${wallet.info.name}` : `Connect ${wallet.info.name}`));
      b.addEventListener("click", () => connectWith(wallet));
      walletListEl.appendChild(b);
    }
  }

  async function refreshWallets() {
    try { wallets = await net()?.discoverWallets() ?? []; }
    catch { wallets = []; }
    render();
  }

  async function refresh() {
    try {
      const data = await net()?.client.entryStatus();
      entry = data?.entry ?? null;
    } catch { entry = null; }
    render();
  }

  function passGate() {
    passed = true;
    dismissed = false;
    render();
    if (startQueued) {
      startQueued = false;
      document.getElementById("startBtn")?.click();
    }
  }

  function dismissGate() {
    dismissed = true;
    notice = null;
    render();
    document.getElementById("startBtn")?.focus();
  }

  document.getElementById("startBtn")?.addEventListener("click", (e) => {
    if (gateLocked()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      startQueued = true;
      dismissed = false;
      notice = null;
      render();
    }
  }, true);
  document.getElementById("seasonBtn")?.addEventListener("click", (e) => {
    if (required && !passed) {
      e.preventDefault();
      e.stopImmediatePropagation();
      dismissed = false;
      notice = null;
      render();
    }
  }, true);
  closeBtn.addEventListener("click", dismissGate);

  document.addEventListener("keydown", (e) => {
    if (overlay.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      dismissGate();
      return;
    }
    if (e.key !== "Tab") return;
    const list = focusables();
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0];
    const last = list[list.length - 1];
    if (!overlay.contains(document.activeElement)) {
      e.preventDefault();
      focusFirst();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  async function boot() {
    render();
    for (let i = 0; i < 50 && !net(); i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    try {
      authCfg = await net().refreshAuthConfig();
      required = !!authCfg.authRequireWallet;
    } catch {
      required = false;
      render();
      return;
    }
    await refreshWallets();
    if (!required) { render(); return; }
    try {
      const data = await net().client.entryStatus();
      entry = data?.entry ?? null;
      if (entry?.canPlay && entry.walletAddress) { passGate(); return; }
    } catch { /* belum login */ }
    render();
  }

  async function connectWith(wallet) {
    if (connecting) return;
    connecting = true;
    notice = null;
    render();
    try {
      if (!net()) throw new Error("Network layer is not ready yet");
      if (required) {
        try {
          await net().start(wallet);
          await refresh();
          passGate();
        } catch (e) {
          if (e?.entry) entry = e.entry;
          else await refresh();
          if (e?.code !== "ENTRY_PAYMENT_REQUIRED") throw e;
          notice = {
            text: `Wallet connected. Pay the ${priceText()} in ETH to start playing.`,
            error: false,
          };
          render();
        }
      } else {
        net().setWallet(wallet);
        if (!net().client.token) await net().start(wallet);
        const data = await net().client.connectWallet(wallet.provider);
        entry = data.entry;
        render();
      }
    } catch (e) {
      notice = {
        text: e?.code === "NO_WALLET"
          ? "No browser wallet found. Install MetaMask, OKX Wallet, or Phantom, then reload the page."
          : `Connection failed: ${e?.message ?? e}`,
        error: true,
      };
    } finally {
      connecting = false;
      render();
    }
  }

  function showQuote(quote) {
    if (quoteTimer) { clearInterval(quoteTimer); quoteTimer = null; }
    if (!quote) { quoteEl.hidden = true; quoteEl.textContent = ""; return; }
    quoteEl.hidden = false;
    const usd = formatUsd(quote.priceUsd);
    const renderQuote = () => {
      const sisa = Math.max(0, Math.round((Date.parse(quote.expiresAt) - Date.now()) / 1000));
      quoteEl.textContent =
        `${usd ? `${usd} entry` : "Entry"} · ${quote.amountEth} ETH` +
        (sisa > 0 ? ` · quote valid for ${sisa}s` : " · quote expired, use the pay button to refresh");
      if (sisa <= 0 && quoteTimer) { clearInterval(quoteTimer); quoteTimer = null; }
    };
    renderQuote();
    quoteTimer = setInterval(renderQuote, 1000);
  }

  async function paymentProvider() {
    const selected = net()?.selectedWallet;
    if (selected?.provider) return selected.provider;
    await refreshWallets();
    for (const wallet of wallets) {
      try {
        const accounts = await wallet.provider.request({ method: "eth_accounts" });
        if (String(accounts?.[0] ?? "").toLowerCase()
          === String(entry?.walletAddress ?? "").toLowerCase()) {
          net().setWallet(wallet);
          return wallet.provider;
        }
      } catch { /* wallet terkunci */ }
    }
    return wallets[0]?.provider ?? null;
  }

  async function ensureChain(provider, quote) {
    const chainHex = `0x${quote.chainId.toString(16)}`;
    const current = await provider.request({ method: "eth_chainId" });
    if (parseInt(current, 16) === quote.chainId) return;
    try {
      await provider.request({
        method: "wallet_switchEthereumChain", params: [{ chainId: chainHex }],
      });
    } catch (e) {
      if (e?.code === 4001) {
        throw new Error("You rejected the network switch. Entry is paid on Robinhood Chain (4663).");
      }
      if (e?.code !== 4902 || !quote.publicRpcUrl) throw e;
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: chainHex,
          chainName: "Robinhood Chain",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: [quote.publicRpcUrl],
          blockExplorerUrls: quote.explorerUrl ? [quote.explorerUrl] : [],
        }],
      });
    }
  }

  payBtn.addEventListener("click", async () => {
    payBtn.disabled = true;
    notice = null;
    render();
    try {
      const provider = await paymentProvider();
      if (!provider) throw new Error("No browser wallet found");
      let { quote } = await net().client.entryQuote();
      showQuote(quote);
      if (!quote.paymentRequired) {
        notice = { text: "No payment needed. This wallet already has entry.", error: false };
        await refresh();
        if (entry?.canPlay) passGate();
        return;
      }
      notice = { text: `Confirm the ${priceText()} payment in your wallet.`, error: false };
      render();
      await ensureChain(provider, quote);
      if (Date.parse(quote.expiresAt) <= Date.now()) {
        ({ quote } = await net().client.entryQuote());
        showQuote(quote);
      }
      let txHash;
      try {
        txHash = await provider.request({
          method: "eth_sendTransaction",
          params: [{
            from: entry.walletAddress,
            to: quote.recipient,
            value: `0x${BigInt(quote.amountWei).toString(16)}`,
          }],
        });
      } catch (e) {
        throw new Error(e?.code === 4001
          ? "You rejected the payment in your wallet."
          : `Transaction failed: ${e?.message ?? e}`);
      }
      notice = { text: "Transaction sent. Waiting for the server to verify it.", error: false };
      render();
      const data = await net().client.submitEntryPayment(txHash);
      entry = data.entry;
      if (data.verdict === "verified") {
        showQuote(null);
        notice = null;
        render();
        await net().start();
        passGate();
        return;
      }
      notice = {
        text: `Payment submitted for review: ${data.reason ?? data.verdict}`,
        error: false,
      };
      render();
    } catch (e) {
      notice = {
        text: e?.code === "PRICE_UNAVAILABLE"
          ? "Current ETH price is unavailable. Try again shortly."
          : `Payment failed: ${e?.message ?? e}`,
        error: true,
      };
      render();
    } finally {
      payBtn.disabled = false;
      if (!overlay.hidden && notice?.error) payBtn.focus({ preventScroll: true });
    }
  });

  window.addEventListener("strike-harbor:net-status", (e) => {
    if (e.detail?.online) refresh();
  });
  window.addEventListener("strike-harbor:gate-passed", () => {
    if (required && !passed) passGate();
  });
  render();
  boot();
  return { refresh, get entry() { return entry; }, get passed() { return passed; } };
}

initWalletUi();
