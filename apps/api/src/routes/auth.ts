import type { FastifyInstance } from "fastify";
import { CHARACTERS } from "@strike-harbor/shared";
import { toPlayer } from "../db/database.js";
import { rateLimited, requirePlayer, type Ctx } from "../lib/context.js";
import { fail, notImplemented, ok } from "../lib/responses.js";

/**
 * Auth B1: guest nickname + session token opaque (keputusan blueprint #3/#5:
 * nickname bentrok ditolak bila sudah ada sesi aktif pemiliknya — pemain lama
 * masuk lagi dengan token tersimpan; nickname tanpa sesi aktif boleh diambil
 * ulang dan mendapat token baru, progres nickname itu terbawa).
 * Register/login email = B3, wallet = B6 (placeholder 501 dipertahankan).
 */
export async function authRoutes(app: FastifyInstance, ctx: Ctx): Promise<void> {
  app.post<{ Body: { nickname?: string; characterId?: string } }>(
    "/auth/guest",
    {
      schema: {
        body: {
          type: "object", required: ["nickname"], additionalProperties: false,
          properties: {
            nickname: { type: "string", minLength: 2, maxLength: 16 },
            characterId: { type: "string", maxLength: 16 },
          },
        },
      },
    },
    async (request, reply) => {
      if (rateLimited(`auth:${request.ip}`, 60)) {
        return fail(reply, 429, "RATE_LIMITED", "Terlalu banyak percobaan masuk");
      }
      const nickname = request.body.nickname!.trim();
      if (!/^[\p{L}\p{N}_ .-]+$/u.test(nickname)) {
        return fail(reply, 400, "INVALID_NICKNAME", "Nickname mengandung karakter tidak valid");
      }
      const existing = ctx.db.getPlayerByNameLower(nickname.toLowerCase());
      if (existing) {
        if (existing.email) {
          return fail(reply, 409, "NICKNAME_TAKEN", "Nickname sudah dipakai akun terdaftar");
        }
        // Guest lama masuk lagi: token baru, progres terbawa (parity live).
        const token = ctx.db.createSession(existing.id);
        ctx.db.touchPlayer(existing.id);
        return ok(reply, { token, player: toPlayer(ctx.db.getPlayer(existing.id)!), returning: true });
      }
      const { player, token } = ctx.db.createGuest(nickname);
      const characterId = request.body.characterId;
      if (characterId && CHARACTERS.some((c) => c.id === characterId)) {
        ctx.db.db.prepare("UPDATE players SET character_id=? WHERE id=?").run(characterId, player.id);
      }
      return ok(reply, { token, player: toPlayer(ctx.db.getPlayer(player.id)!), returning: false }, 201);
    },
  );

  app.get("/auth/me", async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    return ok(reply, { player: toPlayer(player) });
  });

  app.post("/auth/register", async (_req, reply) => notImplemented(reply, "POST /auth/register (B3)"));
  app.post("/auth/login", async (_req, reply) => notImplemented(reply, "POST /auth/login (B3)"));
  app.post("/auth/wallet", async (_req, reply) => notImplemented(reply, "POST /auth/wallet (B6, menunggu keputusan pemilik)"));
}
