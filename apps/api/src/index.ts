import { buildApp } from "./app.js";
import { loadEnv } from "./config/env.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const app = await buildApp(env);
  // Ringkasan gerbang auth/entry saat startup (alamat owner dimask)
  // supaya pemilik bisa verifikasi .env benar-benar kebaca: gate aktif
  // tapi owner 0 = apps/api/.env belum terisi/belum kebaca, restart API
  // setelah mengubah .env (tsx watch tidak memuat ulang .env).
  const mask = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  app.log.info(
    `auth wajib MetaMask=${env.authRequireWallet} entry gate=${env.entryGateEnabled} `
    + `owner wallets=${env.ownerWallets.length}`
    + (env.ownerWallets.length ? ` (${env.ownerWallets.map(mask).join(", ")})` : "")
    + ` recipient=${env.entryRecipient ? mask(env.entryRecipient) : "(empty)"} `
    + `chain=${env.entryChainId ?? "(empty)"}`);
  app.log.info(`database=${env.databasePath}`
    + (process.env.RAILWAY_VOLUME_MOUNT_PATH
      ? ` (Railway volume ${process.env.RAILWAY_VOLUME_MOUNT_PATH})`
      : process.env.RAILWAY_PUBLIC_DOMAIN
        ? " (WARNING: Railway without volume = ephemeral, entry/progress lost on redeploy)"
        : ""));
  if (env.entryGateEnabled && env.ownerWallets.length === 0) {
    app.log.warn(
      "ENTRY GATE IS ACTIVE but OWNER_WALLETS is empty: the owner will be treated as "
      + "unpaid. Fill in apps/api/.env, then RESTART the API.");
  }

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info(`menerima ${signal}, menutup server...`);
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: env.port, host: env.host });
}

main().catch((error: unknown) => {
  console.error("Failed to start the server:", error);
  process.exit(1);
});
