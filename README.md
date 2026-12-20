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
| `apps/web` | Frontend Vite + JS vanilla (Three.js), hasil ekstraksi legacy. **Layer network ke API Fastify sudah wiring** (`src/net/`: login wajib MetaMask + gerbang entry sebelum START, save/load, WS presence/move/chat) — tapi bundle legacy masih bicara protokol Python lama secara internal, jadi multiplayer/save di dalam game belum pindah (batasnya di bagian "Wiring client ke API Fastify"). Game live masih memakai server Python. |
| `apps/api` | **B1 parity inti selesai**: Fastify + WebSocket + SQLite (`node:sqlite`, Node ≥22.5). Login wallet MetaMask (challenge + signature, akun otomatis) + session token opaque, guest hanya beta lama (`AUTH_REQUIRE_WALLET=false`), save/load, inventory, shop buy/sell, shared market, quest harian+shared, leaderboard, WS join/presence, move sync ~10Hz + teleport reject, fishing roll di server + pity, chat global, rate limit, audit log, idempotency operasi ekonomi. |
| `packages/shared` | **B0 selesai**: data game asli 40 spesies (38 + Boss Megalodon/Giant Squid), 5 rod, 5 bait, 4 tier kapal, 6 karakter + kontrak REST/WS. Harga masih **DRAFT**, belum dikunci. |
| Database | SQLite, file default `apps/api/data/strike-harbor.db` (gitignored) |
| Test | `npm test` di `apps/api`: **27/27 PASS** (10 parity B1 + 5 auth wajib MetaMask/entry + 4 migrasi B2 sintetis + 8 wallet/entry quote $2). Load ringan 40 client WS × move 10Hz tanpa error (80 client belum dites). E2E layer network web (`npm run test:net` di `apps/web`, melawan API lokal mode wajib + mock MetaMask): **11/11 PASS** (guest ditolak, login wallet, unpaid ditolak WS). |
| Migrasi data | **B2 sebagian**: skrip migrasi `apps/api/scripts/migrate-python-save.mjs` siap + uji data **sintetis** PASS; migrasi data asli **NOT TESTED** menunggu dump SQLite dari server Python, cutover belum dilakukan. Lihat [docs/MIGRATION_B2.md](docs/MIGRATION_B2.md). |
| Wallet / entry | **Auth wajib MetaMask + gerbang entry aktif** (keputusan pemilik 19 Des 2026): semua pemain wajib connect MetaMask + sign challenge (akun berbasis wallet dibuat otomatis, nickname/karakter tersimpan; guest nickname ditolak), **2 wallet owner bypass bayar** (env `OWNER_WALLETS`), non-owner wajib bayar entry Season **$2 + buffer slippage 1,5% mengikuti harga ETH terkini** (quote 120 detik, Robinhood Chain 4663, penerima terima bersih minimal $2, gas terpisah) sebelum join WS/save/economy. Default `AUTH_REQUIRE_WALLET=true` + gate aktif; beta lama hanya bila dimatikan eksplisit. Token/NFT/payout tetap **belum dibangun**. Detail bagian "Auth wajib MetaMask + entry gate". |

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
- **REST** untuk auth wallet MetaMask, save/load, inventory, shop, market, quest,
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
- Client web diarahkan ke API Fastify lewat layer `apps/web/src/net/`
  (default `http://localhost:3001`). Mode wajib MetaMask (default):
  isi `OWNER_WALLETS` + `ENTRY_RECIPIENT` di `apps/api/.env` sebelum
  jalan; overlay login memblokir START sampai wallet + entry lolos,
  API mati = game tidak mulai. Batas wiring bundle dibaca di bagian
  "Wiring client ke API Fastify".

## Test

```bash
cd packages/shared && npm run build   # bila belum
cd ../../apps/api
npm test
```

Test mencakup health, auth wajib MetaMask (guest ditolak, wallet baru/lama, unpaid ditolak, owner bypass, paid lolos), save/load anti-cheat, validasi shop,
catch + sell + idempotency, market antar pemain, leaderboard/quest, pity,
WebSocket join/move/chat/teleport + fishing penuh, dan wallet/entry
(keccak + recovery EIP-191, link/bentrok/unlink, owner bypass, non-owner
unpaid + WS join ditolak, pembayaran terverifikasi via RPC mock).

