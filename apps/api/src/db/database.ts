import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import type { InventoryItem, MarketListing, Player, QuestInfo } from "@strike-harbor/shared";
import { MAX_COINS, STARTING_COINS } from "@strike-harbor/shared";

/**
 * SQLite nyata via node:sqlite (bawaan Node >= 22.5, tanpa native build).
 * Skema mengikuti docs/BACKEND_BLUEPRINT.md bagian 4.
 */
export interface PlayerRow {
  id: string; username: string; email: string | null; password_hash: string | null;
  wallet_address: string | null; character_id: string; level: number; xp: number;
  total_xp: number; coins: number; energy: number; pity_counter: number;
  tutorial_step: number; created_at: string; updated_at: string; last_seen_at: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, username TEXT NOT NULL, username_lower TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE, password_hash TEXT, wallet_address TEXT UNIQUE,
  character_id TEXT NOT NULL DEFAULT 'char0', level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0, total_xp INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT ${STARTING_COINS}, energy INTEGER NOT NULL DEFAULT 100,
  pity_counter INTEGER NOT NULL DEFAULT 0, tutorial_step INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id),
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS player_gear (
  player_id TEXT NOT NULL REFERENCES players(id), item_id TEXT NOT NULL,
  equipped INTEGER NOT NULL DEFAULT 0, quantity INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (player_id, item_id)
);
CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id),
  species_id TEXT NOT NULL, rarity TEXT NOT NULL, weight_kg REAL NOT NULL,
  value INTEGER NOT NULL, caught_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inv_player ON inventory_items(player_id, caught_at);
