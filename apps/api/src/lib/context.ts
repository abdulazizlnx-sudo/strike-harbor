import type { FastifyReply, FastifyRequest } from "fastify";
import type { ServerEvent } from "@strike-harbor/shared";
import type { GameDb, PlayerRow } from "../db/database.js";
import type { Env } from "../config/env.js";
import { fail } from "./responses.js";

export interface Hub {
  broadcast(event: ServerEvent, exceptPlayerId?: string): void;
  onlineCount(): number;
}

export interface Ctx {
  db: GameDb;
  env: Env;
  hub: Hub;
  /** Bucket rate limit per instance app (tidak bocor antar instance/test). */
  rateBuckets: Map<string, number[]>;
}

/** Rate limit sederhana per kunci (IP/token), jendela geser 60 detik. */
export function rateLimited(ctx: Ctx, key: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const arr = (ctx.rateBuckets.get(key) ?? []).filter((t) => now - t < 60_000);
  arr.push(now);
  ctx.rateBuckets.set(key, arr);
  return arr.length > maxPerMinute;
}

export function requirePlayer(
  ctx: Ctx, request: FastifyRequest, reply: FastifyReply,
): PlayerRow | null {
  const header = request.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const player = token ? ctx.db.playerByToken(token) : null;
  if (!player) {
    void fail(reply, 401, "UNAUTHORIZED", "Session token tidak valid");
    return null;
  }
  return player;
}

export function handleError(reply: FastifyReply, e: unknown): FastifyReply {
  const err = e as { code?: string; status?: number; message?: string };
  if (err.code && err.status) return fail(reply, err.status, err.code, err.message ?? err.code);
  throw e;
}
