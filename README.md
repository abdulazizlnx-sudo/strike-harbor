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
| `apps/web` | Frontend Vite + JS vanilla (Three.js), hasil ekstraksi legacy. **Layer network ke API Fastify sudah wiring** (`src/net/`: guest auth, save/load, WS presence/move/chat, fallback offline) — tapi bundle legacy masih bicara protokol Python lama secara internal, jadi multiplayer/save di dalam game belum pindah (batasnya di bagian "Wiring client ke API Fastify"). Game live masih memakai server Python. |
| `apps/api` | **B1 parity inti selesai**: Fastify + WebSocket + SQLite (`node:sqlite`, Node ≥22.5). Guest auth + session token opaque, save/load, inventory, shop buy/sell, shared market, quest harian+shared, leaderboard, WS join/presence, move sync ~10Hz + teleport reject, fishing roll di server + pity, chat global, rate limit, audit log, idempotency operasi ekonomi. |
| `packages/shared` | **B0 selesai**: data game asli 40 spesies (38 + Boss Megalodon/Giant Squid), 5 rod, 5 bait, 4 tier kapal, 6 karakter + kontrak REST/WS. Harga masih **DRAFT**, belum dikunci. |
| Database | SQLite, file default `apps/api/data/strike-harbor.db` (gitignored) |
| Test | `npm test` di `apps/api`: **22/22 PASS** (10 parity B1 + 4 migrasi B2 sintetis + 8 wallet/entry quote $2). Load ringan 40 client WS × move 10Hz tanpa error (80 client belum dites). E2E layer network web (`npm run test:net` di `apps/web`, melawan API lokal): **10/10 PASS** + auto-reconnect WS terverifikasi. |
| Migrasi data | **B2 sebagian**: skrip migrasi `apps/api/scripts/migrate-python-save.mjs` siap + uji data **sintetis** PASS; migrasi data asli **NOT TESTED** menunggu dump SQLite dari server Python, cutover belum dilakukan. Lihat [docs/MIGRATION_B2.md](docs/MIGRATION_B2.md). |
| Wallet / entry | **Connect wallet + gerbang entry selesai** (ACC pemilik 19 Des 2026): challenge + verifikasi signature EIP-191 di server, wallet nempel ke akun guest, **2 wallet owner bypass bayar** (env `OWNER_WALLETS`), non-owner bayar entry Season **$2 + buffer slippage 1,5% mengikuti harga ETH terkini** (quote per akun berlaku 120 detik, Robinhood Chain 4663, penerima terima bersih minimal $2, gas dibayar pengirim terpisah) saat gate aktif (`ENTRY_GATE_ENABLED=true`; default mati = beta gratis), bukti bayar diverifikasi on-chain terhadap quote via RPC terkonfigurasi. Token/NFT/payout tetap **belum dibangun**. Detail bagian "Connect wallet + entry gate". |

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
- Client web sudah diarahkan ke API Fastify lewat layer `apps/web/src/net/`
  (default `http://localhost:3001`). API mati = fallback offline, game tetap
  jalan dari localStorage. Batas wiring-nya dibaca di bagian "Wiring client
  ke API Fastify" — jangan anggap multiplayer/save internal bundle sudah
  pindah.

## Test

```bash
cd packages/shared && npm run build   # bila belum
cd ../../apps/api
npm test
```

Test mencakup health, guest auth, save/load anti-cheat, validasi shop,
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
- `api-client.js` — `guestAuth()` (session token opaque disimpan di
  localStorage key `strikeHarbor.sessionToken`), `ensureSession()`, `me()`,
  `loadSave()` (`GET /players/me`), `saveGame()` (`POST /save`, hanya
  `characterId`/`tutorialStep` — koin/XP/level server-authoritative),
  `getMarket/getQuests/getLeaderboard/getInventory/shopBuy`, dan WS:
  `connectWs()` (auth pesan pertama → join → snapshot), `sendMove()`
  throttled ~10Hz, `sendChat()`, intent fishing, event
  presence/move/chat/market/quest, auto-reconnect backoff, status
  online/offline. Tidak menyentuh DOM, jadi bisa diimpor di Node.
- `adapter.js` — titik integrasi minimal yang dimuat `index.html` sebelum
  bundle: saat START/creator Done, guest auth memakai nickname + karakter
  dari save lokal `fishingBattleV1`, loadSave, connect WS, save berkala
  30 detik, event server diteruskan sebagai CustomEvent
  `strike-harbor:chat/:presence/:move/:market/:quest/:net-status`, dan API
  diekspos di `window.StrikeHarborNet`. **Fallback offline:** API
  mati/gagal → `console.warn` saja, game jalan persis seperti sebelumnya
  (localStorage), tidak crash, tanpa UI baru.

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
network yang sama melawan API Fastify (DB temp) 10/10 — guest login →
save → load → WS auth/join/move/chat diterima client kedua → API mati =
error bersih; auto-reconnect WS setelah API dimatikan-dinyalakan PASS;
`vite build` + preview HTTP 200. **NOT TESTED:** wiring di browser
sungguhan (klik START, render game) dan perilaku di HP.

## Connect wallet + entry gate

Alur: pemain login guest seperti biasa, klik **Connect Wallet** (panel
kiri-bawah), wallet browser (`window.ethereum`) minta akun lalu
`personal_sign` challenge dari server; server memverifikasi signature
EIP-191 (keccak + recovery secp256k1, tanpa dependency baru) dan
menghubungkan wallet ke akun guest yang sama — progres tidak hilang,
satu wallet satu akun, bisa unlink. Status entry tampil di panel:
beta gratis / owner bypass / lunas / menunggu verifikasi / belum bayar.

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
OWNER_WALLETS=0x<40 hex>,0x<40 hex>  # tepat 2 alamat owner (maks 2 dipakai)
ENTRY_GATE_ENABLED=false             # default beta gratis; true = gate aktif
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

Selama `ENTRY_GATE_ENABLED=false` semua pemain `free_beta`. Saat gate
aktif: owner langsung lolos, non-owner wajib bayar — tx hash dikirim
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
`POST /auth/wallet/challenge`, `POST /auth/wallet`,
`POST /auth/wallet/unlink`, `GET /entry/status`, `GET /entry/quote`,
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
