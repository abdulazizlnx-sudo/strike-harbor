# Database (rencana — belum ada DB beneran)

Scaffold ini sengaja **tanpa database** supaya struktur API bisa disepakati
dulu bareng tim. Yang sudah disiapkan:

- `repositories.ts` — interface repository (`PlayerRepository`,
  `InventoryRepository`, `LeaderboardRepository`). Service hanya kenal
  interface ini.
- `DATABASE_URL` di `.env.example` sebagai placeholder.

## Rencana implementasi

1. Pilih DB: rekomendasi **Postgres** (relasional, cocok untuk
   player/inventory/leaderboard, banyak hosting gratis/murah).
   Alternatif ringan untuk awal: SQLite.
2. Pilih akses data: query builder/ORM ringan, mis. **Drizzle ORM**
   (TypeScript-first, migration jelas) atau Prisma. Putuskan bareng tim.
3. Buat implementasi repository di folder ini, mis. `postgres/playerRepository.ts`,
   lalu inject ke service dari `src/app.ts`.
4. Skema awal mengikuti types di `packages/shared` (`Player`, `InventoryItem`),
   ditambah tabel `users` (kredensial) terpisah dari profil `players`.
5. Untuk dev/test tanpa DB, bisa buat implementasi in-memory dari interface
   yang sama.

Jangan taruh query SQL di route handler — selalu lewat repository.
