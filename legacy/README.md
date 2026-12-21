# Legacy single-file client (live Altare build source)

Source lengkap client yang live di Altare per 21 Dec 2026:
- `src/game.js` — semua gameplay + visual, termasuk rod Histatu 5 tier
  (Driftwood/Emberbark/Marshstalker/Coralspine/Duskweaver), marker tujuan
  pulau (panah arah + jarak), gate pulau level-only (Coral Lv5, Deep Lv11,
  Golden Lv21), Coral 155m + render pulau jauh saat mendekati, tas ikan
  60/55, ekonomi coin-sell-only.
- `src/template.html` — shell/HUD.
- `build.py` — builder single-file HTML.
- `tests/` — acceptance/regression tests.
- `multiplayer/server.py` — server multiplayer beta (Altare).
- `docs/CHANGELOG.md`

Tidak termasuk: HTML hasil build (~9.7MB, hasil build.py) dan aset biner
GLB/audio/karakter (di luar repo, lisensi CC0/CC BY; build.py membaca dari
folder aset lokal). Kode update tidak ada yang tertinggal di folder ini.
