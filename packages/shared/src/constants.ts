import type { Rarity } from "./types.js";

/**
 * Konstanta game bersama.
 * TODO: semua angka di bawah placeholder generik untuk fishing game —
 * sesuaikan dengan balancing/data game asli sebelum dipakai produksi.
 */

export interface RarityTier {
  rarity: Rarity;
  label: string;
  /** Bobot peluang relatif saat roll tangkapan (makin kecil makin langka). */
  weight: number;
  /** Pengali nilai jual terhadap baseValue spesies. */
  valueMultiplier: number;
  /** Warna aksen UI (hex). TODO: samakan dengan palet frontend. */
  color: string;
}

export const RARITY_TIERS: readonly RarityTier[] = [
  { rarity: "common", label: "Common", weight: 1000, valueMultiplier: 1, color: "#9ca3af" },
  { rarity: "uncommon", label: "Uncommon", weight: 400, valueMultiplier: 2, color: "#22c55e" },
  { rarity: "rare", label: "Rare", weight: 150, valueMultiplier: 5, color: "#3b82f6" },
  { rarity: "epic", label: "Epic", weight: 50, valueMultiplier: 15, color: "#a855f7" },
  { rarity: "legendary", label: "Legendary", weight: 12, valueMultiplier: 50, color: "#f59e0b" },
  { rarity: "mythic", label: "Mythic", weight: 2, valueMultiplier: 200, color: "#ef4444" },
];

/** Kapasitas inventory awal pemain. TODO: sesuaikan. */
export const DEFAULT_INVENTORY_SLOTS = 50;

/** Batas default pagination API. */
export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;

/** Path WebSocket realtime di API. */
export const WS_PATH = "/ws";
