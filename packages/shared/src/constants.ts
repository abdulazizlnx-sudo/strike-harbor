import type { FishSpecies, Rarity } from "./types.js";

/**
 * Konstanta game bersama — B0 disamakan dengan data game asli
 * (blueprint 19 Des 2026 + bundle frontend apps/web).
 * Harga = DRAFT ekonomi, belum dikunci (blueprint game bagian 8).
 */

export interface RarityTier {
  rarity: Rarity;
  label: string;
  color: string;
  /** XP dasar tangkapan per rarity (dari bundle: Common 18 ... Legendary 180). */
  baseXp: number;
}

export const RARITY_TIERS: readonly RarityTier[] = [
  { rarity: "common", label: "Common", color: "#9ca3af", baseXp: 18 },
  { rarity: "uncommon", label: "Uncommon", color: "#22c55e", baseXp: 28 },
  { rarity: "rare", label: "Rare", color: "#38bdf8", baseXp: 40 },
  { rarity: "epic", label: "Epic", color: "#c084fc", baseXp: 85 },
  { rarity: "legendary", label: "Legendary", color: "#f59e0b", baseXp: 180 },
  { rarity: "mythic", label: "Mythic", color: "#ef4444", baseXp: 300 },
];

/** 40 spesies: 38 reguler + 2 Boss (Megalodon, Giant Squid). */
export const FISH_SPECIES: readonly FishSpecies[] = [
  { id: "bass", name: "Largemouth Bass", rarity: "common", weight: 38, baseValue: 6, minWeightKg: 0.4, maxWeightKg: 2.4, model: "bass", spots: [] },
  { id: "trout", name: "Rainbow Trout", rarity: "common", weight: 30, baseValue: 8, minWeightKg: 0.3, maxWeightKg: 1.8, model: "trout", spots: [] },
  { id: "salmon", name: "Sockeye Salmon", rarity: "uncommon", weight: 19, baseValue: 22, minWeightKg: 1.5, maxWeightKg: 6, model: "salmon", spots: [] },
  { id: "pike", name: "Northern Pike", rarity: "rare", weight: 11, baseValue: 55, minWeightKg: 2, maxWeightKg: 9, model: "pike", spots: [] },
  { id: "gold", name: "Koi Legend", rarity: "legendary", weight: 2.2, baseValue: 215, minWeightKg: 3, maxWeightKg: 12, model: "koi", spots: ["golden"] },
  { id: "snapper", name: "Atlantic Mackerel", rarity: "uncommon", weight: 17, baseValue: 28, minWeightKg: 0.5, maxWeightKg: 3, model: "mackerel", spots: ["dock","boat"] },
  { id: "grouper", name: "Pier Grouper", rarity: "rare", weight: 10, baseValue: 65, minWeightKg: 3, maxWeightKg: 14, model: "grouper", spots: ["dock","deep"] },
  { id: "tuna", name: "Bluefin Tuna", rarity: "epic", weight: 9, baseValue: 90, minWeightKg: 8, maxWeightKg: 40, model: "tuna", spots: ["boat","deep","golden"] },
  { id: "sailfish", name: "Blue Marlin Legend", rarity: "legendary", weight: 2.6, baseValue: 300, minWeightKg: 15, maxWeightKg: 60, model: "marlin", spots: ["boat","deep","golden"] },
  { id: "catfish", name: "Channel Catfish", rarity: "rare", weight: 14, baseValue: 35, minWeightKg: 2, maxWeightKg: 10, model: "catfish", spots: ["deep"] },
  { id: "glow", name: "Deep Anglerfish", rarity: "epic", weight: 7, baseValue: 105, minWeightKg: 1, maxWeightKg: 6, model: "angler", spots: ["deep","golden"] },
  { id: "carp", name: "Rain Carp", rarity: "uncommon", weight: 17, baseValue: 30, minWeightKg: 1, maxWeightKg: 7, model: "carp", spots: [] },
  { id: "stormray", name: "Silver Barracuda", rarity: "epic", weight: 6, baseValue: 140, minWeightKg: 3, maxWeightKg: 18, model: "barracuda", spots: [] },
  { id: "puffer", name: "Pufferfish", rarity: "rare", weight: 11, baseValue: 45, minWeightKg: 0.5, maxWeightKg: 3, model: "puffer", spots: ["dock","boat"] },
  { id: "parrot", name: "Rainbow Parrotfish", rarity: "uncommon", weight: 24, baseValue: 18, minWeightKg: 0.5, maxWeightKg: 3.5, model: "parrotfish", spots: ["coral"] },
  { id: "coraltrout", name: "Mandarinfish", rarity: "rare", weight: 24, baseValue: 55, minWeightKg: 0.1, maxWeightKg: 0.8, model: "mandarin", spots: ["coral"] },
  { id: "mahi", name: "Ancient Coelacanth", rarity: "epic", weight: 14, baseValue: 140, minWeightKg: 20, maxWeightKg: 90, model: "coelacanth", spots: ["deep","golden"] },
  { id: "trevally", name: "Giant Flounder", rarity: "epic", weight: 10, baseValue: 185, minWeightKg: 5, maxWeightKg: 40, model: "flounder", spots: ["coral","golden"] },
  { id: "napoleon", name: "Seahorse Legend", rarity: "legendary", weight: 3, baseValue: 535, minWeightKg: 0.2, maxWeightKg: 2, model: "seahorse", spots: ["coral","golden"] },
  { id: "clownfish", name: "Clownfish", rarity: "common", weight: 34, baseValue: 15, minWeightKg: 0.1, maxWeightKg: 0.6, model: "clownfish", spots: ["coral"] },
  { id: "bluetang", name: "Blue Tang", rarity: "rare", weight: 18, baseValue: 45, minWeightKg: 0.3, maxWeightKg: 1.2, model: "bluetang", spots: ["coral"] },
  { id: "yellowtang", name: "Yellow Tang", rarity: "uncommon", weight: 22, baseValue: 30, minWeightKg: 0.3, maxWeightKg: 1, model: "yellowtang", spots: ["coral"] },
  { id: "lionfish", name: "Lionfish", rarity: "epic", weight: 9, baseValue: 125, minWeightKg: 0.5, maxWeightKg: 2.5, model: "lionfish", spots: ["coral"] },
  { id: "bluegill", name: "Bluegill", rarity: "common", weight: 32, baseValue: 7, minWeightKg: 0.2, maxWeightKg: 1, model: "bluegill", spots: ["beach"] },
  { id: "perch", name: "European Perch", rarity: "uncommon", weight: 22, baseValue: 11, minWeightKg: 0.3, maxWeightKg: 2, model: "perch", spots: ["beach","dock"] },
  { id: "goldfish", name: "Fancy Goldfish", rarity: "rare", weight: 10, baseValue: 40, minWeightKg: 0.1, maxWeightKg: 0.8, model: "goldfish", spots: ["beach"] },
  { id: "sunfish", name: "Ocean Sunfish", rarity: "epic", weight: 7, baseValue: 250, minWeightKg: 20, maxWeightKg: 120, model: "sunfish", spots: ["boat","deep"] },
  { id: "sturgeon", name: "Giant Sturgeon", rarity: "epic", weight: 7, baseValue: 225, minWeightKg: 10, maxWeightKg: 80, model: "sturgeon", spots: ["dock","boat","deep"] },
  { id: "eel", name: "Moray Eel", rarity: "rare", weight: 12, baseValue: 70, minWeightKg: 1, maxWeightKg: 8, model: "moray", spots: ["dock","deep"] },
  { id: "swordfish", name: "Swordfish", rarity: "epic", weight: 8, baseValue: 275, minWeightKg: 15, maxWeightKg: 90, model: "swordfish", spots: ["boat","deep"] },
  { id: "hammerhead", name: "Hammerhead Shark", rarity: "epic", weight: 6, baseValue: 315, minWeightKg: 20, maxWeightKg: 90, model: "hammerhead", spots: ["boat","coral","deep"] },
  { id: "stingray", name: "Manta Ray", rarity: "epic", weight: 7, baseValue: 205, minWeightKg: 5, maxWeightKg: 45, model: "manta", spots: ["dock","coral"] },
  { id: "arowana", name: "Silver Arowana Legend", rarity: "legendary", weight: 1.8, baseValue: 600, minWeightKg: 2, maxWeightKg: 12, model: "arowana", spots: ["beach","dock","golden"] },
  { id: "tilapia", name: "Betta Fish", rarity: "common", weight: 36, baseValue: 5, minWeightKg: 0.05, maxWeightKg: 0.4, model: "betta", spots: ["beach","dock"] },
  { id: "seatrout", name: "Red Piranha", rarity: "uncommon", weight: 20, baseValue: 24, minWeightKg: 0.5, maxWeightKg: 4, model: "piranha", spots: ["beach","dock"] },
  { id: "redsnapper", name: "Red Snapper", rarity: "uncommon", weight: 16, baseValue: 32, minWeightKg: 1, maxWeightKg: 6, model: "redsnapper", spots: ["dock","coral"] },
  { id: "moorish", name: "Moorish Idol", rarity: "uncommon", weight: 14, baseValue: 36, minWeightKg: 0.2, maxWeightKg: 0.8, model: "moorishidol", spots: ["coral"] },
  { id: "emperor", name: "Emperor Angelfish", rarity: "rare", weight: 10, baseValue: 58, minWeightKg: 0.3, maxWeightKg: 1.5, model: "angelfish", spots: ["coral"] },
  { id: "boss", name: "BOSS Megalodon", rarity: "legendary", weight: 0, baseValue: 1700, minWeightKg: 80, maxWeightKg: 160, model: "greatwhite", spots: ["boat","coral","dock","deep","golden"], boss: true },
  { id: "squidboss", name: "BOSS Giant Squid", rarity: "legendary", weight: 0, baseValue: 2200, minWeightKg: 100, maxWeightKg: 220, model: "squid3d", spots: ["boat","coral","dock","deep","golden"], boss: true },
];

