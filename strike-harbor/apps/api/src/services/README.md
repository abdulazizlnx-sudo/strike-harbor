# Services

Logika bisnis tinggal di sini, bukan di route handler. Route hanya:
validasi input → panggil service → format respons (envelope di `src/lib/responses.ts`).

Service mengakses data lewat interface repository di `src/db/repositories.ts`,
jadi implementasi DB bisa diganti tanpa menyentuh logika bisnis.

Contoh yang sudah ada: `leaderboardService.ts` (masih mengembalikan daftar kosong).
Rencana berikutnya: `authService`, `playerService`, `inventoryService`
(termasuk roll rarity tangkapan di server), `catchService`.
