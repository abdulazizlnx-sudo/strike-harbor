/**
 * Adapter wiring client web -> API Fastify, titik integrasi minimal.
 *
 * Yang diintegrasikan di sini (aman, tanpa mengubah gameplay/visual):
 *   - Saat START / creator Done diklik: guest auth (nickname + karakter
 *     dibaca dari save lokal `fishingBattleV1`), loadSave, lalu WS
 *     auth pesan pertama + join (presence).
 *   - Save berkala 30 detik + saat tab disembunyikan: hanya characterId
 *     (satu-satunya field client-owned yang diterima POST /save selain
 *     tutorialStep; koin/XP/level server-authoritative).
 *   - Event server diteruskan sebagai CustomEvent window
 *     (strike-harbor:chat / :presence / :move / :market / :quest /
 *      :net-status) dan API diekspos di window.StrikeHarborNet.
 *   - Fallback offline: API mati/gagal -> console.warn, status "offline",
 *     game jalan persis seperti sebelumnya (localStorage). Tidak ada
 *     throw ke bundle, tidak ada UI baru.
 *
 * Batas integrasi (jujur): bundle legacy (game.bundle.js) masih bicara
 * protokol server Python lama secara internal dan tertutup — fetch
 * /api/register|login|save, WS /ws?token=... dengan pesan {t:"state"|"chat"},
 * state game `v` dan remote player tidak diekspos (hanya window.__mp /
 * __mpAutoStart). Jadi adapter ini TIDAK menggantikan multiplayer/save
 * internal bundle: posisi pemain lokal belum terkirim (sendMove tersedia
 * di window.StrikeHarborNet untuk hook bundle), remote player dari API
 * baru belum dirender bundle, dan chat UI bundle belum terhubung ke
 * chat API baru. Hook yang masih perlu di bundle didokumentasikan di
 * README bagian "Wiring client ke API Fastify".
 */

import { createNetClient } from "./api-client.js";

const LOCAL_SAVE_KEY = "fishingBattleV1";
const SAVE_INTERVAL_MS = 30_000;

function readLocalSave() {
  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function localIdentity() {
  const save = readLocalSave();
  const character = save.character ?? {};
  let nickname = String(
    character.name
      ?? document.getElementById("creatorName")?.value
      ?? "",
  ).trim().slice(0, 16);
  if (nickname.length < 2) nickname = "Angler";
  const idx = Number.isInteger(character.characterId) ? character.characterId : 1;
  const characterId = `char${Math.min(5, Math.max(0, idx))}`;
  return { nickname, characterId };
}

export function initStrikeHarborNet() {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (window.StrikeHarborNet) return window.StrikeHarborNet;

  const client = createNetClient();
  let started = false;
  let starting = false;
  let saveTimer = null;

  const dispatch = (name, detail) =>
    window.dispatchEvent(new CustomEvent(name, { detail }));

  client.on("status", (detail) => dispatch("strike-harbor:net-status", detail));
  client.on("presence", (players) => dispatch("strike-harbor:presence", players));
  client.on("player:move", (payload) => dispatch("strike-harbor:move", payload));
  client.on("chat:message", (payload) => dispatch("strike-harbor:chat", payload));
  client.on("market:update", (payload) => dispatch("strike-harbor:market", payload));
  client.on("quest:update", (payload) => dispatch("strike-harbor:quest", payload));
  client.on("error", (payload) =>
    console.warn("[StrikeHarborNet] error dari server:", payload?.code, payload?.message));

  async function saveNow() {
    if (!client.token) return null;
    try {
      return await client.saveGame({ characterId: localIdentity().characterId });
    } catch (e) {
      console.warn("[StrikeHarborNet] save ke API gagal (tetap offline-safe):", e.message);
      return null;
    }
  }

  async function start() {
    if (starting) return client.status;
    starting = true;
    started = true;
    try {
      const { nickname, characterId } = localIdentity();
      await client.ensureSession(nickname, { characterId });
      const save = await client.loadSave();
      await client.connectWs({ characterId });
      console.info(
        `[StrikeHarborNet] online sebagai ${save.player?.username} `
        + `(level ${save.player?.level}, ${client.players.length} pemain lain terlihat)`,
      );
      if (!saveTimer) saveTimer = setInterval(saveNow, SAVE_INTERVAL_MS);
    } catch (e) {
      // Fallback offline: game tidak boleh crash gara-gara API.
      console.warn(
        "[StrikeHarborNet] API Fastify tidak terjangkau, main offline "
        + "seperti biasa (localStorage):", e.message,
      );
    } finally {
      starting = false;
    }
    return client.status;
  }

  const api = {
    client,
    config: client.config,
    start,
    saveNow,
    sendChat: (text) => client.sendChat(text),
    sendMove: (pos, rotY, state) => client.sendMove(pos, rotY, state),
    get status() { return client.status; },
    get online() { return client.online; },
    get players() { return client.players; },
  };
  window.StrikeHarborNet = api;

  // Game start = klik START (atau selesai creator). Delay kecil supaya
  // bundle sempat menulis save lokal (nickname/karakter) lebih dulu.
  document.getElementById("startBtn")
    ?.addEventListener("click", () => setTimeout(start, 700));
  document.getElementById("creatorDone")
    ?.addEventListener("click", () => setTimeout(start, 1_000));
  window.addEventListener("online", () => { if (started && !client.online) start(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });

  return api;
}

// Auto-init di browser; di Node (test) modul ini tidak melakukan apa-apa.
initStrikeHarborNet();
