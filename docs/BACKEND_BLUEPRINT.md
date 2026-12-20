# STRIKE HARBOR — Blueprint Backend

**Versi:** 19 Desember 2026 · **Status:** Keputusan #1 ACC pemilik 19 Des 2026 — migrasi ke Fastify. B0+B1 parity inti dikerjakan (lihat catatan implementasi di bawah).
**Pasangan dokumen:** Blueprint Game (konsep, core loop, dunia, ekonomi draft)
**Repo:** monorepo ini — `apps/web` (client), `apps/api` (backend), `packages/shared` (kontrak bersama)

Dokumen ini menjawab satu pertanyaan: backend Strike Harbor dibangun bagaimana,
bertahap dari yang sekarang live sampai siap Season 1. Ditulis praktis buat
kolaborasi dua orang, bukan teori. Semua yang ditandai **KEPUTUSAN TERBUKA**
butuh ACC pemilik sebelum dikerjakan (daftar lengkap di bagian 10).

> **Catatan implementasi B0+B1 (19 Des 2026):** keputusan #1 ACC migrasi Fastify; #2 auth WS pesan pertama; #3 nickname guest lama masuk lagi dengan token baru (nickname akun terdaftar ditolak); #4 SQLite dulu via `node:sqlite` bawaan Node ≥22.5 (tanpa native build); #5 session token opaque. B0 shared = 40 spesies/5 rod/5 bait/4 kapal dari data bundle asli. B1 = guest+session, save/load, inventory, shop, shared market, quest, leaderboard, WS join/move/chat/fishing roll server + pity, rate limit, audit log, idempotency operasi ekonomi. B2 sebagian (19 Des 2026): skrip migrasi `apps/api/scripts/migrate-python-save.mjs` (deteksi skema defensif, dry-run default, idempotent) + uji DB sintetis PASS; migrasi data asli NOT TESTED menunggu dump SQLite Python dari pemilik, cutover belum — detail `docs/MIGRATION_B2.md`. Belum parity: migrasi data asli + cutover (sisa B2), register/login email (B3), register/login email (B3) dan token/NFT/payout (B6) belum; auth wajib MetaMask + gerbang entry aktif atas keputusan pemilik 19 Des 2026 (semua pemain login wallet sign challenge, akun otomatis; 2 wallet owner bypass via env OWNER_WALLETS, non-owner wajib bayar $2+buffer 1,5% Robinhood Chain 4663 sebelum join WS/save/economy; default AUTH_REQUIRE_WALLET=true + gate aktif, beta lama guest hanya bila dimatikan eksplisit; sesi guest lama tanpa wallet ditolak).

---

## 1. Kondisi sekarang vs target

### 1.1 Yang live sekarang (beta)

- Server **Python stdlib satu port** di Altare Singapore: static file + REST +
  WebSocket dalam satu proses.
- Cap **80 player** bersamaan.
- Akun **guest dari nickname**, save di **SQLite** server.
- Sync posisi/karakter/kapal/fishing **10Hz**, global chat, shared market,
  shared quest.
- Anti-cheat dasar: cap koin/level, teleport reject.
- Auto-reconnect, fallback offline. START langsung online.

Kelebihannya: sudah terbukti jalan, pemain betulan sudah main, satu file
server gampang di-deploy. Kekurangannya: Python stdlib tanpa framework —
routing, validasi, dan WebSocket semua manual; makin besar fitur (ekonomi,
anti-cheat real-money), makin mahal dirawat dan makin gampang bocor.

### 1.2 Yang ada di repo ini (scaffold)

- `apps/api`: **Fastify 5 + @fastify/websocket + @fastify/cors + TypeScript**
  (Node ≥20). Sudah jalan: `GET /health`, gateway WebSocket `/ws`
  (welcome + ping/pong), envelope respons `{ success, data | error }`,
  error handler, graceful shutdown, konfigurasi env tervalidasi.
- Route lain masih **501 NOT_IMPLEMENTED**: `/auth/register`, `/auth/login`,
  `/auth/wallet`, `/auth/me`, `/players/me`, `/players/:id`, `/inventory`,
  `/inventory/catch`, `/inventory/:id/sell`, `DELETE /inventory/:id`,
  `/leaderboard`.
- `packages/shared`: tipe `Player`, `InventoryItem`, `FishSpecies`,
  `LeaderboardEntry`, event WS `ping`/`catch:attempt`/`welcome`/`pong`/
  `catch:result`/`error`, konstanta rarity. **Catatan:** angka rarity dan
  field-field ini masih placeholder generik dari scaffold, belum disamakan
  dengan data game asli (40 spesies, 5 rod, 5 bait, 4 tier kapal).
