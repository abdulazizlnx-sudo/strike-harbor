/**
 * Gerbang login wajib wallet + panel status entry.
 *
 * Mode wajib (server AUTH_REQUIRE_WALLET=true, default): modal kartu
 * di tengah layar sebelum main — "Connect your wallet to play",
 * langkah 1 pilih wallet (MetaMask/OKX/Phantom/dll, EIP-6963),
 * 2 sign, 3 bayar entry $2 ETH di
 * Robinhood Chain untuk non-owner (owner bypass). START PLAYING
 * terkunci (teks + klik ditahan) sampai gerbang lolos; klik START
 * saat terkunci membuka modal, bukan masuk game. Setelah lolos
 * modal hilang, START aktif, status wallet jadi pill kecil satu
 * baris kiri-bawah yang tidak menabrak Token CA/footer.
 *
 * Beta lama (AUTH_REQUIRE_WALLET=false): pill kecil saja, connect
 * wallet opsional, game jalan offline.
 */

const LABELS = {
  free_beta: "Free beta",
  owner: "Owner — bypass, no payment needed",
  paid: "Entry paid",
  pending: "Payment pending verification",
  unpaid: "Entry not paid yet",
};

function short(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}

const CSS = `
#shGateOverlay{position:fixed;inset:0;z-index:300;display:flex;align-items:center;
 justify-content:center;padding:16px;background:rgba(3,24,42,.72);
 backdrop-filter:blur(6px);font:600 14px system-ui,sans-serif;color:#fff}
#shGateOverlay[hidden]{display:none}
#shGateCard{width:min(420px,94vw);max-height:92dvh;overflow:auto;box-sizing:border-box;
 background:linear-gradient(180deg,#0d3d5c,#082a42);border:1px solid rgba(255,255,255,.28);
 border-radius:20px;padding:22px 22px 18px;text-align:center;
 box-shadow:0 18px 50px rgba(0,0,0,.45)}
#shGateCard h2{margin:0 0 6px;font-size:22px;font-weight:900}
#shGateCard .shSub{margin:0 0 14px;opacity:.88;line-height:1.45}
#shGateSteps{list-style:none;margin:0 0 14px;padding:0;text-align:left;display:grid;gap:8px}
#shGateSteps li{display:flex;gap:10px;align-items:flex-start;background:rgba(255,255,255,.08);
 border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:9px 11px;line-height:1.4}
#shGateSteps .n{flex:0 0 auto;width:22px;height:22px;border-radius:50%;background:#f5a623;
 color:#1c1005;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:13px}
#shGateSteps li.done .n{background:#2fbf71;color:#fff}
#shGateSteps li.done{opacity:.75}
#shWalletStatus{margin:0 0 10px;opacity:.95;line-height:1.45;overflow-wrap:anywhere}
#shQuoteStatus{margin:0 0 10px;opacity:.9;font-weight:600;line-height:1.45;overflow-wrap:anywhere}
#shGateBtns{display:grid;gap:9px}
#shWalletList{display:grid;gap:9px}
.shWalletBtn,#shEntryPayBtn{width:100%;padding:13px 16px;border:0;border-radius:12px;
 font:800 15px system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;
 justify-content:center;gap:10px}
.shWalletBtn{background:#f6851b;color:#fff}
.shWalletBtn img{width:22px;height:22px;border-radius:6px}
#shEntryPayBtn{background:#2fbf71;color:#fff}
.shWalletBtn:disabled,#shEntryPayBtn:disabled{opacity:.55;cursor:wait}
#shGateNote{margin:12px 0 0;font-size:12px;opacity:.7;line-height:1.45}
#shWalletPill{position:fixed;left:10px;bottom:10px;z-index:70;max-width:min(230px,52vw);
 background:rgba(4,32,52,.78);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.25);
 border-radius:999px;padding:6px 12px;color:#fff;font:600 12px system-ui,sans-serif;
 white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#shWalletPill[hidden]{display:none}
@media (max-height:480px){#shGateCard{padding:14px 16px 12px}#shGateCard h2{font-size:18px}
 #shGateSteps li{padding:6px 9px}.shWalletBtn,#shEntryPayBtn{padding:10px 14px}}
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
  overlay.setAttribute("aria-label", "Connect your wallet to play");
  overlay.innerHTML = `
    <div id="shGateCard">
      <h2>Connect your wallet to play</h2>
      <p class="shSub">Wallet login is required to play Strike Harbor.
        Connect MetaMask, OKX Wallet, Phantom, or another EVM wallet
        to unlock START PLAYING.</p>
      <ol id="shGateSteps">
        <li id="shStep1"><span class="n">1</span><span>Connect your wallet</span></li>
        <li id="shStep2"><span class="n">2</span><span>Sign the login message (free, no gas)</span></li>
        <li id="shStep3"><span class="n">3</span><span>Pay the <b>$2 entry in ETH</b> on
          Robinhood Chain — owners bypass, no payment needed</span></li>
      </ol>
      <p id="shWalletStatus">Checking login gate…</p>
      <p id="shQuoteStatus" hidden></p>
      <div id="shGateBtns">
        <div id="shWalletList"></div>
        <button id="shEntryPayBtn" type="button" hidden>Pay Entry $2</button>
      </div>
      <p id="shGateNote">Network gas is paid separately by the sender.</p>
    </div>`;
  document.body.appendChild(overlay);

  const pill = document.createElement("div");
  pill.id = "shWalletPill";
  pill.hidden = true;
  document.body.appendChild(pill);

  const statusEl = overlay.querySelector("#shWalletStatus");
  const walletListEl = overlay.querySelector("#shWalletList");
  const payBtn = overlay.querySelector("#shEntryPayBtn");
  const quoteEl = overlay.querySelector("#shQuoteStatus");
  const stepEls = [1, 2, 3].map((n) => overlay.querySelector(`#shStep${n}`));
  let entry = null;
  let quoteTimer = null;
  let required = null;
  let passed = false;
  let startQueued = false;
  let wallets = [];
  let connecting = false;

  const net = () => window.StrikeHarborNet;
  const gateShown = () => required !== false && !passed;

  function syncStartLock() {
    const locked = gateShown();
    window.__shWalletGate = { locked: () => gateShown() };
    const start = document.getElementById("startBtn");
    if (start) {
      start.setAttribute("aria-disabled", locked ? "true" : "false");
      start.style.opacity = locked ? ".55" : "";
      start.style.filter = locked ? "grayscale(.35)" : "";
      if (locked) start.textContent = "🔒 CONNECT WALLET TO PLAY";
      else if (start.textContent.includes("CONNECT WALLET")) {
        start.textContent = "START PLAYING";
      }
    }
    if (required) {
      const seasonBtn = document.getElementById("seasonBtn");
      if (seasonBtn) seasonBtn.textContent = "Entry $2 in ETH (Robinhood Chain)";
      const walletBtn = document.getElementById("walletBtn");
      if (walletBtn) { walletBtn.hidden = true; walletBtn.style.display = "none"; }
      const foot = document.querySelector(".foot");
      if (foot && foot.textContent.includes("Guest mode")) {
        foot.innerHTML = foot.innerHTML.replace(
          "Guest mode · progress saves on this device",
          "Wallet login required · progress saved on the server");
      }
    }
  }

  function render() {
    overlay.hidden = !gateShown();
    pill.hidden = gateShown() || !entry?.walletAddress;
    if (!pill.hidden) {
      pill.textContent = `${short(entry.walletAddress)} · ${LABELS[entry.status] ?? entry.status}`;
      pill.title = pill.textContent;
    }
    syncStartLock();
    const connected = !!entry?.walletAddress;
    stepEls[0].classList.toggle("done", connected);
    stepEls[1].classList.toggle("done", connected);
    stepEls[2].classList.toggle("done", !!entry?.canPlay);
    renderWalletButtons(connected);
    if (!entry) {
      statusEl.textContent = required === null
        ? "Checking login gate…"
        : wallets.length
          ? "All players must log in with a wallet. Non-owners pay the $2 entry, owners bypass."
          : "No EVM wallet found. Install MetaMask, OKX Wallet, or Phantom, then reload the page.";
      payBtn.hidden = true;
      return;
    }
    statusEl.textContent =
      `${short(entry.walletAddress)} · ${LABELS[entry.status] ?? entry.status}`;
    const canPay = entry.gateEnabled && entry.status === "unpaid"
      && entry.payment?.configured && entry.walletAddress;
    payBtn.hidden = !canPay;
    if (entry.gateEnabled && entry.status === "unpaid" && !entry.payment?.configured) {
      statusEl.textContent += " · payments are not configured on the server yet (check apps/api/.env, then restart the API)";
    }
    if (required && entry.status === "pending") {
      statusEl.textContent += " · wait for verification, then click Connect again";
    }
  }

  function renderWalletButtons(connected) {
    walletListEl.innerHTML = "";
    if (connected && entry?.canPlay) return;
    if (!wallets.length) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "shWalletBtn"; b.disabled = true;
      b.textContent = "No wallet detected";
      walletListEl.appendChild(b);
      return;
    }
    for (const wallet of wallets) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "shWalletBtn";
      b.disabled = connecting;
      if (wallet.info.icon) {
        const img = document.createElement("img");
        img.src = wallet.info.icon; img.alt = "";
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
    render();
    if (startQueued) {
      startQueued = false;
      document.getElementById("startBtn")?.click();
    }
  }

  document.getElementById("startBtn")?.addEventListener("click", (e) => {
    if (gateShown()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      startQueued = true;
      render();
      walletListEl.querySelector("button")?.focus();
    }
  }, true);
  document.getElementById("seasonBtn")?.addEventListener("click", (e) => {
    if (required && !passed) {
      e.preventDefault();
      e.stopImmediatePropagation();
      render();
      walletListEl.querySelector("button")?.focus();
    }
  }, true);

  async function boot() {
    render();
    for (let i = 0; i < 50 && !net(); i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    try {
      const cfg = await net().refreshAuthConfig();
      required = !!cfg.authRequireWallet;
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
          render();
          if (e?.code !== "ENTRY_PAYMENT_REQUIRED") throw e;
          statusEl.textContent = entry?.payment?.configured
            ? `${short(entry?.walletAddress)} · Entry not paid yet — pay $2 in ETH to enter (owners bypass)`
            : `${short(entry?.walletAddress)} · Entry not paid yet, payments are not configured on the server yet (check apps/api/.env, then restart the API)`;
        }
      } else {
        net().setWallet(wallet);
        if (!net().client.token) await net().start(wallet);
        const data = await net().client.connectWallet(wallet.provider);
        entry = data.entry;
        render();
      }
    } catch (e) {
      statusEl.textContent = e?.code === "NO_WALLET"
        ? "No EVM wallet found. Install MetaMask, OKX Wallet, or Phantom, then reload the page."
        : e?.message ?? `Connection failed: ${e}`;
    } finally {
      connecting = false;
      render();
    }
  }

  function showQuote(quote) {
    if (quoteTimer) { clearInterval(quoteTimer); quoteTimer = null; }
    if (!quote) { quoteEl.hidden = true; quoteEl.textContent = ""; return; }
    quoteEl.hidden = false;
    const renderQuote = () => {
      const sisa = Math.max(0, Math.round((Date.parse(quote.expiresAt) - Date.now()) / 1000));
      quoteEl.textContent =
        `Entry $2` +
        (sisa > 0 ? ` · quote valid for ${sisa}s more` : " · quote expired, click Pay Entry for a new quote");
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
    try {
      const provider = await paymentProvider();
      if (!provider) throw new Error("No EVM wallet found");
      let { quote } = await net().client.entryQuote();
      showQuote(quote);
      if (!quote.paymentRequired) {
        statusEl.textContent = "No payment needed (owner / already paid)";
        await refresh();
        if (entry?.canPlay) passGate();
        return;
      }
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
      statusEl.textContent = "Transaction sent, waiting for server verification…";
      const data = await net().client.submitEntryPayment(txHash);
      entry = data.entry;
      if (data.verdict === "verified") {
        showQuote(null);
        render();
        await net().start();
        passGate();
        return;
      }
      render();
      statusEl.textContent += ` · ${data.reason ?? data.verdict}`;
    } catch (e) {
      statusEl.textContent = e?.code === "PRICE_UNAVAILABLE"
        ? "Current ETH price is unavailable, please try again shortly"
        : `Payment failed: ${e?.message ?? e}`;
    } finally {
      payBtn.disabled = false;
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
