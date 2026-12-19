import type { FastifyInstance } from "fastify";
import type { ClientEvent, ServerEvent } from "@strike-harbor/shared";
import { WS_PATH } from "@strike-harbor/shared";

/**
 * Gateway realtime di WS_PATH (/ws), memakai @fastify/websocket
 * (di atas library `ws`, terintegrasi lifecycle Fastify).
 *
 * Protokol: pesan JSON { type, payload } — lihat ClientEvent/ServerEvent
 * di @strike-harbor/shared.
 *
 * Sudah jalan: kirim "welcome" saat connect, balas "ping" dengan "pong".
 * TODO events berikutnya:
 * - auth koneksi (JWT di query/header) + asosiasi socket ke playerId
 * - "catch:attempt" -> roll tangkapan di server -> "catch:result"
 * - broadcast tangkapan langka / event dunia ke semua pemain
 * - heartbeat server-side & cleanup koneksi mati
 */
export async function wsGateway(app: FastifyInstance): Promise<void> {
  app.get(WS_PATH, { websocket: true }, (socket, request) => {
    request.log.info("ws client connected");

    const send = (event: ServerEvent): void => {
      socket.send(JSON.stringify(event));
    };

    send({ type: "welcome", payload: { serverTime: new Date().toISOString() } });

    socket.on("message", (raw: Buffer) => {
      let event: ClientEvent;
      try {
        event = JSON.parse(raw.toString()) as ClientEvent;
      } catch {
        send({ type: "error", payload: { code: "BAD_JSON", message: "Pesan bukan JSON valid" } });
        return;
      }

      switch (event.type) {
        case "ping":
          send({ type: "pong", payload: { ts: event.payload?.ts ?? Date.now() } });
          break;
        case "catch:attempt":
          // TODO: implementasi roll tangkapan server-side.
          send({
            type: "error",
            payload: { code: "NOT_IMPLEMENTED", message: "catch:attempt belum diimplementasikan" },
          });
          break;
        default:
          send({ type: "error", payload: { code: "UNKNOWN_EVENT", message: "Event tidak dikenal" } });
      }
    });

    socket.on("close", () => {
      request.log.info("ws client disconnected");
    });
  });
}
