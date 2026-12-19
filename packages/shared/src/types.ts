/**
 * Core domain types shared between apps/web and apps/api.
 * B0 (2026-12-19): disamakan dengan data game asli dari blueprint +
 * bundle frontend (40 spesies, 5 rod, 5 bait, 4 tier kapal).
 */

export const RARITIES = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "mythic",
] as const;

export type Rarity = (typeof RARITIES)[number];

export interface Player {
  id: string;
  username: string;
  walletAddress: string | null;
  characterId: string;
  level: number;
  xp: number;
  coins: number;
  energy: number;
  tutorialStep: number;
  createdAt: string;
  updatedAt: string;
}

export interface FishSpecies {
  id: string;
  name: string;
  rarity: Rarity;
  /** Bobot peluang relatif saat roll (w di data game asli). */
  weight: number;
  /** Harga jual dasar (coins) sebelum modifier berat. DRAFT ekonomi. */
  baseValue: number;
  minWeightKg: number;
  maxWeightKg: number;
  model: string;
  spots: readonly string[];
  boss?: boolean;
}

export interface InventoryItem {
  id: string;
  playerId: string;
  speciesId: string;
  rarity: Rarity;
  weightKg: number;
  value: number;
  caughtAt: string;
}

/** Status gerbang entry Season per akun (connect wallet + bayar). */
export type EntryStatusKind =
  | "free_beta" // gate mati: beta gratis
  | "owner"     // wallet owner (maks 2): bypass, tidak perlu bayar
  | "paid"      // pembayaran terverifikasi on-chain
  | "pending"   // bukti bayar terkirim, belum terverifikasi
  | "unpaid";   // gate aktif, belum bayar

export interface EntryStatus {
  gateEnabled: boolean;
  status: EntryStatusKind;
  canPlay: boolean;
  isOwner: boolean;
  walletAddress: string | null;
  season: string;
  payment: {
    configured: boolean;
    chainId: number | null;
    recipient: string | null;
    /** Fallback statis opsional (ENTRY_MIN_WEI); jalur utama = quote $USD. */
    minWei: string | null;
    /** Harga entry dalam USD (default 2), dikonversi ke ETH saat quote. */
    priceUsd: number;
    quoteTtlSeconds: number;
    /** Buffer slippage quote (basis poin, default 150 = 1,5%). */
    slippageBps: number;
  };
  latestPayment: {
    txHash: string;
    status: "pending" | "verified" | "rejected";
    createdAt: string;
  } | null;
}

/**
 * Quote entry: harga USD tetap (default $2) + buffer slippage
 * (default 1,5% -> dihitung dari $2,03) dikonversi ke wei memakai
 * harga ETH/USD terkini saat quote dibuat, supaya penerima tetap
 * menerima bersih minimal senilai priceUsd meski ETH turun sedikit
 * selama masa berlaku quote. Gas jaringan dibayar pengirim terpisah
 * di atas jumlah ini. Quote berlaku sampai expiresAt (default 120
 * detik);
 * pembayaran yang bloknya masuk dalam masa berlaku quote tetap sah
 * walau bukti tx dikirim setelah quote kedaluwarsa.
 */
export interface EntryQuote {
  id: string;
  season: string;
  /** Harga entry bersih USD (default 2) yang diterima penerima minimal. */
  priceUsd: number;
  /** Buffer slippage yang dipakai quote ini (basis poin). */
  slippageBps: number;
  /** Harga USD berbuffer yang benar-benar dikonversi (mis. 2.03). */
  bufferedPriceUsd: number;
  /** Harga ETH/USD saat quote; null hanya pada fallback ENTRY_MIN_WEI. */
  ethUsdPrice: number | null;
  amountWei: string;
  amountEth: string;
  chainId: number;
  recipient: string;
  quotedAt: string;
  expiresAt: string;
  /** URL sumber harga, atau "fallback_min_wei" bila sumber mati. */
  source: string;
  /** false untuk owner/free_beta/paid: quote info saja, tidak perlu bayar. */
  paymentRequired: boolean;
  /** RPC publik untuk wallet_addEthereumChain (chain 4663), bukan RPC server. */
  publicRpcUrl: string | null;
  explorerUrl: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  username: string;
  /** Metrik: total XP (score), pendukung bestCatchKg. */
  score: number;
  level: number;
  bestCatchKg?: number;
}

export type ApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: ApiError };

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface PublicPlayer {
  playerId: string;
  username: string;
  characterId: string;
  level: number;
  pos: [number, number, number];
  rotY: number;
  state: string;
}

export interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  speciesId: string;
  rarity: Rarity;
  weightKg: number;
  price: number;
  status: "active" | "sold" | "cancelled" | "expired";
  createdAt: string;
}

export interface QuestInfo {
  id: string;
  kind: "daily" | "shared";
  title: string;
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
  endsAt: string;
}

/** Event realtime (WebSocket). Format wire: JSON { type, payload }. */
export type ClientEvent =
  | { type: "ping"; payload?: { ts: number } }
  | { type: "auth"; payload: { token: string } }
  | { type: "join"; payload?: { characterId?: string } }
  | {
      type: "move";
      payload: { pos: [number, number, number]; rotY: number; state: string };
    }
  | { type: "fishing:cast"; payload: { spotId: string; power?: number } }
  | { type: "fishing:hook"; payload?: Record<string, never> }
  | { type: "fishing:land"; payload?: Record<string, never> }
  | { type: "chat:send"; payload: { text: string } }
  | { type: "emote"; payload: { emoteId: string } }
  | { type: "catch:attempt"; payload: { spotId: string } };

export type ServerEvent =
  | { type: "pong"; payload: { ts: number } }
  | { type: "welcome"; payload: { serverTime: string } }
  | { type: "auth:ok"; payload: { player: Player } }
  | { type: "world:snapshot"; payload: { players: PublicPlayer[] } }
  | { type: "player:join"; payload: { player: PublicPlayer } }
  | { type: "player:leave"; payload: { playerId: string } }
  | {
      type: "player:move";
      payload: {
        playerId: string;
        pos: [number, number, number];
        rotY: number;
        state: string;
      };
    }
  | { type: "fishing:state"; payload: { playerId: string; phase: string } }
  | { type: "fishing:bite"; payload: { windowMs: number } }
  | { type: "catch:result"; payload: { item: InventoryItem } }
  | {
      type: "catch:broadcast";
      payload: { username: string; speciesId: string; rarity: Rarity };
    }
  | { type: "chat:message"; payload: { username: string; text: string; ts: string } }
  | { type: "market:update"; payload: { listings: MarketListing[] } }
  | { type: "quest:update"; payload: { shared: QuestInfo } }
  | { type: "error"; payload: ApiError };
