/**
 * Core domain types shared between apps/web and apps/api.
 *
 * TODO: sesuaikan field-field di bawah dengan data game asli
 * (hasil ekstraksi frontend single-file) begitu strukturnya final.
 * Anggap file ini kontrak awal, bukan sumber kebenaran final.
 */

/** Tier kelangkaan ikan/item, dari paling umum sampai paling langka. */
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
  /** Alamat wallet Web3, null kalau belum connect wallet. */
  walletAddress: string | null;
  level: number;
  xp: number;
  /** Mata uang in-game (soft currency). TODO: samakan nama dengan game asli. */
  coins: number;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

/** Definisi spesies ikan (data statis game, bukan milik pemain). */
export interface FishSpecies {
  id: string;
  name: string;
  rarity: Rarity;
  /** Berat dasar dalam kg. TODO: sesuaikan satuan/range dengan game asli. */
  baseWeightKg: number;
  /** Harga jual dasar dalam coins. */
  baseValue: number;
  /** TODO: tambahkan field visual (sprite/icon) setelah aset final. */
  iconUrl?: string;
}

/** Satu ikan/item konkret di inventory pemain. */
export interface InventoryItem {
  id: string;
  playerId: string;
  speciesId: string;
  rarity: Rarity;
  weightKg: number;
  /** Nilai jual hasil hitungan server (baseValue x modifier). */
  value: number;
  caughtAt: string; // ISO 8601
  /** TODO: modifier mutasi/shiny dsb. kalau game asli punya. */
  isShiny?: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  username: string;
  /** Skor utama. TODO: tentukan metriknya (total tangkapan? ikan terberat? coins?). */
  score: number;
  /** Metrik pendukung opsional, mis. ikan terberat (kg). */
  bestCatchKg?: number;
}

/** Envelope respons API yang konsisten untuk semua endpoint. */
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

/**
 * Event realtime (WebSocket). Format wire: JSON { type, payload }.
 * TODO: lengkapi sesuai kebutuhan gameplay (catch broadcast, event cuaca, dll).
 */
export type ClientEvent =
  | { type: "ping"; payload?: { ts: number } }
  | { type: "catch:attempt"; payload: { spotId: string } };

export type ServerEvent =
  | { type: "pong"; payload: { ts: number } }
  | { type: "welcome"; payload: { serverTime: string } }
  | { type: "catch:result"; payload: { item: InventoryItem } }
  | { type: "error"; payload: ApiError };
