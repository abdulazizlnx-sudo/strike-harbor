/**
 * E2E headless layer network web (src/net/api-client.js) melawan API
 * Fastify yang sedang jalan. Layer yang sama persis dengan yang dipakai
 * browser; di Node storage di-shim memori dan WebSocket/fetch global.
 *
 * Cara jalan:
 *   # terminal 1: API (DB temp, port bebas)
 *   cd apps/api && PORT=3101 DATABASE_URL=file:/tmp/sh-e2e.db npm start
 *   # terminal 2:
 *   cd apps/web && API_URL=http://127.0.0.1:3101 npm run test:net
 *
 * Skenario: guest login -> me -> save -> load (field ekonomi client
 * diabaikan) -> WS auth/join dua client -> presence -> move -> chat
 * diterima client kedua -> API mati = error bersih (fallback offline).
 */
import assert from "node:assert/strict";
import { createNetClient, createMemoryStorage } from "../src/net/api-client.js";
import { addressOf, signMessage } from "../../api/test/helpers/wallet-sign.mjs";

/** Mock MetaMask EIP-1193: akun + personal_sign pakai kunci test. */
const mockMetaMask = (privateKey) => ({
  async request({ method, params }) {
    if (method === "eth_requestAccounts" || method === "eth_accounts") {
      return [addressOf(privateKey)];
    }
    if (method === "personal_sign") return signMessage(privateKey, params[0]);
    if (method === "eth_chainId") return "0x1237"; // 4663
    throw new Error(`mock MetaMask: method ${method} tidak didukung`);
  },
});

const apiUrl = process.env.API_URL ?? "http://127.0.0.1:3001";
const suffix = Math.random().toString(36).slice(2, 7);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function waitForEvent(client, type, predicate = () => true, timeoutMs = 5_000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      off();
      reject(new Error(`timeout menunggu event ${type}`));
    }, timeoutMs);
    const off = client.on(type, (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      off();
      resolve(payload);
    });
  });
}

const mkClient = () => createNetClient({
  apiUrl,
  storage: createMemoryStorage(),
  logger: { warn: (...a) => console.log("  [net warn]", ...a), info: () => {} },
});

let step = 0;
const pass = (label) => console.log(`PASS ${++step}. ${label}`);

