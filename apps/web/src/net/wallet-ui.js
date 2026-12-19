/**
 * UI minimal connect wallet + status entry, menempel di layer net.
 * Panel kecil kiri-bawah, tidak mengubah gameplay/visual game dan
 * tidak menyentuh season gate mock lama. Alur:
 *   Connect Wallet -> personal_sign challenge -> link ke akun guest
 *   -> status entry tampil (beta gratis / owner bypass / paid / unpaid)
 *   -> bila gate aktif + belum bayar + pembayaran terkonfigurasi server,
 *      tombol Bayar Entry ambil quote dulu (entry $2 + buffer slippage
 *      1,5% mengikuti harga ETH terkini, tampil jumlah ETH + harga ETH
 *      + sisa masa berlaku quote 120 detik), switch/add Robinhood
 *      Chain 4663, kirim transfer sebesar quote (penerima terima
 *      bersih minimal $2, gas dibayar pengirim terpisah),
 *      lalu submit tx hash ke server untuk verifikasi on-chain.
 * Wallet tidak ada / API mati = pesan jelas, game tetap jalan.
 */

const LABELS = {
  free_beta: "Beta gratis",
  owner: "Owner — bypass, tidak perlu bayar",
  paid: "Entry lunas",
  pending: "Pembayaran menunggu verifikasi",
  unpaid: "Entry belum dibayar",
};

function short(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}

