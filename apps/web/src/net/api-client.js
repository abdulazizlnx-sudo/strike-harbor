/**
 * Layer network client web Strike Harbor -> API Fastify (apps/api).
 *
 * Kontrak mengikuti packages/shared (types.ts) + implementasi B1:
 *   REST envelope { success, data } / { success:false, error:{code,message} }
 *   GET  /auth/config -> { authRequireWallet, entryGateEnabled, ... }
 *   POST /auth/wallet/challenge { address } (tanpa sesi = login)
 *   POST /auth/wallet/login { address, signature, nonce, nickname?,
 *        characterId? } -> { token, player, returning, entry }
 *        Mode wajib wallet (default server): ini login utamanya,
 *        akun dibuat otomatis bila wallet baru.
 *   POST /auth/guest { nickname, characterId? } -> hanya beta lama
 *        (AUTH_REQUIRE_WALLET=false); mode wajib ditolak 403.
 *   GET  /auth/me            (Bearer) -> { player }
 *   GET  /players/me         (Bearer) -> { player, gear, fishdex, quests }
 *   POST /save               (Bearer) { characterId?, tutorialStep? }
 *        Field ekonomi (koin/XP/level) memang diabaikan server
 *        (server-authoritative), jadi saveGame hanya mengirim dua field itu.
 *   GET  /market, /quests, /leaderboard, /inventory
 *   POST /shop/buy { itemId } (Idempotency-Key)
 *   WS   /ws, auth pesan pertama: { type:"auth", payload:{ token } }
 *        -> welcome, auth:ok, lalu client kirim { type:"join", ... }
 *        -> world:snapshot; berikutnya player:join/leave/move,
 *           chat:message, market:update, quest:update, catch:result, error.
 *        Client -> server: move (~10Hz, server drop >~10Hz + teleport
 *        reject), chat:send (rate limit 1/2 detik), fishing:cast/hook/land,
 *        ping.
 *
 * File ini sengaja tidak menyentuh DOM supaya bisa diimpor di Node untuk
 * test headless: storage/fetch/WebSocket bisa di-inject lewat options.
 * Default: localStorage (atau shim memori), global fetch, global WebSocket
 * (browser dan Node >= 22 sama-sama punya).
 */

import { resolveNetConfig } from "./config.js";

export const TOKEN_STORAGE_KEY = "strikeHarbor.sessionToken";
export const NICKNAME_STORAGE_KEY = "strikeHarbor.nickname";

export class ApiError extends Error {
  constructor(code, message, status) {
    super(message || code || "Request failed");
    this.name = "ApiError";
    this.code = code || "UNKNOWN";
    this.status = status ?? 0;
  }
}

/** Shim localStorage in-memory (Node / storage browser tidak tersedia). */
export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

function defaultStorage() {
  try {
    const s = globalThis.localStorage;
    if (s) {
      const probe = "__strikeHarbor_probe__";
      s.setItem(probe, "1");
      s.removeItem(probe);
      return s;
    }
  } catch {
    /* storage diblokir (private mode dsb) -> shim memori */
  }
  return createMemoryStorage();
}