export interface RodDef {
  tier: number;
  id: string;
  name: string;
  reqLevel: number;
  /** Harga coins DRAFT. */
  price: number;
  power: number;
  reel: number;
  luck: number;
  /** Rarity this rod specializes in: matching species weight is multiplied by (1 + specialistBonus). */
  specialistRarity: Rarity;
  /** Relative specialist weight bonus, e.g. 0.15 = +15%. */
  specialistBonus: number;
  /** Relative boss-encounter bonus for event/boss rolls, e.g. 0.4 = +40% (0 = none). */
  specialistBossBonus: number;
}

/**
 * Rod specialist system: each tier specializes in one rarity (tier 5 also
 * covers boss encounters). Prices and required levels are unchanged.
 */
export const RODS: readonly RodDef[] = [
  { tier: 1, id: "rod_1", name: "Baitcasting Rod", reqLevel: 1, price: 0, power: 1, reel: 1, luck: 0, specialistRarity: "common", specialistBonus: 0.15, specialistBossBonus: 0 },
  { tier: 2, id: "rod_2", name: "Spinning Rod", reqLevel: 6, price: 50, power: 1.25, reel: 1.2, luck: 0.05, specialistRarity: "uncommon", specialistBonus: 0.2, specialistBossBonus: 0 },
  { tier: 3, id: "rod_3", name: "Fly Fishing Rod", reqLevel: 11, price: 150, power: 1.55, reel: 1.45, luck: 0.1, specialistRarity: "rare", specialistBonus: 0.25, specialistBossBonus: 0 },
  { tier: 4, id: "rod_4", name: "Carp Rod", reqLevel: 16, price: 400, power: 1.9, reel: 1.75, luck: 0.16, specialistRarity: "epic", specialistBonus: 0.3, specialistBossBonus: 0 },
  { tier: 5, id: "rod_5", name: "Golden Fly Rod", reqLevel: 21, price: 1000, power: 2.4, reel: 2.2, luck: 0.25, specialistRarity: "legendary", specialistBonus: 0.4, specialistBossBonus: 0.4 },
];

