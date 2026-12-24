import type { EntryQuote, EntryStatus } from "@strike-harbor/shared";
import type { Env } from "../config/env.js";
import type { EntryQuoteRow, GameDb, PlayerRow } from "../db/database.js";

/**
 * Gerbang entry Season: 2 wallet owner bypass, sisanya bayar.
 * Mode wajib MetaMask (default): gate aktif, non-owner unpaid tidak
 * bisa join WS / save / economy. ENTRY_GATE_ENABLED=false eksplisit
 * -> semua free_beta (beta lama).
 *
 * Harga entry = ENTRY_PRICE_USD (default $2) mengikuti harga ETH/USD
 * terkini: GET /entry/quote mengonversi $2 + buffer slippage
 * ENTRY_SLIPPAGE_BPS (default 150 = 1,5%, jadi dihitung dari $2,03)
 * -> wei (dibulatkan ke atas) supaya penerima tetap terima bersih
 * >= $2 meski ETH turun sedikit selama jendela quote; gas dibayar
 * pengirim terpisah di atasnya. Quote disimpan per akun+season selama
 * ENTRY_QUOTE_TTL_SECONDS (default 120). Sumber harga default Coinbase
 * spot (publik, tanpa API key); ENTRY_PRICE_SOURCE_URL bisa diganti
 * (parser menerima bentuk Coinbase, CoinGecko, dan {price} generik).
 * Sumber mati + ENTRY_MIN_WEI terisi = quote fallback berlabel
 * "fallback_min_wei"; tanpa fallback = error jujur, harga tidak dikarang.
 *
 * Chain keputusan pemilik: Robinhood Chain mainnet 4663. Alamat
 * penerima/owner hanya dari env server, tidak di-hardcode di repo.
 */
export const ROBINHOOD_CHAIN_ID = 4663;
export const ROBINHOOD_PUBLIC_RPC_URL = "https://rpc.mainnet.chain.robinhood.com";
export const ROBINHOOD_EXPLORER_URL = "https://robinhoodchain.blockscout.com";

export function isOwnerWallet(env: Env, address: string | null): boolean {
  return !!address && env.ownerWallets.includes(address.toLowerCase());
}

export function fallbackMinWei(env: Env): bigint | null {
  return /^\d+$/.test(env.entryMinWei) && BigInt(env.entryMinWei) > 0n
    ? BigInt(env.entryMinWei) : null;
}

export function quoteModeConfigured(env: Env): boolean {
  return env.entryPriceUsd > 0 && !!env.entryPriceSourceUrl;
}

/** Terkonfigurasi bila RPC/chain/recipient ada DAN (quote mode ATAU
 *  fallback ENTRY_MIN_WEI). MinWei tidak lagi wajib. */
export function paymentConfigured(env: Env): boolean {
  return !!env.entryRpcUrl && env.entryChainId !== null
    && /^0x[0-9a-f]{40}$/.test(env.entryRecipient)
    && (quoteModeConfigured(env) || fallbackMinWei(env) !== null);
}

export function entryStatus(env: Env, db: GameDb, player: PlayerRow): EntryStatus {
  const walletAddress = player.wallet_address;
  const isOwner = isOwnerWallet(env, walletAddress);
  const latest = walletAddress
    ? db.latestEntryPaymentForWallet(walletAddress, env.entrySeason)
    : db.latestEntryPayment(player.id, env.entrySeason);
  let status: EntryStatus["status"];
  if (!env.entryGateEnabled) status = "free_beta";
  else if (isOwner) status = "owner";
  else if (walletAddress
    ? db.hasVerifiedEntryPaymentForWallet(walletAddress, env.entrySeason)
    : db.hasVerifiedEntryPayment(player.id, env.entrySeason)) status = "paid";
  else if (latest?.status === "pending") status = "pending";
  else status = "unpaid";
  return {
    gateEnabled: env.entryGateEnabled,
    status,
    canPlay: status === "free_beta" || status === "owner" || status === "paid",
    isOwner,
    walletAddress,
    season: env.entrySeason,
    payment: {
      configured: paymentConfigured(env),
      chainId: env.entryChainId,
      recipient: env.entryRecipient || null,
      minWei: env.entryMinWei || null,
      priceUsd: env.entryPriceUsd,
      quoteTtlSeconds: env.entryQuoteTtlSeconds,
      slippageBps: env.entrySlippageBps,
    },
    latestPayment: latest ? {
      txHash: String(latest.tx_hash),
      status: latest.status as "pending" | "verified" | "rejected",
      createdAt: String(latest.created_at),
    } : null,
  };
}

