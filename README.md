# Strike Harbor

Game mancing 3D multiplayer di browser (HP landscape + PC): bikin karakter
bajak laut, mancing, jual ikan, upgrade rod/bait/kapal, buka pulau baru, dan
ketemu pemain lain real-time. Core loop: cast → bite → hook → reel → dapat
ikan + koin + XP → jual/cook → upgrade → level naik → pulau baru kebuka.

- **Beta live:** https://strike-harbor.go.altare.global/ (server Python lama)
- **Repo ini:** monorepo hasil ekstraksi game dari satu file HTML legacy,
  backend baru Fastify yang sedang dimigrasikan menggantikan server Python.

## Status terkini (19 Desember 2026)

| Bagian | Status |
| --- | --- |
| `apps/web` | Frontend Vite + JS vanilla (Three.js), hasil ekstraksi legacy. **Belum wiring ke API Fastify baru** — game live masih memakai server Python. |
| `apps/api` | **B1 parity inti selesai**: Fastify + WebSocket + SQLite (`node:sqlite`, Node ≥22.5). Guest auth + session token opaque, save/load, inventory, shop buy/sell, shared market, quest harian+shared, leaderboard, WS join/presence, move sync ~10Hz + teleport reject, fishing roll di server + pity, chat global, rate limit, audit log, idempotency operasi ekonomi. |
| `packages/shared` | **B0 selesai**: data game asli 40 spesies (38 + Boss Megalodon/Giant Squid), 5 rod, 5 bait, 4 tier kapal, 6 karakter + kontrak REST/WS. Harga masih **DRAFT**, belum dikunci. |
| Database | SQLite, file default `apps/api/data/strike-harbor.db` (gitignored) |
| Test | `npm test` di `apps/api`: **10/10 PASS**. Load ringan 40 client WS × move 10Hz tanpa error (80 client belum dites). |
| Migrasi data | **Belum** (tahap B2): save pemain dari server Python belum dipindah, cutover belum dilakukan. |
| Ekonomi / Web3 | Ekonomi masih draft. Token/NFT/payout **belum dibangun**, menunggu persetujuan pemilik. |

## Struktur folder

```
strike-harbor/
├── apps/
│   ├── web/            # Frontend game (Vite, Three.js, asset GLB/MP3)
│   └── api/            # Backend Fastify + WebSocket + SQLite
├── packages/
│   └── shared/         # Data game + tipe/kontrak REST/WS bersama web + api
├── docs/
│   ├── ARCHITECTURE.md      # Arsitektur & keputusan teknis
│   ├── BACKEND_BLUEPRINT.md # Blueprint backend & roadmap migrasi B0–B6
│   ├── CONTRIBUTING.md      # Panduan kontribusi
│   └── ROADMAP.md           # Rencana pengembangan game
├── .github/            # CI workflow, template PR & issue
├── .editorconfig
└── .gitignore
```

## Arsitektur ringkas

- **Server-authoritative**: koin, XP, inventory, dan hasil mancing (roll
  spesies/rarity + pity 17 hook) diputuskan server. Field ekonomi dari
  client diabaikan.
- **REST** untuk auth guest, save/load, inventory, shop, market, quest,
  leaderboard. **WebSocket** (`/ws`, auth pesan pertama) untuk presence,
  move sync, fishing cast/hook/land, chat, dan update market/quest.
- Kontrak data web ↔ api ada di `packages/shared` — ubah kontrak di sana
  dulu, baru kedua sisi mengikuti.
- Detail lengkap: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) dan
  [docs/BACKEND_BLUEPRINT.md](docs/BACKEND_BLUEPRINT.md).

## Menjalankan secara lokal

Prasyarat: **Node.js 22.5+** (API memakai SQLite bawaan `node:sqlite`,
tanpa native build) dan npm.

```bash
# 1. Build package shared dulu (sekali di clone baru, dan setiap src-nya
#    berubah) — API mengimpor dist/ hasil build, dist/ tidak di-commit
cd packages/shared
npm install
npm run build

# 2. API (terminal 1, dari root repo)
cd apps/api
npm install
npm run dev

# 3. Web (terminal 2, dari root repo)
cd apps/web
npm install
npm run dev
```

Catatan:

- Port mengikuti konfigurasi masing-masing app (cek `package.json` /
  `.env.example`). Salin `.env.example` menjadi `.env` bila perlu;
  **`.env` jangan pernah di-commit**.
- Client web saat ini belum diarahkan ke API Fastify baru (wiring adalah
  langkah berikutnya), jadi menjalankan keduanya lokal belum berarti game
  otomatis memakai backend baru.

## Test

```bash
cd packages/shared && npm run build   # bila belum
cd ../../apps/api
npm test
```

Test mencakup health, guest auth, save/load anti-cheat, validasi shop,
catch + sell + idempotency, market antar pemain, leaderboard/quest, pity,
dan WebSocket join/move/chat/teleport + fishing penuh.

