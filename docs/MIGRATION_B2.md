# Migrasi B2 — Save Python → SQLite Fastify

**Status (19 Des 2026): skrip siap + uji data SINTETIS PASS. Migrasi data
asli NOT TESTED** — format tabel server Python belum diketahui dan belum ada
dump dari pemilik. Dokumen ini menjelaskan apa yang dibutuhkan, cara
menjalankan, dan apa yang belum bisa diverifikasi.

Skrip: `apps/api/scripts/migrate-python-save.mjs`
Test sintetis: `apps/api/test/migration.test.mjs` (bagian dari `npm test` api)

## Yang dibutuhkan dari pemilik (dul)

1. **Salinan file SQLite server Python** yang live (file `.db` tempat save
   pemain disimpan di Altare). Nama/path persisnya hanya pemilik yang tahu.
2. **Cara ambil yang aman — backup dulu, jangan ganggu yang live:**
   - Paling aman: pakai perintah backup SQLite supaya konsisten walau server
     jalan: `sqlite3 <file.db> ".backup 'salinan-b2.db'"`
     (atau `VACUUM INTO 'salinan-b2.db'` dari dalam sqlite3).
   - Kalau terpaksa copy file mentah: stop server Python sebentar dulu, atau
     copy juga file pendamping `<file.db>-wal` dan `<file.db>-shm` bila ada —
     tanpa itu salinan bisa kehilangan transaksi terakhir / korup.
   - **Jangan edit file aslinya.** Yang dikirim salinannya; file live tetap
     melayani pemain sampai cutover.
   - File ini berisi data pemain: **jangan commit ke git** (`.gitignore`
     sudah mengabaikan `*.db`), jangan upload ke tempat publik.
