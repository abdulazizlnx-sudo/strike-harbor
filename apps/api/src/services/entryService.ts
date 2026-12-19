import type { EntryStatus } from "@strike-harbor/shared";
import type { Env } from "../config/env.js";
import type { GameDb, PlayerRow } from "../db/database.js";

/**
 * Gerbang entry Season: 2 wallet owner bypass, sisanya bayar.
 * Beta: ENTRY_GATE_ENABLED=false (default) -> semua free_beta.
 * Pembayaran hanya ditandai paid setelah verifikasi on-chain via RPC
 * yang dikonfigurasi pemilik (ENTRY_RPC_URL/CHAIN_ID/RECIPIENT/MIN_WEI).
 * Parameter chain tidak di-hardcode/dikarang di sini.
 */
export function isOwnerWallet(env: Env, address: string | null): boolean {
  return !!address && env.ownerWallets.includes(address.toLowerCase());
}

export function paymentConfigured(env: Env): boolean {
  return !!env.entryRpcUrl && env.entryChainId !== null
    && /^0x[0-9a-f]{40}$/.test(env.entryRecipient)
    && /^\d+$/.test(env.entryMinWei) && BigInt(env.entryMinWei) > 0n;
}

export function entryStatus(env: Env, db: GameDb, player: PlayerRow): EntryStatus {
  const walletAddress = player.wallet_address;
  const isOwner = isOwnerWallet(env, walletAddress);
  const latest = db.latestEntryPayment(player.id, env.entrySeason);
  let status: EntryStatus["status"];
  if (!env.entryGateEnabled) status = "free_beta";
  else if (isOwner) status = "owner";
  else if (db.hasVerifiedEntryPayment(player.id, env.entrySeason)) status = "paid";
  else if (latest?.status === "pending") status = "pending";
  else status = "unpaid";
  return {
    gateEnabled: env.entryGateEnabled,
    status,
    canPlay: status === "free_beta" || status === "owner" || status === "paid",
    isOwner,
    walletAddress,
    season: env.entrySeason,
    payment: {
      configured: paymentConfigured(env),
      chainId: env.entryChainId,
      recipient: env.entryRecipient || null,
      minWei: env.entryMinWei || null,
    },
    latestPayment: latest ? {
      txHash: String(latest.tx_hash),
      status: latest.status as "pending" | "verified" | "rejected",
      createdAt: String(latest.created_at),
    } : null,
  };
}

async function rpc(env: Env, method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(env.entryRpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const json = await res.json() as { result?: unknown; error?: { message?: string } };
  if (json.error) throw new Error(`RPC error: ${json.error.message ?? "unknown"}`);
  return json.result;
}

export type PaymentVerdict =
  | { outcome: "verified"; amountWei: string; chainId: number }
  | { outcome: "pending"; reason: string }
  | { outcome: "rejected"; reason: string };

/**
 * Verifikasi tx pembayaran entry on-chain. Pending bila config belum
 * lengkap / tx belum ditemukan / RPC gagal (manual review) — tidak
 * pernah menandai paid tanpa bukti. Rejected bila tx ada tapi jelas
 * bukan pembayaran entry yang sah (pengirim/penerima/nilai/status).
 */
export async function verifyEntryPayment(
  env: Env, txHash: string, expectedFrom: string,
): Promise<PaymentVerdict> {
  if (!paymentConfigured(env)) {
    return { outcome: "pending", reason: "parameter pembayaran belum dikonfigurasi pemilik" };
  }
  try {
    const chainHex = await rpc(env, "eth_chainId", []) as string;
    const chainId = parseInt(chainHex, 16);
    if (chainId !== env.entryChainId) {
      return { outcome: "pending", reason: `RPC chain ${chainId} != ENTRY_CHAIN_ID ${env.entryChainId}` };
    }
    const tx = await rpc(env, "eth_getTransactionByHash", [txHash]) as
      { from?: string; to?: string | null; value?: string } | null;
    if (!tx) return { outcome: "pending", reason: "tx belum ditemukan di chain" };
    const receipt = await rpc(env, "eth_getTransactionReceipt", [txHash]) as
      { status?: string } | null;
    if (!receipt) return { outcome: "pending", reason: "tx belum terkonfirmasi" };
    if (receipt.status !== "0x1") return { outcome: "rejected", reason: "tx gagal on-chain" };
    if ((tx.from ?? "").toLowerCase() !== expectedFrom.toLowerCase()) {
      return { outcome: "rejected", reason: "pengirim tx bukan wallet terhubung" };
    }
    if ((tx.to ?? "").toLowerCase() !== env.entryRecipient) {
      return { outcome: "rejected", reason: "penerima tx bukan alamat entry" };
    }
    const value = BigInt(tx.value ?? "0x0");
    if (value < BigInt(env.entryMinWei)) {
      return { outcome: "rejected", reason: "nilai tx di bawah minimum entry" };
    }
    return { outcome: "verified", amountWei: value.toString(), chainId };
  } catch (e) {
    return { outcome: "pending", reason: `verifikasi RPC gagal: ${e instanceof Error ? e.message : e}` };
  }
}
