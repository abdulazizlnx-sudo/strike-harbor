import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import type { Env } from "./config/env.js";
import { GameDb } from "./db/database.js";
import type { Ctx } from "./lib/context.js";
import { fail } from "./lib/responses.js";
import { healthRoutes } from "./routes/health.js";
import { authRoutes } from "./routes/auth.js";
import { playerRoutes } from "./routes/players.js";
import { economyRoutes } from "./routes/economy.js";
import { walletRoutes } from "./routes/wallet.js";
import { createHub, wsGateway } from "./ws/gateway.js";
import { LegacyHub, legacyRoutes } from "./ws/legacy.js";
import { registerStaticWeb } from "./plugins/static-web.js";

/** Bangun instance Fastify tanpa listen — gampang dites (app.inject). */
export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({ logger: env.nodeEnv !== "test" });
  if (env.databasePath !== ":memory:") {
    mkdirSync(dirname(env.databasePath) || ".", { recursive: true });
  }
  const db = new GameDb(env.databasePath);
  const clients = new Set<Parameters<typeof createHub>[0] extends Set<infer T> ? T : never>();
  const ctx: Ctx = { db, env, hub: createHub(clients as never), rateBuckets: new Map() };
  app.addHook("onClose", async () => db.close());

  await app.register(cors, { origin: env.corsOrigins });
  await app.register(websocket);
  await app.register(async (instance) => healthRoutes(instance, env));
  await app.register(async (instance) => authRoutes(instance, ctx));
  await app.register(async (instance) => playerRoutes(instance, ctx));
  await app.register(async (instance) => economyRoutes(instance, ctx));
  await app.register(async (instance) => walletRoutes(instance, ctx));
  // Presence bundle lama + menu server list (room per server).
  const legacy = new LegacyHub(Math.max(1, Math.floor(env.maxPlayers / 2)));
  await app.register(async (instance) => legacyRoutes(instance, legacy));
  await app.register(async (instance) => wsGateway(instance, ctx, clients as never, legacy));
  // Web build same-origin (deploy satu service, mis. Render free).
  // Tidak ada dist = API-only seperti sebelumnya, bukan error.
  registerStaticWeb(app, env.webDistPath);

  app.setNotFoundHandler(async (_request, reply) =>
    fail(reply, 404, "NOT_FOUND", "Route not found"));
  app.setErrorHandler(async (error, request, reply) => {
    request.log.error(error);
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode?: number }).statusCode) || 500
        : 500;
    return fail(reply, statusCode,
      statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
      statusCode >= 500 ? "Terjadi kesalahan di server"
        : error instanceof Error ? error.message : "Invalid request");
  });
  return app;
}
