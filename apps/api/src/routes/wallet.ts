import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { rateLimited, requirePlayer, requireWalletPlayer, type Ctx } from "../lib/context.js";
import { CHARACTERS } from "@strike-harbor/shared";
import { toPlayer } from "../db/database.js";
import { fail, ok } from "../lib/responses.js";
import { normalizeAddress, verifyWalletSignature } from "../lib/wallet-crypto.js";
import {
  createEntryQuote, entryStatus, PriceUnavailableError, verifyEntryPayment,
} from "../services/entryService.js";

/**
 * Auth wajib MetaMask + gerbang entry (keputusan pemilik 19 Des 2026):
 * semua pemain login connect wallet + sign challenge
 * (POST /auth/wallet/challenge tanpa sesi -> POST /auth/wallet/login;
 * akun dibuat otomatis bila wallet baru, nickname/karakter tersimpan).
 * 2 wallet owner (env OWNER_WALLETS) bypass bayar, sisanya wajib bayar
 * entry $2 + buffer slippage mengikuti ETH/USD terkini via quote per
 * akun (GET /entry/quote) di Robinhood Chain 4663 sebelum join WS;
 * penerima terima bersih $2, gas dibayar pengirim terpisah.
 * AUTH_REQUIRE_WALLET=false = beta lama (guest + link wallet opsional).
 * Token/NFT/payout tetap tidak dibangun.
 */
