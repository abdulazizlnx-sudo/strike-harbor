import type { FastifyInstance } from "fastify";
import { CHARACTERS } from "@strike-harbor/shared";
import { nowIso, toPlayer } from "../db/database.js";
import { requirePlayablePlayer, type Ctx } from "../lib/context.js";
import { fail, ok } from "../lib/responses.js";

export async function playerRoutes(app: FastifyInstance, ctx: Ctx): Promise<void> {
  app.get("/players/me", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player) return reply;
    const fishdex = ctx.db.db.prepare(
      "SELECT species_id,best_weight_kg,catch_count FROM fishdex WHERE player_id=?",
    ).all(player.id);
    return ok(reply, {
      player: toPlayer(player),
      gear: ctx.db.gear(player.id),
      fishdex,
      quests: ctx.db.questsFor(player.id),
    });
  });

  // Save berkala: hanya field client-owned (karakter/tutorial/energi tampilan).
  // Field ekonomi (koin/XP/level) dari client diabaikan server.
  app.post<{ Body: { characterId?: string; tutorialStep?: number } }>(
    "/save",
    async (request, reply) => {
      const player = requirePlayablePlayer(ctx, request, reply);
      if (!player) return reply;
      const { characterId, tutorialStep } = request.body ?? {};
      if (characterId && CHARACTERS.some((c) => c.id === characterId)) {
        ctx.db.db.prepare("UPDATE players SET character_id=?,updated_at=? WHERE id=?")
          .run(characterId, nowIso(), player.id);
      }
      if (typeof tutorialStep === "number" && tutorialStep >= 0 && tutorialStep <= 20) {
        ctx.db.db.prepare("UPDATE players SET tutorial_step=MAX(tutorial_step,?),updated_at=? WHERE id=?")
          .run(Math.floor(tutorialStep), nowIso(), player.id);
      }
      ctx.db.touchPlayer(player.id);
      return ok(reply, { player: toPlayer(ctx.db.getPlayer(player.id)!) });
    },
  );

  app.patch<{ Body: { characterId?: string } }>("/players/me", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player) return reply;
    const characterId = request.body?.characterId;
    if (!characterId || !CHARACTERS.some((c) => c.id === characterId)) {
      return fail(reply, 400, "INVALID_CHARACTER", "Unknown characterId");
    }
    ctx.db.db.prepare("UPDATE players SET character_id=?,updated_at=? WHERE id=?")
      .run(characterId, nowIso(), player.id);
    return ok(reply, { player: toPlayer(ctx.db.getPlayer(player.id)!) });
  });

  app.get<{ Params: { id: string } }>("/players/:id", async (request, reply) => {
    const p = ctx.db.getPlayer(request.params.id);
    if (!p) return fail(reply, 404, "NOT_FOUND", "Player not found");
    return ok(reply, { username: p.username, level: p.level, characterId: p.character_id });
  });
}
