# Panduan Kontribusi Strike Harbor

Terima kasih sudah mau berkontribusi. Panduan ini singkat dan praktis — kalau ada yang belum jelas, tanya di issue/PR terkait.

## Setup lokal

Prasyarat: Node.js versi LTS (disarankan 20+) dan npm.

```bash
# Package shared — build dulu sekali di clone baru, karena API
# mengimpor hasil build-nya (dist/ tidak di-commit)
cd packages/shared
npm install
npm run build

# Frontend
cd ../../apps/web
npm install
npm run dev

# Backend (terminal terpisah, dari root repo)
cd apps/api
npm install
npm run dev
```

Port mengikuti konfigurasi masing-masing app — sesuaikan bila bentrok. Bila ada `.env.example` di folder app, salin menjadi `.env` dan isi nilainya; `.env` tidak boleh di-commit.

Struktur repo dan arsitektur dijelaskan di [ARCHITECTURE.md](ARCHITECTURE.md). Baca dulu sebelum mengubah kontrak data antara web dan api.

## Branch & Pull Request

- **Jangan commit langsung ke `main`.** Semua perubahan lewat branch + Pull Request.
- Nama branch memakai prefix jenis perubahan:
  - `feature/<nama-fitur>` — fitur baru
  - `fix/<nama-bug>` — perbaikan bug
  - `docs/<topik>` — dokumentasi
  - `refactor/<topik>` — refactoring tanpa perubahan perilaku
  - `chore/<topik>` — pekerjaan rumah tangga (CI, dependensi, dsb.)
- Gunakan huruf kecil dan tanda hubung, contoh: `feature/leaderboard-season-1`, `fix/catch-duplicate-reward`.
- Satu PR = satu perubahan yang fokus. PR raksasa yang mencampur fitur, refactor, dan formatting akan diminta dipecah.
- Isi template PR: apa yang berubah, kenapa, dan bagaimana cara mengetesnya.
- Minta review minimal 1 orang lain dan pastikan CI hijau sebelum merge.
- Jaga branch tetap up-to-date dengan `main` (rebase/merge) bila PR lama tidak bergerak.

## Commit message

Mengikuti [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope opsional>): <deskripsi singkat>

[body opsional: jelaskan kenapa, bukan hanya apa]
```

Type yang dipakai:

| Type | Untuk |
| --- | --- |
| `feat` | Fitur baru |
| `fix` | Perbaikan bug |
| `docs` | Dokumentasi |
| `refactor` | Refactoring tanpa perubahan perilaku |
| `chore` | CI, dependensi, konfigurasi, pekerjaan rumah tangga |
| `test` | Menambah/mengubah test |
| `perf` | Peningkatan performa |

Scope opsional menunjukkan area: `web`, `api`, `shared`, `docs`. Contoh:

```
feat(api): tambah endpoint leaderboard
fix(web): cegah reward catch terduplikasi saat reconnect
docs: perbarui roadmap backend
```

Deskripsi singkat memakai kalimat perintah/imperatif dan tidak diakhiri titik.

## Code style

- Ikuti `.editorconfig` di root repo (UTF-8, LF, indentasi 2 spasi). Editor modern umumnya membacanya otomatis.
- TypeScript: hindari `any` bila tipe yang lebih spesifik bisa ditulis; tipe bersama web/api taruh di `packages/shared`.
- Penamaan: `camelCase` untuk variabel/fungsi, `PascalCase` untuk tipe/komponen/kelas, `UPPER_SNAKE_CASE` untuk konstanta global.
- Ikuti gaya kode yang sudah ada di file yang kamu ubah; jangan reformat file yang tidak berkaitan dengan perubahanmu.
- Bila app terkait punya script lint/format/typecheck, jalankan sebelum membuka PR, contoh:

```bash
npm run typecheck   # bila script-nya ada
npm run build       # bila script-nya ada
```

- Jangan commit: `node_modules`, hasil build (`dist/`), file `.env`, log, dan file legacy di `docs/legacy/` — semuanya sudah ditangani `.gitignore`, tapi tetap periksa `git status` sebelum commit.
- Secret tidak boleh masuk kode, `packages/shared`, atau frontend. Secret hanya di environment variable backend.

## Melaporkan bug

Gunakan template **Bug report** saat membuat issue, dan sertakan:

1. Apa yang terjadi vs apa yang diharapkan.
2. Langkah reproduksi, sesingkat dan sejelas mungkin.
3. Area terdampak (`apps/web`, `apps/api`, `packages/shared`, docs).
4. Lingkungan: browser & versi, OS, dan apakah backend lokal ikut berjalan.
5. Screenshot/log error bila ada (hapus data sensitif/token sebelum melampirkan).

Untuk usulan fitur, gunakan template **Feature request**: jelaskan masalahnya dulu, baru solusi yang diusulkan.

## Hal lain

- Lisensi proyek belum ditentukan (lihat README). Kontribusi di repo ini tidak otomatis memberi hak pakai di luar tim; bila ragu, tanya pemilik proyek.
- Diskusi desain yang besar (database, auth, Web3) sebaiknya dibuka sebagai issue dulu sebelum menulis kode, supaya tidak kerja dua kali.