export interface BaitDef {
  id: string;
  name: string;
  /** Harga coins per pack DRAFT. */
  price: number;
  pack: number;
  luck: number;
  bite: number;
  coinMultiplier: number;
  attracts: readonly string[];
}

export const BAITS: readonly BaitDef[] = [
  { id: "worm", name: "Earthworm", price: 200, pack: 10, luck: 0, bite: 1, coinMultiplier: 1, attracts: ["bass", "trout", "carp", "bluegill", "perch", "goldfish", "tilapia", "seatrout"] },
  { id: "leech", name: "Leech", price: 600, pack: 10, luck: 0.04, bite: 0.9, coinMultiplier: 1.08, attracts: ["catfish", "perch", "bass", "trout", "grouper", "redsnapper", "seatrout", "tilapia"] },
  { id: "shrimp", name: "Fresh Shrimp", price: 1400, pack: 10, luck: 0.06, bite: 0.82, coinMultiplier: 1.15, attracts: ["snapper", "puffer", "parrot", "coraltrout", "clownfish", "bluetang", "yellowtang", "lionfish", "stingray", "redsnapper", "moorish", "emperor"] },
  { id: "glow", name: "Glow Lure", price: 6000, pack: 10, luck: 0.14, bite: 0.62, coinMultiplier: 1.38, attracts: ["tuna", "trevally", "swordfish", "hammerhead", "sunfish", "sturgeon", "eel", "grouper", "sailfish"] },
  { id: "golden", name: "Golden Minnow", price: 9000, pack: 10, luck: 0.2, bite: 0.5, coinMultiplier: 1.6, attracts: ["gold", "sailfish", "napoleon", "arowana", "boss", "squidboss"] },
];

