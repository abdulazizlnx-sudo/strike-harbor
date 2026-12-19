import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { rateLimited, requirePlayer, type Ctx } from "../lib/context.js";
import { fail, ok } from "../lib/responses.js";
import { normalizeAddress, verifyWalletSignature } from "../lib/wallet-crypto.js";
import {
  createEntryQuote, entryStatus, PriceUnavailableError, verifyEntryPayment,
} from "../services/entryService.js";

/**
 * Connect wallet (ACC pemilik 19 Des 2026) + gerbang entry:
 * 2 wallet owner (env OWNER_WALLETS) bypass bayar, sisanya bayar entry
 * Season saat gate aktif. Harga entry $2 (ENTRY_PRICE_USD) mengikuti
 * ETH/USD terkini via quote per akun (GET /entry/quote) di Robinhood
 * Chain 4663; penerima terima bersih $2, gas dibayar pengirim terpisah.
 * Beta default gate mati = gratis. Token/NFT/payout tetap tidak dibangun.
 */
export async function walletRoutes(app: FastifyInstance, ctx: Ctx): Promise<void> {
  app.post<{ Body: { address?: string } }>("/auth/wallet/challenge", {
    schema: { body: { type: "object", required: ["address"], additionalProperties: false,
      properties: { address: { type: "string", maxLength: 42 } } } },
  }, async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    if (rateLimited(ctx, `wallet:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Terlalu banyak permintaan challenge");
    }
    const address = normalizeAddress(request.body.address);
    if (!address) return fail(reply, 400, "INVALID_ADDRESS", "Alamat wallet tidak valid");
    const nonce = randomBytes(16).toString("hex");
    const message = [
      "Strike Harbor wallet verification",
      "",
      `Player: ${player.id}`,
      `Wallet: ${address}`,
      `Nonce: ${nonce}`,
      "Sign this message to link your wallet. No transaction, no gas.",
    ].join("\n");
    const expiresAt = ctx.db.createWalletChallenge(player.id, address, message, nonce);
    return ok(reply, { nonce, message, expiresAt });
  });

  app.post<{ Body: { address?: string; signature?: string; nonce?: string } }>("/auth/wallet", {
    schema: { body: { type: "object", required: ["address", "signature", "nonce"],
      additionalProperties: false,
      properties: {
        address: { type: "string", maxLength: 42 },
        signature: { type: "string", maxLength: 132 },
        nonce: { type: "string", maxLength: 64 },
      } } },
  }, async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    if (rateLimited(ctx, `wallet:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Terlalu banyak percobaan verifikasi wallet");
    }
    const address = normalizeAddress(request.body.address);
    if (!address) return fail(reply, 400, "INVALID_ADDRESS", "Alamat wallet tidak valid");
    const challenge = ctx.db.getWalletChallenge(request.body.nonce!);
    if (!challenge || challenge.player_id !== player.id
      || challenge.wallet_address !== address || challenge.used_at
      || challenge.expires_at < new Date().toISOString()) {
      return fail(reply, 400, "INVALID_CHALLENGE", "Challenge tidak valid/kedaluwarsa, minta baru");
    }
    if (!verifyWalletSignature(challenge.message, request.body.signature, address)) {
      return fail(reply, 401, "INVALID_SIGNATURE", "Signature tidak cocok dengan wallet");
    }
    const holder = ctx.db.getPlayerByWallet(address);
    if (holder && holder.id !== player.id) {
      return fail(reply, 409, "WALLET_TAKEN", "Wallet sudah terhubung ke akun lain");
    }
    if (player.wallet_address && player.wallet_address !== address) {
      return fail(reply, 409, "WALLET_ALREADY_LINKED",
        "Akun sudah punya wallet lain, unlink dulu sebelum ganti");
    }
    ctx.db.tx(() => {
      ctx.db.consumeWalletChallenge(request.body.nonce!);
      ctx.db.linkWallet(player.id, address);
    });
    const updated = ctx.db.getPlayer(player.id)!;
    return ok(reply, {
      walletAddress: address,
      entry: entryStatus(ctx.env, ctx.db, updated),
    });
  });

  app.post("/auth/wallet/unlink", async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    if (!player.wallet_address) {
      return fail(reply, 409, "NO_WALLET", "Akun belum menghubungkan wallet");
    }
    ctx.db.unlinkWallet(player.id);
    const updated = ctx.db.getPlayer(player.id)!;
    return ok(reply, { walletAddress: null, entry: entryStatus(ctx.env, ctx.db, updated) });
  });

  app.get("/entry/status", async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    return ok(reply, { entry: entryStatus(ctx.env, ctx.db, player) });
  });

  app.get("/entry/quote", async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    if (rateLimited(ctx, `entry-quote:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Terlalu banyak permintaan quote entry");
    }
    try {
      const quote = await createEntryQuote(ctx.env, ctx.db, player);
      return ok(reply, { quote, entry: entryStatus(ctx.env, ctx.db, player) });
    } catch (e) {
      if (e instanceof PriceUnavailableError) {
        return fail(reply, 503, "PRICE_UNAVAILABLE",
          "Harga ETH terkini tidak tersedia, coba lagi sebentar lagi");
      }
      const err = e as { code?: string; status?: number; message?: string };
      if (err.code === "PAYMENT_NOT_CONFIGURED") {
        return fail(reply, 503, err.code, err.message ?? "Pembayaran belum dikonfigurasi");
      }
      throw e;
    }
  });

  app.post<{ Body: { txHash?: string } }>("/entry/payment", {
    schema: { body: { type: "object", required: ["txHash"], additionalProperties: false,
      properties: { txHash: { type: "string", maxLength: 66 } } } },
  }, async (request, reply) => {
    const player = requirePlayer(ctx, request, reply);
    if (!player) return reply;
    if (rateLimited(ctx, `entry:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Terlalu banyak pengiriman bukti bayar");
    }
    if (!player.wallet_address) {
      return fail(reply, 409, "NO_WALLET", "Hubungkan wallet dulu sebelum bayar entry");
    }
    const txHash = (request.body.txHash ?? "").trim().toLowerCase();
    if (!/^0x[0-9a-f]{64}$/.test(txHash)) {
      return fail(reply, 400, "INVALID_TX_HASH", "Tx hash tidak valid");
    }
    const existing = ctx.db.getEntryPaymentByTx(txHash);
    if (existing && existing.player_id !== player.id) {
      return fail(reply, 409, "TX_TAKEN", "Tx hash sudah dipakai akun lain");
    }
    if (!existing) {
      ctx.db.createEntryPayment(player.id, player.wallet_address, txHash, ctx.env.entrySeason);
    }
    const verdict = await verifyEntryPayment(
      ctx.env, ctx.db, player.id, txHash, player.wallet_address);
    if (verdict.outcome === "verified") {
      ctx.db.updateEntryPayment(txHash, "verified", verdict.amountWei, verdict.chainId,
        verdict.detail);
      ctx.db.audit(player.id, "entry_payment_verified", 0, { txHash, ...verdict.detail });
    } else if (verdict.outcome === "rejected") {
      ctx.db.updateEntryPayment(txHash, "rejected", null, ctx.env.entryChainId,
        { reason: verdict.reason, ...(verdict.detail ?? {}) });
    } else {
      ctx.db.updateEntryPayment(txHash, "pending", null, ctx.env.entryChainId,
        { reason: verdict.reason, ...(verdict.detail ?? {}) });
    }
    const updated = ctx.db.getPlayer(player.id)!;
    return ok(reply, {
      verdict: verdict.outcome,
      reason: verdict.outcome === "verified" ? null : verdict.reason,
      entry: entryStatus(ctx.env, ctx.db, updated),
    }, existing ? 200 : 201);
  });
}
