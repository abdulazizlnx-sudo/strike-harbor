import { BAITS, FISH_SPECIES, PITY_HOOKS, RARITY_TIERS, RODS, fishSellPriceCoins, type FishSpecies } from "@strike-harbor/shared";

const RARE_PLUS = new Set(["rare", "epic", "legendary", "mythic"]);

export interface CatchRoll {
  species: FishSpecies;
  weightKg: number;
  /** Fish Market sell price in coins; paid only when the fish is sold. */
  value: number;
  /** XP granted on catch. Catching never grants coins. */
  xp: number;
  pityAfter: number;
}

/**
 * Roll tangkapan server-side. Pool = spesies spot itu (spots kosong =
 * semua spot, mengikuti data bundle), bobot w asli, luck bait menaikkan
 * bobot Rare+, attracts bait x3. Pity: hook ke-17 tanpa Rare+ dijamin Rare+.
 * Boss weight 0 = tidak masuk roll reguler (event-only, blueprint).
 */
export function rollCatch(
  spotId: string,
  baitId: string,
  pityCounter: number,
  rodTier = 1,
  rng: () => number = Math.random,
): CatchRoll {
  const bait = BAITS.find((b) => b.id === baitId) ?? BAITS[0]!;
  const rod = RODS.find((r) => r.tier === rodTier) ?? RODS[0]!;
  let pool = FISH_SPECIES.filter(
    (s) => s.weight > 0 && (s.spots.length === 0 || s.spots.includes(spotId)),
  );
  if (pool.length === 0) pool = FISH_SPECIES.filter((s) => s.weight > 0);
  const pityDue = pityCounter + 1 >= PITY_HOOKS;
  if (pityDue) {
    const rarePool = pool.filter((s) => RARE_PLUS.has(s.rarity));
    if (rarePool.length > 0) pool = rarePool;
  }
  const weights = pool.map((s) => {
    let w = s.weight;
    if (RARE_PLUS.has(s.rarity)) w *= 1 + (bait.luck + rod.luck) * 4;
    if (s.rarity === rod.specialistRarity) w *= 1 + rod.specialistBonus;
    if (bait.attracts.includes(s.id)) w *= 3;
    return w;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  let species = pool[pool.length - 1]!;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]!;
    if (r <= 0) { species = pool[i]!; break; }
  }
  const t = rng();
  const weightKg = Math.round((species.minWeightKg + t * (species.maxWeightKg - species.minWeightKg)) * 100) / 100;
  // Fish Market price only: species baseValue scaled by weight, in coins,
  // paid when the fish is sold. No bait coin multiplier and no coins on catch.
  const value = fishSellPriceCoins(species.id, weightKg);
  const tier = RARITY_TIERS.find((x) => x.rarity === species.rarity);
  const xp = Math.round((tier?.baseXp ?? 18) + Math.min(60, weightKg * 2));
  return {
    species, weightKg, value, xp,
    pityAfter: RARE_PLUS.has(species.rarity) ? 0 : pityCounter + 1,
  };
}
