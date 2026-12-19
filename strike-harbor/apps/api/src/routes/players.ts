import type { FastifyInstance } from "fastify";
import { notImplemented } from "../lib/responses.js";

/**
 * Rencana players (semua masih stub 501):
 * - GET   /players/me    profil pemain yang login
 * - PATCH /players/me    update profil (mis. username)
 * - GET   /players/:id   profil publik pemain lain
 */
export async function playerRoutes(app: FastifyInstance): Promise<void> {
  app.get("/players/me", async (_req, reply) => notImplemented(reply, "GET /players/me"));
  app.patch("/players/me", async (_req, reply) => notImplemented(reply, "PATCH /players/me"));
  app.get<{ Params: { id: string } }>("/players/:id", async (_req, reply) =>
    notImplemented(reply, "GET /players/:id"),
  );
}