export async function walletRoutes(app: FastifyInstance, ctx: Ctx): Promise<void> {
  app.post<{ Body: { address?: string } }>("/auth/wallet/challenge", {
    schema: { body: { type: "object", required: ["address"], additionalProperties: false,
      properties: { address: { type: "string", maxLength: 42 } } } },
  }, async (request, reply) => {
    if (rateLimited(ctx, `wallet:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Too many challenge requests");
    }
    const address = normalizeAddress(request.body.address);
    if (!address) return fail(reply, 400, "INVALID_ADDRESS", "Invalid wallet address");
    // Sesi opsional: tanpa sesi = challenge login (akun dicari/dibuat
    // dari wallet saat /auth/wallet/login); dengan sesi = link wallet
    // ke akun yang sedang login (beta lama / pemain guest lama).
    const header = request.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    const player = token ? ctx.db.playerByToken(token) : null;
    if (token && !player) {
      return fail(reply, 401, "UNAUTHORIZED", "Invalid session token");
    }
    const nonce = randomBytes(16).toString("hex");
    const message = [
      "Strike Harbor wallet verification",
      "",
      `Player: ${player ? player.id : "new"}`,
      `Wallet: ${address}`,
      `Nonce: ${nonce}`,
      player
        ? "Sign this message to link your wallet. No transaction, no gas."
        : "Sign this message to log in. No transaction, no gas.",
    ].join("\n");
    const expiresAt = ctx.db.createWalletChallenge(player?.id ?? null, address, message, nonce);
    return ok(reply, { nonce, message, expiresAt });
  });

  // Login MetaMask: verifikasi signature challenge, akun berbasis
  // wallet dibuat otomatis bila belum ada (nickname/karakter pilihan
  // pemain tersimpan; nickname bentrok diberi suffix wallet).
  app.post<{ Body: { address?: string; signature?: string; nonce?: string;
    nickname?: string; characterId?: string } }>("/auth/wallet/login", {
    schema: { body: { type: "object", required: ["address", "signature", "nonce"],
      additionalProperties: false,
      properties: {
        address: { type: "string", maxLength: 42 },
        signature: { type: "string", maxLength: 132 },
        nonce: { type: "string", maxLength: 64 },
        nickname: { type: "string", maxLength: 16 },
        characterId: { type: "string", maxLength: 16 },
      } } },
  }, async (request, reply) => {
    if (rateLimited(ctx, `wallet:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Too many wallet login attempts");
    }
    const address = normalizeAddress(request.body.address);
    if (!address) return fail(reply, 400, "INVALID_ADDRESS", "Invalid wallet address");
    const challenge = ctx.db.getWalletChallenge(request.body.nonce!);
    if (!challenge || challenge.player_id !== null
      || challenge.wallet_address !== address || challenge.used_at
      || challenge.expires_at < new Date().toISOString()) {
      return fail(reply, 400, "INVALID_CHALLENGE", "Challenge is invalid or expired, request a new one");
    }
    if (!verifyWalletSignature(challenge.message, request.body.signature, address)) {
      return fail(reply, 401, "INVALID_SIGNATURE", "Signature does not match the wallet");
    }
    const characterId = request.body.characterId
      && CHARACTERS.some((c) => c.id === request.body.characterId)
      ? request.body.characterId : "char0";
    const existing = ctx.db.getPlayerByWallet(address);
    let player; let token; let returning;
    if (existing) {
      player = existing; returning = true;
      token = ctx.db.createSession(existing.id);
      ctx.db.touchPlayer(existing.id);
      // Karakter pilihan terbaru tersimpan; nickname lama dipertahankan.
      if (request.body.characterId) {
        ctx.db.db.prepare("UPDATE players SET character_id=? WHERE id=?")
          .run(characterId, existing.id);
        player = ctx.db.getPlayer(existing.id)!;
      }
    } else {
      let nickname = (request.body.nickname ?? "").trim().slice(0, 16);
      if (nickname.length < 2 || !/^[\p{L}\p{N}_ .-]+$/u.test(nickname)) {
        nickname = `Angler${address.slice(2, 6)}`;
      }
      if (ctx.db.getPlayerByNameLower(nickname.toLowerCase())) {
        nickname = `${nickname.slice(0, 11)}-${address.slice(2, 6)}`;
      }
      ({ player, token } = ctx.db.createWalletAccount(nickname, characterId, address));
      returning = false;
    }
    ctx.db.consumeWalletChallenge(request.body.nonce!);
    const fresh = ctx.db.getPlayer(player.id)!;
    return ok(reply, {
      token, player: toPlayer(fresh), returning,
      walletAddress: address, entry: entryStatus(ctx.env, ctx.db, fresh),
    }, returning ? 200 : 201);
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
      return fail(reply, 429, "RATE_LIMITED", "Too many wallet verification attempts");
    }
    const address = normalizeAddress(request.body.address);
    if (!address) return fail(reply, 400, "INVALID_ADDRESS", "Invalid wallet address");
    const challenge = ctx.db.getWalletChallenge(request.body.nonce!);
    if (!challenge || challenge.player_id !== player.id
      || challenge.wallet_address !== address || challenge.used_at
      || challenge.expires_at < new Date().toISOString()) {
      return fail(reply, 400, "INVALID_CHALLENGE", "Challenge is invalid or expired, request a new one");
    }
    if (!verifyWalletSignature(challenge.message, request.body.signature, address)) {
      return fail(reply, 401, "INVALID_SIGNATURE", "Signature does not match the wallet");
    }
    const holder = ctx.db.getPlayerByWallet(address);
    if (holder && holder.id !== player.id) {
      return fail(reply, 409, "WALLET_TAKEN", "Wallet is already linked to another account");
    }
    if (player.wallet_address && player.wallet_address !== address) {
      return fail(reply, 409, "WALLET_ALREADY_LINKED",
        "Account already has another wallet, unlink it before switching");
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
    if (ctx.env.authRequireWallet) {
      return fail(reply, 409, "WALLET_REQUIRED",
        "MetaMask-required mode: the wallet cannot be unlinked from the account");
    }
    if (!player.wallet_address) {
      return fail(reply, 409, "NO_WALLET", "Account has not linked a wallet yet");
    }
    ctx.db.unlinkWallet(player.id);
    const updated = ctx.db.getPlayer(player.id)!;
    return ok(reply, { walletAddress: null, entry: entryStatus(ctx.env, ctx.db, updated) });
  });

  app.get("/entry/status", async (request, reply) => {
    const player = requireWalletPlayer(ctx, request, reply);
    if (!player) return reply;
    return ok(reply, { entry: entryStatus(ctx.env, ctx.db, player) });
  });

  app.get("/entry/quote", async (request, reply) => {
    const player = requireWalletPlayer(ctx, request, reply);
    if (!player) return reply;
    if (rateLimited(ctx, `entry-quote:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Too many entry quote requests");
    }
    try {
      const quote = await createEntryQuote(ctx.env, ctx.db, player);
      return ok(reply, { quote, entry: entryStatus(ctx.env, ctx.db, player) });
    } catch (e) {
      if (e instanceof PriceUnavailableError) {
        return fail(reply, 503, "PRICE_UNAVAILABLE",
          "Current ETH price is unavailable, please try again shortly");
      }
      const err = e as { code?: string; status?: number; message?: string };
      if (err.code === "PAYMENT_NOT_CONFIGURED") {
        return fail(reply, 503, err.code, err.message ?? "Payments are not configured yet");
      }
      throw e;
    }
  });

  app.post<{ Body: { txHash?: string } }>("/entry/payment", {
    schema: { body: { type: "object", required: ["txHash"], additionalProperties: false,
      properties: { txHash: { type: "string", maxLength: 66 } } } },
  }, async (request, reply) => {
    const player = requireWalletPlayer(ctx, request, reply);
    if (!player) return reply;
    if (rateLimited(ctx, `entry:${request.ip}`, 30)) {
      return fail(reply, 429, "RATE_LIMITED", "Too many payment submissions");
    }
    if (!player.wallet_address) {
      return fail(reply, 409, "NO_WALLET", "Connect your wallet before paying the entry");
    }
    const txHash = (request.body.txHash ?? "").trim().toLowerCase();
    if (!/^0x[0-9a-f]{64}$/.test(txHash)) {
      return fail(reply, 400, "INVALID_TX_HASH", "Invalid tx hash");
    }
    const existing = ctx.db.getEntryPaymentByTx(txHash);
    if (existing
      && String(existing.wallet_address).toLowerCase() !== player.wallet_address.toLowerCase()) {
      return fail(reply, 409, "TX_TAKEN", "Tx hash was already used by another wallet");
    }
    if (existing && existing.status === "verified") {
      // Pass sudah verified untuk wallet ini: refresh/redeploy/browser
      // lain tidak boleh memicu verifikasi ulang yang bisa menimpa paid.
      if (existing.player_id !== player.id) ctx.db.claimEntryPayment(txHash, player.id);
      const updated = ctx.db.getPlayer(player.id)!;
      return ok(reply, {
        verdict: "verified", reason: null,
        entry: entryStatus(ctx.env, ctx.db, updated),
      });
    }
    if (existing && existing.player_id !== player.id) {
      ctx.db.claimEntryPayment(txHash, player.id);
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
