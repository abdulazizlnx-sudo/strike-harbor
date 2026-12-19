import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { buildApp } from "../dist/app.js";
import { loadEnv } from "../dist/config/env.js";
import { keccak256, recoverAddress, toHex } from "../dist/lib/wallet-crypto.js";
import { addressOf, signMessage } from "./helpers/wallet-sign.mjs";

const OWNER1 = addressOf(1);
const OWNER2 = addressOf(2);
const PLAYER = addressOf(3);
const OTHER = addressOf(4);

async function startApp(overrides = {}) {
  const app = await buildApp(loadEnv({
    databasePath: ":memory:", nodeEnv: "test", port: 0, ...overrides,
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
  const guest = async (nickname) => {
    const r = await call("POST", "/auth/guest", { nickname });
    assert.equal(r.status, 201, JSON.stringify(r.json));
    return r.json.data;
  };
  const link = async (token, privateKey) => {
    const address = addressOf(privateKey);
    const ch = await call("POST", "/auth/wallet/challenge", { address }, token);
    assert.equal(ch.status, 200, JSON.stringify(ch.json));
    const signature = signMessage(privateKey, ch.json.data.message);
    return call("POST", "/auth/wallet",
      { address, signature, nonce: ch.json.data.nonce }, token);
  };
  return { app, base, call, guest, link };
}

test("keccak + recovery EIP-191 valid/invalid", () => {
  assert.equal(toHex(keccak256(new Uint8Array())),
    "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
  assert.equal(OWNER1, "0x7e5f4552091a69125d5dfcb7b8c2659029395bdf");
  const sig = signMessage(1, "halo strike harbor");
  assert.equal(recoverAddress("halo strike harbor", sig), OWNER1);
  assert.notEqual(recoverAddress("pesan lain", sig), OWNER1);
  assert.equal(recoverAddress("halo strike harbor", "0x1234"), null);
  const tampered = sig.slice(0, -2) + (sig.endsWith("1b") ? "1c" : "1b");
  assert.notEqual(recoverAddress("halo strike harbor", tampered), OWNER1);
});

test("OWNER_WALLETS parser: maks 2, lowercase, invalid ditolak", () => {
  const prev = process.env.OWNER_WALLETS;
  try {
    process.env.OWNER_WALLETS = `${OWNER1.toUpperCase()}, ${OWNER2}, ${PLAYER}`;
    assert.deepEqual(loadEnv({ databasePath: ":memory:" }).ownerWallets, [OWNER1, OWNER2]);
    process.env.OWNER_WALLETS = "bukan-alamat";
    assert.throws(() => loadEnv({ databasePath: ":memory:" }), /OWNER_WALLETS/);
  } finally {
    if (prev === undefined) delete process.env.OWNER_WALLETS;
    else process.env.OWNER_WALLETS = prev;
  }
});

test("beta default: link wallet, free_beta, bentrok ditolak, unlink", async () => {
  const { app, call, guest, link } = await startApp();
  try {
    const a = await guest("WalletSatu");
    const linked = await link(a.token, 3);
    assert.equal(linked.status, 200, JSON.stringify(linked.json));
    assert.equal(linked.json.data.walletAddress, PLAYER);
    assert.equal(linked.json.data.entry.status, "free_beta");
    assert.equal(linked.json.data.entry.canPlay, true);
    assert.equal(linked.json.data.entry.gateEnabled, false);

    // Progres tidak hilang setelah link.
    const me = await call("GET", "/auth/me", null, a.token);
    assert.equal(me.json.data.player.walletAddress, PLAYER);
    assert.equal(me.json.data.player.id, a.player.id);

    // Wallet sama ke akun lain = bentrok.
    const b = await guest("WalletDua");
    const conflict = await link(b.token, 3);
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.error.code, "WALLET_TAKEN");

    // Ganti wallet tanpa unlink = ditolak.
    const swap = await link(a.token, 4);
    assert.equal(swap.status, 409);
    assert.equal(swap.json.error.code, "WALLET_ALREADY_LINKED");

    // Signature salah = 401.
    const ch = await call("POST", "/auth/wallet/challenge", { address: OTHER }, b.token);
    const bad = await call("POST", "/auth/wallet", {
      address: OTHER, nonce: ch.json.data.nonce,
      signature: signMessage(3, ch.json.data.message),
    }, b.token);
    assert.equal(bad.status, 401);

    const unlinked = await call("POST", "/auth/wallet/unlink", {}, a.token);
    assert.equal(unlinked.status, 200);
    assert.equal(unlinked.json.data.walletAddress, null);
  } finally { await app.close(); }
});

test("gate aktif: 2 owner bypass, non-owner unpaid + WS join ditolak", async () => {
  const { app, base, call, guest, link } = await startApp({
    entryGateEnabled: true,
    ownerWallets: [OWNER1, OWNER2, PLAYER], // ketiga harus diabaikan env parser? override langsung
  });
  try {
    // Catatan: override melewati parser; server memakai daftar apa adanya,
    // jadi uji owner memakai dua pertama dan pemain memakai kunci 4.
    const owner = await guest("OwnerSatu");
    const ownerLink = await link(owner.token, 1);
    assert.equal(ownerLink.json.data.entry.status, "owner");
    assert.equal(ownerLink.json.data.entry.canPlay, true);
    assert.equal(ownerLink.json.data.entry.isOwner, true);

    const player = await guest("PemainBayar");
    const playerLink = await link(player.token, 4);
    assert.equal(playerLink.json.data.entry.status, "unpaid");
    assert.equal(playerLink.json.data.entry.canPlay, false);

    // Bukti bayar tanpa konfigurasi pembayaran = pending, bukan paid.
    const txHash = "0x" + "ab".repeat(32);
    const pay = await call("POST", "/entry/payment", { txHash }, player.token);
    assert.equal(pay.status, 201);
    assert.equal(pay.json.data.verdict, "pending");
    assert.equal(pay.json.data.entry.status, "pending");
    assert.equal(pay.json.data.entry.canPlay, false);

    // WS join non-owner pending ditolak ENTRY_PAYMENT_REQUIRED.
    const wsUrl = base.replace(/^http/, "ws") + "/ws";
    const events = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const seen = [];
      const timer = setTimeout(() => { ws.close(); resolve(seen); }, 3000);
      ws.onopen = () => ws.send(JSON.stringify(
        { type: "auth", payload: { token: player.token } }));
      ws.onmessage = (msg) => {
        const ev = JSON.parse(String(msg.data));
        seen.push(ev);
        if (ev.type === "auth:ok") {
          ws.send(JSON.stringify({ type: "join", payload: {} }));
        }
        if (ev.type === "error") { clearTimeout(timer); ws.close(); resolve(seen); }
      };
      ws.onerror = reject;
    });
    assert.ok(events.some((e) => e.type === "error"
      && e.payload.code === "ENTRY_PAYMENT_REQUIRED"), JSON.stringify(events));
  } finally { await app.close(); }
});

test("pembayaran terverifikasi via RPC mock, tx salah penerima ditolak", async () => {
  const recipient = addressOf(9);
  const goodTx = "0x" + "cd".repeat(32);
  const badTx = "0x" + "ef".repeat(32);
  const rpc = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const { method, params } = JSON.parse(raw);
      let result = null;
      if (method === "eth_chainId") result = "0x1234";
      else if (method === "eth_getTransactionByHash") {
        result = {
          from: PLAYER,
          to: params[0] === goodTx ? recipient : OTHER,
          value: "0x" + (2_000_000_000_000_000n).toString(16),
        };
      } else if (method === "eth_getTransactionReceipt") result = { status: "0x1" };
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
    });
  });
  await new Promise((r) => rpc.listen(0, "127.0.0.1", r));
  const { app, call, guest, link } = await startApp({
    entryGateEnabled: true,
    ownerWallets: [OWNER1, OWNER2],
    entryRpcUrl: `http://127.0.0.1:${rpc.address().port}`,
    entryChainId: 0x1234,
    entryRecipient: recipient,
    entryMinWei: "1000000000000000",
  });
  try {
    const player = await guest("PemainLunas");
    await link(player.token, 3);
    const bad = await call("POST", "/entry/payment", { txHash: badTx }, player.token);
    assert.equal(bad.json.data.verdict, "rejected");
    assert.equal(bad.json.data.entry.status, "unpaid");
    const good = await call("POST", "/entry/payment", { txHash: goodTx }, player.token);
    assert.equal(good.json.data.verdict, "verified", JSON.stringify(good.json));
    assert.equal(good.json.data.entry.status, "paid");
    assert.equal(good.json.data.entry.canPlay, true);
    // Tx yang sama tidak bisa diklaim akun lain.
    const thief = await guest("PencuriTx");
    await link(thief.token, 4);
    const stolen = await call("POST", "/entry/payment", { txHash: goodTx }, thief.token);
    assert.equal(stolen.status, 409);
    assert.equal(stolen.json.error.code, "TX_TAKEN");
  } finally { await app.close(); rpc.close(); }
});
