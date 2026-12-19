# Arsitektur Strike Harbor

Dokumen ini menjelaskan arsitektur monorepo Strike Harbor, keputusan teknis penting, dan batas antar-modul. Untuk rencana pengembangan bertahap, lihat [ROADMAP.md](ROADMAP.md).

## Gambaran umum

Strike Harbor awalnya satu file HTML besar. Sekarang dipecah menjadi monorepo dengan frontend, backend, dan paket bersama, supaya game bisa punya state yang otoritatif di server (profil pemain, inventory, leaderboard, validasi anti-cheat) dan siap untuk integrasi Web3 di kemudian hari.

## Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        Pemain (browser)                      │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  apps/web — Web client                                       │
│  - UI & gameplay (render, input, animasi)                    │
│  - Library eksternal via CDN (dipertahankan dari legacy)     │
│  - State lokal hanya untuk tampilan & sesi bermain           │
└──────────────┬───────────────────────────┬──────────────────┘
               │ HTTP (REST)               │ WebSocket (realtime)
               │ request/response          │ event dua arah
               ▼                           ▼
┌─────────────────────────────────────────────────────────────┐
│  apps/api — Backend (Fastify + ws)                           │
│  - Auth & sesi pemain                                        │
│  - Profil pemain, inventory, leaderboard                     │
│  - Validasi server-side / anti-cheat                         │
│  - Broadcast event realtime (mis. catch langka, event dunia) │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  Database (RENCANA — belum ditentukan)                       │
│  - Data pemain, inventory, skor/leaderboard                  │
│  - Pilihan teknologi menyusul di roadmap                     │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  packages/shared                                             │
│  - Tipe data bersama (DTO, payload event WebSocket)          │
│  - Konstanta game (rarity, item, balancing dasar)            │
│  - Util murni tanpa dependensi runtime spesifik              │
│  Dipakai oleh apps/web dan apps/api agar kontrak data       │
│  selalu sinkron.                                             │
└─────────────────────────────────────────────────────────────┘

Integrasi Web3 (wallet, on-chain asset) adalah TODO di roadmap
dan belum menjadi bagian dari arsitektur saat ini.
```

## Keputusan penting

### 1. Monorepo tanpa tool berat dulu

Semua app dan package tinggal di satu repo, tetapi **belum** memakai tool monorepo berat (Nx, Turborepo, dsb.) maupun workspace manager yang kompleks. Alasan:

- Tim dan proyek masih kecil; overhead konfigurasi tool berat belum sebanding dengan manfaatnya.
- Setiap app bisa di-install dan dijalankan sendiri-sendiri (`cd apps/web && npm install && npm run dev`), gampang dipahami kontributor baru.
- Kalau nanti jumlah package membesar atau build mulai lambat, tool seperti npm workspaces / Turborepo bisa ditambahkan tanpa mengubah struktur folder.

Konsekuensi yang diterima: dependensi ter-install per app (sedikit duplikasi), dan tidak ada caching build lintas-app.

### 2. CDN dipertahankan di web

Library eksternal yang di file legacy dimuat lewat CDN **tetap dimuat lewat CDN** di `apps/web` untuk saat ini, bukan langsung dipindah ke bundler/npm. Alasan:

- Mengurangi risiko regresi selama ekstraksi: perilaku game tetap sama seperti legacy.
- Ekstraksi dan modernisasi adalah dua perubahan besar; mengerjakannya sekaligus membuat sumber bug sulit dilacak.

Migrasi CDN → npm/bundler adalah pekerjaan lanjutan di roadmap frontend, dilakukan satu library dalam satu waktu setelah ekstraksi terverifikasi.

### 3. Backend Fastify + ws

Backend di `apps/api` memakai **Fastify** untuk HTTP API dan **`ws`** untuk WebSocket. Alasan:

- Fastify ringan, cepat, dan skema validasinya (JSON Schema) cocok untuk memvalidasi input client — penting untuk anti-cheat.
- `ws` adalah implementasi WebSocket yang ramping dan cukup untuk kebutuhan event realtime game ini, tanpa lapisan abstraksi besar.
- Keduanya TypeScript-friendly, selaras dengan `packages/shared`.

### 4. Server sebagai sumber kebenaran

Client boleh menampilkan dan memprediksi, tetapi keputusan yang berpengaruh ke progres (hasil catch, isi inventory, skor) harus divalidasi/diputuskan server. Detail tahapannya di [ROADMAP.md](ROADMAP.md) bagian anti-cheat.

### 5. File legacy tidak masuk git

File HTML original (±9,6 MB) disimpan lokal di `docs/legacy/` sebagai referensi ekstraksi dan diabaikan git (`docs/legacy/*.html` di `.gitignore`) agar repo tidak bloat. Alasan lengkap ada di README bagian "File legacy original".

## Batas modul

| Modul | Tanggung jawab | Tidak boleh |
| --- | --- | --- |
| `apps/web` | UI, gameplay client, render, input, koneksi ke API/WebSocket | Menyimpan progres otoritatif; mengakses database langsung; berisi secret |
| `apps/api` | Auth, profil, inventory, leaderboard, validasi, event realtime | Mengandung kode UI/render; mempercayai data client tanpa validasi |
| `packages/shared` | Tipe, konstanta, util murni yang dipakai bersama | Bergantung pada DOM/browser API atau Node API spesifik; berisi secret/logika server |
| `docs/` | Dokumentasi & referensi legacy lokal | Berisi kode yang dijalankan aplikasi |

Aturan praktis:

- Kontrak data antara web dan api (bentuk request/response, payload event WebSocket) didefinisikan di `packages/shared`, bukan diduplikasi di masing-masing app.
- Kalau sebuah konstanta/tipe hanya dipakai satu app, simpan di app itu saja; pindahkan ke `shared` hanya saat benar-benar dipakai bersama.
- Secret (API key, kredensial DB, dsb.) hanya hidup di environment variable `apps/api`, tidak pernah di `apps/web` atau `packages/shared`.

## Hal yang belum diputuskan

- Teknologi database dan hosting (lihat roadmap).
- Skema auth final (email/password, OAuth, wallet-based, atau kombinasi).
- Bentuk integrasi Web3 (chain, wallet, on-chain vs off-chain asset).
- Lisensi proyek (keputusan pemilik — lihat README).
