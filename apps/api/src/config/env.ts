/**
 * Konfigurasi dari environment variable, divalidasi sekali saat startup.
 * Tanpa dependency dotenv: Node >= 20.12 punya process.loadEnvFile().
 */

export interface Env {
  port: number;
  host: string;
  corsOrigins: string[];
  /** Path file SQLite (DATABASE_URL=file:... atau path polos). */
  databasePath: string;
  appVersion: string;
  nodeEnv: string;
  maxPlayers: number;
  /** Maks 2 wallet owner (lowercase) yang bypass bayar entry. Dari env
   *  OWNER_WALLETS; alamat asli hanya diisi pemilik, tidak di-hardcode. */
  ownerWallets: string[];
  /** Gerbang bayar entry Season. Default false = beta gratis tetap jalan. */
  entryGateEnabled: boolean;
  entrySeason: string;
  /** Parameter verifikasi pembayaran on-chain. RPC/chain/recipient wajib
   *  diisi pemilik sebelum gate diaktifkan; kosong = pembayaran
   *  pending/manual review. Keputusan pemilik: Robinhood Chain mainnet
   *  (chain 4663), penerima = wallet owner pertama (env server saja,
   *  jangan hardcode alamat asli di repo publik). */
  entryRpcUrl: string;
  entryChainId: number | null;
  entryRecipient: string;
  /** Fallback statis opsional bila sumber harga mati; jalur utama quote. */
  entryMinWei: string;
  /** Harga entry USD (default 2). Penerima terima bersih senilai ini;
   *  gas dibayar pengirim terpisah di atasnya. */
  entryPriceUsd: number;
  /** Sumber harga ETH/USD publik tanpa API key (default Coinbase spot).
   *  Kosongkan hanya bila sengaja memakai fallback ENTRY_MIN_WEI saja. */
  entryPriceSourceUrl: string;
  /** Masa berlaku quote per akun (detik, default 120). */
  entryQuoteTtlSeconds: number;
  /** Buffer slippage quote dalam basis poin (default 150 = 1,5%):
   *  quote dihitung dari harga entry + buffer (mis. $2 -> $2,03)
   *  supaya penerima tetap terima bersih >= harga entry meski ETH
   *  turun sedikit selama masa berlaku quote. */
  entrySlippageBps: number;
  /** Cache harga ETH/USD di memori (detik, default 45; 0 = tanpa cache). */
  entryPriceCacheSeconds: number;
}

export const DEFAULT_ENTRY_PRICE_SOURCE_URL =
  "https://api.coinbase.com/v2/prices/ETH-USD/spot";

function parsePort(raw: string | undefined): number {
  const port = Number(raw ?? "3001");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT tidak valid: ${raw}`);
  }
  return port;
}

function parseOwnerWallets(raw: string | undefined): string[] {
  const list = (raw ?? "").split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);
  for (const a of list) {
    if (!/^0x[0-9a-f]{40}$/.test(a)) throw new Error(`OWNER_WALLETS tidak valid: ${a}`);
  }
  // Keputusan pemilik: tepat 2 wallet owner yang bypass; lebih dari itu
  // diabaikan supaya tidak ada bypass diam-diam.
  return [...new Set(list)].slice(0, 2);
}
function parsePositiveNumber(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} tidak valid: ${raw}`);
  return n;
}
function parseBoundedInt(name: string, raw: string | undefined, fallback: number,
  min: number, max: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${name} tidak valid: ${raw} (harus ${min}-${max})`);
  }
  return n;
}
const parseBool = (raw: string | undefined): boolean =>
  ["1", "true", "yes", "on"].includes((raw ?? "").trim().toLowerCase());

export function loadEnv(overrides: Partial<Env> = {}): Env {
  try {
    process.loadEnvFile();
  } catch {
    // tidak ada file .env — pakai process.env apa adanya
  }
  const rawDb = process.env.DATABASE_URL ?? "data/strike-harbor.db";
  return {
    port: parsePort(process.env.PORT),
    host: process.env.HOST ?? "0.0.0.0",
    corsOrigins: (process.env.CORS_ORIGIN ?? "http://localhost:5173")
      .split(",").map((o) => o.trim()).filter(Boolean),
    databasePath: rawDb.startsWith("file:") ? rawDb.slice(5) : rawDb,
    appVersion: process.env.APP_VERSION ?? "0.1.0",
    nodeEnv: process.env.NODE_ENV ?? "development",
    maxPlayers: Math.max(1, Number(process.env.MAX_PLAYERS ?? "80") || 80),
    ownerWallets: parseOwnerWallets(process.env.OWNER_WALLETS),
    entryGateEnabled: parseBool(process.env.ENTRY_GATE_ENABLED),
    entrySeason: process.env.ENTRY_SEASON ?? "season-1",
    entryRpcUrl: process.env.ENTRY_RPC_URL ?? "",
    entryChainId: process.env.ENTRY_CHAIN_ID
      ? parseBoundedInt("ENTRY_CHAIN_ID", process.env.ENTRY_CHAIN_ID, 0, 1, Number.MAX_SAFE_INTEGER)
      : null,
    entryRecipient: (process.env.ENTRY_RECIPIENT ?? "").trim().toLowerCase(),
    entryMinWei: (process.env.ENTRY_MIN_WEI ?? "").trim(),
    entryPriceUsd: parsePositiveNumber("ENTRY_PRICE_USD", process.env.ENTRY_PRICE_USD, 2),
    entryPriceSourceUrl: process.env.ENTRY_PRICE_SOURCE_URL === undefined
      ? DEFAULT_ENTRY_PRICE_SOURCE_URL
      : process.env.ENTRY_PRICE_SOURCE_URL.trim(),
    entryQuoteTtlSeconds: parseBoundedInt(
      "ENTRY_QUOTE_TTL_SECONDS", process.env.ENTRY_QUOTE_TTL_SECONDS, 120, 1, 3600),
    entrySlippageBps: parseBoundedInt(
      "ENTRY_SLIPPAGE_BPS", process.env.ENTRY_SLIPPAGE_BPS, 150, 0, 1000),
    entryPriceCacheSeconds: parseBoundedInt(
      "ENTRY_PRICE_CACHE_SECONDS", process.env.ENTRY_PRICE_CACHE_SECONDS, 45, 0, 300),
    ...overrides,
  };
}
