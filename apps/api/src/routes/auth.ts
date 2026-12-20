import type { FastifyInstance } from "fastify";
import { CHARACTERS } from "@strike-harbor/shared";
import { toPlayer } from "../db/database.js";
import { rateLimited, requirePlayer, type Ctx } from "../lib/context.js";
import { fail, notImplemented, ok } from "../lib/responses.js";

/**
 * Auth: mode wajib MetaMask (AUTH_REQUIRE_WALLET=true, default) — login
 * utama connect wallet + sign challenge di routes/wallet.ts
 * (POST /auth/wallet/challenge tanpa sesi -> POST /auth/wallet/login).
 * Guest nickname hanya hidup bila mode wajib dimatikan eksplisit
 * (AUTH_REQUIRE_WALLET=false, beta lama). Session token opaque.
 * Register/login email = B3.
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
      if (ctx.env.authRequireWallet) {
        return fail(reply, 403, "WALLET_REQUIRED",
          "MetaMask login is required, guest nicknames cannot enter");
      }
      if (rateLimited(ctx, `auth:${request.ip}`, 60)) {
        return fail(reply, 429, "RATE_LIMITED", "Too many login attempts");
      }
      const nickname = request.body.nickname!.trim();
      if (!/^[\p{L}\p{N}_ .-]+$/u.test(nickname)) {
        return fail(reply, 400, "INVALID_NICKNAME", "Nickname contains invalid characters");
      }
      const existing = ctx.db.getPlayerByNameLower(nickname.toLowerCase());
      if (existing) {
        if (existing.email) {
          return fail(reply, 409, "NICKNAME_TAKEN", "Nickname is already taken by a registered account");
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

  // Config auth publik buat client: mode wajib atau beta lama.
  app.get("/auth/config", async (_request, reply) => ok(reply, {
    authRequireWallet: ctx.env.authRequireWallet,
    entryGateEnabled: ctx.env.entryGateEnabled,
    entrySeason: ctx.env.entrySeason,
    entryPriceUsd: ctx.env.entryPriceUsd,
    entrySlippageBps: ctx.env.entrySlippageBps,
    entryChainId: ctx.env.entryChainId,
  }));

  app.get("/auth/me", async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    return ok(reply, {
      player: toPlayer(player),
      authRequireWallet: ctx.env.authRequireWallet,
    });
  });

  app.post("/auth/register", async (_req, reply) => notImplemented(reply, "POST /auth/register (B3)"));
  app.post("/auth/login", async (_req, reply) => notImplemented(reply, "POST /auth/login (B3)"));
}
