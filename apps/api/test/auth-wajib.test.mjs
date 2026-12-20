/**
 * Mode wajib MetaMask (keputusan pemilik 19 Des 2026): semua pemain
 * login pakai wallet + bayar entry $2, owner bypass. Default env
 * AUTH_REQUIRE_WALLET=true dan gate entry ikut aktif.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildApp } from "../dist/app.js";
import { loadEnv } from "../dist/config/env.js";
import { addressOf, signMessage } from "./helpers/wallet-sign.mjs";

const OWNER = addressOf(1);
const PLAYER = addressOf(3);
const RECIPIENT = addressOf(9);
const GOOD_TX = "0x" + "cd".repeat(32);

async function startApp(overrides = {}) {
  const app = await buildApp(loadEnv({
    databasePath: ":memory:", nodeEnv: "test", port: 0,
    ownerWallets: [OWNER], entryRecipient: RECIPIENT,
    entryChainId: 4663, ...overrides,
  }));
  await app.listen({ port: 0, host: "127.0.0.1" });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };
  const walletLogin = async (privateKey, nickname = "KaptenWallet", characterId = "char2") => {
    const address = addressOf(privateKey);
    const ch = await call("POST", "/auth/wallet/challenge", { address });
    assert.equal(ch.status, 200, JSON.stringify(ch.json));
    const signature = signMessage(privateKey, ch.json.data.message);
    return call("POST", "/auth/wallet/login",
      { address, signature, nonce: ch.json.data.nonce, nickname, characterId });
  };
  const wsJoin = (token) => new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws");
    const seen = [];
    const timer = setTimeout(() => { ws.close(); resolve(seen); }, 3000);
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", payload: { token } }));
    ws.onmessage = (msg) => {
      const ev = JSON.parse(String(msg.data));
      seen.push(ev);
      if (ev.type === "auth:ok") ws.send(JSON.stringify({ type: "join", payload: {} }));
      if (ev.type === "world:snapshot" || ev.type === "error") {
        clearTimeout(timer); ws.close(); resolve(seen);
      }
    };
    ws.onerror = reject;
  });
  return { app, base, call, walletLogin, wsJoin };
}

test("default env: wajib wallet + gate aktif; config publik jujur", async () => {
  const prevA = process.env.AUTH_REQUIRE_WALLET;
  const prevG = process.env.ENTRY_GATE_ENABLED;
  delete process.env.AUTH_REQUIRE_WALLET;
  delete process.env.ENTRY_GATE_ENABLED;
  try {
    const env = loadEnv({ databasePath: ":memory:" });
    assert.equal(env.authRequireWallet, true);
    assert.equal(env.entryGateEnabled, true);
  } finally {
    if (prevA !== undefined) process.env.AUTH_REQUIRE_WALLET = prevA;
    if (prevG !== undefined) process.env.ENTRY_GATE_ENABLED = prevG;
  }
  const { app, call } = await startApp();
  try {
    const cfg = await call("GET", "/auth/config");
    assert.equal(cfg.json.data.authRequireWallet, true);
    assert.equal(cfg.json.data.entryGateEnabled, true);
    assert.equal(cfg.json.data.entryChainId, 4663);
  } finally { await app.close(); }
});

test("guest ditolak; wallet baru dibuat, wallet lama progres sama; signature invalid ditolak", async () => {
  const { app, call, walletLogin } = await startApp();
  try {
    const guest = await call("POST", "/auth/guest", { nickname: "GuestNakal" });
    assert.equal(guest.status, 403);
    assert.equal(guest.json.error.code, "WALLET_REQUIRED");

    // Signature dari kunci lain = 401, akun tidak dibuat.
    const ch = await call("POST", "/auth/wallet/challenge", { address: PLAYER });
    const bad = await call("POST", "/auth/wallet/login", {
      address: PLAYER, nonce: ch.json.data.nonce,
      signature: signMessage(4, ch.json.data.message),
      nickname: "KaptenWallet",
    });
    assert.equal(bad.status, 401);
    assert.equal(bad.json.error.code, "INVALID_SIGNATURE");

    const first = await walletLogin(3);
    assert.equal(first.status, 201, JSON.stringify(first.json));
    assert.equal(first.json.data.returning, false);
    assert.equal(first.json.data.player.username, "KaptenWallet");
    assert.equal(first.json.data.player.characterId, "char2");
    assert.equal(first.json.data.player.walletAddress, PLAYER);
    assert.equal(first.json.data.entry.status, "unpaid");
    assert.equal(first.json.data.entry.canPlay, false);

    const again = await walletLogin(3, "NamaLain", "char3");
    assert.equal(again.status, 200);
    assert.equal(again.json.data.returning, true);
    assert.equal(again.json.data.player.id, first.json.data.player.id);
    assert.equal(again.json.data.player.username, "KaptenWallet");
    assert.equal(again.json.data.player.coins, first.json.data.player.coins);
  } finally { await app.close(); }
});

test("non-owner unpaid: WS join + save + economy ditolak; owner bypass WS", async () => {
  const { app, call, walletLogin, wsJoin } = await startApp();
  try {
    const player = (await walletLogin(3)).json.data;
    const events = await wsJoin(player.token);
    assert.ok(events.some((e) => e.type === "error"
      && e.payload.code === "ENTRY_PAYMENT_REQUIRED"), JSON.stringify(events));
    assert.ok(!events.some((e) => e.type === "world:snapshot"));

    const save = await call("POST", "/save", { characterId: "char1" }, player.token);
    assert.equal(save.status, 403);
    assert.equal(save.json.error.code, "ENTRY_PAYMENT_REQUIRED");
    const inv = await call("GET", "/inventory", undefined, player.token);
    assert.equal(inv.status, 403);
    // Status/quote tetap bisa diakses supaya bisa bayar.
    const status = await call("GET", "/entry/status", undefined, player.token);
    assert.equal(status.status, 200);
    assert.equal(status.json.data.entry.status, "unpaid");

    const owner = (await walletLogin(1, "OwnerKapten")).json.data;
    assert.equal(owner.entry.status, "owner");
    assert.equal(owner.entry.canPlay, true);
    const ownerEvents = await wsJoin(owner.token);
    assert.ok(ownerEvents.some((e) => e.type === "world:snapshot"),
      JSON.stringify(ownerEvents));
    const ownerSave = await call("POST", "/save", { characterId: "char1" }, owner.token);
    assert.equal(ownerSave.status, 200);
  } finally { await app.close(); }
});

test("paid lolos: quote $2,03 -> bayar -> WS join + save bisa", async () => {
  // Mock harga ETH $4000 + RPC Robinhood: tx PLAYER -> RECIPIENT
  // senilai quote persis (0,0005075 ETH).
  const quoteWei = 507_500_000_000_000n;
  const mock = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.url === "/price") {
        res.end(JSON.stringify({ data: { amount: "4000" } }));
        return;
      }
      const { method } = JSON.parse(raw || "{}");
      let result = null;
      if (method === "eth_chainId") result = "0x1237"; // 4663
      else if (method === "eth_getTransactionByHash") {
        result = { from: PLAYER, to: RECIPIENT, value: "0x" + quoteWei.toString(16) };
      } else if (method === "eth_getTransactionReceipt") result = { status: "0x1" };
      res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    });
  });
  await new Promise((r) => mock.listen(0, "127.0.0.1", r));
  const mockBase = `http://127.0.0.1:${mock.address().port}`;
  const { app, call, walletLogin, wsJoin } = await startApp({
    entryRpcUrl: mockBase, entryPriceSourceUrl: `${mockBase}/price`,
    entryPriceCacheSeconds: 0,
  });
  try {
    const player = (await walletLogin(3)).json.data;
    const quote = await call("GET", "/entry/quote", undefined, player.token);
    assert.equal(quote.status, 200, JSON.stringify(quote.json));
    assert.equal(quote.json.data.quote.amountWei, quoteWei.toString());
    assert.equal(quote.json.data.quote.bufferedPriceUsd, 2.03);

    const pay = await call("POST", "/entry/payment", { txHash: GOOD_TX }, player.token);
    assert.equal(pay.json.data.verdict, "verified", JSON.stringify(pay.json));
    assert.equal(pay.json.data.entry.status, "paid");
    assert.equal(pay.json.data.entry.canPlay, true);

    const events = await wsJoin(player.token);
    assert.ok(events.some((e) => e.type === "world:snapshot"), JSON.stringify(events));
    const save = await call("POST", "/save", { characterId: "char1" }, player.token);
    assert.equal(save.status, 200);
  } finally { await app.close(); mock.close(); }
});

test("sesi guest lama tanpa wallet ditolak saat mode wajib (DB sama)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sh-auth-"));
  const dbPath = join(dir, "game.db");
  try {
    const legacy = await startApp({
      databasePath: dbPath, authRequireWallet: false, entryGateEnabled: false,
    });
    const guest = await legacy.call("POST", "/auth/guest", { nickname: "PemainLama" });
    assert.equal(guest.status, 201);
    const legacyToken = guest.json.data.token;
    await legacy.app.close();

    const required = await startApp({ databasePath: dbPath });
    try {
      const save = await required.call("POST", "/save", {}, legacyToken);
      assert.equal(save.status, 403);
      assert.equal(save.json.error.code, "WALLET_REQUIRED");
      const events = await required.wsJoin(legacyToken);
      assert.ok(events.some((e) => e.type === "error"
        && e.payload.code === "WALLET_REQUIRED"), JSON.stringify(events));
      // Pemain lama bisa link wallet lewat sesi lamanya lalu login wallet.
      const ch = await required.call("POST", "/auth/wallet/challenge",
        { address: PLAYER }, legacyToken);
      assert.equal(ch.status, 200, JSON.stringify(ch.json));
      const linked = await required.call("POST", "/auth/wallet", {
        address: PLAYER, nonce: ch.json.data.nonce,
        signature: signMessage(3, ch.json.data.message),
      }, legacyToken);
      assert.equal(linked.status, 200, JSON.stringify(linked.json));
      const login = await required.walletLogin(3);
      assert.equal(login.json.data.player.username, "PemainLama");
      assert.equal(login.json.data.returning, true);
    } finally { await required.app.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
