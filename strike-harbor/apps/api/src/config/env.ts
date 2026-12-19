/**
 * Konfigurasi dari environment variable, divalidasi sekali saat startup.
 * Tanpa dependency dotenv: Node >= 20.12 punya process.loadEnvFile().
 */

export interface Env {
  port: number;
  host: string;
  corsOrigins: string[];
  databaseUrl: string | null;
  jwtSecret: string | null;
  appVersion: string;
  nodeEnv: string;
}

function parsePort(raw: string | undefined): number {
  const port = Number(raw ?? "3001");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT tidak valid: ${raw}`);
  }
  return port;
}

export function loadEnv(): Env {
  // Muat .env kalau ada; di produksi env biasanya dari platform, jadi abaikan error.
  try {
    process.loadEnvFile();
  } catch {
    // tidak ada file .env — pakai process.env apa adanya
  }

  return {
    port: parsePort(process.env.PORT),
    host: process.env.HOST ?? "0.0.0.0",
    corsOrigins: (process.env.CORS_ORIGIN ?? "http://localhost:5173")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    // Placeholder untuk tahap berikutnya; belum wajib di scaffold ini.
    databaseUrl: process.env.DATABASE_URL ?? null,
    jwtSecret: process.env.JWT_SECRET ?? null,
    appVersion: process.env.APP_VERSION ?? "0.1.0",
    nodeEnv: process.env.NODE_ENV ?? "development",
  };
}