// --- Harga ETH/USD -------------------------------------------------------

export class PriceUnavailableError extends Error {
  readonly code = "PRICE_UNAVAILABLE";
}

interface CachedPrice { price: string; fetchedAtMs: number }
const priceCache = new Map<string, CachedPrice>();

/** Parse defensif: Coinbase {data:{amount}}, CoinGecko {ethereum:{usd}},
 *  generik {price|usd|amount} (string/number). Null bila tidak masuk akal. */
export function parseEthUsdPrice(json: unknown): string | null {
  const j = json as Record<string, unknown> | null;
  const candidates: unknown[] = [
    (j?.data as Record<string, unknown> | undefined)?.amount,
    (j?.ethereum as Record<string, unknown> | undefined)?.usd,
    j?.price, j?.usd, j?.amount,
  ];
  for (const c of candidates) {
    const raw = typeof c === "number" ? String(c)
      : typeof c === "string" ? c.trim() : "";
    if (!/^\d+(\.\d+)?$/.test(raw)) continue;
    const n = Number(raw);
    // Sanitas: ETH/USD di luar 1..1.000.000 dianggap respons rusak.
    if (Number.isFinite(n) && n >= 1 && n <= 1_000_000) return raw;
  }
  return null;
}

export async function fetchEthUsdPrice(env: Env): Promise<string> {
  const url = env.entryPriceSourceUrl;
  if (!url) throw new PriceUnavailableError("ENTRY_PRICE_SOURCE_URL is empty");
  const ttlMs = env.entryPriceCacheSeconds * 1000;
  const cached = priceCache.get(url);
  if (cached && ttlMs > 0 && Date.now() - cached.fetchedAtMs < ttlMs) {
    return cached.price;
  }
  let price: string | null = null;
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    price = parseEthUsdPrice(await res.json());
  } catch (e) {
    throw new PriceUnavailableError(
      `ETH price source unavailable: ${e instanceof Error ? e.message : e}`);
  }
  if (!price) throw new PriceUnavailableError("Invalid ETH price source response");
  priceCache.set(url, { price, fetchedAtMs: Date.now() });
  return price;
}

// --- Matematika quote (BigInt eksak, tanpa float) ------------------------

function parseDecimal(raw: string): { num: bigint; scale: number } {
  const [int, frac = ""] = raw.split(".");
  return { num: BigInt(int + frac), scale: frac.length };
}

/** Harga USD berbuffer: priceUsd * (10000 + bps) / 10000 (mis. $2 + 1,5% = $2,03). */
export function bufferedPriceUsd(priceUsd: number, slippageBps: number): number {
  return priceUsd * (10_000 + slippageBps) / 10_000;
}

/** wei = ceil(priceUsd * (10000+bps)/10000 / ethUsdPrice * 1e18), BigInt
 *  eksak. Dengan buffer, penerima tetap terima bersih >= $priceUsd
 *  selama ETH tidak turun lebih dari buffer dalam masa quote. */
export function quoteWei(priceUsd: string, ethUsdPrice: string, slippageBps = 0): bigint {
  const p = parseDecimal(priceUsd);
  const e = parseDecimal(ethUsdPrice);
  const numerator = p.num * BigInt(10_000 + slippageBps)
    * 10n ** BigInt(e.scale) * 10n ** 18n;
  const denominator = 10_000n * e.num * 10n ** BigInt(p.scale);
  return (numerator + denominator - 1n) / denominator;
}

export function weiToEthString(wei: bigint): string {
  const s = wei.toString().padStart(19, "0");
  const int = s.slice(0, -18);
  const frac = s.slice(-18).replace(/0+$/, "");
  return frac ? `${int}.${frac}` : int;
}

function toEntryQuote(env: Env, row: EntryQuoteRow, paymentRequired: boolean): EntryQuote {
  const isRobinhood = row.chain_id === ROBINHOOD_CHAIN_ID;
  return {
    id: row.id,
    season: row.season,
    priceUsd: Number(row.price_usd),
    slippageBps: env.entrySlippageBps,
    bufferedPriceUsd: bufferedPriceUsd(Number(row.price_usd), env.entrySlippageBps),
    ethUsdPrice: row.eth_usd_price === null ? null : Number(row.eth_usd_price),
    amountWei: row.amount_wei,
    amountEth: weiToEthString(BigInt(row.amount_wei)),
    chainId: row.chain_id,
    recipient: row.recipient,
    quotedAt: row.created_at,
    expiresAt: row.expires_at,
    source: row.source,
    paymentRequired,
    publicRpcUrl: isRobinhood ? ROBINHOOD_PUBLIC_RPC_URL : null,
    explorerUrl: isRobinhood ? ROBINHOOD_EXPLORER_URL : null,
  };
}

