/**
 * Penemuan wallet EVM browser (MetaMask, OKX Wallet, Phantom, dll).
 *
 * Jalur utama EIP-6963: tiap extension mengumumkan provider-nya
 * sendiri, jadi tidak rebutan window.ethereum. Fallback legacy untuk
 * wallet yang hanya inject global: window.phantom.ethereum,
 * window.okxwallet, window.ethereum.providers, window.ethereum.
 * Phantom hanya inject di https/localhost/127.0.0.1.
 */

const announced = new Map(); // rdns/name -> { info, provider }
let listening = false;

function walletId(info) {
  return String(info?.rdns || info?.name || "wallet").toLowerCase();
}

function addWallet(map, info, provider) {
  if (!provider?.request) return;
  const cleanInfo = {
    name: String(info?.name || "Browser Wallet"),
    rdns: String(info?.rdns || ""),
    icon: typeof info?.icon === "string" ? info.icon : "",
    uuid: String(info?.uuid || ""),
  };
  const id = walletId(cleanInfo);
  // Provider yang sama bisa muncul via EIP-6963 + legacy; simpan sekali.
  for (const existing of map.values()) {
    if (existing.provider === provider) {
      if (!existing.info.icon && cleanInfo.icon) existing.info = cleanInfo;
      return;
    }
  }
  if (!map.has(id)) map.set(id, { id, info: cleanInfo, provider });
}

function legacyWallets(map) {
  const w = globalThis;
  addWallet(map, { name: "Phantom", rdns: "app.phantom" }, w.phantom?.ethereum);
  addWallet(map, { name: "OKX Wallet", rdns: "com.okex.wallet" },
    w.okxwallet?.ethereum ?? w.okxwallet);
  const eth = w.ethereum;
  const providers = Array.isArray(eth?.providers) ? eth.providers : [eth];
  for (const provider of providers) {
    if (!provider?.request) continue;
    if (provider.isPhantom) {
      addWallet(map, { name: "Phantom", rdns: "app.phantom" }, provider);
    } else if (provider.isOkxWallet || provider.isOKExWallet || provider.isOkexWallet) {
      addWallet(map, { name: "OKX Wallet", rdns: "com.okex.wallet" }, provider);
    } else if (provider.isMetaMask) {
      addWallet(map, { name: "MetaMask", rdns: "io.metamask" }, provider);
    } else if (provider.isCoinbaseWallet) {
      addWallet(map, { name: "Coinbase Wallet", rdns: "com.coinbase.wallet" }, provider);
    } else if (provider.isRabby) {
      addWallet(map, { name: "Rabby", rdns: "io.rabby" }, provider);
    } else if (provider.isTrust || provider.isTrustWallet) {
      addWallet(map, { name: "Trust Wallet", rdns: "com.trustwallet.app" }, provider);
    } else {
      addWallet(map, { name: "Browser Wallet", rdns: "" }, provider);
    }
  }
}

function ensureListener() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("eip6963:announceProvider", (event) => {
    const { info, provider } = event.detail ?? {};
    if (info && provider) addWallet(announced, info, provider);
  });
}

/** Semua wallet EVM terdeteksi. Menunggu sebentar pengumuman EIP-6963. */
export async function discoverWallets({ waitMs = 350 } = {}) {
  if (typeof window === "undefined") return [];
  ensureListener();
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  const map = new Map(announced);
  legacyWallets(map);
  const order = ["io.metamask", "com.okex.wallet", "app.phantom"];
  return [...map.values()].sort((a, b) => {
    const ai = order.indexOf(a.id); const bi = order.indexOf(b.id);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
      || a.info.name.localeCompare(b.info.name);
  });
}

const STORAGE_KEY = "shWalletId";

export function rememberWallet(wallet) {
  try { localStorage.setItem(STORAGE_KEY, wallet?.id ?? ""); } catch { /* abaikan */ }
}

export function rememberedWalletId() {
  try { return localStorage.getItem(STORAGE_KEY) ?? ""; } catch { return ""; }
}

/** Wallet yang akun aktifnya cocok dengan alamat sesi (untuk bayar
 *  setelah refresh, saat pilihan wallet belum diketahui lagi). */
export async function findWalletForAddress(address, wallets) {
  const target = String(address ?? "").toLowerCase();
  if (!target) return null;
  const list = wallets ?? await discoverWallets();
  for (const wallet of list) {
    try {
      const accounts = await wallet.provider.request({ method: "eth_accounts" });
      if (String(accounts?.[0] ?? "").toLowerCase() === target) return wallet;
    } catch { /* wallet terkunci / tidak merespons */ }
  }
  return null;
}
