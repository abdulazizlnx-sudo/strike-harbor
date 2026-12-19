import type { FastifyInstance } from "fastify";
import type { LeaderboardEntry, Paginated } from "@strike-harbor/shared";
import { DEFAULT_PAGE_LIMIT } from "@strike-harbor/shared";
import { ok } from "../lib/responses.js";
import { leaderboardService } from "../services/leaderboardService.js";

/**
 * GET /leaderboard?limit=50&offset=0
 * Sudah jalan sebagai contoh minimal: balas daftar kosong sampai ada data.
 * TODO: tentukan metrik skor & sumber data (lihat packages/shared).
 */
export async function leaderboardRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { limit?: string; offset?: string } }>(
    "/leaderboard",
    async (request, reply) => {
      const limit = Math.min(
        Math.max(Number(request.query.limit) || DEFAULT_PAGE_LIMIT, 1),
        200,
      );
      const offset = Math.max(Number(request.query.offset) || 0, 0);
      const entries = await leaderboardService.top(limit, offset);
      const data: Paginated<LeaderboardEntry> = {
        items: entries,
        total: entries.length,
        limit,
        offset,
      };
      return ok(reply, data);
    },
  );
}
