import type { FastifyInstance } from "fastify";
import type { Env } from "../config/env.js";

export interface HealthData {
  status: "ok";
  uptimeSeconds: number;
  version: string;
  timestamp: string;
}

/** GET /health — endpoint nyata (bukan stub) untuk cek server hidup. */
export async function healthRoutes(app: FastifyInstance, env: Env): Promise<void> {
  app.get("/health", async (_request, reply) => {
    const data: HealthData = {
      status: "ok",
      uptimeSeconds: Math.floor(process.uptime()),
      version: env.appVersion,
      timestamp: new Date().toISOString(),
    };
    // Health sengaja tanpa envelope supaya gampang dicek tool monitoring.
    return reply.code(200).send(data);
  });
}
