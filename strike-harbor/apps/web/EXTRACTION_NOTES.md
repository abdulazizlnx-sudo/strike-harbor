# Strike Harbor — catatan ekstraksi web

Sumber: `fishing-battle__2.html` (9.995.196 byte ≈ 9,6 MiB, sha256
`d0f68a8a8039c05504ebce529e6d32b6c7e3ca31fc9cbcd8006b5b7b915d0ee4`).
File sumber tidak diubah. Hasil ekstraksi ada di `apps/web/` ini.

## Temuan analisis file sumber

Bukan base64 dan tidak ada CDN sama sekali. Semua tertanam dengan
encoding **base85 custom** (alfabet 85 karakter, 5 karakter → 4 byte),
sebagian dilapis **gzip**:

| Bagian | Isi | Ukuran |
| --- | --- | --- |
| Markup HTML | 160 id, 129 `<div>`, 78 `<button>`, 3 `<canvas>`, tanpa inline `on*` handler | 38.349 char |
| 7 blok `<style>` inline | blok 1 di `<head>`, blok 2–7 tersebar di `<body>` (override berlapis: QA fixes, Clean HUD, Modern glass, Layout 3 Premium, creator, dll.) | 46.899 + 1.133 + 2.993 + 10.018 + 9.341 + 6.728 + 19.558 = 96.670 char |
| Script 1: boot guard | bind tombol START sebelum bundle 3D, `window.__boot` | 4.570 char |
| Script 2: season gate | beta 5 hari → Season 1 mock payment, `window.__season`, localStorage `fishingBattleSeasonV1` | 5.218 char |
| Script 3: `window.__GLB` | **54 model GLB**, masing-masing base85+gzip | 9.015.771 char ter-encode → 10.200.232 byte `.glb` mentah |
| Script 4: `window.__AUDIO` | **4 MP3** (ID3) base85 tanpa gzip: `ambience`, `gull`, `reel`, `splash` | 451.942 char → 361.553 byte |
| Script 5: bundle utama | base85+gzip, di-`eval()` saat runtime; hasil dekompresi = bundle IIFE minified **Three.js + GLTFLoader + seluruh game** | 380.554 char → 1.041.826 char JS |

Model GLB (54): `buoy`, `char0`–`char5`, 39 ikan (`bass`, `trout`,
`salmon`, `pike`, `koi`, `mackerel`, `grouper`, `tuna`, `marlin`,
`catfish`, `angler`, `carp`, `barracuda`, `puffer`, `clownfish`,
`bluetang`, `yellowtang`, `lionfish`, `bluegill`, `perch`, `goldfish`,
`sunfish`, `sturgeon`, `parrotfish`, `mandarin`, `coelacanth`,
`flounder`, `seahorse`, `moray`, `swordfish`, `hammerhead`, `manta`,
`arowana`, `betta`, `piranha`, `redsnapper`, `moorishidol`, `angelfish`,
`greatwhite`), `boat1`–`boat4`, `rod1`–`rod4`. Semua 54 terreferensi di
bundle (sebagian dinamis, mis. `"rod"+n`).

Lainnya:

- **Tidak ada** `<script src>`, `<link>`, font eksternal, atau URL CDN.
  Satu-satunya aset gambar tertanam: pola SVG dekoratif data-URI
  (`image/svg+xml`, ±285 byte) dipakai 2× di CSS.
- Bundle memanggil same-origin **`/api/register`, `/api/login`,
  `/api/save`** dan WebSocket **`/ws?token=…`** (multiplayer). Tanpa
  backend, panggilan itu gagal dan ditangkap `try/catch` — game tetap
  jalan offline. Ini perilaku asli, bukan regresi ekstraksi.
- Save game di localStorage: `fishingBattleV1` (+ `shUser`/`shPw`/`shToken`
  untuk multiplayer). Wallet/season masih mock (sesuai teks di UI).

## Struktur hasil

```
apps/web/
├── index.html                  # markup asli utuh (39.351 byte)
├── package.json                # script dev/build/preview, devDep vite ^7
├── package-lock.json
├── vite.config.js
├── EXTRACTION_NOTES.md         # file ini
├── public/assets/
│   ├── models/*.glb            # 54 file, 10.200.232 byte total
│   ├── audio/*.mp3             # 4 file, 361.553 byte total
│   └── images/sea-pattern.svg  # pola SVG dari data-URI CSS
└── src/
    ├── styles/main.css         # 7 blok <style> digabung urut dokumen
    ├── boot/boot-guard.js      # script 1, verbatim
    ├── boot/season-gate.js     # script 2, verbatim
    └── game/game.bundle.js     # bundle utama terdekompresi (lihat patch)
```

