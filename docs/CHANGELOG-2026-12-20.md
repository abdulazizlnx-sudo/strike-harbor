# Update 20-21 Des 2026 (live di Altare)

Sudah live di https://strike-harbor.go.altare.global/ dan terverifikasi lokal (Vitest 97 PASS, browser specs 14 PASS):

- Bug tas ikan: 60/60 casting diblokir + peringatan 55/60, ikan tidak dibuang diam-diam; sellValue persisten setelah reload.
- 4 bug ekonomi: Coral fractional-coin faucet ditutup, econV sellValue diskala /3, mockETH disanitasi, nilai USD tas memakai sellValue terkunci.
- Coral dijauhkan: dock 155m dari spawn (sebelumnya 87m), sebanding Golden 158m / Deep 206m.
- Pulau jauh hanya dirender saat mendekati (LOD dock <110m, full-build saat approach/<55m); spawn hanya Home.
- Jarak navigasi/map = Euclidean ke dock asli.
- Gate pulau LEVEL SAJA: Coral Lv5, Deep Lv11, Golden Lv21, tanpa syarat kapal.
- Marker tujuan pulau: panah arah + nama + jarak akurat di HUD, batal/tiba otomatis.
- Rod Histatu lore 5 tier (Driftwood/Emberbark/Marshstalker/Coralspine/Duskweaver) di tangan + shop preview identik.

PR ini menyinkronkan data bersamanya ke packages/shared (world.ts). Visual rod, marker HUD, dan render streaming masih di legacy single-file client yang belum dimigrasi ke apps/web, jadi tidak dimasukkan sebagai HTML 9,7MB ke repo monorepo ini.