3. **Info pendamping buat verifikasi** (seadanya saja):
   - Tanggal/jam salinan diambil, perkiraan jumlah pemain.
   - 1–2 contoh nickname yang pemilik kenal beserta coins/level/inventory
     kira-kiranya, buat cek hasil migrasi cocok dengan kenyataan.
   - Apakah ada **listing market aktif** saat cutover (lihat "tidak
     dimigrasi" di bawah — perlu keputusan).
   - Apakah semua akun guest nickname, atau ada akun lain (email/wallet).

Begitu salinan diterima: jalankan dry-run, baca laporannya, sesuaikan
mapping bila format aslinya beda dari dugaan, baru apply. Kalau formatnya
tidak dikenali, skrip menolak dengan error yang menyebut semua tabel/kolom
yang ditemukan — itu bahan buat menambah mapping, bukan kegagalan diam-diam.

## Bentuk format sumber yang didukung (dugaan, belum terverifikasi)

Karena format aslinya belum diketahui, skrip mendeteksi skema secara
defensif dan mengenali tiga bentuk yang masuk akal untuk server Python
stdlib:

1. **Tabel pemain kolom langsung** — tabel bernama `players`/`users`/`saves`/
   dll (atau tabel apa pun yang punya kolom nickname), field sebagai kolom.
2. **JSON blob per pemain** — kolom `data`/`save_data`/`state`/`save_json`
   berisi JSON save; field di dalam JSON dibaca, kolom non-null di baris
   menang atas isi blob.
3. **Tabel anak terpisah** — `inventory`/`inventory_items`, `fishdex`,
   `quest_progress` (dan alias namanya) yang mereferensi pemain lewat
   `player_id` atau nickname. Baris yatim (pemain tidak ketemu) di-skip dan
   dilaporkan jumlahnya.

Nama field tidak peka huruf besar/kecil dan underscore (`characterId` =
`character_id`). Alias utama yang dikenali:

| Konsep | Alias sumber | Tujuan skema baru |
|---|---|---|
| Nickname | `nickname`, `username`, `player_name`, `display_name`, `nick`, `name` | `players.username` (+ `username_lower`) |
| Koin | `coins`, `coin`, `gold`, `money`, `balance`, `currency` | `players.coins` (clamp 0..1.000.000.000) |
| Level / XP | `level`/`lvl`, `xp`/`exp`/`experience`, `total_xp` | `players.level` (1..999), `xp`, `total_xp` |
| Karakter | `character_id`, `character`, `char_id` (id `char0..5`, nama, atau angka 0–5) | `players.character_id` |
| Energi, tutorial, pity | `energy`, `tutorial_step`, `pity_counter`/`pity` | kolom sama di `players` |
| Rod terpilih/dimiliki | `rod`/`rod_id`/`current_rod`/`rod_tier`, `owned_rods`/`rods` | `player_gear` `rod_1..rod_5` (tier angka, `rod_3`, atau nama rod) |
| Kapal terpilih/dimiliki | `boat`/`boat_id`/`current_boat`/`boat_tier`, `owned_boats`/`boats` | `player_gear` `boat_1..boat_4` |
| Bait terpilih + stok | `bait`/`bait_id`/`current_bait`, `baits`/`bait_inventory` (peta `{worm: 4}`) | `player_gear` `bait:<id>` + quantity |
| Inventory ikan | tabel anak, atau JSON `inventory` (array objek / peta `{species: jumlah}`) | `inventory_items` (spesies divalidasi ke 40 spesies shared; rarity dari data shared) |
| Fishdex | tabel anak / JSON `fishdex` (array id, objek, atau peta) | `fishdex`, digabung turunan inventory (ambil count/best terbesar) |
| Quest | tabel anak / JSON `quests` | `quest_progress`, **hanya** quest id yang dikenal server baru |

Aturan defensif (semua muncul sebagai peringatan `!` di laporan, tidak
diam-diam):

- Nickname tidak valid untuk login guest baru (2–16 karakter,
  huruf/angka/spasi/`_.-`), duplikat case-insensitive di sumber, atau sudah
  dipakai akun email / pemain non-migrasi di server baru → **skip + alasan**,
  tidak ditimpa.
- Coins di luar rentang di-clamp ke cap yang sama dengan server baru;
  coins hilang → saldo awal 40. Level di-clamp 1..999.
- XP yang terlihat kumulatif (≥ kebutuhan level) dinormalisasi ke
  level + sisa XP memakai kurva `GameDb.addXp`. `total_xp` hilang →
  leaderboard memakai XP saat ini (bisa underestimate, diperingatkan).
- Spesies tidak dikenal (bukan id/nama/model dari 40 spesies shared) →
  ikan/fishdex itu di-skip + alasan. Berat tidak valid → minimum spesies.
  Nilai jual hilang → dihitung formula bundle tanpa multiplier bait:
  `baseValue * (0.7 + posisiBerat * 0.9)`.
- Rod/kapal/bait tidak dikenal → pakai gear awal (`rod_1`/`boat_1`/`worm`)
  + peringatan. Kuantitas bait tidak diketahui → 10 (1 pack, sama seperti
  pemain baru) untuk bait terpilih.
- Quest id lama yang tidak ada di server baru → di-skip; quest lama tidak
  dibuat ulang. Progress shared quest digabung dengan `MAX`, bukan dijumlah.

**Sengaja TIDAK dimigrasi:** session/token lama (pemain guest masuk lagi
pakai nickname, dapat token baru — parity keputusan B1), chat history,
**listing market aktif**, audit log lama. Tabel sumber yang tidak terpakai
disebut eksplisit di laporan. Kalau saat cutover ada listing aktif, ikan di
listing itu tidak ikut pindah — putuskan dulu (mis. listing dibatalkan dan
ikan balik ke inventory sebelum dump final, atau mapping market ditambah
setelah lihat format aslinya).

## Cara menjalankan

Prasyarat: Node ≥ 22.5, shared + api sudah di-build.

```bash
cd packages/shared && npm install && npm run build
cd ../../apps/api && npm install && npm run build

# 1) DRY-RUN (default) — tidak menulis apa pun, target belum ada pun tidak dibuat
node scripts/migrate-python-save.mjs /path/ke/salinan-python.db

# 2) Baca laporan: per pemain dibuat/skip+alasan, peringatan !, tabel tak termigrasi
# 3) APPLY — satu transaksi, semua-atau-tidak-sama-sekali
node scripts/migrate-python-save.mjs /path/ke/salinan-python.db --apply

# Target lain / laporan JSON:
node scripts/migrate-python-save.mjs salinan.db --target /path/target.db --json
```

Target default `apps/api/data/strike-harbor.db` (atau env `DATABASE_URL`).
File sumber selalu dibuka **read-only** dan tidak pernah diubah; sumber =
target ditolak. Exit code: `0` selesai (skip per pemain tetap 0 — cek
laporannya), `2` format tidak dikenali / argumen salah, `1` error lain.

### Idempotent & konflik

- ID pemain hasil migrasi deterministik (`mig-<hash nickname>`) dan
  fingerprint data sumber disimpan di `audit_log` (`action='migration_b2'`).
- Apply ulang dengan sumber yang sama = **no-op**, dilaporkan
  "sudah termigrasi, data sumber tidak berubah". Tidak ada baris dobel.
- Sumber berubah setelah pernah termigrasi → skip, **tidak menimpa**
  progres yang mungkin sudah jalan di server baru. `--force-update`
  menimpa total data pemain itu (inventory/gear/fishdex diganti) — pakai
  hanya bila memang disengaja, mis. dump final cutover menggantikan dump
  percobaan, dan pemain belum main di server baru.
- Nickname yang sudah ada di server baru tapi bukan hasil migrasi (atau
  akun email) tidak pernah ditimpa; selesaikan manual per kasus.

## Rollback

- **Sebelum apply:** backup file target bila sudah ada
  (`cp strike-harbor.db strike-harbor.db.bak-<tanggal>`, sertakan `-wal`/
  `-shm` bila ada, idealnya saat API mati). Rollback = kembalikan file itu.
- **Target masih kosong/baru:** rollback cukup hapus file target hasil
  migrasi dan ulangi dari dump.
- **Setelah cutover:** rollback utama adalah arahkan trafik balik ke server
  Python (yang tetap standby selama masa pengamatan). Catatan jujur:
  progres yang dibuat pemain di server baru setelah cutover tidak ikut
  balik ke Python — makin lama cutover berjalan, makin mahal rollback-nya.
  Itu keputusan pemilik saat kejadian, bukan otomatis.

## Checklist cutover (nanti, setelah dump asli terverifikasi)

- [ ] Dump percobaan diterima, dry-run bersih: skip/peringatan dipahami
      satu-satu, contoh nickname verifikasi cocok.
- [ ] Mapping disesuaikan ke format asli bila perlu + test sintetis diperbarui
      menyerupai format asli; `npm test` api hijau.
- [ ] Keputusan listing market aktif + chat (pindah / tidak) diambil pemilik.
- [ ] Client web diarahkan ke API Fastify dan teruji (di luar lingkup B2 ini).
- [ ] Jadwal cutover diumumkan; server Python dibekukan dari fitur baru.
- [ ] Dump final diambil dengan cara aman di atas, backup target dibuat.
- [ ] Dry-run dump final dibaca, lalu `--apply`, lalu apply ulang untuk
      membuktikan idempotent di data asli.
- [ ] Spot-check: beberapa pemain dikenal login guest dan progresnya utuh
      (coins/level/gear/inventory/fishdex).
- [ ] Trafik dialihkan; Python standby sebagai rollback selama masa
      pengamatan (blueprint: seminggu tanpa rollback = B2 selesai).

## Belum bisa diverifikasi tanpa data asli

- Nama tabel/kolom dan bentuk save yang sebenarnya (kolom langsung vs JSON
  blob vs campuran) — mapping di atas baru dugaan defensif.
- Semantik XP sumber: per-level atau kumulatif; ada/tidaknya `total_xp`.
- Apakah gear yang dimiliki tercatat, atau hanya yang terpilih; kuantitas
  bait sebenarnya.
- Bentuk inventory/fishdex/quest asli, termasuk quest id lama dan apakah
  progress shared tersimpan per pemain atau global.
- Nickname riil yang invalid/duplikat, nilai coins/level di luar cap,
  spesies di luar 40 shared (mis. event lama).
- Volume baris asli dan performa migrasi pada volume itu.
- Listing market aktif dan apakah perlu dipindah.

## Uji sintetis yang sudah jalan

`apps/api/test/migration.test.mjs` membuat DB **sintetis** (jelas bukan data
asli): 6 pemain — kolom langsung lengkap, JSON blob, duplikat nickname,
nickname invalid, coins di atas cap + XP kumulatif, bentrok pemain lama —
plus tabel inventory/fishdex/quest_progress/chat_log. Diverifikasi:
dry-run tidak menulis; apply masuk skema baru; apply ulang idempotent
(jumlah baris tidak berubah); file sumber tidak berubah; pemain hasil
migrasi bisa guest-login dan save/inventory/gear/fishdex/quest terbaca API;
format tak dikenal ditolak dengan menyebut tabel/kolom; CLI dry-run default
tidak membuat file target.