export interface BoatDef {
  tier: number;
  id: string;
  name: string;
  rarity: Rarity;
  /** Harga coins DRAFT (blueprint: FREE/$0.50/$1.50/$4, 100.000 coins = $1). */
  price: number;
  reqLevel: number;
  speed: number;
  seats: number;
  storage: number;
  luck: number;
}

export const BOATS: readonly BoatDef[] = [
  { tier: 1, id: "boat_1", name: "Bass Fishing Boat", rarity: "common", price: 0, reqLevel: 1, speed: 1, seats: 2, storage: 1, luck: 0 },
  { tier: 2, id: "boat_2", name: "Center Console", rarity: "rare", price: 50000, reqLevel: 5, speed: 1.3, seats: 4, storage: 1.5, luck: 0.02 },
  { tier: 3, id: "boat_3", name: "Crab Fishing Boat", rarity: "epic", price: 150000, reqLevel: 11, speed: 1.6, seats: 6, storage: 2, luck: 0.04 },
  { tier: 4, id: "boat_4", name: "Luxury Yacht", rarity: "mythic", price: 400000, reqLevel: 21, speed: 2, seats: 10, storage: 3, luck: 0.05 },
];

/** 6 karakter Quaternius Pirate Kit (blueprint bagian 4). */
export const CHARACTERS: readonly { id: string; name: string }[] = [
  { id: "char0", name: "Henry" },
  { id: "char1", name: "Kapten Barbarossa" },
  { id: "char2", name: "Anne" },
  { id: "char3", name: "Skeleton" },
  { id: "char4", name: "Sharky" },
  { id: "char5", name: "Mako" },
];

export const SPOTS: readonly string[] = ["beach", "dock", "boat", "coral", "deep", "golden"];

/** Pity RNG: Rare+ dijamin setelah 17 hook tanpa Rare+ (blueprint bagian 5). */
export const PITY_HOOKS = 17;

export const STARTING_COINS = 40;
export const MAX_COINS = 1_000_000_000;
export const MAX_LEVEL = 999;
export const DEFAULT_INVENTORY_SLOTS = 50;
export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;
export const WS_PATH = "/ws";
export const MAX_PLAYERS_DEFAULT = 80;


// Coin economy (agreed rules):
// - Catching a fish grants XP only; it never grants coins.
// - Coins from a caught fish are earned only by selling that fish.
// - Fish Market: sell fish only, for coins only, priced from the species
//   baseValue scaled by where the fish weight sits in its weight range.
// - Coral Market: coin exchange is a simulation only. It must never move
//   a real coin or coral balance.
export const FISH_MARKET = {
  id: "fish-market",
  currency: "coins",
  sellOnly: true,
  simulationOnly: false,
} as const;

export const CORAL_MARKET = {
  id: "coral-market",
  currency: "coins",
  simulationOnly: true,
  realExchange: false,
} as const;

// Coins paid by the Fish Market for one fish: baseValue scaled by weight.
export function fishSellPriceCoins(speciesId: string, weightKg: number): number {
  const species = FISH_SPECIES.find((s) => s.id === speciesId);
  if (!species || !Number.isFinite(weightKg)) return 0;
  const span = species.maxWeightKg - species.minWeightKg;
  const pos = span > 0 ? Math.min(1, Math.max(0, (weightKg - species.minWeightKg) / span)) : 0;
  return Math.max(1, Math.round(species.baseValue * (0.7 + pos * 0.9)));
}

// Coral Market quote only: converts at a caller-supplied rate for display.
// Simulation only -- callers must not credit or debit any balance from this.
export function simulateCoralCoinExchange(coins: number, coinsPerCoral: number) {
  const safeCoins = Number.isFinite(coins) ? Math.max(0, coins) : 0;
  const rate = Number.isFinite(coinsPerCoral) ? Math.max(0, coinsPerCoral) : 0;
  return {
    market: CORAL_MARKET.id,
    currency: CORAL_MARKET.currency,
    simulationOnly: true,
    realExchange: false,
    coins: safeCoins,
    coinsPerCoral: rate,
    coral: rate > 0 ? safeCoins / rate : 0,
  };
}
