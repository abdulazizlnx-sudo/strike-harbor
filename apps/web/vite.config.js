import { defineConfig } from "vite";

// Strike Harbor web client.
//
// - index.html is the entry; it loads three ES-module scripts in the same
//   order the inline scripts ran in the original single file:
//   boot-guard -> season-gate -> game.bundle (see EXTRACTION_NOTES.md).
// - public/assets/** is served/copied as-is at /assets/** (54 .glb models,
//   4 .mp3, 1 .svg). The game bundle fetches them by absolute path, so the
//   app must be served from the domain root (base "/").
// - Wiring ke API Fastify ada di src/net/ (adapter.js + api-client.js),
//   konfigurasi lewat VITE_API_URL / VITE_WS_URL (lihat .env.example);
//   default lokal http://localhost:3001, jadi proxy dev tidak diperlukan
//   (CORS di API harus memuat origin web). API mati = fallback offline,
//   game tetap jalan dari localStorage.
// - Bundle legacy sendiri masih memanggil same-origin /api/* dan /ws
//   protokol server Python lama secara internal; itu belum diganti
//   (batas integrasi didokumentasikan di src/net/adapter.js + README).
export default defineConfig({
  build: {
    // game.bundle.js is the original ~1 MB minified Three.js+game bundle;
    // the default 500 kB warning is expected, not a regression.
    chunkSizeWarningLimit: 1200,
  },
});
