/**
 * Adapter wiring client web -> API Fastify, titik integrasi minimal.
 *
 * Yang diintegrasikan di sini (aman, tanpa mengubah gameplay/visual):
 *   - Mode wajib wallet (default server): overlay login di
 *     wallet-ui.js memblokir START sampai connect wallet (MetaMask/
 *     OKX/Phantom/dll via EIP-6963) + sign +
 *     entry lolos (owner bypass / paid). Adapter start() login wallet
 *     (nickname + karakter dari save lokal `fishingBattleV1`),
 *     loadSave, lalu WS auth pesan pertama + join (presence).
 *   - Beta lama (AUTH_REQUIRE_WALLET=false): guest auth seperti dulu.
 *   - Save berkala 30 detik + saat tab disembunyikan: hanya characterId
 *     (satu-satunya field client-owned yang diterima POST /save selain
 *     tutorialStep; koin/XP/level server-authoritative).
 *   - Event server diteruskan sebagai CustomEvent window
 *     (strike-harbor:chat / :presence / :move / :market / :quest /
 *      :net-status) dan API diekspos di window.StrikeHarborNet.
 *   - Fallback offline HANYA beta lama. Mode wajib: API mati / belum
 *     login wallet / entry belum bayar = game tidak mulai, overlay
 *     menampilkan alasan + tombol coba lagi / bayar.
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
import {
  discoverWallets, findWalletForAddress, rememberWallet, rememberedWalletId,
} from "./wallet-provider.js";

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
      console.warn("[StrikeHarborNet] API save failed (still offline-safe):", e.message);
      return null;
    }
  }

  let authCfg = null;
  let gateEntry = null;
  let selectedWallet = null; // { id, info, provider } pilihan pemain

  function setWallet(wallet) {
    if (wallet?.provider?.request) {
      selectedWallet = wallet;
      rememberWallet(wallet);
    }
    return selectedWallet;
  }

  async function resolveWallet() {
    if (selectedWallet) return selectedWallet;
    const wallets = await discoverWallets();
    const remembered = wallets.find((w) => w.id === rememberedWalletId());
    if (remembered) return setWallet(remembered);
    if (wallets.length === 1) return setWallet(wallets[0]);
    return null; // banyak wallet: pemain harus memilih di overlay
  }

  async function refreshAuthConfig() {
    authCfg = await client.authConfig();
    dispatch("strike-harbor:owner-changed", {
      isOwner: Boolean(window.__shOwner || gateEntry?.isOwner),
      entry: gateEntry,
      authConfig: authCfg,
    });
    return authCfg;
  }

  /** Sesi tersimpan masih sah untuk mode wajib? Wallet terhubung +
   *  entry lolos. Null bila harus login wallet (lagi). */
  async function reusableWalletSession() {
    if (!client.token) return null;
    try {
      const { player: me } = await client.me();
      if (!me?.walletAddress) return null;
      // Akun aktif wallet terpilih harus sama dengan wallet sesi
      // (cek diam tanpa popup). Belum tahu wallet-nya: cari yang
      // akun aktifnya cocok, sekalian dipakai buat bayar entry.
      const wallet = selectedWallet
        ?? await findWalletForAddress(me.walletAddress);
      if (wallet) {
        setWallet(wallet);
        const accounts = await wallet.provider
          .request({ method: "eth_accounts" }).catch(() => []);
        const active = String(accounts?.[0] ?? "").toLowerCase();
        if (active && active !== me.walletAddress.toLowerCase()) return null;
      }
      const { entry } = await client.entryStatus();
      gateEntry = entry;
      window.__shEntry = entry ?? null;
      window.__shOwner = Boolean(entry?.isOwner);
      dispatch("strike-harbor:owner-changed", { isOwner: window.__shOwner, entry });
      // Sesi wallet sah dikembalikan walau entry belum lolos, supaya
      // start() melempar ENTRY_PAYMENT_REQUIRED tanpa minta sign ulang
      // tiap klik Connect (modal stuck + signature berulang).
      return entry?.walletAddress ? entry : null;
    } catch {
      return null;
    }
  }

  async function start(wallet) {
    if (wallet) setWallet(wallet);
    if (starting) return client.status;
    starting = true;
    started = true;
    try {
      const { nickname, characterId } = localIdentity();
      const cfg = authCfg ?? await refreshAuthConfig().catch(() => null);
      if (cfg?.authRequireWallet) {
        // Mode wajib: tidak ada fallback offline/guest.
        const reusable = await reusableWalletSession();
        if (!reusable) {
          const chosen = await resolveWallet();
          if (!chosen) {
            const err = new Error(
              "Choose a wallet to connect (MetaMask, OKX Wallet, Phantom, …).");
            err.code = "CHOOSE_WALLET";
            throw err;
          }
          const data = await client.loginWithWallet(chosen.provider,
            { nickname, characterId });
          gateEntry = data.entry;
          window.__shEntry = gateEntry ?? null;
          window.__shOwner = Boolean(gateEntry?.isOwner);
          dispatch("strike-harbor:owner-changed", { isOwner: window.__shOwner, entry: gateEntry });
        }
        if (!gateEntry?.canPlay) {
          const err = new Error(
            "Season entry not paid yet. Pay the entry first to enter.");
          err.code = "ENTRY_PAYMENT_REQUIRED";
          err.entry = gateEntry;
          throw err;
        }
      } else {
        await client.ensureSession(nickname, { characterId });
      }
      const save = await client.loadSave();
      await client.connectWs({ characterId });
      console.info(
        `[StrikeHarborNet] online as ${save.player?.username} `
        + `(level ${save.player?.level}, ${client.players.length} other players visible)`,
      );
      if (!saveTimer) saveTimer = setInterval(saveNow, SAVE_INTERVAL_MS);
      dispatch("strike-harbor:gate-passed", { entry: gateEntry });
    } catch (e) {
      if (authCfg?.authRequireWallet) {
        console.warn("[StrikeHarborNet] auth/entry gate not passed yet:", e.message);
        dispatch("strike-harbor:gate-blocked", { code: e.code, message: e.message, entry: e.entry ?? gateEntry });
        throw e;
      }
      // Beta lama: fallback offline, game tidak crash gara-gara API.
      console.warn(
        "[StrikeHarborNet] Fastify API unreachable, playing offline "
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
    refreshAuthConfig,
    discoverWallets,
    setWallet,
    get selectedWallet() { return selectedWallet; },
    get authConfig() { return authCfg; },
    get gateEntry() { return gateEntry; },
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
