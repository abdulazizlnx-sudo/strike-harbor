# Strike Harbor

Game **Web3 Catch & Collect** — tangkap, kumpulkan, dan kelola koleksi di pelabuhan Strike Harbor.

Repo ini adalah monorepo hasil ekstraksi dari file HTML tunggal (legacy) menjadi struktur yang lebih rapi dan siap dikembangkan bareng-bareng: frontend di `apps/web`, backend di `apps/api`, dan tipe/konstanta bersama di `packages/shared`.

> Status: tahap awal restrukturisasi. Frontend sedang diekstrak dari file legacy, backend masih scaffold. API, database, dan integrasi Web3 belum final — lihat [docs/ROADMAP.md](docs/ROADMAP.md).

## Struktur folder

```
strike-harbor/
├── apps/
│   ├── web/            # Frontend game (client)
│   └── api/            # Backend API (Fastify + WebSocket)
├── packages/
│   └── shared/         # Tipe, konstanta, dan util bersama web + api
├── docs/
│   ├── ARCHITECTURE.md # Arsitektur & keputusan teknis
│   ├── CONTRIBUTING.md # Panduan kontribusi
│   ├── ROADMAP.md      # Rencana pengembangan bertahap
│   └── legacy/         # File original (referensi lokal, TIDAK di-commit — lihat catatan di bawah)
├── .github/            # CI workflow, template PR & issue
├── .editorconfig
└── .gitignore
```

Detail arsitektur dan batas antar-modul ada di [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Menjalankan secara lokal

Prasyarat: Node.js **22.5+** (API memakai SQLite bawaan `node:sqlite`) dan npm.

### Web (frontend)

```bash
cd apps/web
npm install
npm run dev
```

### API (backend)

API mengimpor `@strike-harbor/shared` dari `packages/shared`, yang entry
point-nya menunjuk ke `dist/` hasil build (folder `dist/` tidak di-commit).
Jadi di clone baru, build shared dulu sekali sebelum menjalankan API:

```bash
# 1. Build package shared (sekali di clone baru, dan setiap src-nya berubah)
cd packages/shared
npm install
npm run build

# 2. API
cd ../../apps/api
npm install
npm run dev
```

> Catatan: port default masing-masing app mengikuti konfigurasi di foldernya (cek `package.json` / file konfigurasi / `.env.example` di app terkait) — sesuaikan bila port bentrok dengan proses lain di mesinmu. Bila backend butuh environment variable, salin `.env.example` menjadi `.env` di folder app tersebut dan isi nilainya. File `.env` jangan pernah di-commit.

Urutan yang disarankan: jalankan `apps/api` dulu, baru `apps/web`, supaya client bisa langsung terhubung ke API/WebSocket.

## Workflow kolaborasi

Ringkasan; versi lengkapnya di [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

- **Jangan commit langsung ke `main`.** Semua perubahan lewat branch + Pull Request.
- Nama branch:
  - `feature/<nama-fitur>` — fitur baru, contoh `feature/leaderboard`
  - `fix/<nama-bug>` — perbaikan bug, contoh `fix/inventory-duplicate-item`
  - `docs/<topik>`, `chore/<topik>`, `refactor/<topik>` untuk perubahan lain
- Buat PR ke `main`, minta review minimal dari 1 orang lain, dan pastikan CI hijau sebelum merge.
- Commit message mengikuti [Conventional Commits](https://www.conventionalcommits.org/): `feat: ...`, `fix: ...`, `docs: ...`, dst.

## Status proyek

| Bagian | Status |
| --- | --- |
| `apps/web` | Ekstraksi dari file legacy, pembersihan lanjutan menyusul |
| `apps/api` | B1 parity inti (Fastify + WebSocket + SQLite): guest, save, inventory, shop, market, quest, leaderboard, fishing roll server |
| `packages/shared` | B0: data game asli 40 spesies, 5 rod, 5 bait, 4 tier kapal + kontrak REST/WS |
| Database | SQLite (`node:sqlite`), file `apps/api/data/strike-harbor.db` |
| Web3 integration | TODO, belum dimulai — lihat roadmap |
| CI | Dasar (install + typecheck/build per app), akan diperketat seiring proyek matang |

## File legacy original

Game ini awalnya berupa satu file HTML besar (±9,6 MB) yang berisi seluruh game. File original itu disimpan lokal sebagai referensi di `docs/legacy/` selama proses ekstraksi.

**Keputusan: file legacy tersebut TIDAK di-commit ke git** (sudah masuk `.gitignore` lewat pola `docs/legacy/*.html`). Alasannya:

- Ukuran ±9,6 MB akan membengkakkan repo (bloat) untuk semua orang yang clone, padahal isinya sudah diekstrak ke `apps/web`.
- File sebesar itu tidak enak di-diff/review dan hampir pasti tidak akan diedit lagi.
- Riwayat git bersifat permanen — sekali masuk, mengeluarkannya butuh rewrite history yang merepotkan semua kolaborator.

Kalau suatu saat file original perlu dibagikan/diarshipkan, gunakan penyimpanan di luar git (mis. release asset, cloud storage, atau Git LFS) dan catat tautannya di sini. Selama masa transisi, pastikan salinan lokal file legacy tidak terhapus sebelum ekstraksi terverifikasi lengkap.

## Lisensi

TODO: lisensi **belum ditentukan**. Jangan berasumsi proyek ini open source atau bebas dipakai ulang. Keputusan lisensi ada di pemilik proyek — tanyakan langsung ke pemilik sebelum menggunakan, menyalin, atau mendistribusikan kode ini di luar tim.

## Dokumen lain

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — arsitektur, diagram, dan keputusan teknis
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — cara berkontribusi
- [docs/ROADMAP.md](docs/ROADMAP.md) — rencana pengembangan
- [docs/BACKEND_BLUEPRINT.md](docs/BACKEND_BLUEPRINT.md) — blueprint backend & migrasi Fastify