- `apps/api/src/db/repositories.ts`: interface repository
  (`PlayerRepository`, `InventoryRepository`, `LeaderboardRepository`),
  belum ada implementasi database. `DATABASE_URL` dan `JWT_SECRET` di
  `.env.example` masih placeholder.
- CI (`.github/workflows/ci.yml`): job api/shared/web, build
  `packages/shared` dulu sebelum typecheck api.

Jadi scaffold ini **belum menggantikan** server live. Dia fondasi kosong
dengan kontrak awal.

### 1.3 Rekomendasi: migrasi bertahap, parity dulu

**Rekomendasi: pindah ke Fastify (`apps/api`) secara bertahap, target
pertama parity — perilaku sama persis dengan server Python live — baru
fitur baru dibangun di atasnya. Server Python tetap melayani pemain sampai
Fastify terbukti setara.**

Alasan:

1. Client dan server satu bahasa (TypeScript) dan satu kontrak
   (`packages/shared`). Payload REST/WS tidak bisa drift diam-diam antara
   web dan api; typecheck CI menangkapnya.
2. Validasi input pakai JSON Schema bawaan Fastify — ini fondasi anti-cheat
   (bagian 6). Di Python stdlib semua validasi ditulis manual.
3. Ekonomi Season 1 dan anti-cheat real-money butuh transaksi database yang
   benar dan audit log. Itu jauh lebih aman dibangun di stack dengan ORM/
   migration dan testing yang matang daripada ditambal ke server stdlib.
4. Kolaborasi: teman yang baru masuk cukup belajar satu stack untuk web+api.

Risiko dan mitigasinya:

| Risiko | Mitigasi |
|---|---|
| Migrasi mengganggu beta yang sedang live | Python tetap live; Fastify jalan paralel di subdomain/port lain sampai parity terverifikasi; cutover sekali, terjadwal, dengan rollback = arahkan balik ke Python |
| Save pemain beta hilang saat pindah | Migrasi data SQLite Python → DB baru adalah langkah eksplisit di roadmap (bagian 9, tahap B2), diuji dengan salinan data asli sebelum cutover |
| Parity tidak pernah selesai karena fitur terus nambah di Python | Bekukan fitur backend baru di Python sejak keputusan diambil; Python hanya bugfix. Fitur baru (tutorial support, ekonomi) hanya di Fastify |
| Dua stack dirawat bersamaan terlalu lama | Parity dibatasi daftar fitur yang sudah live hari ini (bagian 3), bukan wishlist. Target parity selesai sebelum Season 1, bukan sebelum beta berikutnya |

Alternatif yang ditolak: tetap Python dan rapikan (framework FastAPI dsb.).
Itu valid kalau tim lebih nyaman Python, tapi membuang scaffold + kontrak
TypeScript yang sudah ada dan tetap memisahkan bahasa client/server.
**KEPUTUSAN TERBUKA #1: ACC migrasi ke Fastify, atau tetap Python.**

---

## 2. Arsitektur target

Satu proses Node menjalankan REST + WebSocket (seperti sekarang satu port di
Python — sederhana, cukup untuk cap ratusan player). Static file web boleh
dari proses yang sama atau hosting statis terpisah; yang penting origin API
jelas untuk CORS.

```
┌──────────────────────────────────────────────────────────────┐
│ Pemain (browser HP landscape / PC)                            │
│ apps/web — Three.js, render, input, prediksi lokal            │
└──────────────┬───────────────────────────┬───────────────────┘
               │ HTTPS REST                │ WSS /ws
               │ (auth, save, market,      │ (sync 10Hz, chat,
               │  leaderboard, quest)      │  fishing state)
               ▼                           ▼
┌──────────────────────────────────────────────────────────────┐
│ apps/api — Fastify (satu proses)                              │
│                                                               │
│  routes/      REST handler tipis: validasi schema → service   │
│  ws/          gateway: auth koneksi, presence, broadcast,     │
│               rate limit per socket                           │
│  services/    logika game server-side: catch roll, ekonomi,   │
│               quest, market, anti-cheat                       │
│  db/          repository (interface di repositories.ts)       │
│  game state   in-memory: siapa online, posisi terakhir,       │
│               shared quest progress, market snapshot          │
└──────────────────────────┬───────────────────────────────────┘
                           │ SQL (transaksi untuk ekonomi)
                           ▼
┌──────────────────────────────────────────────────────────────┐
│ Database — SQLite (awal) → Postgres (saat kriteria terpenuhi) │
│ players, saves, inventory, market, quests, audit log          │
└──────────────────────────────────────────────────────────────┘

packages/shared — tipe + konstanta + skema payload, dipakai web & api.
Tidak ada secret, tidak ada logika server, tidak ada DOM/Node API.
```