`index.html` baru 39.351 byte vs sumber 9.995.196 byte. Total `apps/web`
di luar `node_modules`/`dist` ≈ 11,7 MB — lebih besar dari sumber karena
GLB/JS kini tidak terkompresi gzip di disk; yang dikirim ke browser per
halaman justru jauh lebih kecil (index 39 kB + CSS 88 kB + JS 1.042 kB,
gzip ±329 kB, model/audio dimuat sesuai kebutuhan).

## Keputusan teknis

1. **Vite dipakai** (7.3.8, Node 24). Aman karena tidak ada CDN/global
   eksternal dan tidak ada inline handler.
2. **ES module, urutan dipertahankan.** `index.html` memuat tiga
   `<script type="module">` di posisi yang sama seperti script inline
   aslinya: `boot-guard.js` → `season-gate.js` → `game.bundle.js`.
   Module bersifat deferred dan dieksekusi berurutan, jadi urutan
   boot → season → game sama seperti aslinya; ketiganya IIFE yang
   mengekspos `window.__boot`/`__season`/`__startGame`, tidak ada global
   bocor yang diandalkan. Saat `vite build`, ketiganya digabung jadi satu
   chunk JS dengan urutan yang sama (terverifikasi).
3. **Bundle game tetap satu file** `src/game/game.bundle.js`. Isinya
   Three.js + game yang sudah minified bersama; memisahkannya dari
   bundle minified tidak aman. Jangan edit manual — ganti bertahap dengan
   modul source asli di pekerjaan berikutnya.
4. **Dua patch bedah** di bundle (satu-satunya perubahan kode game),
   mengganti decode aset tertanam dengan `fetch` file terekstrak:
   - `CC(name)`: `fetch("/assets/models/<name>.glb")`; fallback ke jalur
     lama `window.__GLB` base85+gzip bila fetch gagal dan global itu ada.
   - `TC(ctx)`: `fetch("/assets/audio/<name>.mp3")` untuk
     ambience/gull/reel/splash, lalu `decodeAudioData` seperti semula.
   Sisanya byte-identik dengan hasil dekompresi aslinya.
5. **CSS digabung satu file** `src/styles/main.css` sesuai urutan dokumen
   asli agar cascade/specificity tidak berubah (blok-blok belakangan
   memang meng-override blok awal). Data-URI SVG diganti
   `url("/assets/images/sea-pattern.svg")`.
6. **Satu typo CSS diperbaiki:** ada `"` nyasar sebelum `.r-Common` di
   sumber. PostCSS/Vite menolak file-nya (`Unclosed string`), dan di
   browser rule `.r-Common`/`.r-Uncommon`/`.r-Rare` selama ini diam-diam
   terbuang. Menghapus quote itu memulihkan tiga warna rarity yang
   memang dimaksud (`.r-Epic`/`.r-Legendary` sudah ada). Ini satu-satunya
   perubahan visual yang disengaja.
7. **Path aset absolut `/assets/…`** (konvensi `public/` Vite), jadi app
   harus diserve dari root domain (`base: "/"`).
8. Proxy `/api` + `/ws` untuk dev **belum** diset karena port API belum
   ditentukan di sisi web; contoh konfigurasinya ada sebagai komentar di
   `vite.config.js`.

## Cara menjalankan

```bash
cd apps/web
npm install     # sekali saja (node_modules mungkin sudah ada)
npm run dev     # http://localhost:5173
npm run build   # -> dist/ (index + assets hashed + public/assets disalin)
npm run preview # serve dist/
```

## Verifikasi (2026-12-19, headless Chromium/Playwright)

- `npm run dev` dan `npm run build` + `npm run preview`: halaman, CSS,
  ketiga JS, contoh GLB/MP3/SVG semua HTTP 200.
- Headless flow penuh di dev **dan** preview: load → start screen tampil
  → klik START → creator screen (preview karakter 3D render dari GLB)
  → START PLAYING → `body.playing`, HUD `.on`, 10 canvas.
  56 request `.glb` (54 model, rod/char terduplikat oleh game) dan
  4 request `.mp3`, semuanya 200. `window.__glbErr` null, antrean
  deferred kosong, **nol page error**.
- Baseline file original diserve apa adanya lewat HTTP dan dijalankan
  flow yang sama: hasil state identik, error yang sama persis
  (POST `/api/register`+`/api/login` gagal tanpa backend; warning
  WebGL SwiftShader; warning `requestFullscreen` butuh user gesture).
  Jadi error-error itu bawaan original, bukan akibat ekstraksi.
- Screenshot start screen original vs hasil ekstraksi: 0,58% piksel
  berbeda (animasi latar/countdown); creator screen 0,00%.
- Screenshot tahap gameplay timeout di headless SwiftShader — terjadi
  juga di file original; state DOM membuktikan game masuk mode playing.
- `dist/` hasil build dihapus setelah verifikasi (regenerasi dengan
  `npm run build`); `node_modules/` ditinggal terinstall.
