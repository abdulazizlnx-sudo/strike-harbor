# Roadmap Strike Harbor

Roadmap ini bersifat rencana bertahap, bukan janji tanggal. Urutan bisa berubah mengikuti prioritas pemilik proyek. Status saat ini: frontend dalam proses ekstraksi dari file legacy, backend masih scaffold (Fastify + ws), database dan Web3 belum ditentukan.

## Backend (apps/api)

### Tahap 1 — Fondasi

- [ ] Scaffold Fastify + ws berjalan stabil (health check, logging, error handling dasar)
- [ ] Konfigurasi lewat environment variable + `.env.example` yang terdokumentasi
- [ ] Kontrak data awal di `packages/shared` (tipe request/response & payload event WebSocket)
- [ ] Keputusan teknologi database + skema awal (migrasi)

### Tahap 2 — Auth & player profile

- [ ] Keputusan skema auth (email/password, OAuth, wallet-based, atau kombinasi)
- [ ] Registrasi/login, sesi/token, dan proteksi endpoint
- [ ] Player profile: nama, avatar, level/progres dasar, statistik
- [ ] Endpoint profil (baca/ubah) dengan validasi input

### Tahap 3 — Inventory

- [ ] Model data item & inventory pemain (hasil catch, koleksi, rarity)
- [ ] Endpoint inventory (daftar item, detail, pakai/jual bila ada mekaniknya)
- [ ] Transaksi yang aman dari duplikasi (idempotency untuk operasi penting)

### Tahap 4 — Leaderboard

- [ ] Skor & peringkat (global; musiman bila mekaniknya ada)
- [ ] Endpoint leaderboard + posisi pemain sendiri
- [ ] Strategi cache/paginasi supaya tidak membebani database

### Tahap 5 — Realtime events

- [ ] Kanal WebSocket untuk event dunia (mis. catch langka, event terbatas waktu)
- [ ] Presence/aktivitas pemain lain secukupnya (tanpa membocorkan data sensitif)
- [ ] Reconnect & resync state yang rapi di client

### Tahap 6 — Anti-cheat / validasi server

- [ ] Server sebagai sumber kebenaran untuk hasil catch, reward, dan skor
- [ ] Validasi semua input client (skema, rate limit, batas nilai yang masuk akal)
- [ ] Deteksi pola mencurigakan (frekuensi aksi tidak wajar, replay request)
- [ ] Audit log untuk operasi ekonomi penting

### Tahap 7 — Web3 integration (TODO)

- [ ] TODO: keputusan chain, wallet, dan model kepemilikan asset (on-chain vs off-chain)
- [ ] TODO: hubungkan wallet ke akun pemain (tanpa menjadikan wallet satu-satunya auth bila belum siap)
- [ ] TODO: mint/transfer asset koleksi, sinkronisasi kepemilikan on-chain ↔ inventory
- [ ] TODO: tinjau aspek keamanan (signature verification) dan kepatuhan sebelum rilis

> Integrasi Web3 sengaja ditaruh terakhir: fondasi game (auth, inventory, validasi server) harus kokoh dulu, karena asset on-chain yang bisa dieksploitasi jauh lebih mahal akibatnya daripada bug off-chain.

## Frontend (apps/web) — cleanup lanjutan

- [ ] Selesaikan ekstraksi dari file legacy dan verifikasi perilaku game tidak berubah
- [ ] Pecah file besar menjadi modul-modul kecil (UI, gameplay, networking, state)
- [ ] Migrasi library CDN → npm/bundler satu per satu (lihat keputusan di ARCHITECTURE.md)
- [ ] Pisahkan konfigurasi (URL API/WebSocket) dari kode, dukung environment berbeda
- [ ] Penanganan error & status koneksi (loading, offline, reconnect) yang jelas untuk pemain
- [ ] Optimasi aset (gambar/audio) dan performa loading awal
- [ ] Test dasar untuk logika game yang kritis

## Infrastruktur & repo

- [ ] CI diperketat bertahap (lint, test) seiring script di tiap app tersedia
- [ ] Keputusan hosting untuk web + api + database
- [ ] Keputusan lisensi oleh pemilik proyek (saat ini belum ditentukan)
- [ ] Arsip file legacy di luar git (release asset/cloud/LFS) bila masih perlu dibagikan; file ±9,6 MB tidak di-commit ke repo (lihat README)

## Di luar cakupan saat ini

- Fitur sosial besar (guild, chat global, marketplace antar-pemain) — dievaluasi setelah fondasi di atas beres.
- Aplikasi mobile native — web dulu.
