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