function randomKey() {
  return globalThis.crypto?.randomUUID?.()
    ?? `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const MOVE_THROTTLE_MS = 100; // ~10Hz, selaras drop server (<90ms di-drop)
const PING_INTERVAL_MS = 25_000; // server memutus socket senyap >60 detik
const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 15_000;

export function createNetClient(options = {}) {
  const config = resolveNetConfig(options);
  const storage = options.storage ?? defaultStorage();
  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  const WebSocketImpl = options.WebSocketImpl ?? globalThis.WebSocket;
  const requestTimeoutMs = options.requestTimeoutMs ?? 8_000;
  const log = options.logger ?? console;

  let token = null;
  try { token = storage.getItem(TOKEN_STORAGE_KEY) || null; } catch { /* abaikan */ }
  let player = null;

  // --- status + event bus -------------------------------------------------
  let status = "offline"; // "offline" | "connecting" | "online"
  const handlers = new Map();
  function on(type, handler) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type).add(handler);
    return () => handlers.get(type)?.delete(handler);
  }
  function emit(type, payload) {
    for (const handler of handlers.get(type) ?? []) {
      try { handler(payload); } catch (e) { log.warn?.("[net] handler error", type, e); }
    }
    for (const handler of handlers.get("*") ?? []) {
      try { handler(type, payload); } catch (e) { log.warn?.("[net] handler error", type, e); }
    }
  }
  function setStatus(next) {
    if (status === next) return;
    status = next;
    emit("status", { status, online: next === "online" });
  }

  // --- REST ---------------------------------------------------------------
  async function request(path, { method = "GET", body, auth = true, idempotencyKey } = {}) {
    if (!fetchImpl) throw new ApiError("NO_FETCH", "fetch is not available in this runtime");
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), requestTimeoutMs)
      : null;
    let res;
    try {
      res = await fetchImpl(`${config.apiUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller?.signal,
      });
    } catch (e) {
      // API mati / jaringan putus / timeout: pemanggil yang memutuskan
      // fallback offline; di sini cukup error yang jelas.
      throw new ApiError(
        e?.name === "AbortError" ? "TIMEOUT" : "NETWORK",
        `Could not reach the API (${config.apiUrl || "same-origin"}${path}): ${e?.message ?? e}`,
      );
    } finally {
      if (timer) clearTimeout(timer);
    }

    const json = await res.json().catch(() => null);
    if (!res.ok || json?.success === false) {
      const err = json?.error ?? {};
      throw new ApiError(err.code ?? `HTTP_${res.status}`, err.message ?? `HTTP ${res.status}`, res.status);
    }
    // /health tanpa envelope; endpoint lain membungkus di .data.
    return json && typeof json === "object" && "data" in json ? json.data : json;
  }

  function persistSession(newToken, nickname) {
    token = newToken || null;
    try {
      if (token) storage.setItem(TOKEN_STORAGE_KEY, token);
      else storage.removeItem(TOKEN_STORAGE_KEY);
      if (nickname) storage.setItem(NICKNAME_STORAGE_KEY, nickname);
    } catch { /* storage penuh/diblokir: sesi tetap hidup di memori */ }
  }

  async function guestAuth(nickname, { characterId } = {}) {
    const name = String(nickname ?? "").trim().slice(0, 16);
    if (name.length < 2) throw new ApiError("INVALID_NICKNAME", "Nickname minimal 2 karakter");
    const data = await request("/auth/guest", {
      method: "POST",
      auth: false,
      body: { nickname: name, ...(characterId ? { characterId } : {}) },
    });
    persistSession(data.token, data.player?.username ?? name);
    player = data.player ?? null;
    return data; // { token, player, returning }
  }

  async function me() {
    const data = await request("/auth/me");
    player = data.player ?? player;
    return data; // { player }
  }

  /**
   * Pakai token tersimpan kalau masih valid dan nickname-nya sama;
   * kalau tidak (token basi / ganti nickname) login guest baru.
   * Nickname guest lama di server memang boleh masuk lagi (token baru,
   * progres terbawa) — perilaku B1, bukan celah client.
   */
  async function ensureSession(nickname, opts = {}) {
    if (token) {
      try {
        const data = await me();
        const wanted = String(nickname ?? "").trim().toLowerCase();
        if (!wanted || data.player?.username?.toLowerCase() === wanted) return data;
      } catch (e) {
        if (e.status !== 401) throw e; // API mati: jangan pura-pura login
        persistSession(null);
      }
    }
    return guestAuth(nickname, opts);
  }

  /** Save lengkap dari server: { player, gear, fishdex, quests }. */
  function loadSave() {
    return request("/players/me");
  }

  /**
   * Simpan field client-owned saja. Server mengabaikan koin/XP/level dari
   * client, jadi field ekonomi sengaja tidak dikirim sama sekali.
   */
  function saveGame(state = {}) {
    const body = {};
    if (typeof state.characterId === "string") body.characterId = state.characterId;
    if (typeof state.tutorialStep === "number") body.tutorialStep = state.tutorialStep;
    return request("/save", { method: "POST", body });
  }

  const getInventory = (limit = 50, offset = 0) =>
    request(`/inventory?limit=${limit}&offset=${offset}`);
  const getMarket = () => request("/market");
  const getQuests = () => request("/quests");
  const getLeaderboard = (limit = 50, offset = 0) =>
    request(`/leaderboard?limit=${limit}&offset=${offset}`, { auth: false });
  // --- Wallet + entry gate --------------------------------------------------
  const authConfig = () => request("/auth/config", { auth: false });
  const walletChallenge = (address, { auth = true } = {}) =>
    request("/auth/wallet/challenge", { method: "POST", body: { address }, auth });
  const walletLogin = (address, signature, nonce, { nickname, characterId } = {}) =>
    request("/auth/wallet/login", {
      method: "POST", auth: false,
      body: { address, signature, nonce,
        ...(nickname ? { nickname } : {}),
        ...(characterId ? { characterId } : {}) },
    });
  const linkWallet = (address, signature, nonce) =>
    request("/auth/wallet", { method: "POST", body: { address, signature, nonce } });
  const unlinkWallet = () => request("/auth/wallet/unlink", { method: "POST", body: {} });
  const entryStatus = () => request("/entry/status");
  // Quote entry $2 + buffer slippage 1,5% mengikuti ETH/USD terkini
  // (berlaku 120 detik): { quote, entry }.
  // quote.amountWei = jumlah transfer; gas dibayar terpisah oleh pengirim.
  const entryQuote = () => request("/entry/quote");
  const submitEntryPayment = (txHash) =>
    request("/entry/payment", { method: "POST", body: { txHash } });

  /**
   * Connect wallet browser (EIP-1193 provider pilihan pemain): minta akun,
   * ambil challenge dari server, personal_sign, link ke akun guest
   * yang sedang login. Butuh sesi dulu (ensureSession/start adapter).
   * Mengembalikan { walletAddress, entry }.
   */
  async function requestWalletAccount(ethereum) {
    if (!ethereum?.request) {
      throw new ApiError("NO_WALLET",
        "No EVM wallet found. Install MetaMask, OKX Wallet, or Phantom, then reload the page.");
    }
    let accounts;
    try {
      accounts = await ethereum.request({ method: "eth_requestAccounts" });
    } catch (e) {
      throw new ApiError(e?.code === 4001 ? "USER_REJECTED" : "WALLET_ERROR",
        e?.code === 4001
          ? "You rejected the wallet connection. Click Connect again to log in."
          : `Wallet error: ${e?.message ?? e}`);
    }
    const address = String(accounts?.[0] ?? "").toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(address)) {
      throw new ApiError("NO_ACCOUNT", "Your wallet did not provide an account address");
    }
    return address;
  }

  async function signChallenge(ethereum, address, message) {
    try {
      return await ethereum.request({
        method: "personal_sign", params: [message, address],
      });
    } catch (e) {
      throw new ApiError(e?.code === 4001 ? "USER_REJECTED" : "WALLET_ERROR",
        e?.code === 4001
          ? "You rejected the login signature. Click again and approve the signature to log in."
          : `Wallet error: ${e?.message ?? e}`);
    }
  }

  /**
   * Login wajib wallet: connect -> challenge tanpa sesi -> sign ->
   * akun berbasis wallet (baru otomatis / lama progres sama).
   * Nickname+karakter pilihan pemain dikirim untuk akun baru.
   * Mengembalikan { token, player, returning, walletAddress, entry }.
   */
  async function loginWithWallet(ethereum = globalThis.ethereum, { nickname, characterId } = {}) {
    const address = await requestWalletAccount(ethereum);
    const { nonce, message } = await walletChallenge(address, { auth: false });
    const signature = await signChallenge(ethereum, address, message);
    const data = await walletLogin(address, signature, nonce, { nickname, characterId });
    persistSession(data.token, data.player?.username ?? nickname);
    player = data.player ?? null;
    emit("wallet", data);
    return data;
  }

  /**
   * Link wallet ke akun yang sedang login (beta lama / guest lama).
   * Mode wajib memakai loginWithWallet sebagai pintu utama.
   */
  async function connectWallet(ethereum = globalThis.ethereum) {
    if (!token) return loginWithWallet(ethereum);
    const address = await requestWalletAccount(ethereum);
    const { nonce, message } = await walletChallenge(address);
    const signature = await signChallenge(ethereum, address, message);
    const data = await linkWallet(address, signature, nonce);
    if (player) player = { ...player, walletAddress: data.walletAddress };
    emit("wallet", data);
    return data;
  }

  const sellFish = (itemId) =>
    request("/inventory/" + encodeURIComponent(itemId) + "/sell", { method: "POST", body: {}, idempotencyKey: randomKey() });
  const simulateCoralExchange = (coins, coinsPerCoral) =>
    request("/coral-market/simulate-exchange", { method: "POST", body: { coins, coinsPerCoral } });
  const shopBuy = (itemId) =>
    request("/shop/buy", { method: "POST", body: { itemId }, idempotencyKey: randomKey() });

  // --- WebSocket ------------------------------------------------------------
  let ws = null;
  let wsAuthed = false;
  let everAuthed = false; // pernah online -> putus = auto-reconnect
  let manualClose = false;
  let reconnectAttempt = 0;
  let reconnectTimer = null;
  let pingTimer = null;
  let lastCharacterId;
  let connectPromise = null;
  const players = new Map(); // playerId -> PublicPlayer (presence)

  function wsSend(event) {
    if (!ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify(event));
    return true;
  }

  function emitPresence() {
    emit("presence", [...players.values()]);
  }

  function handleServerEvent(event) {
    const { type, payload } = event ?? {};
    if (!type) return;
    switch (type) {
      case "world:snapshot":
        players.clear();
        for (const p of payload?.players ?? []) players.set(p.playerId, p);
        emitPresence();
        break;
      case "player:join":
        if (payload?.player) players.set(payload.player.playerId, payload.player);
        emitPresence();
        break;
      case "player:leave":
        players.delete(payload?.playerId);
        emitPresence();
        break;
      case "player:move": {
        const existing = players.get(payload?.playerId);
        if (existing) Object.assign(existing, payload);
        break;
      }
      default:
        break;
    }
    // Semua event server diteruskan apa adanya: chat:message,
    // market:update, quest:update, catch:result, fishing:bite, error, ...
    emit(type, payload);
  }

  function scheduleReconnect() {
    if (manualClose || reconnectTimer) return;
    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** reconnectAttempt)
      + Math.random() * 250;
    reconnectAttempt += 1;
    log.warn?.(`[net] WS putus, reconnect dalam ${Math.round(delay)}ms (percobaan ${reconnectAttempt})`);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWs({ characterId: lastCharacterId }).catch(() => { /* dijadwalkan ulang di onclose */ });
    }, delay);
  }

  /**
   * Buka WS, auth pesan pertama, join, resolve setelah world:snapshot.
   * Auto-reconnect backoff hanya setelah pernah berhasil auth; token
   * ditolak server = berhenti (token dibuang), bukan loop selamanya.
   */
  function connectWs({ characterId } = {}) {
    if (characterId !== undefined) lastCharacterId = characterId;
    if (ws && ws.readyState === 1 && wsAuthed) return Promise.resolve({ player });
    if (connectPromise) return connectPromise;
    if (!token) return Promise.reject(new ApiError("NO_TOKEN", "Log in before calling connectWs()"));
    if (!WebSocketImpl) return Promise.reject(new ApiError("NO_WEBSOCKET", "WebSocket is not available in this runtime"));

    manualClose = false;
    setStatus("connecting");

    connectPromise = new Promise((resolve, reject) => {
      let settled = false;
      const fail = (err) => {
        if (!settled) { settled = true; reject(err); }
      };
      const timeout = setTimeout(
        () => fail(new ApiError("WS_TIMEOUT", "Timed out waiting for WS auth/snapshot")),
        options.wsTimeoutMs ?? 10_000,
      );

      let socket;
      try {
        socket = new WebSocketImpl(config.wsUrl);
      } catch (e) {
        clearTimeout(timeout);
        setStatus("offline");
        fail(new ApiError("WS_CONNECT", `Failed to open WebSocket: ${e?.message ?? e}`));
        return;
      }
      ws = socket;
      wsAuthed = false;

      socket.onopen = () => {
        // Auth pesan pertama (keputusan blueprint #2, token tidak di URL).
        wsSend({ type: "auth", payload: { token } });
      };
      socket.onmessage = (msg) => {
        let event;
        try { event = JSON.parse(String(msg.data)); } catch { return; }
        handleServerEvent(event); // presence terisi sebelum resolve snapshot
        if (event.type === "auth:ok") {
          wsAuthed = true;
          everAuthed = true;
          reconnectAttempt = 0;
          player = event.payload?.player ?? player;
          setStatus("online");
          wsSend({ type: "join", payload: lastCharacterId ? { characterId: lastCharacterId } : {} });
        } else if (event.type === "world:snapshot") {
          clearTimeout(timeout);
          if (!settled) { settled = true; resolve({ player, players: [...players.values()] }); }
        } else if (event.type === "error" && !settled) {
          // Termasuk ENTRY_PAYMENT_REQUIRED setelah auth:ok (join
          // ditolak gate): reject jelas, jangan reconnect loop.
          clearTimeout(timeout);
          const code = event.payload?.code ?? "WS_ERROR";
          if (code === "UNAUTHORIZED") persistSession(null);
          if (["UNAUTHORIZED", "WALLET_REQUIRED", "ENTRY_PAYMENT_REQUIRED"].includes(code)) {
            manualClose = true;
          }
          fail(new ApiError(code, event.payload?.message ?? "Auth WS ditolak"));
        }
      };
      socket.onerror = () => {
        // onclose menyusul; detail error WS browser memang minim.
        try { socket.close(); } catch { /* abaikan */ }
      };
      socket.onclose = () => {
        clearTimeout(timeout);
        const shouldReconnect = everAuthed && !manualClose;
        if (ws === socket) ws = null;
        wsAuthed = false;
        players.clear();
        emitPresence();
        setStatus("offline");
        fail(new ApiError("WS_CLOSED", "WebSocket closed before the snapshot arrived"));
        if (shouldReconnect) scheduleReconnect();
      };

      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => wsSend({ type: "ping", payload: { ts: Date.now() } }), PING_INTERVAL_MS);
      if (typeof pingTimer === "object") pingTimer.unref?.();
    }).finally(() => { connectPromise = null; });

    return connectPromise;
  }

  function disconnect() {
    manualClose = true;
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    try { ws?.close(); } catch { /* abaikan */ }
    ws = null;
    wsAuthed = false;
    setStatus("offline");
  }

  // Move throttled ~10Hz: kirim langsung kalau sudah lewat jendela,
  // selain itu simpan yang terbaru dan kirim di akhir jendela (trailing).
  let lastMoveSentAt = 0;
  let pendingMove = null;
  let moveTimer = null;
  function flushMove() {
    moveTimer = null;
    if (!pendingMove) return;
    const payload = pendingMove;
    pendingMove = null;
    lastMoveSentAt = Date.now();
    wsSend({ type: "move", payload });
  }
  function sendMove(pos, rotY = 0, state = "idle") {
    const arr = Array.isArray(pos) ? pos : [pos?.x ?? 0, pos?.y ?? 0, pos?.z ?? 0];
    if (!wsAuthed) return false;
    pendingMove = { pos: [Number(arr[0]) || 0, Number(arr[1]) || 0, Number(arr[2]) || 0], rotY, state };
    const wait = MOVE_THROTTLE_MS - (Date.now() - lastMoveSentAt);
    if (wait <= 0) flushMove();
    else if (!moveTimer) moveTimer = setTimeout(flushMove, wait);
    return true;
  }

  function sendChat(text) {
    const clean = String(text ?? "").trim().slice(0, 200);
    if (!clean || !wsAuthed) return false;
    return wsSend({ type: "chat:send", payload: { text: clean } });
  }

  // Intent fishing (hasil roll tetap keputusan server).
  const fishingCast = (spotId, power) =>
    wsAuthed && wsSend({ type: "fishing:cast", payload: { spotId, ...(power !== undefined ? { power } : {}) } });
  const fishingHook = () => wsAuthed && wsSend({ type: "fishing:hook", payload: {} });
  const fishingLand = () => wsAuthed && wsSend({ type: "fishing:land", payload: {} });

  return {
    config,
    on,
    request,
    guestAuth,
    ensureSession,
    me,
    loadSave,
    saveGame,
    getInventory,
    getMarket,
    getQuests,
    getLeaderboard,
    shopBuy, sellFish, simulateCoralExchange,
    authConfig,
    walletChallenge,
    walletLogin,
    loginWithWallet,
    linkWallet,
    unlinkWallet,
    entryStatus,
    entryQuote,
    submitEntryPayment,
    connectWallet,
    connectWs,
    disconnect,
    sendMove,
    sendChat,
    fishingCast,
    fishingHook,
    fishingLand,
    get status() { return status; },
    get online() { return status === "online"; },
    get player() { return player; },
    get token() { return token; },
    get players() { return [...players.values()]; },
  };
}
