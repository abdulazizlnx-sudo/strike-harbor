import type { InventoryItem, LeaderboardEntry, Player } from "@strike-harbor/shared";

/**
 * Interface repository (pattern sederhana): service bergantung ke interface
 * ini, bukan ke database konkret. Implementasi nyata (Postgres/SQLite/dll)
 * dibuat di folder ini nanti dan di-inject saat app dibangun.
 * Lihat README.md di folder ini untuk rencana DB.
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
