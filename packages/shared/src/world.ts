/**
 * Data dunia STRIKE HARBOR — sinkron dari build live Altare 20-21 Des 2026.
 * Gate pulau LEVEL SAJA (keputusan pemilik 20 Des 2026): tanpa syarat kapal.
 */
export interface IslandDef {
  id: "home" | "coral" | "deep" | "golden";
  name: string;
  /** Level minimum pemain. Tidak ada syarat boat tier. */
  reqLevel: number;
  x: number;
  z: number;
  dockX: number;
  dockZ: number;
}

export const ISLANDS: readonly IslandDef[] = [
  { id: "home", name: "Home Island", reqLevel: 1, x: 0, z: 0, dockX: -3.6, dockZ: 0.8 },
  { id: "coral", name: "Coral Island", reqLevel: 5, x: 118, z: 124, dockX: 90.5, dockZ: 124 },
  { id: "deep", name: "Deep Sea Island", reqLevel: 11, x: -118, z: 148, dockX: -118, dockZ: 148 },
  { id: "golden", name: "Golden Island", reqLevel: 21, x: 6, z: 158, dockX: -22.5, dockZ: 158 },
];

/** Gate level-only: cukup level pemain, boat tier tidak menentukan akses pulau. */
export function islandUnlocked(island: IslandDef, playerLevel: number): boolean {
  return playerLevel >= island.reqLevel;
}

/** Jarak navigasi = Euclidean ke dock asli pulau (meter dunia game). */
export function dockDistanceMeters(island: IslandDef, x: number, z: number): number {
  return Math.hypot(island.dockX - x, island.dockZ - z);
}

/** Pulau jauh hanya dirender saat mendekati (LOD <110m, full-build saat approach/<55m). */
export const FAR_ISLAND_RENDER = { lodShowMeters: 110, lodHideMeters: 125, fullBuildMeters: 55 } as const;

/** Tas ikan: casting diblokir di 60/60, peringatan mulai 55/60. Ikan tidak dibuang diam-diam. */
export const FISH_BAG = { capacity: 60, warnAt: 55 } as const;

/** Ekonomi: coin exchange hanya integer >=1; hasil tukar <1 coin ditolak. */
export const COIN_EXCHANGE = { minCoins: 1, integerOnly: true } as const;

/** Tema rod Histatu lore per tier (desain ACC pemilik, visual di legacy client). */
export const HISTATU_ROD_THEMES: readonly { tier: number; name: string; theme: string }[] = [
  { tier: 1, name: "Driftwood Rod", theme: "gnarled driftwood, moss, rope grip, shell charm, wood reel" },
  { tier: 2, name: "Emberbark Rod", theme: "charred bark, glowing ember cracks, smoke, falling embers, copper bands" },
  { tier: 3, name: "Marshstalker Rod", theme: "vine spiral, moss, leaves, lily pads, frog, mushrooms, bronze reel" },
  { tier: 4, name: "Coralspine Rod", theme: "bone spine, coral clusters, crab, pearls, starfish, pearl reel" },
  { tier: 5, name: "Duskweaver Rod", theme: "violet nebula, gold spiral, crescent moon, comet tail, purple crystal, gem reel" },
];