## Wiring client ke API Fastify

Layer network bersih ada di `apps/web/src/net/`:

- `config.js` — konfigurasi dari env Vite `VITE_API_URL` / `VITE_WS_URL`
  (contoh: `apps/web/.env.example`, salin jadi `.env`). Tanpa env:
  hostname localhost → `http://localhost:3001` + `ws://localhost:3001/ws`
  (port mengikuti `apps/api/.env.example`); hostname lain → same-origin.
  Ingat `CORS_ORIGIN` di API harus memuat origin web (default API
  `http://localhost:5173` = Vite dev; Vite preview `:4173` perlu
  ditambahkan sendiri).
- `api-client.js` — `authConfig()`, `loginWithWallet()` (connect
  MetaMask + sign challenge, session token opaque di localStorage key
  `strikeHarbor.sessionToken`), `guestAuth()`/`ensureSession()` hanya
  beta lama, `me()`,
  `loadSave()` (`GET /players/me`), `saveGame()` (`POST /save`, hanya
  `characterId`/`tutorialStep` — koin/XP/level server-authoritative),
  `getMarket/getQuests/getLeaderboard/getInventory/shopBuy`, dan WS:
  `connectWs()` (auth pesan pertama → join → snapshot), `sendMove()`
  throttled ~10Hz, `sendChat()`, intent fishing, event
  presence/move/chat/market/quest, auto-reconnect backoff, status
  online/offline. Tidak menyentuh DOM, jadi bisa diimpor di Node.
- `adapter.js` — titik integrasi minimal yang dimuat `index.html` sebelum
  bundle: mode wajib login wallet memakai nickname + karakter dari save
  lokal `fishingBattleV1`, loadSave, connect WS, save berkala 30 detik,
  event server diteruskan sebagai CustomEvent
  `strike-harbor:chat/:presence/:move/:market/:quest/:net-status`, API
  diekspos di `window.StrikeHarborNet`. **Tanpa fallback offline di mode
  wajib:** belum login/entry belum lolos = START ditahan overlay
  `wallet-ui.js`. Fallback offline hanya beta lama.

**Batas integrasi (jujur):** bundle legacy `game.bundle.js` masih bicara
protokol server Python lama secara internal dan tertutup — fetch
`/api/register|login|save`, WS `/ws?token=...` dengan pesan
`{t:"state"|"chat"}`, state game dan remote player tidak diekspos (hanya
`window.__mp`/`__mpAutoStart`). Jadi wiring ini **belum** menggantikan
multiplayer/save/chat di dalam game: posisi pemain lokal belum terkirim
ke API baru, remote player dari API baru belum dirender bundle, chat UI
bundle belum terhubung, dan progres ekonomi bundle (koin/ikan lokal)
belum tersinkron ke server (memang tidak boleh dipercaya dari client).
Hook yang masih perlu di bundle untuk wiring penuh: (1) ganti blok MP
internal bundle memakai `window.StrikeHarborNet` (kirim `sendMove` dari
loop posisi, render presence dari event `strike-harbor:presence/:move`),
(2) chat UI kirim/terima lewat `sendChat` + event `strike-harbor:chat`,
(3) hasil fishing/shop/market/quest di UI memakai intent + respons
server, bukan roll lokal. Sampai itu dikerjakan, cutover B2 belum bisa
mengandalkan client ini untuk multiplayer.

Verifikasi wiring (19 Desember 2026, lokal): build `packages/shared` +
typecheck shared/api hijau, `npm test` api hijau, E2E headless layer
network yang sama melawan API Fastify mode wajib (DB temp, mock
MetaMask) 11/11 — guest ditolak → login wallet → save → load → WS
auth/join/move/chat client kedua → non-owner unpaid ditolak WS →
API mati = error bersih;
`vite build` + preview HTTP 200. **NOT TESTED:** wiring di browser
sungguhan (klik START, render game) dan perilaku di HP.

## Auth wajib MetaMask + entry gate