/**
 * Buat + simpan quote untuk akun. Owner/free_beta/paid tetap boleh
 * quote (info harga) dengan paymentRequired=false.
 * Lempar PriceUnavailableError bila sumber mati dan tidak ada fallback.
 */
export async function createEntryQuote(
  env: Env, db: GameDb, player: PlayerRow,
): Promise<EntryQuote> {
  if (env.entryChainId === null || !/^0x[0-9a-f]{40}$/.test(env.entryRecipient)) {
    throw Object.assign(
      new Error("ENTRY_CHAIN_ID/ENTRY_RECIPIENT are not configured by the owner yet"),
      { code: "PAYMENT_NOT_CONFIGURED", status: 503 });
  }
  const status = entryStatus(env, db, player);
  const paymentRequired = status.status === "unpaid" || status.status === "pending";
  const now = new Date();
  const base = {
    player_id: player.id,
    season: env.entrySeason,
    price_usd: String(env.entryPriceUsd),
    chain_id: env.entryChainId,
    recipient: env.entryRecipient,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + env.entryQuoteTtlSeconds * 1000).toISOString(),
  };
  let row: EntryQuoteRow;
  try {
    if (!quoteModeConfigured(env)) throw new PriceUnavailableError("Quote mode is off");
    const ethUsdPrice = await fetchEthUsdPrice(env);
    row = db.createEntryQuote({
      ...base,
      eth_usd_price: ethUsdPrice,
      amount_wei: quoteWei(base.price_usd, ethUsdPrice, env.entrySlippageBps).toString(),
      source: env.entryPriceSourceUrl,
    });
  } catch (e) {
    const fallback = fallbackMinWei(env);
    if (!(e instanceof PriceUnavailableError) || fallback === null) throw e;
    row = db.createEntryQuote({
      ...base, eth_usd_price: null,
      amount_wei: fallback.toString(), source: "fallback_min_wei",
    });
  }
  return toEntryQuote(env, row, paymentRequired);
}

// --- Verifikasi pembayaran ------------------------------------------------

