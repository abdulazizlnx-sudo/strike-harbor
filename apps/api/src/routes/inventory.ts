import type { FastifyInstance } from "fastify";
import { notImplemented } from "../lib/responses.js";

/**
 * Rencana inventory (semua masih stub 501):
 * - GET    /inventory            daftar item pemain yang login (pagination)
 * - POST   /inventory/catch      catat hasil tangkapan (server yang roll rarity!)
 * - POST   /inventory/:id/sell   jual item jadi coins
 * - DELETE /inventory/:id        buang item
 *
 * Catatan anti-cheat: hasil tangkapan WAJIB di-roll/divalidasi server,
 * jangan percaya rarity/value dari client.
 */
export async function inventoryRoutes(app: FastifyInstance): Promise<void> {
  app.get("/inventory", async (_req, reply) => notImplemented(reply, "GET /inventory"));
  app.post("/inventory/catch", async (_req, reply) =>
    notImplemented(reply, "POST /inventory/catch"),
  );
  app.post<{ Params: { id: string } }>("/inventory/:id/sell", async (_req, reply) =>
    notImplemented(reply, "POST /inventory/:id/sell"),
  );
  app.delete<{ Params: { id: string } }>("/inventory/:id", async (_req, reply) =>
    notImplemented(reply, "DELETE /inventory/:id"),
  );
}