Alur: overlay **Login MetaMask untuk main** memblokir layar sebelum
START. Pemain klik **Connect MetaMask**, wallet (`window.ethereum`)
minta akun lalu `personal_sign` challenge dari server; server
memverifikasi signature EIP-191 (keccak + recovery secp256k1, tanpa
dependency baru) dan membuat akun berbasis wallet otomatis bila
wallet baru (nickname + karakter pilihan pemain tersimpan), atau
masuk ke akun lama wallet itu dengan progres yang sama. Game tidak
mulai sebelum auth + entry lolos: owner bypass, non-owner bayar
entry dulu (tombol **Bayar Entry** di overlay), status tampil jelas
(owner bypass / lunas / menunggu verifikasi / belum bayar). MetaMask
tidak ada / user menolak connect-sign / salah network ditampilkan
sebagai pesan jelas; pembayaran switch/add Robinhood Chain 4663.
Sesi guest lama tanpa wallet ditolak WS/save/economy — pemain lama
harus connect wallet (link lewat sesi lama tetap bisa, lalu login
wallet masuk ke progres yang sama). Unlink wallet dimatikan di mode
wajib. Beta lama (guest + connect opsional) hanya bila server
`AUTH_REQUIRE_WALLET=false` dan `ENTRY_GATE_ENABLED=false` eksplisit.

Aturan bayar (keputusan pemilik): **2 wallet owner tidak perlu bayar**,
sisanya bayar entry Season **$2 + buffer slippage 1,5% mengikuti
harga ETH terkini** di **Robinhood Chain mainnet (chain ID 4663)**.
Quote dihitung dari $2,03 supaya penerima (wallet owner pertama)
tetap menerima bersih minimal $2 meski ETH turun sedikit selama masa
quote 120 detik; gas jaringan dibayar pengirim
terpisah di atas jumlah transfer. Konfigurasi di `apps/api/.env`
(contoh `apps/api/.env.example`, jangan commit `.env` asli; alamat
asli owner/penerima hanya di env server, tidak di repo):

```bash
AUTH_REQUIRE_WALLET=true             # default wajib MetaMask; false = beta lama guest
OWNER_WALLETS=0x<40 hex>,0x<40 hex>  # tepat 2 alamat owner (maks 2 dipakai)
ENTRY_GATE_ENABLED=true              # default ikut mode wajib; false eksplisit = gratis
ENTRY_SEASON=season-1
ENTRY_PRICE_USD=2                    # harga entry bersih USD
ENTRY_SLIPPAGE_BPS=150               # buffer slippage quote (150 = 1,5%)
ENTRY_QUOTE_TTL_SECONDS=120          # masa berlaku quote per akun (detik)
ENTRY_PRICE_SOURCE_URL=https://api.coinbase.com/v2/prices/ETH-USD/spot
ENTRY_PRICE_CACHE_SECONDS=45         # cache harga ETH/USD di server
ENTRY_CHAIN_ID=4663                  # Robinhood Chain mainnet
ENTRY_RPC_URL=https://rpc.mainnet.chain.robinhood.com  # publik rate-limited; produksi pakai RPC provider (mis. Alchemy) via env
ENTRY_RECIPIENT=0x<40 hex>           # penerima entry = wallet owner pertama
ENTRY_MIN_WEI=                       # fallback statis opsional bila sumber harga mati
```

Alur bayar: tombol **Bayar Entry** mengambil quote dulu
(`GET /entry/quote`, auth + rate limit): server mengambil harga
ETH/USD terkini dari `ENTRY_PRICE_SOURCE_URL` (default Coinbase spot,
publik tanpa API key, cache ~45 detik; parser juga menerima bentuk
CoinGecko), menghitung `wei = ceil($2,03 / hargaETH * 1e18)` ($2 + buffer
slippage 1,5%, dibulatkan ke atas supaya penerima tetap terima
bersih >= $2 selama ETH tidak turun melebihi buffer dalam masa
quote 120 detik), menyimpan quote per
akun+season di tabel `entry_quotes`, dan mengembalikan jumlah ETH +
harga ETH + waktu kedaluwarsa. Panel menampilkan jumlah itu plus sisa
masa berlaku quote, switch/add network Robinhood Chain 4663 di wallet
(`wallet_addEthereumChain` bila chain belum ada; RPC publik
`https://rpc.mainnet.chain.robinhood.com`, explorer
`https://robinhoodchain.blockscout.com`, simbol ETH), lalu mengirim
transfer sebesar quote. Owner/`free_beta` tetap boleh mengambil quote
sebagai info harga dengan `paymentRequired=false`. Sumber harga mati
dan `ENTRY_MIN_WEI` kosong = `503 PRICE_UNAVAILABLE` jujur (harga
tidak dikarang); bila `ENTRY_MIN_WEI` terisi, quote memakai fallback
itu berlabel `source: "fallback_min_wei"`.

