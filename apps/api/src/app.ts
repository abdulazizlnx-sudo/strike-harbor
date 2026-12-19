import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import type { Env } from "./config/env.js";
import { fail } from "./lib/responses.js";
import { healthRoutes } from "./routes/health.js";
import { authRoutes } from "./routes/auth.js";
import { playerRoutes } from "./routes/players.js";
import { inventoryRoutes } from "./routes/inventory.js";
import { leaderboardRoutes } from "./routes/leaderboard.js";
import { wsGateway } from "./ws/gateway.js";

/**
 * Bangun instance Fastify tanpa listen — supaya gampang dites
 * (app.inject) dan entry point tinggal memanggil listen().
 */
export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.nodeEnv !== "test",
  });

  await app.register(cors, { origin: env.corsOrigins });
  await app.register(websocket);

  await app.register(async (instance) => healthRoutes(instance, env));
  await app.register(authRoutes);
  await app.register(playerRoutes);
  await app.register(inventoryRoutes);
  await app.register(leaderboardRoutes);
  await app.register(wsGateway);

  app.setNotFoundHandler(async (_request, reply) =>
    fail(reply, 404, "NOT_FOUND", "Route tidak ditemukan"),
  );

  app.setErrorHandler(async (error, request, reply) => {
    request.log.error(error);
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error
        ? Number((error as { statusCode?: number }).statusCode) || 500
        : 500;
    return fail(
      reply,
      statusCode,
      statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
      statusCode >= 500
        ? "Terjadi kesalahan di server"
        : error instanceof Error
          ? error.message
          : "Request tidak valid",
    );
  });

  return app;
}