Batas tanggung jawab (selaras `docs/ARCHITECTURE.md`):

| Modul | Tanggung jawab | Tidak boleh |
|---|---|---|
| `apps/web` | Render, input, animasi, prediksi tampilan, kirim intent pemain | Memutuskan hasil catch/koin/XP; menyimpan progres otoritatif; berisi secret |
| `apps/api` | Auth, save, inventory, market, quest, leaderboard, catch roll, anti-cheat, broadcast | Kode UI/render; percaya angka dari client |
| `packages/shared` | Kontrak: tipe payload REST/WS, konstanta game (spesies, rarity, harga dasar), util murni | Secret, query DB, logika yang hanya server boleh tahu (mis. seed RNG) |

Prinsip yang mengikat semua bagian di bawah: **client mengirim intent
("saya cast di spot ini", "saya jual ikan #123"), server memutuskan hasil
dan membalas state baru.** Client tidak pernah mengirim "koin saya sekarang
sekian".

Game state in-memory vs database: posisi dan presence itu ephemeral —
simpan di memori proses, hilang saat restart tidak apa-apa (pemain
reconnect). Yang menyangkut progres dan ekonomi (save, inventory, koin,
market listing, quest progress, audit) wajib di database dan transaksional.

---

## 3. Protokol

Konvensi yang sudah ada di scaffold dan dipertahankan:

- Envelope REST: `{ "success": true, "data": ... }` atau
  `{ "success": false, "error": { "code": "...", "message": "..." } }`.
- Pesan WS: JSON `{ "type": "...", "payload": { ... } }`.
- Semua payload didefinisikan sebagai tipe di `packages/shared`; menambah
  endpoint/event = menambah tipe di shared dulu.
- Auth: header `Authorization: Bearer <session-token>` untuk REST;
  token yang sama saat membuka WS (query `?token=` atau pesan `auth`
  pertama — **KEPUTUSAN TERBUKA #2**, query lebih simpel, pesan pertama
  lebih bersih dari log URL).

### 3.1 Endpoint REST

Yang sudah ada di scaffold ditandai ✓ (masih 501 kecuali health).

| Method & path | Fungsi | Payload / respons ringkas |
|---|---|---|
| `GET /health` ✓ | Health check | `{ status, version, uptime }` — sudah jalan |
| `POST /auth/guest` | Masuk sebagai guest (parity perilaku live) | `{ nickname }` → `{ token, player }`. Nickname unik case-insensitive; kalau sudah dipakai dan belum di-claim, tolak atau beri suffix — **KEPUTUSAN TERBUKA #3** |
| `POST /auth/register` ✓ | Upgrade guest → akun email/password | `{ email, password }` (dengan token guest) → `{ token, player }`, progres guest terbawa |
| `POST /auth/login` ✓ | Login akun | `{ email, password }` → `{ token, player }` |
| `POST /auth/wallet` ✓ | Hubungkan wallet (masa depan, bagian 7) | Belum dibangun; route placeholder saja |
| `GET /auth/me` ✓ | Profil sesi | → `{ player }` |
| `GET /players/me` ✓ | Save lengkap pemain | → `{ player, save }` (level, XP, koin, rod/bait/kapal terpilih, energi, fishdex, tutorial step) |
| `PATCH /players/me` ✓ | Ubah yang kosmetik saja | `{ characterId?, displayName? }` — bukan koin/XP/level |
| `GET /players/:id` ✓ | Profil publik pemain lain | → `{ username, level, characterId }` saja, tanpa save |
| `POST /save` | Simpan progres berkala | Client kirim state yang boleh client-owned (posisi terakhir, pengaturan); field ekonomi diabaikan server. Respons: save versi server |
| `GET /inventory` ✓ | Daftar ikan/item | Query `limit/offset` → `Paginated<InventoryItem>` |
| `POST /inventory/catch` ✓ | Klaim hasil mancing | **Bentuk final:** bukan client yang menentukan ikan — lihat event WS `fishing:hook`/`fishing:land` di 3.2. Endpoint ini hanya fallback offline, dan hasilnya tetap di-roll server |
| `POST /inventory/:id/sell` ✓ | Jual ikan ke market NPC | `{}` → `{ coins, balance }`; harga dihitung server dari spesies+berat |
| `DELETE /inventory/:id` ✓ | Buang/cook ikan | `{ action: "discard" \| "cook" }` → `{ energy? }` |
| `POST /shop/buy` | Beli rod/bait/kapal | `{ itemId }` → `{ balance, owned }`; harga & syarat level dicek server |
| `GET /market` | Shared market: listing aktif | → `{ listings: [...] }` |
| `POST /market/list` | Pasang listing | `{ inventoryItemId, price }` → listing; ikan keluar dari inventory dalam transaksi yang sama |
| `POST /market/:id/buy` | Beli listing pemain lain | → `{ balance }`; transaksi atomik, listing yang sudah terjual = 409 |
| `GET /leaderboard` ✓ | Peringkat | Query `limit/offset/metric` → `Paginated<LeaderboardEntry>` + posisi pemain sendiri |
| `GET /quests` | Quest harian + shared quest | → `{ daily: [...], shared: {...} }` |
| `POST /quests/:id/claim` | Klaim reward quest | Server verifikasi progress; reward masuk sekali (idempotent) |