Mode wajib adalah default: owner langsung lolos, non-owner wajib bayar.
Hanya bila `ENTRY_GATE_ENABLED=false` eksplisit semua pemain `free_beta`. — tx hash dikirim
ke server (`POST /entry/payment`) dan diverifikasi on-chain: chain
4663, pengirim = wallet terhubung, penerima = `ENTRY_RECIPIENT`,
status tx sukses, dan nilai tx >= jumlah quote yang berlaku untuk tx
itu (quote yang masa berlakunya mencakup waktu blok tx dari
`eth_getBlockByNumber`, atau quote terakhir yang belum kedaluwarsa,
atau fallback `ENTRY_MIN_WEI`). Bayar dalam masa berlaku quote lalu
kirim bukti setelah quote kedaluwarsa tetap sah; tanpa quote valid
dan tanpa fallback, pembayaran ditolak dengan alasan minta quote
baru. Tx hash yang sudah dipakai akun lain ditolak `409 TX_TAKEN`.
Quote id + harga ETH saat quote disimpan di detail pembayaran dan
audit log. Parameter pembayaran belum diisi = bukti bayar berstatus
`pending`/manual review, tidak pernah ditandai lunas tanpa
verifikasi. Non-owner yang belum lunas ditolak join WebSocket
(`ENTRY_PAYMENT_REQUIRED`). Endpoint:
`GET /auth/config`, `POST /auth/wallet/challenge` (tanpa sesi =
login), `POST /auth/wallet/login`, `POST /auth/wallet` (link ke akun
login), `POST /auth/wallet/unlink` (beta lama saja),
`GET /entry/status`, `GET /entry/quote`,
`POST /entry/payment`.
Token/NFT/payout tidak dibangun di fitur ini. Wallet browser asli
**NOT TESTED** (verifikasi signature + quote + alur server teruji
otomatis dengan mock harga/RPC).

## Roadmap backend (B0–B6)

Detail + definisi selesai per tahap ada di
[docs/BACKEND_BLUEPRINT.md](docs/BACKEND_BLUEPRINT.md) bagian 9.

| Tahap | Isi | Status |
| --- | --- | --- |
| B0 | Keputusan migrasi Fastify + shared data game asli | ✅ Selesai |
| B1 | Parity inti: guest, save, shop/market/quest, WS sync + fishing server | ✅ Selesai |
| B2 | Migrasi data save Python → SQLite baru + cutover | 🔶 Skrip + uji sintetis selesai; migrasi asli menunggu dump, cutover belum |
| B3 | Dukung tutorial pemain baru + upgrade akun email/password | Belum |
| B4 | Ekonomi dikunci (setelah revisi ekonomi game di-ACC pemilik) | Belum |
| B5 | Anti-cheat kelas real-money (gerbang Season 1) | Belum |
| B6 | Web3 / pulau NFT holder (hanya setelah keputusan pemilik) | 🔶 Connect wallet + entry gate selesai (ACC pemilik); token/NFT/payout + pulau NFT belum |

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
   mengarang fitur yang belum ada. Yang belum ada saat ini: wiring penuh
   di dalam bundle legacy (layer `apps/web/src/net/` sudah ada, batasnya
   di bagian "Wiring client ke API Fastify"), migrasi data asli B2
   (skrip siap, menunggu dump), register/login email (masih 501),
   token/NFT/payout (belum dibangun; connect wallet + entry gate sudah
   jalan, wallet browser asli NOT TESTED).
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
