import type { FastifyInstance } from "fastify";
import type { ClientEvent, PublicPlayer, ServerEvent } from "@strike-harbor/shared";
import { WS_PATH } from "@strike-harbor/shared";
import { toPlayer, type PlayerRow } from "../db/database.js";
import type { Ctx, Hub } from "../lib/context.js";
import { rollCatch } from "../services/catchService.js";
import { entryStatus } from "../services/entryService.js";
import type { LegacyHub } from "./legacy.js";

interface Client {
  socket: { send(data: string): void; close(): void; readyState: number };
  player: PlayerRow | null;
  pub: PublicPlayer | null;
  lastMoveAt: number;
  lastChatAt: number;
  lastSeenAt: number;
  fishing: { spotId: string; castAt: number; biteAt: number; hooked: boolean } | null;
}

/** Kecepatan maks unit/detik per state (anti-teleport parity). */
const MAX_SPEED: Record<string, number> = { idle: 2, walk: 14, boat: 60, fishing: 2 };
const BITE_MIN_MS = 800;
const BITE_MAX_MS = 3500;
const HOOK_WINDOW_MS = 1500;

export function createHub(clients: Set<Client>): Hub {
  return {
    broadcast(event, exceptPlayerId) {
      const raw = JSON.stringify(event);
      for (const c of clients) {
        if (!c.player || c.player.id === exceptPlayerId) continue;
        if (c.socket.readyState === 1) c.socket.send(raw);
      }
    },
    onlineCount: () => [...clients].filter((c) => c.player).length,
  };
}