async function main() {
  const a = mkClient();
  const b = mkClient();

  // 1. Config wajib + guest ditolak + login MetaMask + me()
  const cfg = await a.authConfig();
  assert.equal(cfg.authRequireWallet, true);
  assert.equal(cfg.entryGateEnabled, true);
  await assert.rejects(
    () => a.guestAuth(`E2EGuest${suffix}`),
    (e) => e.code === "WALLET_REQUIRED",
  );
  const login = await a.loginWithWallet(mockMetaMask(3),
    { nickname: `E2EAlice${suffix}`, characterId: "char2" });
  assert.equal(login.entry.status, "owner");
  assert.ok(login.token.length >= 32, "token session opaque");
  assert.equal(login.player.username, `E2EAlice${suffix}`);
  assert.equal(login.player.characterId, "char2");
  assert.ok(a.token, "token tersimpan di storage");
  const me = await a.me();
  assert.equal(me.player.id, login.player.id);
  pass("config wajib + guest ditolak + loginWithWallet + token + me()");

  // 2. Save -> load; koin dari client wajib diabaikan server.
  const coinsBefore = me.player.coins;
  await a.saveGame({ characterId: "char3", tutorialStep: 2, coins: 999_999 });
  const loaded = await a.loadSave();
  assert.equal(loaded.player.characterId, "char3");
  assert.equal(loaded.player.tutorialStep, 2);
  assert.equal(loaded.player.coins, coinsBefore, "koin client diabaikan server");
  assert.ok(Array.isArray(loaded.gear) && Array.isArray(loaded.quests));
  pass("saveGame -> loadSave (characterId/tutorialStep tersimpan, koin client diabaikan)");

  // 3. Login wallet lagi = akun sama, progres sama.
  const again = await a.loginWithWallet(mockMetaMask(3),
    { nickname: `E2EAlice${suffix}`, characterId: "char3" });
  assert.equal(again.player.id, login.player.id);
  assert.equal(again.returning, true);
  pass("loginWithWallet lagi = akun sama (returning)");

  // 4. WS client A: auth pesan pertama + join -> snapshot kosong.
  const joinA = await a.connectWs({ characterId: "char3" });
  assert.equal(a.status, "online");
  assert.equal(joinA.players.length, 0);
  pass("WS A auth pesan pertama + join + world:snapshot");

  // 5. WS client B: snapshot melihat A; A menerima player:join B.
  await b.loginWithWallet(mockMetaMask(4), { nickname: `E2EBob${suffix}`, characterId: "char1" });
  const aSeesJoin = waitForEvent(a, "player:join",
    (p) => p.player.username === `E2EBob${suffix}`);
  const joinB = await b.connectWs({ characterId: "char1" });
  assert.equal(joinB.players.length, 1);
  assert.equal(joinB.players[0].username, `E2EAlice${suffix}`);
  await aSeesJoin;
  assert.equal(a.players.length, 1);
  pass("presence: snapshot B berisi A, A menerima player:join B");

  // 6. Move A (~10Hz throttle) diterima B sebagai player:move.
  const bSeesMove = waitForEvent(b, "player:move",
    (p) => p.playerId === login.player.id && p.pos[0] === 2);
  assert.equal(a.sendMove([1, 0, 0], 0.5, "walk"), true);
  await wait(150); // lewat jendela throttle + batas drop server 90ms
  assert.equal(a.sendMove([2, 0, 0], 0.5, "walk"), true);
  const move = await bSeesMove;
  assert.deepEqual(move.pos, [2, 0, 0]);
  pass("sendMove A diterima B (player:move pos [2,0,0])");

  // 7. Chat A diterima B.
  const text = `halo dari e2e ${suffix}`;
  const bSeesChat = waitForEvent(b, "chat:message", (p) => p.text === text);
  assert.equal(a.sendChat(text), true);
  const chat = await bSeesChat;
  assert.equal(chat.username, `E2EAlice${suffix}`);
  pass("sendChat A diterima B (chat:message)");

  // 8. REST pendukung: market/quest/leaderboard terbaca.
  const [market, quests, board] = await Promise.all([
    a.getMarket(), a.getQuests(), a.getLeaderboard(5),
  ]);
  assert.ok(Array.isArray(market.listings));
  assert.ok(Array.isArray(quests.daily));
  assert.ok(Array.isArray(board.items));
  pass("getMarket + getQuests + getLeaderboard");

  // 9. Disconnect B -> A menerima player:leave.
  const aSeesLeave = waitForEvent(a, "player:leave",
    (p) => p.playerId === b.player.id);
  b.disconnect();
  await aSeesLeave;
  a.disconnect();
  assert.equal(a.status, "offline");
  pass("disconnect B -> player:leave di A, status offline");

  // 10. Non-owner unpaid: login bisa, WS join ditolak entry.
  const c = mkClient();
  const cLogin = await c.loginWithWallet(mockMetaMask(5),
    { nickname: `E2ECarol${suffix}`, characterId: "char1" });
  assert.equal(cLogin.entry.status, "unpaid");
  assert.equal(cLogin.entry.canPlay, false);
  await assert.rejects(
    () => c.connectWs({ characterId: "char1" }),
    (e) => e.code === "ENTRY_PAYMENT_REQUIRED",
  );
  c.disconnect();
  pass("non-owner unpaid: WS join ditolak ENTRY_PAYMENT_REQUIRED");

  // 11. API mati: error bersih berkode NETWORK/TIMEOUT, bukan crash.
  const dead = createNetClient({
    apiUrl: "http://127.0.0.1:9",
    storage: createMemoryStorage(),
    requestTimeoutMs: 2_000,
    logger: { warn: () => {} },
  });
  await assert.rejects(
    () => dead.loginWithWallet(mockMetaMask(3), { nickname: `E2EDead${suffix}` }),
    (e) => ["NETWORK", "TIMEOUT"].includes(e.code),
  );
  pass("API mati -> ApiError NETWORK/TIMEOUT (gerbang menampilkan error)");

  console.log(`\nE2E net layer: ${step}/${step} PASS (API ${apiUrl})`);
}

main().catch((e) => {
  console.error(`\nFAIL setelah ${step} langkah PASS:`, e);
  process.exit(1);
});
