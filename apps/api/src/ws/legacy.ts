import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";

/**
 * Shim protokol multiplayer lama (bundle game.bundle.js).
 *
 * Bundle masih bicara protokol server Python lama: POST /api/register|login,
 * GET|POST /api/save, WS /ws?token=... dengan pesan {t:"state"|"chat"} dan
 * render remote player dari {t:"welcome"|"join"|"leave"|"state"|"chat"}.
 * Fastify sebelumnya tidak menyediakan endpoint itu, jadi token tidak pernah
 * didapat dan pemain tidak pernah saling melihat (bukan beda server).
 *
 * Shim ini HANYA presence + chat visual. Ekonomi/entry/save tetap
 * server-authoritative lewat jalur wallet Fastify; /api/save di sini no-op
 * supaya save lokal bundle tidak menimpa data server.
 *
 * Room = "server" di menu server list. Pilihan server disimpan per token
 * (POST /api/servers/select) karena URL WS bundle tidak bisa diubah.
 */

export interface LegacyServerInfo {
  id: string;
  name: string;
  players: number;
  capacity: number;
}

interface LegacyClient {
  socket: { send(data: string): void; close(): void; readyState: number };
  username: string;
  serverId: string;
  state: Record<string, unknown> | null;
  lastStateAt: number;
  lastChatAt: number;
}

const SERVER_DEFS = [
  { id: "harbor-1", name: "Harbor 1" },
  { id: "harbor-2", name: "Harbor 2" },
  { id: "harbor-3", name: "Harbor 3" },
];
export const DEFAULT_SERVER_ID = "harbor-1";

function hashPw(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}

function cleanState(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const num = (v: unknown, fallback = 0): number =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(-500, Math.min(500, v)) : fallback;
  const str = (v: unknown, max: number): string =>
    typeof v === "string" ? v.slice(0, max) : "";
  return {
    x: num(s.x), y: num(s.y), z: num(s.z), h: num(s.h),
    anim: str(s.anim, 32) || "Idle",
    // char = characterId numerik (index xs[] di bundle), BUKAN string.
    // Dulu di-str() jadi "" -> xs[""] undefined -> Zm() throw, avatar remote
    // tidak pernah termuat (chat jalan, badan invisible).
    char: typeof s.char === "number" && Number.isFinite(s.char)
      ? Math.max(0, Math.min(63, Math.floor(s.char)))
      : 1,
    nick: str(s.nick, 24),
    boat: typeof s.boat === "number" && Number.isFinite(s.boat) ? s.boat : 0,
    fish: str(s.fish, 32),
    spot: str(s.spot, 32),
  };
}

export class LegacyHub {
  private accounts = new Map<string, { pwHash: string; token: string }>();
  private tokens = new Map<string, { username: string; serverId: string }>();
  private rooms = new Map<string, Set<LegacyClient>>(
    SERVER_DEFS.map((s) => [s.id, new Set()]),
  );
  private chatLog = new Map<string, { name: string; text: string }[]>(
    SERVER_DEFS.map((s) => [s.id, []]),
  );

  constructor(private capacityPerServer: number) {}

  servers(): LegacyServerInfo[] {
    return SERVER_DEFS.map((s) => ({
      ...s,
      players: this.rooms.get(s.id)?.size ?? 0,
      capacity: this.capacityPerServer,
    }));
  }

  isServerId(id: unknown): id is string {
    return typeof id === "string" && this.rooms.has(id);
  }

  register(username: string, password: string): { token: string; username: string } | null {
    if (this.accounts.has(username)) return null;
    const token = randomBytes(24).toString("hex");
    this.accounts.set(username, { pwHash: hashPw(password), token });
    this.tokens.set(token, { username, serverId: DEFAULT_SERVER_ID });
    return { token, username };
  }

  login(username: string, password: string): { token: string; username: string } | null {
    const acc = this.accounts.get(username);
    if (!acc || acc.pwHash !== hashPw(password)) return null;
    if (!this.tokens.has(acc.token)) {
      this.tokens.set(acc.token, { username, serverId: DEFAULT_SERVER_ID });
    }
    return { token: acc.token, username };
  }

  selectServer(token: string, serverId: string): boolean {
    const session = this.tokens.get(token);
    if (!session || !this.isServerId(serverId)) return false;
    session.serverId = serverId;
    return true;
  }

  hasToken(token: string): boolean {
    return this.tokens.has(token);
  }

