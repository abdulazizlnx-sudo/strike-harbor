import type { FastifyInstance } from "fastify";
import { notImplemented } from "../lib/responses.js";

/**
 * Rencana auth (semua masih stub 501):
 * - POST /auth/register  daftar akun (username + password)
 * - POST /auth/login     login, balas JWT
 * - POST /auth/wallet    login/connect via wallet Web3 (signature)
 * - GET  /auth/me        profil pemain dari JWT
 * TODO: implementasi + hash password + JWT (JWT_SECRET di .env).
 */
export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post("/auth/register", async (_req, reply) => notImplemented(reply, "POST /auth/register"));
  app.post("/auth/login", async (_req, reply) => notImplemented(reply, "POST /auth/login"));
  app.post("/auth/wallet", async (_req, reply) => notImplemented(reply, "POST /auth/wallet"));
  app.get("/auth/me", async (_req, reply) => notImplemented(reply, "GET /auth/me"));
}
