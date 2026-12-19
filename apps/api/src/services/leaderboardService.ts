import type { LeaderboardEntry } from "@strike-harbor/shared";

/**
 * Contoh service minimal. TODO: ganti dengan query repository
 * (src/db/repositories.ts) begitu database dipilih.
 */
export const leaderboardService = {
  async top(_limit: number, _offset: number): Promise<LeaderboardEntry[]> {
    return [];
  },
};