  /** Tangani satu koneksi WS bundle. Return false kalau token bukan legacy. */
  attach(
    socket: LegacyClient["socket"] & { on(event: string, cb: (raw: Buffer) => void): void },
    token: string,
  ): boolean {
    const session = this.tokens.get(token);
    if (!session) return false;
    const room = this.rooms.get(session.serverId)!;
    if (room.size >= this.capacityPerServer) {
      socket.send(JSON.stringify({ t: "error", message: "Server full" }));
      socket.close();
      return true;
    }
    // Satu koneksi per akun per room: tendang koneksi lama (reconnect/switch).
    for (const c of [...room]) {
      if (c.username === session.username) c.socket.close();
    }
    const client: LegacyClient = {
      socket, username: session.username, serverId: session.serverId,
      state: null, lastStateAt: 0, lastChatAt: 0,
    };
    room.add(client);
    const send = (msg: unknown): void => {
      if (socket.readyState === 1) socket.send(JSON.stringify(msg));
    };
    const broadcast = (msg: unknown, except?: LegacyClient): void => {
      const raw = JSON.stringify(msg);
      for (const c of room) {
        if (c !== except && c.socket.readyState === 1) c.socket.send(raw);
      }
    };
    send({
      t: "welcome",
      name: client.username,
      server: session.serverId,
      players: [...room]
        .filter((c) => c !== client && c.state)
        .map((c) => ({ name: c.username, ...c.state })),
      chat: (this.chatLog.get(session.serverId) ?? []).slice(-10),
      quest: { progress: 0, goal: 0 },
    });
    // Join di-broadcast saat state pertama tiba (posisi/karakter diketahui).

    socket.on("message", (raw: Buffer) => {
      let msg: { t?: string; text?: unknown } & Record<string, unknown>;
      try { msg = JSON.parse(raw.toString()) as typeof msg; } catch { return; }
      const now = Date.now();
      if (msg.t === "state") {
        if (now - client.lastStateAt < 50) return;
        const state = cleanState(msg);
        if (!state) return;
        client.lastStateAt = now;
        const first = client.state === null;
        client.state = state;
        broadcast(
          first
            ? { t: "join", name: client.username, state }
            : { t: "state", name: client.username, state },
          client,
        );
      } else if (msg.t === "chat") {
        if (now - client.lastChatAt < 1000) return;
        const text = String(msg.text ?? "").trim().slice(0, 200);
        if (!text) return;
        client.lastChatAt = now;
        const entry = { name: client.username, text };
        const log = this.chatLog.get(client.serverId)!;
        log.push(entry);
        if (log.length > 50) log.splice(0, log.length - 50);
        broadcast({ t: "chat", ...entry }, client);
      }
    });
    socket.on("close", () => {
      room.delete(client);
      broadcast({ t: "leave", name: client.username }, client);
    });
    return true;
  }
}

export async function legacyRoutes(app: FastifyInstance, hub: LegacyHub): Promise<void> {
  const creds = (body: unknown): { username: string; password: string } | null => {
    const b = (body ?? {}) as { username?: unknown; password?: unknown };
    const username = String(b.username ?? "").trim().slice(0, 32);
    const password = String(b.password ?? "");
    if (!/^[A-Za-z0-9_]{2,32}$/.test(username) || password.length < 4) return null;
    return { username, password };
  };

  app.post("/api/register", async (request, reply) => {
    const c = creds(request.body);
    if (!c) return reply.code(400).send({ error: "Invalid username/password" });
    const out = hub.register(c.username, c.password);
    if (!out) return reply.code(409).send({ error: "Username taken" });
    return out;
  });
  app.post("/api/login", async (request, reply) => {
    const c = creds(request.body);
    if (!c) return reply.code(400).send({ error: "Invalid username/password" });
    const out = hub.login(c.username, c.password);
    if (!out) return reply.code(401).send({ error: "Invalid credentials" });
    return out;
  });
  // Save bundle sengaja no-op: progres resmi server-authoritative (wallet).
  app.get("/api/save", async () => ({ save: null }));
  app.post("/api/save", async () => ({ ok: true }));

  app.get("/api/servers", async () => ({ servers: hub.servers() }));
  app.post("/api/servers/select", async (request, reply) => {
    const b = (request.body ?? {}) as { token?: unknown; serverId?: unknown };
    const ok = hub.selectServer(String(b.token ?? ""), String(b.serverId ?? ""));
    if (!ok) return reply.code(401).send({ error: "Invalid token or server" });
    return { ok: true, serverId: b.serverId };
  });
}