Catatan parity: daftar ini memetakan fitur live (guest, save, market, quest,
chat lewat WS) ke route scaffold yang sudah ada, ditambah `shop` dan `save`
yang memang dibutuhkan core loop. Endpoint di luar daftar ini tidak dibuat
sebelum ada kebutuhan gameplay-nya.

Idempotency: operasi ekonomi (`sell`, `shop/buy`, `market/:id/buy`,
`quests/:id/claim`) menerima header `Idempotency-Key` dari client; request
ulang dengan key sama mengembalikan hasil pertama, bukan transaksi kedua.
Ini wajib sebelum real-money, murah dibangun sejak awal.

### 3.2 Event WebSocket

Client → server:

| Type | Payload | Keterangan |
|---|---|---|
| `ping` ✓ | `{ ts }` | Sudah jalan, dibalas `pong` |
| `auth` | `{ token }` | Kalau auth WS pakai pesan pertama (keputusan #2) |
| `join` | `{ characterId }` | Masuk dunia setelah auth; server balas snapshot pemain lain |
| `move` | `{ pos: [x,y,z], rotY, state }` | Sync 10Hz; `state`: idle/walk/boat/fishing. Server validasi kecepatan (bagian 6) |
| `fishing:cast` | `{ spotId, power }` | Server catat waktu cast + spot; mulai timer bite server-side |
| `fishing:hook` | `{}` | Server nilai timing hook terhadap jadwal bite-nya; di luar jendela = ikan lepas |
| `fishing:land` | `{}` | Selesai reel; **server roll spesies/berat/rarity** (pity counter server-side), masukkan inventory, balas hasil |
| `chat:send` | `{ text }` | Global chat; rate limit + filter kata + panjang maks |
| `emote` | `{ emoteId }` | Kosmetik, rate limit longgar |

Server → client:

| Type | Payload | Keterangan |
|---|---|---|
| `welcome` ✓ | `{ serverTime }` | Sudah jalan saat connect |
| `pong` ✓ | `{ ts }` | Balasan ping |
| `world:snapshot` | `{ players: [...] }` | Saat join: siapa saja online + posisi/karakter/kapal |
| `player:join` / `player:leave` | `{ player }` / `{ playerId }` | Presence |
| `player:move` | `{ playerId, pos, rotY, state }` | Broadcast sync 10Hz, hanya pemain dalam radius relevan (interest management sederhana: satu pulau yang sama dulu) |
| `fishing:state` | `{ playerId, phase }` | Pemain lain sedang cast/hook/reel — buat animasi remote |
| `catch:result` ✓ (tipe ada) | `{ item }` | Hasil roll server untuk pemain itu sendiri |
| `catch:broadcast` | `{ username, speciesId, rarity }` | Hanya Rare ke atas, biar tidak spam |
| `chat:message` | `{ username, text, ts }` | Global chat |
| `market:update` | `{ listings }` atau delta | Shared market berubah |
| `quest:update` | `{ shared: {...} }` | Progress shared quest |
| `error` ✓ | `{ code, message }` | Sudah jalan |

Contoh pesan:

```json
{ "type": "move", "payload": { "pos": [12.5, 0, -40.2], "rotY": 1.57, "state": "walk" } }
```

```json
{ "type": "catch:result",
  "payload": { "item": { "id": "inv_01J...", "speciesId": "koi",
                         "rarity": "epic", "weightKg": 4.2, "value": 850,
                         "caughtAt": "2026-12-19T12:00:00.000Z" } } }
```

Kenapa fishing lewat WS bukan REST: timing hook dan reel itu realtime dan
server harus memegang jadwal bite supaya hasil tidak bisa dimanipulasi
client. REST dipakai untuk hal yang tidak sensitif waktu (market, shop,
leaderboard).

Cap dan backpressure: cap 80 player dipertahankan di awal (naik setelah
load test). Pesan `move` di atas 10Hz per socket di-drop. Socket yang tidak
mengirim apa pun >60 detik diputus (heartbeat ping/pong server-side).

---

## 4. Skema database

Tabel inti. Nama kolom mengikuti tipe di `packages/shared` sebisa mungkin
supaya mapping repository lurus.

```sql
players
  id            TEXT PK          -- ulid/uuid
  username      TEXT UNIQUE      -- nickname, unik case-insensitive
  email         TEXT UNIQUE NULL -- null selama masih guest
  password_hash TEXT NULL        -- argon2/bcrypt, null selama guest
  wallet_address TEXT UNIQUE NULL-- masa depan (bagian 7), belum dipakai
  character_id  TEXT             -- 1 dari 6 karakter
  level         INTEGER
  xp            INTEGER
  coins         INTEGER          -- saldo otoritatif, hanya berubah via transaksi
  energy        INTEGER
  pity_counter  INTEGER          -- hook sejak Rare+ terakhir (server-side)
  tutorial_step INTEGER          -- 0 = belum, untuk tutorial 60 detik
  created_at    TIMESTAMP
  updated_at    TIMESTAMP
  last_seen_at  TIMESTAMP

player_gear                      -- rod/bait/kapal yang dimiliki & terpilih
  player_id     TEXT FK -> players
  item_id       TEXT             -- mis. rod_golden_fly, boat_tier3
  equipped      BOOLEAN
  PK (player_id, item_id)

inventory_items
  id            TEXT PK
  player_id     TEXT FK -> players
  species_id    TEXT             -- kunci ke data spesies di shared
  rarity        TEXT
  weight_kg     REAL
  value         INTEGER          -- nilai jual hasil hitungan server saat catch
  caught_at     TIMESTAMP
  -- indeks: (player_id, caught_at)

fishdex                          -- spesies yang pernah ditangkap per pemain
  player_id     TEXT FK
  species_id    TEXT
  first_caught_at TIMESTAMP
  best_weight_kg  REAL
  catch_count     INTEGER
  PK (player_id, species_id)

market_listings
  id            TEXT PK
  seller_id     TEXT FK -> players
  inventory_item_id TEXT         -- ikan berpindah ke listing, bukan dobel
  species_id    TEXT             -- denormalisasi buat tampilan listing
  weight_kg     REAL
  price         INTEGER
  status        TEXT             -- active | sold | cancelled | expired
  created_at    TIMESTAMP
  sold_at       TIMESTAMP NULL
  buyer_id      TEXT NULL FK
  -- indeks: (status, created_at)

quests
  id            TEXT PK
  kind          TEXT             -- daily | shared
  definition    JSON             -- target: species/rarity/jumlah, reward
  starts_at     TIMESTAMP
  ends_at       TIMESTAMP

quest_progress
  quest_id      TEXT FK
  player_id     TEXT FK NULL     -- null untuk progress shared bersama
  progress      INTEGER
  claimed_at    TIMESTAMP NULL   -- klaim sekali saja
  PK (quest_id, player_id)

sessions
  token_hash    TEXT PK          -- simpan hash, bukan token mentah
  player_id     TEXT FK
  expires_at    TIMESTAMP
  created_at    TIMESTAMP

audit_log                        -- wajib sebelum real-money, murah dari awal
  id            INTEGER PK AUTOINCREMENT
  player_id     TEXT
  action        TEXT             -- sell | buy | market_buy | quest_claim | catch
  delta_coins   INTEGER
  detail        JSON
  created_at    TIMESTAMP
```

Chat tidak disimpan permanen di awal (broadcast saja, seperti live
sekarang). Kalau nanti butuh moderasi/history, tambah tabel `chat_messages`
dengan retensi pendek.

### SQLite vs Postgres

Mulai **SQLite** — sama seperti live sekarang, satu file, backup gampang,
cukup untuk cap 80 player dan beban tulis game ini (save berkala, transaksi
market sesekali). Akses lewat repository interface yang sudah ada, jadi
pindah DB tidak menyentuh route/service.

Pindah ke **Postgres** kalau salah satu terpenuhi:

1. Lebih dari satu proses/instance API harus jalan (SQLite file tidak aman
   ditulis banyak proses).
2. Tulis bersamaan mulai antre terasa: error `database is locked` muncul di
   log, atau p95 endpoint ekonomi >300ms karena lock.
3. Butuh query analitik/leaderboard berat yang mengganggu tulis.
4. Season real-money dimulai dan butuh jaminan transaksi + backup
   point-in-time kelas produksi.

Pilihan akses data (Drizzle vs Prisma vs query manual) mengikuti rekomendasi
di `apps/api/src/db/README.md`: Drizzle ORM sebagai kandidat utama.
**KEPUTUSAN TERBUKA #4: SQLite dulu (rekomendasi) atau langsung Postgres.**

---

## 5. Auth & session

Sekarang: guest dari nickname, tanpa password. Itu dipertahankan untuk
parity — gesekan masuk harus tetap nol (START langsung online).

Target bertahap:

1. **Guest + session token.** `POST /auth/guest { nickname }` membuat/
   mengambil pemain guest dan mengembalikan token sesi acak (32+ byte).
   Server simpan hash token di tabel `sessions`, expiry 30 hari, bisa
   di-revoke. Client simpan token di localStorage. Nickname yang sudah
   di-claim akun terdaftar tidak bisa dipakai guest.
2. **Upgrade akun (opsional, tidak memaksa).** Pemain guest bisa
   `POST /auth/register` dengan email+password; baris `players` yang sama
   diisi email+hash, progres tidak hilang. Insentif upgrade: save aman
   lintas device, dan nanti syarat ikut Season/market real-money.
3. **Wallet (masa depan).** `POST /auth/wallet` menghubungkan alamat wallet
   ke akun yang sudah login (tanda tangan pesan), bukan sebagai satu-satunya
   auth. Detail di bagian 7, belum dibangun.

Keamanan dasar sejak awal:

- Password di-hash argon2id (atau bcrypt), tidak pernah plaintext/log.
- Rate limit: auth endpoint ketat (mis. 10/menit/IP), REST umum
  120/menit/token, chat 1 pesan/2 detik, `move` di-drop di atas 10Hz.
- CORS hanya origin web resmi (env `CORS_ORIGIN`, sudah ada di scaffold).
- Token tidak pernah masuk log; `JWT_SECRET` placeholder di scaffold hanya
  dipakai kalau memilih JWT — session token opaque di tabel `sessions`
  lebih simpel dan bisa di-revoke, itu rekomendasi untuk skala ini.
  **KEPUTUSAN TERBUKA #5: session opaque (rekomendasi) vs JWT.**

Risiko guest yang diterima sadar: siapa pun yang tahu nickname + token
hilang = progres hilang / bisa diambil orang. Itu harga gesekan nol di beta;
upgrade akun adalah jalan keluarnya, dan sebelum real-money akun terdaftar
wajib untuk fitur ekonomi (bagian 6).

---

## 6. Anti-cheat & validasi server

Prinsip: **server-authoritative untuk semua yang bernilai** — koin, XP,
level, inventory, hasil catch, harga, reward quest. Client hanya intent
dan tampilan.

### Level beta (parity + fondasi, kerjakan saat migrasi)

- Semua input divalidasi JSON Schema (tipe, rentang, panjang string);
  payload di luar skema ditolak, bukan dibersihkan diam-diam.
- Catch di-roll server: spesies, berat, rarity, pity counter, luck dari
  bait yang ter-equip menurut data server — bukan klaim client.
- Jadwal bite dipegang server; `fishing:hook` terlalu cepat/lambat dari
  jendela = lepas. Cast beruntun tanpa jeda masuk akal ditolak.
- Gerakan: kecepatan maksimum per state (jalan/kapal); lompatan posisi
  (teleport) ditolak dan posisi dikoreksi ke posisi valid terakhir —
  parity dengan teleport reject yang live. Spawn kapal hanya di laut
  terbuka dicek server.
- Ekonomi: harga beli/jual dari tabel server; saldo tidak bisa negatif;
  transaksi market atomik (ikan dan koin berpindah dalam satu transaksi
  DB); cap koin/level seperti live dipertahankan sebagai pagar terakhir.
- Energi dan cooldown (windmill rest 3 menit) dihitung dari timestamp
  server.
- Rate limit per endpoint/event (bagian 5) + cap koneksi per IP.

### Wajib sebelum real-money Season 1 (tidak boleh ditawar)

- Semua di atas, plus:
- Audit log lengkap setiap perubahan koin/item (`audit_log`), bisa
  direkonstruksi: saldo pemain = jumlah delta di log.
- Idempotency-Key di semua operasi ekonomi (bagian 3.1).
- Akun terdaftar (bukan guest) wajib untuk entry Season, market, dan
  redemption; guest hanya main gratis.
- Capped season pool + daily redemption cap ditegakkan server dalam
  transaksi, bukan sekadar aturan di dokumen ekonomi.
- Deteksi pola: catch rate, koin/jam, dan XP/jam di luar distribusi wajar
  masuk antrean review; akun multi dari IP/device sama untuk farming
  dibatasi.
- Backup teruji + restore drill sebelum uang masuk (bagian 8).
- Review keamanan terpisah (auth, session, injection, race condition di
  market) sebelum Season dibuka.

Yang **tidak** dikejar: anti-cheat kelas FPS (aimbot dsb.) tidak relevan;
gerakan client tetap dipercaya dalam batas kecepatan karena game ini
kooperatif/santai. Fokusnya integritas ekonomi, bukan presisi posisi.

---

## 7. Ekonomi / Web3 boundary

Sesuai blueprint game: **token/NFT/payout belum dibangun, menunggu
persetujuan pemilik.** Backend tidak membangun apa pun dari daftar ini
sekarang:

- Token, NFT mint/transfer, payout/redemption uang asli.
- Entry fee Season 1, pool, dan redemption cap sebagai fitur hidup
  (angkanya pun masih draft).
- Pulau NFT holder dan gate wallet-nya.

Yang disiapkan sekarang hanya **titik integrasi**, supaya nanti tidak
bongkar fondasi:

- Kolom `players.wallet_address` (nullable, unik) dan route placeholder
  `POST /auth/wallet` yang sudah ada di scaffold.
- `audit_log` dan idempotency sejak awal — prasyarat ekonomi apa pun.
- Pemisahan tegas: koin in-game adalah soft currency di database; tidak ada
  jalur kode yang mengubah koin jadi aset on-chain sebelum keputusan
  pemilik + revisi ekonomi dikunci.

Urutan yang benar menurut roadmap game: kunci ekonomi → anti-cheat
real-money → baru keputusan NFT/Web3. Backend mengikuti urutan itu, tidak
mendahului.

---

## 8. Deployment & operasi

### Sekarang

Altare Singapore, server Python, satu port, domain
`strike-harbor.go.altare.global`. Domain sendiri (`strikeharbor.online`)
belum dibeli.

### Target

- Satu proses Node (`apps/api`) di belakang reverse proxy TLS (Caddy/Nginx)
  atau platform yang menyediakan HTTPS+WSS. Web statis boleh satu origin
  dengan API (paling simpel untuk CORS/cookie) atau terpisah.
- Hosting: tetap Altare selama cukup; opsi VPS Contabo SG
  (€5.76/bln, 4 vCPU/8GB) dari roadmap game kalau player naik atau butuh
  kontrol penuh (proses manager, backup, log). **KEPUTUSAN TERBUKA #6:
  kapan pindah hosting.**
- Proses dijaga tetap hidup (systemd/pm2), restart otomatis, graceful
  shutdown sudah ada di scaffold (`SIGINT`/`SIGTERM`).
- Cutover migrasi: Fastify jalan paralel → verifikasi parity + migrasi data
  → alihkan domain → Python standby sebagai rollback selama masa
  pengamatan → Python dimatikan.

### Env vars (sudah ada di `.env.example`, dilengkapi saat implementasi)

```
PORT, HOST                 # listen
CORS_ORIGIN                # origin web resmi, pisah koma
DATABASE_URL               # path file SQLite / URL Postgres
SESSION_SECRET             # tanda tangan/hash token sesi (ganti JWT_SECRET
                           # placeholder bila pilih session opaque)
APP_VERSION                # dilaporkan /health
NODE_ENV
MAX_PLAYERS=80             # cap, naik setelah load test
```

Secret hanya di env server, tidak pernah di repo/client/shared.

### Backup, logging, monitoring

- SQLite: backup file berkala (mis. tiap jam, retensi 7 hari) pakai
  `VACUUM INTO`/`.backup` agar konsisten, simpan di luar mesin yang sama.
  Restore diuji, bukan cuma backup dibuat.
- Log terstruktur JSON (Fastify logger sudah aktif): request, koneksi WS,
  error, penolakan anti-cheat. Token/password tidak masuk log.
- `GET /health` untuk uptime check eksternal; alert sederhana kalau down
  >2 menit atau error 5xx melonjak.
- Metrik minimum yang dipantau manual: player online, p95 latensi REST,
  pesan WS/detik, ukuran DB. Belum perlu stack monitoring berat.

### CI

Yang sudah ada dipertahankan: `.github/workflows/ci.yml` build
`packages/shared` dulu, lalu typecheck/build api dan web. Tambahan
bertahap seiring kode nyata: test unit service ekonomi/catch, test integrasi
endpoint dengan DB sementara, load test WS meniru 40–80 client (selaras QA
multiplayer 16 test / load 40 client di blueprint game).

---

## 9. Roadmap backend bertahap

Selaras roadmap game: tutorial → kunci ekonomi → anti-cheat real-money →
NFT island → domain/VPS. Backend tidak mendahului keputusan game.

### B0 — Keputusan & kontrak (sebelum kode)

- ACC keputusan terbuka #1 (migrasi Fastify) dan #4 (SQLite dulu).
- Samakan `packages/shared` dengan data game asli: 40 spesies, rarity,
  5 rod, 5 bait, 4 tier kapal, harga dasar — ganti placeholder scaffold.
- **Selesai bila:** shared mencerminkan game live dan typecheck CI hijau.

### B1 — Parity inti

- DB SQLite + repository nyata; `POST /auth/guest`, session token.
- Save/load pemain, inventory, shop buy/sell, leaderboard.
- WS: auth, join/snapshot/presence, move sync 10Hz + validasi kecepatan,
  fishing cast/hook/land dengan roll server, chat, market, shared quest.
- Rate limit dasar, audit log untuk operasi ekonomi.
- **Selesai bila:** checklist fitur live (guest, save, sync, chat, market,
  quest, anti-cheat dasar) lulus di Fastify dengan client yang sama,
  load test 40 client stabil.

### B2 — Migrasi data & cutover

- Skrip migrasi SQLite Python → DB baru: **siap + uji sintetis PASS**
  (19 Des 2026, `docs/MIGRATION_B2.md`); uji dengan salinan data beta asli
  **belum** — menunggu dump dari pemilik, format tabel asli belum diketahui.
- Jalan paralel, cutover domain terjadwal, Python standby rollback.
- **Selesai bila:** pemain beta login dan menemukan progresnya utuh;
  seminggu tanpa rollback.

### B3 — Dukung tutorial & akun

- `tutorial_step` di save + endpoint/event objective tracker (satu target
  aktif) untuk tutorial 60 detik roadmap game.
- Upgrade akun email/password, reset password.
- **Selesai bila:** pemain baru menyelesaikan tutorial dengan progres
  tersimpan server; guest bisa upgrade tanpa kehilangan apa pun.

### B4 — Ekonomi dikunci (setelah revisi ekonomi game ACC)

- Terapkan angka final: harga rod/kapal/bait, nilai ikan per rarity,
  anti-farm XP/koin, simulasi keberlanjutan.
- Idempotency-Key penuh, audit log terverifikasi rekonstruksi saldo.
- **Selesai bila:** simulasi + test menunjukkan ekonomi tidak bisa
  di-farm di luar batas desain.

### B5 — Anti-cheat real-money (gerbang Season 1)

- Semua butir "wajib sebelum real-money" di bagian 6.
- Akun terdaftar wajib untuk fitur ekonomi Season; capped pool + daily
  redemption cap ditegakkan server (bila Season disetujui pemilik).
- Backup/restore drill, review keamanan.
- **Selesai bila:** checklist bagian 6 lulus semua; tanpa itu Season
  tidak dibuka.

### B6 — Web3 / NFT island (hanya setelah keputusan pemilik)

- Hubungkan wallet, gate pulau NFT holder, kosmetik/prestige
  (bukan pay-to-win, sesuai blueprint game).
- **Selesai bila:** ditentukan saat keputusan NFT diambil; tidak
  dirancang detail sebelum itu.

Domain sendiri + VPS (roadmap game #5) bisa jalan kapan pun player naik,
tidak menghalangi B1–B3.

---

## 10. Keputusan terbuka untuk pemilik

1. ~~Migrasi ke Fastify atau tetap Python?~~ **ACC 19 Des 2026: migrasi bertahap, parity dulu.**
2. **Auth WebSocket:** token di query URL (simpel) atau pesan `auth`
   pertama (bersih dari log)?
3. **Nickname guest bentrok:** tolak, atau beri suffix otomatis?
4. **Database:** SQLite dulu lalu Postgres saat kriteria terpenuhi
   (rekomendasi), atau langsung Postgres?
5. **Session:** token opaque tersimpan di DB (rekomendasi, bisa revoke)
   atau JWT?
6. **Hosting:** tetap Altare sampai kapan; pemicu pindah ke VPS Contabo?
7. **Cap player:** tetap 80 sampai load test, atau target naik ke berapa
   untuk Season 1?

Keputusan ekonomi, token/NFT, dan payout **bukan** bagian dokumen ini —
tetap menunggu persetujuan pemilik sesuai blueprint game.
