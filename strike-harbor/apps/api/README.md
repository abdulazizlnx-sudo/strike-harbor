# Strike Harbor API

Backend Strike Harbor (Web3 Catch & Collect): REST API + WebSocket realtime.
Scaffold awal — `GET /health`, `GET /leaderboard` (daftar kosong), dan
WebSocket ping/pong sudah jalan; endpoint lain masih stub `501`.

## Keputusan stack

- **Fastify** (bukan Express): ringan, cepat, TypeScript-friendly, plugin
  resmi untuk CORS & WebSocket, validasi schema bawaan bila nanti perlu.
- **@fastify/websocket** untuk realtime: dibangun di atas library `ws`,
  tapi terintegrasi lifecycle/routing Fastify (route `GET /ws` biasa dengan
  `{ websocket: true }`), jadi lebih simpel daripada memasang server `ws`
  terpisah dan mengurus upgrade HTTP manual.
- **TypeScript + tsx** untuk dev (`tsx watch`, tanpa build step), `tsc`
  untuk build produksi. ESM (`"type": "module"`), Node >= 20.
- **Tanpa dotenv**: pakai `process.loadEnvFile()` bawaan Node.
- **Belum ada database**: interface repository disiapkan di `src/db/`
  (rencana & alasan di `src/db/README.md`).
- Types/konstanta bersama dari `packages/shared` (`@strike-harbor/shared`),
  terdaftar sebagai dependency `file:../../packages/shared`. Kalau root
  monorepo nanti pakai workspaces, ganti versinya jadi `*`/`workspace:*`.

## Cara jalan

Prasyarat: Node >= 20.

```bash
# 1. Build package shared dulu (API mengimpor hasil build-nya)
cd ../../packages/shared
npm install
npm run build

# 2. API
cd ../../apps/api
cp .env.example .env   # sesuaikan bila perlu
npm install
npm run dev            # tsx watch, default http://localhost:3001
```

Cek hidup:

```bash
curl http://localhost:3001/health
# {"status":"ok","uptimeSeconds":3,"version":"0.1.0","timestamp":"..."}
```

Script lain: `npm run typecheck`, `npm run build`, `npm start`
(jalankan hasil build `dist/`).

## Endpoint

Semua respons (selain `/health`) memakai envelope
`{ success: true, data }` / `{ success: false, error: { code, message } }`.
Stub mengembalikan `501` dengan code `NOT_IMPLEMENTED`.

| Method | Path | Deskripsi | Status |
|---|---|---|---|
| GET | `/health` | Status server, uptime, versi | ✅ jalan |
| POST | `/auth/register` | Daftar akun (username + password) | stub |
| POST | `/auth/login` | Login, balas JWT | stub |
| POST | `/auth/wallet` | Login/connect wallet Web3 (signature) | stub |
| GET | `/auth/me` | Profil pemain dari JWT | stub |
| GET | `/players/me` | Profil pemain yang login | stub |
| PATCH | `/players/me` | Update profil | stub |
| GET | `/players/:id` | Profil publik pemain lain | stub |
| GET | `/inventory` | Daftar item pemain (pagination) | stub |
| POST | `/inventory/catch` | Catat tangkapan (roll rarity di server) | stub |
| POST | `/inventory/:id/sell` | Jual item jadi coins | stub |
| DELETE | `/inventory/:id` | Buang item | stub |
| GET | `/leaderboard?limit&offset` | Peringkat pemain | ✅ contoh minimal (kosong) |

## Realtime (WebSocket)

Connect ke `ws://localhost:3001/ws`. Pesan JSON `{ type, payload }`
(types di `@strike-harbor/shared`).

| Arah | Event | Deskripsi | Status |
|---|---|---|---|
| server → client | `welcome` | Dikirim saat connect, berisi `serverTime` | ✅ jalan |
| client → server | `ping` | Dibalas `pong` | ✅ jalan |
| client → server | `catch:attempt` | Minta roll tangkapan ke server | stub (balas error) |
| server → client | `catch:result` | Hasil tangkapan | rencana |
| server → client | `error` | Error protokol/aplikasi | ✅ jalan |

## Struktur

```
src/
  index.ts        entry point (listen + graceful shutdown)
  app.ts          buildApp(): rakit Fastify, plugin, routes (tanpa listen)
  config/env.ts   baca & validasi environment variable
  routes/         health, auth, players, inventory, leaderboard
  services/       logika bisnis (contoh: leaderboardService)
  db/             interface repository + rencana DB (belum ada DB nyata)
  ws/gateway.ts   gateway WebSocket /ws
  plugins/        plugin Fastify custom (nanti)
  lib/            helper envelope respons
```

## Environment

Lihat `.env.example`: `PORT`, `HOST`, `CORS_ORIGIN`, `DATABASE_URL`
(placeholder), `JWT_SECRET` (placeholder), `APP_VERSION`.
