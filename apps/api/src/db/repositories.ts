import type { InventoryItem, LeaderboardEntry, Player } from "@strike-harbor/shared";

/**
 * Interface repository scaffold lama. Implementasi B1 yang dipakai runtime
 * adalah GameDb di database.ts (SQLite node:sqlite); interface ini disimpan
 * sebagai referensi kontrak bila nanti pindah Postgres. Lihat README.md.
 */

export interface PlayerRepository {
  findById(id: string): Promise<Player | null>;
  findByUsername(username: string): Promise<Player | null>;
  create(player: Player): Promise<Player>;
  update(id: string, patch: Partial<Player>): Promise<Player | null>;
}

export interface InventoryRepository {
  listByPlayer(playerId: string, limit: number, offset: number): Promise<InventoryItem[]>;
  add(item: InventoryItem): Promise<InventoryItem>;
  remove(playerId: string, itemId: string): Promise<boolean>;
}

export interface LeaderboardRepository {
  top(limit: number, offset: number): Promise<LeaderboardEntry[]>;
}

export interface Repositories {
  players: PlayerRepository;
  inventory: InventoryRepository;
  leaderboard: LeaderboardRepository;
}
