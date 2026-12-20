import type { FastifyInstance } from "fastify";
import { BAITS, BOATS, FISH_MARKET, RODS, fishSellPriceCoins, simulateCoralCoinExchange, type LeaderboardEntry, type Paginated, type InventoryItem } from "@strike-harbor/shared";
import { handleError, rateLimited, requirePlayablePlayer, type Ctx } from "../lib/context.js";
import { fail, ok } from "../lib/responses.js";

/** Inventory, shop, shared market, quest, leaderboard — semua server-authoritative. */
export async function economyRoutes(app: FastifyInstance, ctx: Ctx): Promise<void> {
  const guard = (request: { ip: string }, reply: Parameters<typeof fail>[0]): boolean => {
    if (rateLimited(ctx, `econ:${request.ip}`, 240)) {
      void fail(reply, 429, "RATE_LIMITED", "Too many economy requests");
      return false;
    }
    return true;
  };

  app.get<{ Querystring: { limit?: string; offset?: string } }>("/inventory", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player) return reply;
    const limit = Math.min(Math.max(Number(request.query.limit) || 50, 1), 200);
    const offset = Math.max(Number(request.query.offset) || 0, 0);
    const { items, total } = ctx.db.listInventory(player.id, limit, offset);
    const data: Paginated<InventoryItem> = { items, total, limit, offset };
    return ok(reply, data);
  });

  // Fallback offline: hasil tetap di-roll server (sama seperti WS land).
  app.post<{ Body: { spotId?: string } }>("/inventory/catch", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    const { rollCatch } = await import("../services/catchService.js");
    const bait = ctx.db.equippedBait(player.id);
    const roll = rollCatch(request.body?.spotId ?? "beach", bait, player.pity_counter, ctx.db.equippedRodTier(player.id));
    const item = ctx.db.tx(() => {
      ctx.db.consumeBait(player.id);
      const it = ctx.db.addCatch(player.id, roll.species.id, roll.species.rarity, roll.weightKg, roll.value);
      ctx.db.db.prepare("UPDATE players SET pity_counter=? WHERE id=?").run(roll.pityAfter, player.id);
      ctx.db.addXp(player.id, roll.xp);
      ctx.db.audit(player.id, "catch", 0, { speciesId: roll.species.id, value: roll.value, via: "rest" });
      return it;
    });
    return ok(reply, { item, coins: 0, xp: roll.xp }, 201); // XP on catch, never coins
  });

  app.post<{ Params: { id: string } }>("/inventory/:id/sell", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    try {
      const result = ctx.db.idempotent(player.id, request.headers["idempotency-key"] as string | undefined, () =>
        ctx.db.tx(() => {
          const item = ctx.db.getItem(player.id, request.params.id);
          if (!item) throw Object.assign(new Error("Item not found"), { code: "NOT_FOUND", status: 404 });
          const coins = fishSellPriceCoins(item.speciesId, item.weightKg); if (coins <= 0) throw Object.assign(new Error("Item cannot be sold"), { code: "NOT_SELLABLE", status: 422 }); ctx.db.removeItem(player.id, item.id); // Fish Market: sell fish only, coins only, baseValue scaled by weight
          const balance = ctx.db.adjustCoins(player.id, coins, "fish_market_sell", { itemId: item.id, speciesId: item.speciesId, weightKg: item.weightKg, currency: FISH_MARKET.currency, market: FISH_MARKET.id });
          return { coins, balance, currency: FISH_MARKET.currency, market: FISH_MARKET.id };
        }));
      return ok(reply, result);
    } catch (e) { return handleError(reply, e); }
  });

  // Coral Market: simulation only, never moves a balance.
  app.post<{ Body: { coins?: number; coinsPerCoral?: number } }>("/coral-market/simulate-exchange", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    return ok(reply, simulateCoralCoinExchange(Number(request.body?.coins) || 0, Number(request.body?.coinsPerCoral) || 0));
  });

  app.delete<{ Params: { id: string }; Body: { action?: string } }>("/inventory/:id", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player) return reply;
    const item = ctx.db.getItem(player.id, request.params.id);
    if (!item) return fail(reply, 404, "NOT_FOUND", "Item not found");
    ctx.db.removeItem(player.id, item.id);
    if (request.body?.action === "cook") {
      ctx.db.db.prepare("UPDATE players SET energy=MIN(100,energy+20) WHERE id=?").run(player.id);
      ctx.db.audit(player.id, "cook", 0, { itemId: item.id });
      return ok(reply, { energy: ctx.db.getPlayer(player.id)!.energy });
    }
    ctx.db.audit(player.id, "discard", 0, { itemId: item.id });
    return ok(reply, { discarded: true });
  });

  app.post<{ Body: { itemId?: string } }>("/shop/buy", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    const itemId = request.body?.itemId ?? "";
    const rod = RODS.find((r) => r.id === itemId);
    const boat = BOATS.find((b) => b.id === itemId);
    const bait = BAITS.find((b) => `bait:${b.id}` === itemId || b.id === itemId);
    const def = rod ?? boat ?? bait;
    if (!def) return fail(reply, 400, "UNKNOWN_ITEM", "Unknown shop item");
    const reqLevel = rod?.reqLevel ?? boat?.reqLevel ?? 1;
    if (player.level < reqLevel) {
      return fail(reply, 409, "LEVEL_REQUIRED", `Level ${reqLevel} required`);
    }
    try {
      const result = ctx.db.idempotent(player.id, request.headers["idempotency-key"] as string | undefined, () =>
        ctx.db.tx(() => {
          const balance = ctx.db.adjustCoins(player.id, -def.price, "shop_buy", { itemId });
          if (bait) ctx.db.grantGear(player.id, `bait:${bait.id}`, bait.pack, true);
          else ctx.db.grantGear(player.id, itemId, 1, true);
          return { balance, owned: ctx.db.gear(player.id) };
        }));
      return ok(reply, result);
    } catch (e) { return handleError(reply, e); }
  });

  app.get("/market", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player) return reply;
    return ok(reply, { listings: ctx.db.listMarket() });
  });

  app.post<{ Body: { inventoryItemId?: string; price?: number } }>("/market/list", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    const price = Math.floor(Number(request.body?.price));
    if (!request.body?.inventoryItemId || !Number.isFinite(price) || price < 1 || price > 10_000_000) {
      return fail(reply, 400, "INVALID_LISTING", "inventoryItemId and price (1..10M) must be valid");
    }
    try {
      const listing = ctx.db.tx(() => {
        const item = ctx.db.getItem(player.id, request.body!.inventoryItemId!);
        if (!item) throw Object.assign(new Error("Item not found"), { code: "NOT_FOUND", status: 404 });
        const l = ctx.db.createListing(player.id, item, price);
        ctx.db.audit(player.id, "market_list", 0, { listingId: l.id, price });
        return l;
      });
      ctx.hub.broadcast({ type: "market:update", payload: { listings: ctx.db.listMarket() } });
      return ok(reply, { listing }, 201);
    } catch (e) { return handleError(reply, e); }
  });

  app.post<{ Params: { id: string } }>("/market/:id/buy", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    try {
      const result = ctx.db.idempotent(player.id, request.headers["idempotency-key"] as string | undefined, () =>
        ctx.db.tx(() => {
          const listing = ctx.db.getListing(request.params.id);
          if (!listing || listing.status !== "active") {
            throw Object.assign(new Error("Listing is no longer active"), { code: "LISTING_GONE", status: 409 });
          }
          if (listing.sellerId === player.id) {
            throw Object.assign(new Error("You cannot buy your own listing"), { code: "SELF_BUY", status: 409 });
          }
          const balance = ctx.db.adjustCoins(player.id, -listing.price, "market_buy", { listingId: listing.id });
          ctx.db.adjustCoins(listing.sellerId, listing.price, "market_sell", { listingId: listing.id, buyerId: player.id });
          ctx.db.markListingSold(listing.id, player.id);
          ctx.db.transferItem(listing.inventoryItemId, player.id);
          return { balance, listingId: listing.id };
        }));
      ctx.hub.broadcast({ type: "market:update", payload: { listings: ctx.db.listMarket() } });
      return ok(reply, result);
    } catch (e) { return handleError(reply, e); }
  });

  app.get("/quests", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player) return reply;
    const quests = ctx.db.questsFor(player.id);
    return ok(reply, {
      daily: quests.filter((q) => q.kind === "daily"),
      shared: quests.find((q) => q.kind === "shared") ?? null,
    });
  });

  app.post<{ Params: { id: string } }>("/quests/:id/claim", async (request, reply) => {
    const player = requirePlayablePlayer(ctx, request, reply);
    if (!player || !guard(request, reply)) return reply;
    try {
      const quest = ctx.db.claimQuest(player.id, request.params.id);
      return ok(reply, { quest, balance: ctx.db.getPlayer(player.id)!.coins });
    } catch (e) { return handleError(reply, e); }
  });

  app.get<{ Querystring: { limit?: string; offset?: string } }>("/leaderboard", async (request, reply) => {
    const limit = Math.min(Math.max(Number(request.query.limit) || 50, 1), 200);
    const offset = Math.max(Number(request.query.offset) || 0, 0);
    const { entries, total } = ctx.db.leaderboard(limit, offset);
    const items: LeaderboardEntry[] = entries.map((r, i) => ({
      rank: offset + i + 1, playerId: String(r.id), username: String(r.username),
      score: Number(r.total_xp), level: Number(r.level),
      ...(r.best != null ? { bestCatchKg: Number(r.best) } : {}),
    }));
    const data: Paginated<LeaderboardEntry> = { items, total, limit, offset };
    return ok(reply, data);
  });
}