export async function wsGateway(
  app: FastifyInstance, ctx: Ctx, clients: Set<Client>, legacy?: LegacyHub,
): Promise<void> {
  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const c of clients) {
      if (now - c.lastSeenAt > 60_000) c.socket.close();
    }
  }, 15_000);
  app.addHook("onClose", async () => clearInterval(heartbeat));

  app.get(WS_PATH, { websocket: true }, (socket, request) => {
    // Bundle lama konek /ws?token=<legacy>; client baru auth via pesan.
    const legacyToken = (request.query as { token?: string } | undefined)?.token;
    if (legacy && legacyToken && legacy.attach(socket as never, legacyToken)) return;
    const client: Client = {
      socket, player: null, pub: null, lastMoveAt: 0, lastChatAt: 0,
      lastSeenAt: Date.now(), fishing: null,
    };
    clients.add(client);
    const send = (event: ServerEvent): void => {
      if (socket.readyState === 1) socket.send(JSON.stringify(event));
    };
    const err = (code: string, message: string): void =>
      send({ type: "error", payload: { code, message } });
    send({ type: "welcome", payload: { serverTime: new Date().toISOString() } });

    socket.on("message", (raw: Buffer) => {
      client.lastSeenAt = Date.now();
      let event: ClientEvent;
      try { event = JSON.parse(raw.toString()) as ClientEvent; }
      catch { err("BAD_JSON", "Message is not valid JSON"); return; }

      if (event.type === "ping") {
        send({ type: "pong", payload: { ts: event.payload?.ts ?? Date.now() } });
        return;
      }
      if (event.type === "auth") {
        // Auth WS pesan pertama (keputusan blueprint #2, bersih dari log URL).
        const player = ctx.db.playerByToken(event.payload?.token ?? "");
        if (!player) { err("UNAUTHORIZED", "Invalid session token"); return; }
        if (ctx.env.authRequireWallet && !player.wallet_address) {
          err("WALLET_REQUIRED", "MetaMask login is required");
          socket.close();
          return;
        }
        if (ctx.hub.onlineCount() >= ctx.env.maxPlayers) {
          err("SERVER_FULL", "Server is full, please try again shortly");
          socket.close();
          return;
        }
        client.player = player;
        ctx.db.touchPlayer(player.id);
        send({ type: "auth:ok", payload: { player: toPlayer(player) } });
        return;
      }
      if (!client.player) { err("UNAUTHORIZED", "Send auth first"); return; }
      const player = client.player;
      // Event game hanya setelah join lolos entry gate; tanpa ini
      // unpaid bisa move/chat/fishing tanpa pernah join.
      if (event.type !== "join" && !client.pub) {
        err("ENTRY_PAYMENT_REQUIRED", "Join first: the Season entry gate must pass");
        return;
      }

      switch (event.type) {
        case "join": {
          const entry = entryStatus(ctx.env, ctx.db, ctx.db.getPlayer(player.id) ?? player);
          if (!entry.canPlay) {
            err("ENTRY_PAYMENT_REQUIRED",
              "Season entry not paid yet (owner wallets bypass)");
            break;
          }
          client.pub = {
            playerId: player.id, username: player.username,
            characterId: event.payload?.characterId ?? player.character_id,
            level: player.level, pos: [0, 0, 0], rotY: 0, state: "idle",
          };
          const others = [...clients]
            .filter((c) => c.pub && c.player?.id !== player.id)
            .map((c) => c.pub!);
          send({ type: "world:snapshot", payload: { players: others } });
          ctx.hub.broadcast({ type: "player:join", payload: { player: client.pub } }, player.id);
          break;
        }
        case "move": {
          const now = Date.now();
          if (now - client.lastMoveAt < 90) break; // drop di atas ~10Hz
          const { pos, rotY, state } = event.payload ?? ({} as never);
          if (!Array.isArray(pos) || pos.length !== 3 || pos.some((n) => !Number.isFinite(n))) {
            err("BAD_MOVE", "Invalid position"); break;
          }
          if (client.pub && client.lastMoveAt > 0) {
            const dt = Math.max(0.05, (now - client.lastMoveAt) / 1000);
            const dist = Math.hypot(
              pos[0] - client.pub.pos[0], pos[1] - client.pub.pos[1], pos[2] - client.pub.pos[2]);
            const maxDist = (MAX_SPEED[state] ?? 14) * dt + 2;
            if (dist > maxDist) {
              err("TELEPORT_REJECTED", "Movement too far, position corrected");
              send({ type: "player:move", payload: { playerId: player.id, pos: client.pub.pos, rotY: client.pub.rotY, state: client.pub.state } });
              break;
            }
          }
          client.lastMoveAt = now;
          if (!client.pub) {
            client.pub = { playerId: player.id, username: player.username, characterId: player.character_id, level: player.level, pos, rotY: rotY ?? 0, state: state ?? "idle" };
          } else {
            client.pub.pos = pos; client.pub.rotY = rotY ?? 0; client.pub.state = state ?? "idle";
          }
          ctx.hub.broadcast(
            { type: "player:move", payload: { playerId: player.id, pos, rotY: rotY ?? 0, state: state ?? "idle" } },
            player.id);
          break;
        }
        case "fishing:cast": {
          const now = Date.now();
          client.fishing = {
            spotId: event.payload?.spotId ?? "beach", castAt: now,
            biteAt: now + BITE_MIN_MS + Math.random() * (BITE_MAX_MS - BITE_MIN_MS),
            hooked: false,
          };
          ctx.hub.broadcast({ type: "fishing:state", payload: { playerId: player.id, phase: "cast" } }, player.id);
          const biteAt = client.fishing.biteAt;
          setTimeout(() => {
            if (client.fishing && client.fishing.biteAt === biteAt && !client.fishing.hooked) {
              send({ type: "fishing:bite", payload: { windowMs: HOOK_WINDOW_MS } });
            }
          }, Math.max(0, biteAt - now));
          break;
        }
        case "fishing:hook": {
          const f = client.fishing;
          if (!f) { err("NO_CAST", "You have not cast yet"); break; }
          const now = Date.now();
          if (now < f.biteAt || now > f.biteAt + HOOK_WINDOW_MS) {
            client.fishing = null;
            err("HOOK_MISSED", "The fish got away, hook timing was outside the window");
            break;
          }
          f.hooked = true;
          ctx.hub.broadcast({ type: "fishing:state", payload: { playerId: player.id, phase: "reel" } }, player.id);
          break;
        }
        case "fishing:land":
        case "catch:attempt": {
          const f = client.fishing;
          if (event.type === "fishing:land" && (!f || !f.hooked)) {
            err("NOT_HOOKED", "Hook the fish before landing it"); break;
          }
          const spotId = f?.spotId ?? (event.type === "catch:attempt" ? event.payload.spotId : "beach");
          const fresh = ctx.db.getPlayer(player.id)!;
          const bait = ctx.db.equippedBait(player.id);
          const roll = rollCatch(spotId, bait, fresh.pity_counter, ctx.db.equippedRodTier(player.id));
          const item = ctx.db.tx(() => {
            ctx.db.consumeBait(player.id);
            const it = ctx.db.addCatch(player.id, roll.species.id, roll.species.rarity, roll.weightKg, roll.value);
            ctx.db.db.prepare("UPDATE players SET pity_counter=? WHERE id=?").run(roll.pityAfter, player.id);
            ctx.db.addXp(player.id, roll.xp);
            ctx.db.audit(player.id, "catch", 0, { speciesId: roll.species.id, value: roll.value, via: "ws" });
            return it;
          });
          client.fishing = null;
          client.player = ctx.db.getPlayer(player.id);
          send({ type: "catch:result", payload: { item } });
          if (["rare", "epic", "legendary", "mythic"].includes(roll.species.rarity)) {
            ctx.hub.broadcast({
              type: "catch:broadcast",
              payload: { username: player.username, speciesId: roll.species.id, rarity: roll.species.rarity },
            }, player.id);
          }
          const shared = ctx.db.questsFor(player.id).find((q) => q.kind === "shared");
          if (shared) ctx.hub.broadcast({ type: "quest:update", payload: { shared } });
          break;
        }
        case "chat:send": {
          const now = Date.now();
          if (now - client.lastChatAt < 2000) { err("CHAT_RATE_LIMITED", "Chat is too fast"); break; }
          const text = String(event.payload?.text ?? "").trim().slice(0, 200);
          if (!text) break;
          client.lastChatAt = now;
          ctx.hub.broadcast({
            type: "chat:message",
            payload: { username: player.username, text, ts: new Date().toISOString() },
          });
          break;
        }
        case "emote": {
          ctx.hub.broadcast(
            { type: "fishing:state", payload: { playerId: player.id, phase: `emote:${String(event.payload?.emoteId ?? "").slice(0, 24)}` } },
            player.id);
          break;
        }
        default:
          err("UNKNOWN_EVENT", "Unknown event");
      }
    });

    socket.on("close", () => {
      clients.delete(client);
      if (client.player) {
        ctx.hub.broadcast({ type: "player:leave", payload: { playerId: client.player.id } }, client.player.id);
      }
      request.log.info("ws client disconnected");
    });
  });
}
