/**
 * Konfigurasi dari environment variable, divalidasi sekali saat startup.
 * Tanpa dependency dotenv: Node >= 20.12 punya process.loadEnvFile().
 */

export interface Env {
  port: number;
  host: string;
  corsOrigins: string[];
  /** Path file SQLite (DATABASE_URL=file:... atau path polos). */
  databasePath: string;
  appVersion: string;
  nodeEnv: string;
  maxPlayers: number;
}

function parsePort(raw: string | undefined): number {
  const port = Number(raw ?? "3001");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT tidak valid: ${raw}`);
  }
  return port;
}

export function loadEnv(overrides: Partial<Env> = {}): Env {
  try {
    process.loadEnvFile();
  } catch {
    // tidak ada file .env — pakai process.env apa adanya
  }
  const rawDb = process.env.DATABASE_URL ?? "data/strike-harbor.db";
  return {
    port: parsePort(process.env.PORT),
    host: process.env.HOST ?? "0.0.0.0",
    corsOrigins: (process.env.CORS_ORIGIN ?? "http://localhost:5173")
      .split(",").map((o) => o.trim()).filter(Boolean),
    databasePath: rawDb.startsWith("file:") ? rawDb.slice(5) : rawDb,
    appVersion: process.env.APP_VERSION ?? "0.1.0",
    nodeEnv: process.env.NODE_ENV ?? "development",
    maxPlayers: Math.max(1, Number(process.env.MAX_PLAYERS ?? "80") || 80),
    ...overrides,
  };
}