CREATE TABLE IF NOT EXISTS fishdex (
  player_id TEXT NOT NULL, species_id TEXT NOT NULL, first_caught_at TEXT NOT NULL,
  best_weight_kg REAL NOT NULL, catch_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, species_id)
);
CREATE TABLE IF NOT EXISTS market_listings (
  id TEXT PRIMARY KEY, seller_id TEXT NOT NULL REFERENCES players(id),
  inventory_item_id TEXT NOT NULL, species_id TEXT NOT NULL, rarity TEXT NOT NULL,
  weight_kg REAL NOT NULL, price INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL, sold_at TEXT, buyer_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_market_status ON market_listings(status, created_at);
CREATE TABLE IF NOT EXISTS quests (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, target INTEGER NOT NULL,
  reward_coins INTEGER NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quest_progress (
  quest_id TEXT NOT NULL, player_id TEXT NOT NULL DEFAULT '', progress INTEGER NOT NULL DEFAULT 0,
  claimed_at TEXT, PRIMARY KEY (quest_id, player_id)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, player_id TEXT, action TEXT NOT NULL,
  delta_coins INTEGER NOT NULL DEFAULT 0, detail TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wallet_challenges (
  nonce TEXT PRIMARY KEY, player_id TEXT REFERENCES players(id),
  wallet_address TEXT NOT NULL, message TEXT NOT NULL,
  expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entry_payments (
  id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id),
  wallet_address TEXT NOT NULL, tx_hash TEXT NOT NULL UNIQUE,
  season TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  amount_wei TEXT, chain_id INTEGER, detail TEXT,
  created_at TEXT NOT NULL, verified_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_entry_player ON entry_payments(player_id, created_at);
CREATE INDEX IF NOT EXISTS idx_entry_wallet ON entry_payments(wallet_address, season, status);
CREATE TABLE IF NOT EXISTS entry_quotes (
  id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id),
  season TEXT NOT NULL, price_usd TEXT NOT NULL, eth_usd_price TEXT,
  amount_wei TEXT NOT NULL, chain_id INTEGER NOT NULL, recipient TEXT NOT NULL,
  source TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entry_quotes_player ON entry_quotes(player_id, season, created_at);
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY, player_id TEXT NOT NULL, response TEXT NOT NULL, created_at TEXT NOT NULL
);
`;

export interface EntryQuoteRow {
  id: string; player_id: string; season: string; price_usd: string;
  eth_usd_price: string | null; amount_wei: string; chain_id: number;
  recipient: string; source: string; created_at: string; expires_at: string;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
export const nowIso = (): string => new Date().toISOString();

export function toPlayer(r: PlayerRow): Player {
  return {
    id: r.id, username: r.username, walletAddress: r.wallet_address,
    characterId: r.character_id, level: r.level, xp: r.xp, coins: r.coins,
    energy: r.energy, tutorialStep: r.tutorial_step,
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export class GameDb {
  readonly db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
    this.db.exec(SCHEMA);
    this.migrateWalletChallenges();
    this.seedQuests();
  }
  close(): void { this.db.close(); }
  /** DB lama: wallet_challenges.player_id NOT NULL (challenge hanya
   *  untuk link ke akun guest). Login wallet wajib butuh challenge
   *  sebelum akun ada -> player_id boleh NULL. Rebuild tabel sekali,
   *  data lama dipertahankan. */
  private migrateWalletChallenges(): void {
    const cols = this.db.prepare("PRAGMA table_info(wallet_challenges)").all() as
      { name: string; notnull: number }[];
    const col = cols.find((c) => c.name === "player_id");
    if (!col || col.notnull === 0) return;
    this.db.exec(`
      ALTER TABLE wallet_challenges RENAME TO wallet_challenges_old;
      CREATE TABLE wallet_challenges (
        nonce TEXT PRIMARY KEY, player_id TEXT REFERENCES players(id),
        wallet_address TEXT NOT NULL, message TEXT NOT NULL,
        expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL
      );
      INSERT INTO wallet_challenges SELECT * FROM wallet_challenges_old;
      DROP TABLE wallet_challenges_old;`);
  }
  tx<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try { const r = fn(); this.db.exec("COMMIT"); return r; }
    catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  audit(playerId: string | null, action: string, delta: number, detail: unknown): void {
    this.db.prepare("INSERT INTO audit_log(player_id,action,delta_coins,detail,created_at) VALUES(?,?,?,?,?)")
      .run(playerId, action, delta, JSON.stringify(detail ?? {}), nowIso());
  }
  private seedQuests(): void {
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    const end = new Date(today.getTime() + 86400_000);
    const ins = this.db.prepare(
      "INSERT OR IGNORE INTO quests(id,kind,title,target,reward_coins,starts_at,ends_at) VALUES(?,?,?,?,?,?,?)");
    ins.run(`daily-${today.toISOString().slice(0, 10)}`, "daily", "Tangkap 5 ikan hari ini", 5, 100, today.toISOString(), end.toISOString());
    ins.run(`shared-${today.toISOString().slice(0, 10)}`, "shared", "Komunitas tangkap 100 ikan hari ini", 100, 250, today.toISOString(), end.toISOString());
  }
  // --- players & sessions ---
  getPlayer(id: string): PlayerRow | null {
    return (this.db.prepare("SELECT * FROM players WHERE id=?").get(id) as PlayerRow | undefined) ?? null;
  }
  getPlayerByNameLower(lower: string): PlayerRow | null {
    return (this.db.prepare("SELECT * FROM players WHERE username_lower=?").get(lower) as PlayerRow | undefined) ?? null;
  }
  createGuest(nickname: string): { player: PlayerRow; token: string } {
    const id = randomUUID(); const ts = nowIso();
    this.db.prepare(`INSERT INTO players(id,username,username_lower,character_id,coins,created_at,updated_at,last_seen_at)
      VALUES(?,?,?,'char0',?,?,?,?)`).run(id, nickname, nickname.toLowerCase(), STARTING_COINS, ts, ts, ts);
    const gear = this.db.prepare("INSERT INTO player_gear(player_id,item_id,equipped,quantity) VALUES(?,?,?,?)");
    gear.run(id, "rod_1", 1, 1); gear.run(id, "boat_1", 1, 1); gear.run(id, "bait:worm", 1, 10);
    return { player: this.getPlayer(id)!, token: this.createSession(id) };
  }
  createSession(playerId: string): string {
    const token = randomBytes(32).toString("hex");
    const exp = new Date(Date.now() + 30 * 86400_000).toISOString();
    this.db.prepare("INSERT INTO sessions(token_hash,player_id,expires_at,created_at) VALUES(?,?,?,?)")
      .run(hashToken(token), playerId, exp, nowIso());
    return token;
  }
  playerByToken(token: string): PlayerRow | null {
    const row = this.db.prepare("SELECT player_id,expires_at FROM sessions WHERE token_hash=?")
      .get(hashToken(token)) as { player_id: string; expires_at: string } | undefined;
    if (!row || row.expires_at < nowIso()) return null;
    return this.getPlayer(row.player_id);
  }
  // --- wallet + entry ---
  getPlayerByWallet(address: string): PlayerRow | null {
    return (this.db.prepare("SELECT * FROM players WHERE wallet_address=?")
      .get(address) as PlayerRow | undefined) ?? null;
  }
  /** Akun baru berbasis wallet (login MetaMask pertama kali):
   *  nickname+karakter pilihan pemain, gear awal sama seperti guest. */
  createWalletAccount(nickname: string, characterId: string, address: string):
    { player: PlayerRow; token: string } {
    const { player, token } = this.createGuest(nickname);
    this.db.prepare("UPDATE players SET character_id=?,wallet_address=?,updated_at=? WHERE id=?")
      .run(characterId, address, nowIso(), player.id);
    this.audit(player.id, "wallet_register", 0, { walletAddress: address });
    return { player: this.getPlayer(player.id)!, token };
  }
  createWalletChallenge(playerId: string | null, address: string, message: string, nonce: string): string {
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    this.db.prepare(`INSERT INTO wallet_challenges(nonce,player_id,wallet_address,message,expires_at,created_at)
      VALUES(?,?,?,?,?,?)`).run(nonce, playerId, address, message, expiresAt, nowIso());
    return expiresAt;
  }
  getWalletChallenge(nonce: string): {
    player_id: string | null; wallet_address: string; message: string;
    expires_at: string; used_at: string | null;
  } | null {
    return (this.db.prepare("SELECT * FROM wallet_challenges WHERE nonce=?")
      .get(nonce) as never) ?? null;
  }
  consumeWalletChallenge(nonce: string): void {
    this.db.prepare("UPDATE wallet_challenges SET used_at=? WHERE nonce=? AND used_at IS NULL")
      .run(nowIso(), nonce);
  }
  linkWallet(playerId: string, address: string): void {
    this.db.prepare("UPDATE players SET wallet_address=?,updated_at=? WHERE id=?")
      .run(address, nowIso(), playerId);
    this.audit(playerId, "wallet_link", 0, { walletAddress: address });
  }
  unlinkWallet(playerId: string): void {
    const p = this.getPlayer(playerId);
    this.db.prepare("UPDATE players SET wallet_address=NULL,updated_at=? WHERE id=?")
      .run(nowIso(), playerId);
    this.audit(playerId, "wallet_unlink", 0, { walletAddress: p?.wallet_address ?? null });
  }
  getEntryPaymentByTx(txHash: string): Record<string, unknown> | null {
    return (this.db.prepare("SELECT * FROM entry_payments WHERE tx_hash=?")
      .get(txHash) as Record<string, unknown> | undefined) ?? null;
  }
  createEntryPayment(playerId: string, address: string, txHash: string, season: string): string {
    const id = randomUUID();
    this.db.prepare(`INSERT INTO entry_payments(id,player_id,wallet_address,tx_hash,season,created_at)
      VALUES(?,?,?,?,?,?)`).run(id, playerId, address, txHash, season, nowIso());
    this.audit(playerId, "entry_payment_submit", 0, { txHash, season });
    return id;
  }
  updateEntryPayment(txHash: string, status: string, amountWei: string | null,
    chainId: number | null, detail: unknown): void {
    this.db.prepare(`UPDATE entry_payments SET status=?,amount_wei=?,chain_id=?,detail=?,
      verified_at=CASE WHEN ?='verified' THEN ? ELSE verified_at END WHERE tx_hash=?`)
      .run(status, amountWei, chainId, JSON.stringify(detail ?? {}), status, nowIso(), txHash);
  }
  latestEntryPayment(playerId: string, season: string): Record<string, unknown> | null {
    return (this.db.prepare(`SELECT * FROM entry_payments WHERE player_id=? AND season=?
      ORDER BY created_at DESC LIMIT 1`).get(playerId, season) as Record<string, unknown> | undefined) ?? null;
  }
  /** Entry pass melekat ke WALLET, bukan sesi/player row: browser
   *  wallet yang kehilangan localStorage, akun yang dibuat ulang, atau
   *  login dari browser lain tetap paid selama wallet sama. */
  latestEntryPaymentForWallet(address: string, season: string): Record<string, unknown> | null {
    return (this.db.prepare(`SELECT * FROM entry_payments
      WHERE lower(wallet_address)=lower(?) AND season=?
      ORDER BY created_at DESC LIMIT 1`).get(address, season) as Record<string, unknown> | undefined) ?? null;
  }
  hasVerifiedEntryPaymentForWallet(address: string, season: string): boolean {
    const r = this.db.prepare(`SELECT COUNT(*) c FROM entry_payments
      WHERE lower(wallet_address)=lower(?) AND season=? AND status='verified'`)
      .get(address, season) as { c: number };
    return r.c > 0;
  }
  /** Tx yang sama dari wallet yang sama boleh diklaim ulang ke player
   *  row aktif (mis. akun lama hilang); wallet lain tetap ditolak route. */
  claimEntryPayment(txHash: string, playerId: string): void {
    this.db.prepare("UPDATE entry_payments SET player_id=? WHERE tx_hash=?")
      .run(playerId, txHash);
  }
  createEntryQuote(q: Omit<EntryQuoteRow, "id">): EntryQuoteRow {
    const id = randomUUID();
    this.db.prepare(`INSERT INTO entry_quotes(id,player_id,season,price_usd,eth_usd_price,
      amount_wei,chain_id,recipient,source,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, q.player_id, q.season, q.price_usd, q.eth_usd_price, q.amount_wei,
        q.chain_id, q.recipient, q.source, q.created_at, q.expires_at);
    this.audit(q.player_id, "entry_quote", 0, {
      quoteId: id, season: q.season, priceUsd: q.price_usd,
      ethUsdPrice: q.eth_usd_price, amountWei: q.amount_wei, source: q.source,
      expiresAt: q.expires_at,
    });
    return { ...q, id };
  }
  /** Quote yang masa berlakunya mencakup waktu blok tx (terbaru bila banyak). */
  entryQuoteCovering(playerId: string, season: string, atIso: string): EntryQuoteRow | null {
    const row = this.db.prepare(
      "SELECT * FROM entry_quotes WHERE player_id=? AND season=? AND created_at<=? AND expires_at>=? ORDER BY created_at DESC LIMIT 1",
    ).get(playerId, season, atIso, atIso) as EntryQuoteRow | undefined;
    return row ?? null;
  }
  entryQuoteCoveringForWallet(address: string, season: string, atIso: string): EntryQuoteRow | null {
    const row = this.db.prepare(
      `SELECT q.* FROM entry_quotes q JOIN players p ON p.id=q.player_id
       WHERE lower(p.wallet_address)=lower(?) AND q.season=? AND q.created_at<=? AND q.expires_at>=?
       ORDER BY q.created_at DESC LIMIT 1`,
    ).get(address, season, atIso, atIso) as EntryQuoteRow | undefined;
    return row ?? null;
  }
  latestEntryQuoteForWallet(address: string, season: string): EntryQuoteRow | null {
    const row = this.db.prepare(
      `SELECT q.* FROM entry_quotes q JOIN players p ON p.id=q.player_id
       WHERE lower(p.wallet_address)=lower(?) AND q.season=?
       ORDER BY q.created_at DESC LIMIT 1`,
    ).get(address, season) as EntryQuoteRow | undefined;
    return row ?? null;
  }
  latestEntryQuote(playerId: string, season: string): EntryQuoteRow | null {
    const row = this.db.prepare(
      "SELECT * FROM entry_quotes WHERE player_id=? AND season=? ORDER BY created_at DESC LIMIT 1",
    ).get(playerId, season) as EntryQuoteRow | undefined;
    return row ?? null;
  }
  hasVerifiedEntryPayment(playerId: string, season: string): boolean {
    const r = this.db.prepare(`SELECT COUNT(*) c FROM entry_payments
      WHERE player_id=? AND season=? AND status='verified'`).get(playerId, season) as { c: number };
    return r.c > 0;
  }
  touchPlayer(id: string): void {
    this.db.prepare("UPDATE players SET last_seen_at=?,updated_at=? WHERE id=?").run(nowIso(), nowIso(), id);
  }
  /** Ubah saldo dalam transaksi pemanggil; tolak bila negatif / di atas cap. */
  adjustCoins(playerId: string, delta: number, action: string, detail: unknown): number {
    const p = this.getPlayer(playerId)!;
    const next = p.coins + delta;
    if (next < 0) throw Object.assign(new Error("Insufficient coins"), { code: "INSUFFICIENT_COINS", status: 409 });
    const capped = Math.min(next, MAX_COINS);
    this.db.prepare("UPDATE players SET coins=?,updated_at=? WHERE id=?").run(capped, nowIso(), playerId);
    this.audit(playerId, action, capped - p.coins, detail);
    return capped;
  }
  addXp(playerId: string, xp: number): PlayerRow {
    const p = this.getPlayer(playerId)!;
    let level = p.level; let cur = p.xp + xp;
    const need = (lv: number) => Math.round(45 * Math.pow(Math.max(1, lv), 1.25));
    while (cur >= need(level) && level < 999) { cur -= need(level); level++; }
    this.db.prepare("UPDATE players SET level=?,xp=?,total_xp=total_xp+?,updated_at=? WHERE id=?")
      .run(level, cur, xp, nowIso(), playerId);
    return this.getPlayer(playerId)!;
  }
  // --- gear ---
  gear(playerId: string): { itemId: string; equipped: boolean; quantity: number }[] {
    const rows = this.db.prepare("SELECT item_id,equipped,quantity FROM player_gear WHERE player_id=?")
      .all(playerId) as { item_id: string; equipped: number; quantity: number }[];
    return rows.map((r) => ({ itemId: r.item_id, equipped: r.equipped === 1, quantity: r.quantity }));
  }
  grantGear(playerId: string, itemId: string, qty: number, equip: boolean): void {
    if (equip) {
      const prefix = itemId.startsWith("rod_") ? "rod_" : itemId.startsWith("boat_") ? "boat_" : "bait:";
      this.db.prepare("UPDATE player_gear SET equipped=0 WHERE player_id=? AND item_id LIKE ?")
        .run(playerId, prefix + "%");
    }
    this.db.prepare(`INSERT INTO player_gear(player_id,item_id,equipped,quantity) VALUES(?,?,?,?)
      ON CONFLICT(player_id,item_id) DO UPDATE SET quantity=quantity+excluded.quantity, equipped=MAX(equipped,excluded.equipped)`)
      .run(playerId, itemId, equip ? 1 : 0, qty);
  }
  equippedBait(playerId: string): string {
    const r = this.db.prepare("SELECT item_id FROM player_gear WHERE player_id=? AND item_id LIKE 'bait:%' AND equipped=1 AND quantity>0")
      .get(playerId) as { item_id: string } | undefined;
    return r ? r.item_id.slice(5) : "worm";
  }
  equippedRodTier(playerId: string): number {
    const r = this.db.prepare("SELECT item_id FROM player_gear WHERE player_id=? AND item_id LIKE 'rod_%' AND equipped=1 AND quantity>0")
      .get(playerId) as { item_id: string } | undefined;
    const tier = r ? Number(r.item_id.slice(4)) : 1;
    return Number.isInteger(tier) && tier >= 1 ? tier : 1;
  }
  consumeBait(playerId: string): void {
    const bait = this.equippedBait(playerId);
    this.db.prepare("UPDATE player_gear SET quantity=MAX(0,quantity-1) WHERE player_id=? AND item_id=?")
      .run(playerId, `bait:${bait}`);
  }
  // --- inventory ---
  addCatch(playerId: string, speciesId: string, rarity: string, weightKg: number, value: number): InventoryItem {
    const item: InventoryItem = {
      id: randomUUID(), playerId, speciesId, rarity: rarity as InventoryItem["rarity"],
      weightKg, value, caughtAt: nowIso(),
    };
    this.db.prepare("INSERT INTO inventory_items(id,player_id,species_id,rarity,weight_kg,value,caught_at) VALUES(?,?,?,?,?,?,?)")
      .run(item.id, playerId, speciesId, rarity, weightKg, value, item.caughtAt);
    this.db.prepare(`INSERT INTO fishdex(player_id,species_id,first_caught_at,best_weight_kg,catch_count)
      VALUES(?,?,?,?,1) ON CONFLICT(player_id,species_id) DO UPDATE SET
      best_weight_kg=MAX(best_weight_kg,excluded.best_weight_kg), catch_count=catch_count+1`)
      .run(playerId, speciesId, item.caughtAt, weightKg);
    this.bumpQuests(playerId, 1);
    return item;
  }
  listInventory(playerId: string, limit: number, offset: number): { items: InventoryItem[]; total: number } {
    const total = (this.db.prepare("SELECT COUNT(*) c FROM inventory_items WHERE player_id=?")
      .get(playerId) as { c: number }).c;
    const rows = this.db.prepare("SELECT * FROM inventory_items WHERE player_id=? ORDER BY caught_at DESC LIMIT ? OFFSET ?")
      .all(playerId, limit, offset) as Record<string, unknown>[];
    return { total, items: rows.map(rowToItem) };
  }
  getItem(playerId: string, itemId: string): InventoryItem | null {
    const r = this.db.prepare("SELECT * FROM inventory_items WHERE id=? AND player_id=?")
      .get(itemId, playerId) as Record<string, unknown> | undefined;
    return r ? rowToItem(r) : null;
  }
  removeItem(playerId: string, itemId: string): boolean {
    return this.db.prepare("DELETE FROM inventory_items WHERE id=? AND player_id=?").run(itemId, playerId).changes > 0;
  }
  // --- market ---
  listMarket(limit = 100): MarketListing[] {
    const rows = this.db.prepare(`SELECT m.*, p.username seller_name FROM market_listings m
      JOIN players p ON p.id=m.seller_id WHERE m.status='active' ORDER BY m.created_at DESC LIMIT ?`)
      .all(limit) as Record<string, unknown>[];
    return rows.map(rowToListing);
  }
  createListing(sellerId: string, item: InventoryItem, price: number): MarketListing {
    const id = randomUUID();
    this.db.prepare(`INSERT INTO market_listings(id,seller_id,inventory_item_id,species_id,rarity,weight_kg,price,created_at)
      VALUES(?,?,?,?,?,?,?,?)`).run(id, sellerId, item.id, item.speciesId, item.rarity, item.weightKg, price, nowIso());
    return this.listMarket().find((l) => l.id === id)!;
  }
  getListing(id: string): (MarketListing & { inventoryItemId: string }) | null {
    const r = this.db.prepare(`SELECT m.*, p.username seller_name FROM market_listings m
      JOIN players p ON p.id=m.seller_id WHERE m.id=?`).get(id) as Record<string, unknown> | undefined;
    return r ? { ...rowToListing(r), inventoryItemId: String(r.inventory_item_id) } : null;
  }
  markListingSold(id: string, buyerId: string): void {
    this.db.prepare("UPDATE market_listings SET status='sold',sold_at=?,buyer_id=? WHERE id=? AND status='active'")
      .run(nowIso(), buyerId, id);
  }
  transferItem(itemId: string, toPlayerId: string): void {
    this.db.prepare("UPDATE inventory_items SET player_id=? WHERE id=?").run(toPlayerId, itemId);
  }
  // --- quests ---
  bumpQuests(playerId: string, n: number): void {
    const qs = this.db.prepare("SELECT id,kind FROM quests WHERE ends_at>?").all(nowIso()) as { id: string; kind: string }[];
    const up = this.db.prepare(`INSERT INTO quest_progress(quest_id,player_id,progress) VALUES(?,?,?)
      ON CONFLICT(quest_id,player_id) DO UPDATE SET progress=progress+excluded.progress`);
    for (const q of qs) up.run(q.id, q.kind === "shared" ? "" : playerId, n);
  }
  questsFor(playerId: string): QuestInfo[] {
    this.seedQuests();
    const rows = this.db.prepare(`SELECT q.*, COALESCE(qp.progress,0) progress,
        (SELECT claimed_at FROM quest_progress WHERE quest_id=q.id AND player_id=?) claimed_at
      FROM quests q LEFT JOIN quest_progress qp ON qp.quest_id=q.id
        AND qp.player_id = CASE WHEN q.kind='shared' THEN '' ELSE ? END
      WHERE q.ends_at>? ORDER BY q.kind`).all(playerId, playerId, nowIso()) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id), kind: r.kind as "daily" | "shared", title: String(r.title),
      target: Number(r.target), progress: Number(r.progress),
      rewardCoins: Number(r.reward_coins), claimed: r.claimed_at != null,
      endsAt: String(r.ends_at),
    }));
  }
  claimQuest(playerId: string, questId: string): QuestInfo {
    return this.tx(() => {
      const q = this.questsFor(playerId).find((x) => x.id === questId);
      if (!q) throw Object.assign(new Error("Quest not found"), { code: "NOT_FOUND", status: 404 });
      if (q.claimed) throw Object.assign(new Error("Reward already claimed"), { code: "ALREADY_CLAIMED", status: 409 });
      if (q.progress < q.target) throw Object.assign(new Error("Quest not completed yet"), { code: "QUEST_INCOMPLETE", status: 409 });
      const pid = playerId;
      this.db.prepare(`INSERT INTO quest_progress(quest_id,player_id,progress,claimed_at) VALUES(?,?,?,?)
        ON CONFLICT(quest_id,player_id) DO UPDATE SET claimed_at=excluded.claimed_at`)
        .run(questId, pid, q.progress, nowIso());
      this.adjustCoins(playerId, q.rewardCoins, "quest_claim", { questId });
      return { ...q, claimed: true };
    });
  }
  leaderboard(limit: number, offset: number): { entries: Record<string, unknown>[]; total: number } {
    const total = (this.db.prepare("SELECT COUNT(*) c FROM players").get() as { c: number }).c;
    const rows = this.db.prepare(`SELECT p.id,p.username,p.level,p.total_xp,
      (SELECT MAX(best_weight_kg) FROM fishdex WHERE player_id=p.id) best
      FROM players p ORDER BY p.total_xp DESC, p.level DESC LIMIT ? OFFSET ?`)
      .all(limit, offset) as Record<string, unknown>[];
    return { total, entries: rows };
  }
  idempotent(playerId: string, key: string | undefined, fn: () => unknown): unknown {
    if (!key) return fn();
    const full = `${playerId}:${key}`;
    const prev = this.db.prepare("SELECT response FROM idempotency_keys WHERE key=?")
      .get(full) as { response: string } | undefined;
    if (prev) return JSON.parse(prev.response);
    const result = fn();
    this.db.prepare("INSERT OR IGNORE INTO idempotency_keys(key,player_id,response,created_at) VALUES(?,?,?,?)")
      .run(full, playerId, JSON.stringify(result), nowIso());
    return result;
  }
}

function rowToItem(r: Record<string, unknown>): InventoryItem {
  return {
    id: String(r.id), playerId: String(r.player_id), speciesId: String(r.species_id),
    rarity: r.rarity as InventoryItem["rarity"], weightKg: Number(r.weight_kg),
    value: Number(r.value), caughtAt: String(r.caught_at),
  };
}
function rowToListing(r: Record<string, unknown>): MarketListing {
  return {
    id: String(r.id), sellerId: String(r.seller_id), sellerName: String(r.seller_name),
    speciesId: String(r.species_id), rarity: r.rarity as MarketListing["rarity"],
    weightKg: Number(r.weight_kg), price: Number(r.price),
    status: r.status as MarketListing["status"], createdAt: String(r.created_at),
  };
}
