import { defineConfig } from "vite";

// Strike Harbor web client.
//
// - index.html is the entry; it loads three ES-module scripts in the same
//   order the inline scripts ran in the original single file:
//   boot-guard -> season-gate -> game.bundle (see EXTRACTION_NOTES.md).
// - public/assets/** is served/copied as-is at /assets/** (54 .glb models,
//   4 .mp3, 1 .svg). The game bundle fetches them by absolute path, so the
//   app must be served from the domain root (base "/").
// - The game bundle also calls same-origin /api/* and /ws (multiplayer).
//   In production those must be routed to the API server. For local dev,
//   once the API port is fixed, add e.g.:
//     server: { proxy: { "/api": "http://localhost:<port>",
//                        "/ws": { target: "ws://localhost:<port>", ws: true } } }
//   Without it the game still runs; multiplayer just stays offline
//   (same as opening the original file over plain HTTP with no backend).
export default defineConfig({
  build: {
    // game.bundle.js is the original ~1 MB minified Three.js+game bundle;
    // the default 500 kB warning is expected, not a regression.
    chunkSizeWarningLimit: 1200,
  },
});
