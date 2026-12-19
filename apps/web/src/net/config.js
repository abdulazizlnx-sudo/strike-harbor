/**
 * Konfigurasi network client web Strike Harbor.
 *
 * Sumber nilai (prioritas tinggi -> rendah):
 *   1. override eksplisit ke resolveNetConfig({ apiUrl, wsUrl })
 *      (dipakai test headless Node).
 *   2. Env Vite: VITE_API_URL / VITE_WS_URL (lihat apps/web/.env.example).
 *   3. Default lokal: API Fastify di http://localhost:3001
 *      (port mengikuti apps/api/.env.example) + WS ws://localhost:3001/ws.
 *      Default ini dipakai saat hostname localhost/127.0.0.1 atau saat
 *      diimpor di Node (tidak ada location).
 *   4. Di hostname non-lokal tanpa env: same-origin (apiUrl ""), supaya
 *      build produksi di belakang reverse proxy yang sama dengan API
 *      langsung jalan tanpa rebuild. Kalau origin itu masih server lama,
 *      request gagal dan adapter jatuh ke mode offline (lihat adapter.js).
 */

const DEFAULT_API_URL = "http://localhost:3001";

function trimSlash(url) {
  return typeof url === "string" ? url.replace(/\/+$/, "") : url;
}

function deriveWsUrl(apiUrl) {
  if (!apiUrl) {
    // Same-origin: ikut protokol halaman.
    const loc = globalThis.location;
    if (!loc) return "ws://localhost:3001/ws";
    const proto = loc.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${loc.host}/ws`;
  }
  return `${apiUrl.replace(/^http/, "ws")}/ws`;
}

export function resolveNetConfig(overrides = {}) {
  // import.meta.env hanya ada di Vite; di Node nilainya undefined.
  const envApi = import.meta.env?.VITE_API_URL;
  const envWs = import.meta.env?.VITE_WS_URL;

  let apiUrl = overrides.apiUrl ?? envApi;
  if (apiUrl === undefined || apiUrl === null) {
    const host = globalThis.location?.hostname;
    apiUrl = !host || host === "localhost" || host === "127.0.0.1"
      ? DEFAULT_API_URL
      : "";
  }
  apiUrl = trimSlash(apiUrl);

  const wsUrl = trimSlash(overrides.wsUrl ?? envWs) || deriveWsUrl(apiUrl);
  return { apiUrl, wsUrl };
}

export const netConfig = resolveNetConfig();