async function rpc(env: Env, method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(env.entryRpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json = await res.json() as { result?: unknown; error?: { message?: string } };
  if (json.error) throw new Error(`RPC error: ${json.error.message ?? "unknown"}`);
  return json.result;
}

export type PaymentVerdict =
  | { outcome: "verified"; amountWei: string; chainId: number; detail: Record<string, unknown> }
  | { outcome: "pending"; reason: string; detail?: Record<string, unknown> }
  | { outcome: "rejected"; reason: string; detail?: Record<string, unknown> };

/**
 * Ambang wei yang berlaku untuk tx ini, urutan:
 * 1. Quote akun yang masa berlakunya mencakup waktu blok tx
 *    (eth_getBlockByNumber) — bayar dalam TTL, kirim bukti belakangan
 *    tetap sah.
 * 2. Quote terakhir yang belum kedaluwarsa saat verifikasi (dan blok
 *    tidak mendahului quote, bila waktu blok diketahui).
 * 3. Fallback ENTRY_MIN_WEI bila terisi (berlabel jelas di detail).
 * Tanpa ketiganya: tidak ada ambang -> ditolak, minta quote baru.
 */
function applicableThreshold(
  env: Env, db: GameDb, playerId: string, blockTimeIso: string | null, walletAddress?: string,
): { wei: bigint; detail: Record<string, unknown> } | null {
  const quoteDetail = (q: EntryQuoteRow, via: string) => ({
    via, quoteId: q.id, priceUsd: q.price_usd, ethUsdPrice: q.eth_usd_price,
    quoteAmountWei: q.amount_wei, quoteSource: q.source,
    quotedAt: q.created_at, quoteExpiresAt: q.expires_at, blockTime: blockTimeIso,
  });
  // Timestamp blok granularitas detik, quote milidetik: blok di detik
  // yang sama dengan pembuatan quote bisa terlihat "sebelum" quote.
  // Toleransi 1 detik di kedua ujung perbandingan.
  const blockPlus1s = blockTimeIso
    ? new Date(Date.parse(blockTimeIso) + 1000).toISOString() : null;
  if (blockPlus1s) {
    const covering = db.entryQuoteCovering(playerId, env.entrySeason, blockPlus1s)
      ?? (walletAddress ? db.entryQuoteCoveringForWallet(walletAddress, env.entrySeason, blockPlus1s) : null);
    if (covering) {
      return { wei: BigInt(covering.amount_wei), detail: quoteDetail(covering, "quote_block_time") };
    }
  }
  const latest = db.latestEntryQuote(playerId, env.entrySeason)
    ?? (walletAddress ? db.latestEntryQuoteForWallet(walletAddress, env.entrySeason) : null);
  if (latest && latest.expires_at >= new Date().toISOString()
    && (!blockPlus1s || blockPlus1s >= latest.created_at)) {
    return { wei: BigInt(latest.amount_wei), detail: quoteDetail(latest, "quote_latest") };
  }
  const fallback = fallbackMinWei(env);
  if (fallback !== null) {
    return { wei: fallback, detail: { via: "fallback_min_wei", blockTime: blockTimeIso } };
  }
  return null;
}

/**
 * Verifikasi tx pembayaran entry on-chain terhadap quote akun.
 * Pending bila config belum lengkap / tx belum ditemukan / RPC gagal
 * (manual review) — tidak pernah menandai paid tanpa bukti. Rejected
 * bila tx ada tapi jelas bukan pembayaran entry yang sah
 * (pengirim/penerima/status/nilai di bawah quote/tanpa quote valid).
 */
export async function verifyEntryPayment(
  env: Env, db: GameDb, playerId: string, txHash: string, expectedFrom: string,
): Promise<PaymentVerdict> {
  if (!paymentConfigured(env)) {
    return { outcome: "pending", reason: "Payment parameters are not configured by the owner yet" };
  }
  try {
    const chainHex = await rpc(env, "eth_chainId", []) as string;
    const chainId = parseInt(chainHex, 16);
    if (chainId !== env.entryChainId) {
      return { outcome: "pending", reason: `RPC chain ${chainId} != ENTRY_CHAIN_ID ${env.entryChainId}` };
    }
    const tx = await rpc(env, "eth_getTransactionByHash", [txHash]) as
      { from?: string; to?: string | null; value?: string; blockNumber?: string | null } | null;
    if (!tx) return { outcome: "pending", reason: "Transaction not found on-chain yet" };
    const receipt = await rpc(env, "eth_getTransactionReceipt", [txHash]) as
      { status?: string; blockNumber?: string | null } | null;
    if (!receipt) return { outcome: "pending", reason: "Transaction not confirmed yet" };
    if (receipt.status !== "0x1") return { outcome: "rejected", reason: "Transaction failed on-chain" };
    if ((tx.from ?? "").toLowerCase() !== expectedFrom.toLowerCase()) {
      return { outcome: "rejected", reason: "Transaction sender is not the connected wallet" };
    }
    if ((tx.to ?? "").toLowerCase() !== env.entryRecipient) {
      return { outcome: "rejected", reason: "Transaction recipient is not the entry address" };
    }
    // Waktu blok untuk mencocokkan quote; gagal ambil = lanjut tanpa
    // waktu blok (jalur quote terakhir yang belum kedaluwarsa).
    let blockTimeIso: string | null = null;
    const blockNumber = receipt.blockNumber ?? tx.blockNumber;
    if (blockNumber) {
      try {
        const block = await rpc(env, "eth_getBlockByNumber", [blockNumber, false]) as
          { timestamp?: string } | null;
        if (block?.timestamp) {
          blockTimeIso = new Date(parseInt(block.timestamp, 16) * 1000).toISOString();
        }
      } catch { /* abaikan, verifikasi tetap jalan tanpa waktu blok */ }
    }
    const threshold = applicableThreshold(env, db, playerId, blockTimeIso, expectedFrom);
    if (!threshold) {
      return {
        outcome: "rejected",
        reason: "No valid entry quote applies to this transaction; get a new quote (GET /entry/quote) and pay that amount",
        detail: { via: "no_valid_quote", blockTime: blockTimeIso },
      };
    }
    const value = BigInt(tx.value ?? "0x0");
    if (value < threshold.wei) {
      return {
        outcome: "rejected",
        reason: `Transaction value is below the entry quote amount of $${env.entryPriceUsd} + ${(env.entrySlippageBps / 100).toString()}% buffer`,
        detail: { ...threshold.detail, amountWei: value.toString() },
      };
    }
    return {
      outcome: "verified", amountWei: value.toString(), chainId,
      detail: { ...threshold.detail, amountWei: value.toString() },
    };
  } catch (e) {
    return { outcome: "pending", reason: `RPC verification failed: ${e instanceof Error ? e.message : e}` };
  }
}
