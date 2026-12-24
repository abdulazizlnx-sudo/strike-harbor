# Database — SQLite (B1)

Implementasi nyata ada di `database.ts` (`GameDb`), memakai **`node:sqlite`**
bawaan Node ≥22.5 — tanpa native build, tanpa dependency tambahan.
Skema mengikuti `docs/BACKEND_BLUEPRINT.md` bagian 4: players, sessions,
player_gear, inventory_items, fishdex, market_listings, quests,
quest_progress, audit_log, idempotency_keys.

- File default: `apps/api/data/strike-harbor.db` (env `DATABASE_URL=file:...`),
  dibuat otomatis saat server start. Folder `data/` masuk `.gitignore`.
- `repositories.ts` adalah interface scaffold lama; kode B1 memakai `GameDb`
  langsung. Pindah Postgres nanti: ganti isi `database.ts`, route/service
  tidak berubah banyak. Kriteria pindah ada di blueprint bagian 4.
- Backup: salin file `.db` saat server berhenti, atau `VACUUM INTO`.

## Railway: volume wajib supaya DB awet + cara export

Filesystem container Railway ephemeral: tanpa volume, file DB hilang
setiap redeploy/restart (entry pass + progres ikut hilang, pemain
diminta bayar lagi). Pasang volume ke service API (dashboard Railway
-> service -> Settings -> Volumes, mis. mount path `/data`), lalu
salah satu:

- kosongkan `DATABASE_URL`: server otomatis memakai
  `$RAILWAY_VOLUME_MOUNT_PATH/strike-harbor.db` (mis. `/data/strike-harbor.db`), atau
- set eksplisit `DATABASE_URL=file:/data/strike-harbor.db`.

Log startup mencetak `database=<path>` (+ peringatan bila di Railway
tanpa volume) untuk verifikasi.

Export/backup SQLite dari volume (pindah VPS dsb):

1. Railway CLI: `railway volume browse /` (interaktif) atau
   `railway service files download /data/strike-harbor.db` untuk
   mengunduh file DB; sekalian ambil `-wal`/`-shm` bila ada, atau
   lebih aman checkpoint dulu (server berhenti / `PRAGMA wal_checkpoint(TRUNCATE)`).
2. Alternatif SQL dump: jalankan di shell service
   `sqlite3 /data/strike-harbor.db ".dump" > /data/dump.sql` lalu
   download `dump.sql` dengan cara yang sama.
3. Di VPS tujuan: taruh file `.db` di path `DATABASE_URL`, atau
   restore dump: `sqlite3 strike-harbor.db < dump.sql`.

Backup volume bawaan Railway (tab Backups) hanya restore di project/
environment Railway yang sama, bukan export ke platform lain.