## Roadmap backend (B0–B6)

Detail + definisi selesai per tahap ada di
[docs/BACKEND_BLUEPRINT.md](docs/BACKEND_BLUEPRINT.md) bagian 9.

| Tahap | Isi | Status |
| --- | --- | --- |
| B0 | Keputusan migrasi Fastify + shared data game asli | ✅ Selesai |
| B1 | Parity inti: guest, save, shop/market/quest, WS sync + fishing server | ✅ Selesai |
| B2 | Migrasi data save Python → SQLite baru + cutover | ⏳ Berikutnya |
| B3 | Dukung tutorial pemain baru + upgrade akun email/password | Belum |
| B4 | Ekonomi dikunci (setelah revisi ekonomi game di-ACC pemilik) | Belum |
| B5 | Anti-cheat kelas real-money (gerbang Season 1) | Belum |
| B6 | Web3 / pulau NFT holder (hanya setelah keputusan pemilik) | Belum |

Roadmap game (tutorial 60 detik, revisi ekonomi, i18n, pulau NFT) ada di
[docs/ROADMAP.md](docs/ROADMAP.md). Backend tidak mendahului keputusan game.

## Buat AI collaborator

Bagian ini konteks buat AI yang membantu kolaborator proyek ini. Baca
sebelum mengubah apa pun:

1. **Baca dulu**: `docs/BACKEND_BLUEPRINT.md`, `docs/ARCHITECTURE.md`, dan
   `docs/CONTRIBUTING.md`. README ini ringkasan; tiga dokumen itu sumber
   kebenarannya.
2. **Keputusan yang sudah dikunci pemilik**: migrasi backend ke Fastify
   (parity dulu, server Python tetap live sampai cutover B2), SQLite dulu,
   session token opaque, auth WebSocket pesan pertama.
3. **Jangan ubah tanpa ACC pemilik**: angka ekonomi (harga rod/bait/kapal,
   nilai ikan, entry Season), token/NFT/payout, dan apa pun soal Web3.
   Harga di `packages/shared` masih draft.
4. **Server-authoritative selalu**: jangan percaya koin/XP/inventory/hasil
   mancing dari client. Operasi ekonomi wajib validasi saldo/item di
   server, idempotency, dan audit log.
5. **Jangan commit**: `.env`, `dist/`, `node_modules/`, file database
   lokal, dan file HTML legacy original (lihat `.gitignore`).
6. **Workflow**: branch + Pull Request, jangan commit langsung ke `main`.
   Nama branch `feature/…`, `fix/…`, `docs/…`, `chore/…`, `refactor/…`.
   Commit message [Conventional Commits](https://www.conventionalcommits.org/):
   `feat:`, `fix:`, `docs:`, dst. Satu PR satu perubahan fokus, minta
   review minimal 1 orang, CI harus hijau.
7. **Status jujur**: laporkan hasil test apa adanya — PASS / FAIL /
   NOT TESTED. Jangan klaim fitur selesai tanpa bukti test, dan jangan
   mengarang fitur yang belum ada. Yang belum ada saat ini: wiring client
   ke API baru, migrasi data B2, register/login email (masih 501),
   wallet/Web3 (501).
8. **Kontrak dulu**: perubahan bentuk data web ↔ api dimulai dari
   `packages/shared`, lalu api dan web mengikuti. Build shared sebelum
   menjalankan/mengetes API di clone baru.

## Workflow kolaborasi

Ringkasan; versi lengkapnya di [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

- **Jangan commit langsung ke `main`.** Semua perubahan lewat branch + PR.
- Minta review minimal 1 orang lain, pastikan CI hijau sebelum merge.
- Commit message mengikuti Conventional Commits.

## File legacy original

Game ini awalnya satu file HTML besar (±9,6 MB). File original disimpan
lokal sebagai referensi dan **tidak di-commit** (pola `docs/legacy/*.html`
di `.gitignore`): ukurannya membengkakkan repo, tidak enak di-diff, dan
riwayat git permanen. Isinya sudah diekstrak ke `apps/web`. Kalau suatu
saat perlu dibagikan, pakai penyimpanan di luar git (release asset, cloud
storage, atau Git LFS).

## Lisensi

TODO: lisensi **belum ditentukan**. Jangan berasumsi proyek ini open
source atau bebas dipakai ulang. Keputusan lisensi ada di pemilik proyek —
tanyakan langsung ke pemilik sebelum menggunakan, menyalin, atau
mendistribusikan kode ini di luar tim.

## Dokumen lain

- [docs/BACKEND_BLUEPRINT.md](docs/BACKEND_BLUEPRINT.md) — blueprint backend, protokol, skema DB, roadmap B0–B6
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — arsitektur dan keputusan teknis
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — cara berkontribusi
- [docs/ROADMAP.md](docs/ROADMAP.md) — rencana pengembangan game
