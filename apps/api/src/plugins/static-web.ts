import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance } from "fastify";
import { fail } from "../lib/responses.js";

/**
 * Serve hasil build web (apps/web/dist) same-origin dari proses API,
 * supaya satu service saja cukup untuk deploy testing (mis. Render
 * free): halaman, REST, dan WebSocket /ws semua satu origin, client
 * web memang sudah same-origin di hostname non-lokal
 * (apps/web/src/net/config.js).
 *
 * Tanpa dependency baru: file statis dibaca stream, path traversal
 * ditolak, route API yang tidak ketemu tetap 404 JSON (bukan HTML).
 */

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

/** Prefix route API/WS: tidak pernah dijawab file statis/SPA fallback. */
const API_PREFIXES = [
  "/health", "/auth", "/entry", "/players", "/inventory", "/shop",
  "/market", "/coral-market", "/quests", "/leaderboard", "/ws",
];

function defaultWebDist(): string {
  // dist/plugins/static-web.js maupun src/plugins/static-web.ts
  // sama-sama tiga tingkat di bawah apps/: apps/api/{dist,src}/plugins
  return fileURLToPath(new URL("../../../web/dist", import.meta.url));
}

export function resolveWebDist(configured: string): string | null {
  const dir = configured ? resolve(configured) : defaultWebDist();
  return existsSync(join(dir, "index.html")) ? dir : null;
}

/** Daftarkan handler statis; return false bila dist web tidak ada. */
export function registerStaticWeb(app: FastifyInstance, configured: string): boolean {
  const root = resolveWebDist(configured);
  if (!root) return false;
  const indexHtml = join(root, "index.html");

  app.get("/*", async (request, reply) => {
    const urlPath = decodeURIComponent(request.url.split("?")[0] ?? "/");
    if (API_PREFIXES.some((p) => urlPath === p || urlPath.startsWith(`${p}/`))) {
      return fail(reply, 404, "NOT_FOUND", "Route not found");
    }
    const relative = normalize(urlPath.replace(/^\/+/, ""));
    const candidate = join(root, relative);
    const insideRoot = candidate === root || candidate.startsWith(root + sep);
    const isFile = insideRoot && existsSync(candidate) && statSync(candidate).isFile();
    // SPA fallback hanya untuk path tanpa ekstensi (route halaman);
    // aset yang hilang tetap 404 supaya ketahuan, bukan HTML nyasar.
    const target = isFile ? candidate : extname(urlPath) ? null : indexHtml;
    if (!target) {
      return fail(reply, 404, "NOT_FOUND", "Route not found");
    }
    const type = MIME[extname(target).toLowerCase()] ?? "application/octet-stream";
    const cache = target === indexHtml
      ? "no-cache"
      : "public, max-age=31536000, immutable";
    return reply
      .header("content-type", type)
      .header("cache-control", cache)
      .send(createReadStream(target));
  });
  app.log.info(`serving web build same-origin from ${root}`);
  return true;
}