export function initWalletUi() {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (document.getElementById("shWalletPanel")) return null;

  const panel = document.createElement("div");
  panel.id = "shWalletPanel";
  panel.style.cssText = [
    "position:fixed", "left:12px", "bottom:12px", "z-index:70",
    "background:rgba(4,32,52,.78)", "backdrop-filter:blur(8px)",
    "border:1px solid rgba(255,255,255,.25)", "border-radius:14px",
    "padding:10px 12px", "color:#fff", "font:600 13px system-ui,sans-serif",
    "max-width:260px",
  ].join(";");
  panel.innerHTML = `
    <div id="shWalletStatus" style="margin-bottom:8px;opacity:.92">Wallet belum terhubung</div>
    <div id="shQuoteStatus" style="margin-bottom:8px;opacity:.85;font-weight:600" hidden></div>
    <button id="shWalletBtn" type="button"
      style="padding:8px 14px;border:0;border-radius:10px;font-weight:800;cursor:pointer">
      Connect Wallet</button>
    <button id="shEntryPayBtn" type="button" hidden
      style="padding:8px 14px;border:0;border-radius:10px;font-weight:800;cursor:pointer;margin-left:6px">
      Bayar Entry</button>`;
  document.body.appendChild(panel);

  const statusEl = panel.querySelector("#shWalletStatus");
  const btn = panel.querySelector("#shWalletBtn");
  const payBtn = panel.querySelector("#shEntryPayBtn");
  const quoteEl = panel.querySelector("#shQuoteStatus");
  let entry = null;
  let quoteTimer = null;

  const net = () => window.StrikeHarborNet;

  function render() {
    if (!entry) {
      statusEl.textContent = window.ethereum
        ? "Wallet belum terhubung"
        : "Wallet browser tidak ditemukan";
      btn.textContent = "Connect Wallet";
      payBtn.hidden = true;
      return;
    }
    statusEl.textContent =
      `${short(entry.walletAddress)} · ${LABELS[entry.status] ?? entry.status}`;
    btn.textContent = entry.walletAddress ? "Wallet Terhubung" : "Connect Wallet";
    const canPay = entry.gateEnabled && entry.status === "unpaid"
      && entry.payment?.configured && entry.walletAddress;
    payBtn.hidden = !canPay;
    if (entry.gateEnabled && entry.status === "unpaid" && !entry.payment?.configured) {
      statusEl.textContent += " · pembayaran belum dikonfigurasi";
    }
  }

  async function refresh() {
    try {
      const data = await net()?.client.entryStatus();
      entry = data?.entry ?? null;
    } catch { entry = null; }
    render();
  }

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      if (!net()) throw new Error("Layer network belum siap");
      if (!net().client.token) await net().start();
      const data = await net().client.connectWallet();
      entry = data.entry;
      render();
    } catch (e) {
      statusEl.textContent = e?.code === "NO_WALLET"
        ? "Wallet browser tidak ditemukan (install MetaMask dsb)"
        : `Gagal connect: ${e?.message ?? e}`;
    } finally {
      btn.disabled = false;
    }
  });

  function showQuote(quote) {
    if (quoteTimer) { clearInterval(quoteTimer); quoteTimer = null; }
    if (!quote) { quoteEl.hidden = true; quoteEl.textContent = ""; return; }
    quoteEl.hidden = false;
    const priceLine = quote.ethUsdPrice
      ? `ETH $${Number(quote.ethUsdPrice).toLocaleString("en-US", { maximumFractionDigits: 2 })}`
      : "harga fallback server";
    const renderQuote = () => {
      const sisa = Math.max(0, Math.round((Date.parse(quote.expiresAt) - Date.now()) / 1000));
      const bufferPct = ((quote.slippageBps ?? 0) / 100).toString().replace(".", ",");
      quoteEl.textContent =
        `Entry $${quote.priceUsd} + buffer ${bufferPct}% ($${quote.bufferedPriceUsd}) = ${quote.amountEth} ETH (${priceLine}) · ` +
        `penerima terima bersih minimal $${quote.priceUsd}, gas kamu bayar terpisah · ` +
        (sisa > 0 ? `quote berlaku ${sisa} dtk lagi` : "quote kedaluwarsa, klik Bayar Entry untuk quote baru");
      if (sisa <= 0 && quoteTimer) { clearInterval(quoteTimer); quoteTimer = null; }
    };
    renderQuote();
    quoteTimer = setInterval(renderQuote, 1000);
  }

  async function ensureChain(quote) {
    const chainHex = `0x${quote.chainId.toString(16)}`;
    const current = await window.ethereum.request({ method: "eth_chainId" });
    if (parseInt(current, 16) === quote.chainId) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain", params: [{ chainId: chainHex }],
      });
    } catch (e) {
      // 4902 = chain belum ada di wallet -> tambahkan (Robinhood Chain).
      if (e?.code !== 4902 || !quote.publicRpcUrl) throw e;
      await window.ethereum.request({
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
      if (!window.ethereum) throw new Error("Wallet browser tidak ditemukan");
      let { quote } = await net().client.entryQuote();
      showQuote(quote);
      if (!quote.paymentRequired) {
        statusEl.textContent = "Tidak perlu bayar (owner/beta/lunas)";
        return;
      }
      await ensureChain(quote);
      // Quote bisa kedaluwarsa saat user switch chain: ambil yang segar
      // sebelum kirim, jumlah baru tampil di panel + popup wallet.
      if (Date.parse(quote.expiresAt) <= Date.now()) {
        ({ quote } = await net().client.entryQuote());
        showQuote(quote);
      }
      const txHash = await window.ethereum.request({
        method: "eth_sendTransaction",
        params: [{
          from: entry.walletAddress,
          to: quote.recipient,
          value: `0x${BigInt(quote.amountWei).toString(16)}`,
        }],
      });
      statusEl.textContent = "Tx terkirim, menunggu verifikasi server…";
      const data = await net().client.submitEntryPayment(txHash);
      entry = data.entry;
      if (data.verdict === "verified") showQuote(null);
      render();
      if (data.verdict !== "verified") {
        statusEl.textContent += ` · ${data.reason ?? data.verdict}`;
      }
    } catch (e) {
      statusEl.textContent = e?.code === "PRICE_UNAVAILABLE"
        ? "Harga ETH terkini tidak tersedia, coba lagi sebentar lagi"
        : `Bayar gagal: ${e?.message ?? e}`;
    } finally {
      payBtn.disabled = false;
    }
  });

  window.addEventListener("strike-harbor:net-status", (e) => {
    if (e.detail?.online) refresh();
  });
  render();
  return { refresh, get entry() { return entry; } };
}

initWalletUi();
