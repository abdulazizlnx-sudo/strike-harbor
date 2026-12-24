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
    databasePath: ":memory:", nodeEnv: "test", port: 0,
    // Test lama menguji beta/guest+link; mode wajib di auth-wajib.test.mjs.
    authRequireWallet: false, entryGateEnabled: false, ...overrides,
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

// --- Quote entry $2 mengikuti ETH/USD (mock harga + mock RPC 4663) ---

function mockPriceServer(handler) {
  return new Promise((resolve) => {
    const srv = createServer(handler);
    srv.listen(0, "127.0.0.1", () =>
      resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/price` }));
  });
}
const coinbasePrice = (amount) => (req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ data: { amount, base: "ETH", currency: "USD" } }));
};
/** RPC mock: txs = Map txHash -> {from,to,valueWei,blockTimeSec} */
function mockRpcServer(txs, chainId = 4663) {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        const { method, params } = JSON.parse(raw);
        let result = null;
        if (method === "eth_chainId") result = "0x" + chainId.toString(16);
        else if (method === "eth_getTransactionByHash") {
          const tx = txs.get(params[0]);
          result = tx ? {
            from: tx.from, to: tx.to,
            value: "0x" + tx.valueWei.toString(16), blockNumber: "0x10",
          } : null;
        } else if (method === "eth_getTransactionReceipt") {
          result = txs.has(params[0]) ? { status: "0x1", blockNumber: "0x10" } : null;
        } else if (method === "eth_getBlockByNumber") {
          const tx = [...txs.values()][0];
          const ts = tx?.blockTimeSec ?? Math.floor(Date.now() / 1000);
          result = { timestamp: "0x" + ts.toString(16) };
        }
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
      });
    });
    srv.listen(0, "127.0.0.1", () =>
      resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}
const txHashOf = (byte) => "0x" + byte.repeat(32);

test("quote $2+buffer1,5% @ ETH $4000 = 0.0005075 ETH TTL120; bayar pas lunas, $2 persis ditolak, lebih lunas, reuse 409", async () => {
  const recipient = addressOf(9);
  const price = await mockPriceServer(coinbasePrice("4000.00"));
  const exactTx = txHashOf("11"), underTx = txHashOf("22"), overTx = txHashOf("33");
  const quoteWei = 507_500_000_000_000n; // ceil($2,03/$4000*1e18)
  const exactTwoDollarWei = 500_000_000_000_000n;
  const rpc = await mockRpcServer(new Map([
    [exactTx, { from: PLAYER, to: recipient, valueWei: quoteWei }],
    [underTx, { from: OTHER, to: recipient, valueWei: exactTwoDollarWei }],
    [overTx, { from: addressOf(5), to: recipient, valueWei: quoteWei + 12345n }],
  ]));
  const { app, call, guest, link } = await startApp({
    entryGateEnabled: true, ownerWallets: [OWNER1, OWNER2],
    entryRpcUrl: rpc.url, entryChainId: 4663, entryRecipient: recipient,
    entryMinWei: "", entryPriceUsd: 2, entryPriceSourceUrl: price.url,
    entryPriceCacheSeconds: 45, // TTL + slippage default: 120 dtk, 150 bps
  });
  try {
    const player = await guest("QuotePas");
    await link(player.token, 3);
    const q = await call("GET", "/entry/quote", null, player.token);
    assert.equal(q.status, 200, JSON.stringify(q.json));
    const quote = q.json.data.quote;
    assert.equal(quote.priceUsd, 2);
    assert.equal(quote.ethUsdPrice, 4000);
    assert.equal(quote.slippageBps, 150);
    assert.equal(quote.bufferedPriceUsd, 2.03);
    assert.equal(quote.amountWei, "507500000000000");
    assert.equal(quote.amountEth, "0.0005075");
    assert.equal(quote.chainId, 4663);
    assert.equal(quote.recipient, recipient);
    assert.equal(quote.paymentRequired, true);
    assert.equal(quote.publicRpcUrl, "https://rpc.mainnet.chain.robinhood.com");
    const ttlMs = Date.parse(quote.expiresAt) - Date.parse(quote.quotedAt);
    assert.ok(ttlMs >= 119_000 && ttlMs <= 121_000, `ttl ${ttlMs}`);
    assert.equal(q.json.data.entry.payment.priceUsd, 2);
    assert.equal(q.json.data.entry.payment.configured, true);

    const exact = await call("POST", "/entry/payment", { txHash: exactTx }, player.token);
    assert.equal(exact.json.data.verdict, "verified", JSON.stringify(exact.json));
    assert.equal(exact.json.data.entry.status, "paid");

    // Tx lunas tidak bisa diklaim akun lain.
    const thief = await guest("QuoteMaling");
    await link(thief.token, 4);
    const stolen = await call("POST", "/entry/payment", { txHash: exactTx }, thief.token);
    assert.equal(stolen.status, 409);
    assert.equal(stolen.json.error.code, "TX_TAKEN");

    // Bayar $2 persis tanpa buffer = di bawah quote berbuffer, rejected.
    await call("GET", "/entry/quote", null, thief.token);
    const under = await call("POST", "/entry/payment", { txHash: underTx }, thief.token);
    assert.equal(under.json.data.verdict, "rejected", JSON.stringify(under.json));
    assert.equal(under.json.data.entry.status, "unpaid");

    // Bayar lebih dari quote = verified.
    const over = await guest("QuoteLebih");
    await link(over.token, 5);
    await call("GET", "/entry/quote", null, over.token);
    const overPay = await call("POST", "/entry/payment", { txHash: overTx }, over.token);
    assert.equal(overPay.json.data.verdict, "verified", JSON.stringify(overPay.json));
    assert.equal(overPay.json.data.entry.status, "paid");

    // Owner boleh quote tapi paymentRequired=false.
    const owner = await guest("QuoteOwner");
    await link(owner.token, 1);
    const oq = await call("GET", "/entry/quote", null, owner.token);
    assert.equal(oq.status, 200);
    assert.equal(oq.json.data.quote.paymentRequired, false);
    assert.equal(oq.json.data.entry.status, "owner");
  } finally { await app.close(); price.srv.close(); rpc.srv.close(); }
});

test("quote kedaluwarsa: blok dalam TTL tetap lunas; tanpa quote valid ditolak minta quote baru", async () => {
  const recipient = addressOf(9);
  const price = await mockPriceServer(coinbasePrice("2000"));
  const inTtlTx = txHashOf("44"), noQuoteTx = txHashOf("55");
  const txs = new Map([
    [inTtlTx, { from: PLAYER, to: recipient, valueWei: 1_015_000_000_000_000n }],
    [noQuoteTx, { from: OTHER, to: recipient, valueWei: 1_015_000_000_000_000n }],
  ]);
  const rpc = await mockRpcServer(txs);
  const { app, call, guest, link } = await startApp({
    entryGateEnabled: true, ownerWallets: [OWNER1, OWNER2],
    entryRpcUrl: rpc.url, entryChainId: 4663, entryRecipient: recipient,
    entryMinWei: "", entryPriceUsd: 2, entryPriceSourceUrl: price.url,
    entryQuoteTtlSeconds: 1, entryPriceCacheSeconds: 0,
  });
  try {
    const player = await guest("QuoteExpiry");
    await link(player.token, 3);
    const q = await call("GET", "/entry/quote", null, player.token);
    assert.equal(q.json.data.quote.amountWei, "1015000000000000"); // $2,03/$2000
    // Blok tx masuk saat quote masih berlaku, bukti dikirim setelah expiry.
    txs.get(inTtlTx).blockTimeSec =
      Math.floor(Date.parse(q.json.data.quote.quotedAt) / 1000);
    await new Promise((r) => setTimeout(r, 1200));
    const late = await call("POST", "/entry/payment", { txHash: inTtlTx }, player.token);
    assert.equal(late.json.data.verdict, "verified", JSON.stringify(late.json));

    // Akun tanpa quote sama sekali + tanpa fallback = rejected, bukan lunas.
    const noQuote = await guest("TanpaQuote");
    await link(noQuote.token, 4);
    txs.get(noQuoteTx).blockTimeSec = Math.floor(Date.now() / 1000);
    // mock block memakai tx pertama di Map; pakai tx ini sebagai satu-satunya
    txs.delete(inTtlTx);
    const rejected = await call("POST", "/entry/payment", { txHash: noQuoteTx }, noQuote.token);
    assert.equal(rejected.json.data.verdict, "rejected", JSON.stringify(rejected.json));
    assert.match(rejected.json.data.reason, /quote/);
    assert.equal(rejected.json.data.entry.canPlay, false);
  } finally { await app.close(); price.srv.close(); rpc.srv.close(); }
});

test("sumber harga mati: 503 PRICE_UNAVAILABLE jujur; dengan ENTRY_MIN_WEI jadi quote fallback berlabel", async () => {
  const recipient = addressOf(9);
  const dead = await mockPriceServer((req, res) => {
    res.statusCode = 500; res.end("boom");
  });
  const base = {
    entryGateEnabled: true, ownerWallets: [OWNER1, OWNER2],
    entryRpcUrl: "http://127.0.0.1:1", entryChainId: 4663,
    entryRecipient: recipient, entryPriceUsd: 2,
    entryPriceSourceUrl: dead.url, entryPriceCacheSeconds: 0,
  };
  const noFallback = await startApp({ ...base, entryMinWei: "" });
  try {
    const p = await noFallback.guest("HargaMati");
    await noFallback.link(p.token, 3);
    const q = await noFallback.call("GET", "/entry/quote", null, p.token);
    assert.equal(q.status, 503, JSON.stringify(q.json));
    assert.equal(q.json.error.code, "PRICE_UNAVAILABLE");
  } finally { await noFallback.app.close(); }

  const withFallback = await startApp({ ...base, entryMinWei: "700000000000000" });
  try {
    const p = await withFallback.guest("HargaFallback");
    await withFallback.link(p.token, 3);
    const q = await withFallback.call("GET", "/entry/quote", null, p.token);
    assert.equal(q.status, 200, JSON.stringify(q.json));
    assert.equal(q.json.data.quote.source, "fallback_min_wei");
    assert.equal(q.json.data.quote.amountWei, "700000000000000");
    assert.equal(q.json.data.quote.ethUsdPrice, null);
  } finally { await withFallback.app.close(); dead.srv.close(); }
});

test("entry pass melekat wallet: sesi/akun baru wallet sama tetap paid, wallet lain unpaid", async () => {
  const recipient = addressOf(9);
  const goodTx = "0x" + "99".repeat(32);
  const rpc = await mockRpcServer(new Map([
    [goodTx, { from: PLAYER, to: recipient, valueWei: 2_000_000_000_000_000n }],
  ]), 0x1234);
  const { app, call, guest, link } = await startApp({
    entryGateEnabled: true, ownerWallets: [OWNER1, OWNER2],
    entryRpcUrl: rpc.url, entryChainId: 0x1234, entryRecipient: recipient,
    entryMinWei: "1000000000000000",
  });
  try {
    const first = await guest("PassPertama");
    await link(first.token, 3);
    const paid = await call("POST", "/entry/payment", { txHash: goodTx }, first.token);
    assert.equal(paid.json.data.entry.status, "paid", JSON.stringify(paid.json));

    // Simulasi browser wallet kehilangan sesi + akun dibuat ulang:
    // unlink, akun guest baru, link wallet yang sama -> tetap paid
    // tanpa bayar lagi (pass dicari per wallet_address).
    await call("POST", "/auth/wallet/unlink", {}, first.token);
    const second = await guest("PassKedua");
    const relinked = await link(second.token, 3);
    assert.equal(relinked.json.data.entry.status, "paid", JSON.stringify(relinked.json));
    assert.equal(relinked.json.data.entry.canPlay, true);
    const status = await call("GET", "/entry/status", null, second.token);
    assert.equal(status.json.data.entry.status, "paid");

    // Resubmit tx verified yang sama dari wallet sama = verified, bukan error.
    const again = await call("POST", "/entry/payment", { txHash: goodTx }, second.token);
    assert.equal(again.json.data.verdict, "verified");
    assert.equal(again.json.data.entry.status, "paid");

    // Wallet berbeda tetap unpaid dan tidak bisa klaim tx orang.
    const other = await guest("PassLain");
    const otherLink = await link(other.token, 4);
    assert.equal(otherLink.json.data.entry.status, "unpaid");
    assert.equal(otherLink.json.data.entry.canPlay, false);
    const stolen = await call("POST", "/entry/payment", { txHash: goodTx }, other.token);
    assert.equal(stolen.status, 409);
    assert.equal(stolen.json.error.code, "TX_TAKEN");
  } finally { await app.close(); rpc.srv.close(); }
});

test("DATABASE_URL kosong + RAILWAY_VOLUME_MOUNT_PATH = DB di volume", () => {
  const prevDb = process.env.DATABASE_URL;
  const prevVol = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  try {
    delete process.env.DATABASE_URL;
    process.env.RAILWAY_VOLUME_MOUNT_PATH = "/data";
    assert.equal(loadEnv().databasePath, "/data/strike-harbor.db");
    process.env.DATABASE_URL = "file:/custom/x.db";
    assert.equal(loadEnv().databasePath, "/custom/x.db");
  } finally {
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
    if (prevVol === undefined) delete process.env.RAILWAY_VOLUME_MOUNT_PATH;
    else process.env.RAILWAY_VOLUME_MOUNT_PATH = prevVol;
  }
});
