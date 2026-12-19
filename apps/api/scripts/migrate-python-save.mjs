#!/usr/bin/env node
/**
 * Migrasi B2: save SQLite server Python lama -> skema Fastify baru
 * (apps/api/src/db/database.ts). Lihat docs/MIGRATION_B2.md.
 *
 * STATUS: format tabel server Python asli BELUM diketahui (belum ada dump
 * dari pemilik). Skrip ini defensif: mendeteksi skema sumber (daftar
 * tabel/kolom), memetakan field yang dikenali dari beberapa bentuk yang
 * masuk akal, dan menolak dengan error jelas bila format tidak dikenali.
 * Baru teruji terhadap DB SINTETIS (test/migration.test.mjs), BUKAN data
 * pemain asli.
 *
 * Pakai:
 *   node scripts/migrate-python-save.mjs <sumber.db> [--target <tujuan.db>]
 *        [--apply] [--force-update] [--json]
 * Default DRY-RUN (tidak menulis apa pun). --apply menulis dalam satu
 * transaksi. Idempotent: jalan dua kali dengan sumber sama = tidak dobel
 * (ID deterministik + fingerprint di audit_log action='migration_b2').
 */
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  BAITS, BOATS, CHARACTERS, FISH_SPECIES, MAX_COINS, MAX_LEVEL, RODS, STARTING_COINS,
} from "@strike-harbor/shared";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_TARGET = resolve(SCRIPT_DIR, "..", "data", "strike-harbor.db");
const NICKNAME_RE = /^[\p{L}\p{N}_ .-]+$/u;

export class MigrationError extends Error {}

// ---------- util kecil ----------
const sha = (s) => createHash("sha256").update(s).digest("hex");
const nowIso = () => new Date().toISOString();
const normKey = (k) => String(k).replace(/[^a-z0-9]/gi, "").toLowerCase();

/** Ambil field dari objek baris/JSON, alias tidak peka huruf & underscore. */
function pick(obj, aliases) {
  if (!obj || typeof obj !== "object") return undefined;
  const byNorm = new Map();
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined && v !== "") byNorm.set(normKey(k), v);
  }
  for (const a of aliases) {
    const v = byNorm.get(normKey(a));
    if (v !== undefined) return v;
  }
  return undefined;
}

function parseMaybeJson(v) {
  if (typeof v !== "string") return v;
  const t = v.trim();
  if ((t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]"))) {
    try { return JSON.parse(t); } catch { return v; }
  }
  return v;
}

function toNum(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v.replace(/,/g, ""));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}
const clampInt = (v, min, max) => Math.min(max, Math.max(min, Math.floor(v)));

/** Tanggal sumber: ISO, "YYYY-MM-DD HH:MM:SS" (UTC ala SQLite), epoch s/ms. */
function toIso(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = toNum(v);
  if (n !== undefined && typeof v !== "string") {
    const ms = n > 1e12 ? n : n * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }
  const s = String(v).trim();
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? s.replace(" ", "T") + "Z" : s);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

// ---------- lookup data game (packages/shared) ----------
const speciesByKey = new Map();
for (const s of FISH_SPECIES) {
  speciesByKey.set(normKey(s.id), s);
  speciesByKey.set(normKey(s.name), s);
  if (s.model) speciesByKey.set(normKey(s.model), s);
}
const findSpecies = (v) => (v === undefined ? undefined : speciesByKey.get(normKey(v)));

function resolveTiered(v, defs, prefix) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = toNum(v);
  if (n !== undefined && typeof v !== "string") {
    return defs.find((d) => d.tier === Math.floor(n))?.id;
  }
  const s = String(v).trim();
  const m = s.match(new RegExp(`^${prefix}[_\\- ]?(\\d+)$`, "i"));
  if (m) return defs.find((d) => d.tier === Number(m[1]))?.id;
  const byName = defs.find((d) => normKey(d.name) === normKey(s));
  if (byName) return byName.id;
  const asNum = toNum(s);
  if (asNum !== undefined) return defs.find((d) => d.tier === Math.floor(asNum))?.id;
  return undefined;
}
const resolveRod = (v) => resolveTiered(v, RODS, "rod");
const resolveBoat = (v) => resolveTiered(v, BOATS, "boat");
function resolveBait(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const s = String(v).trim().replace(/^bait[:_]/i, "");
  return BAITS.find((b) => normKey(b.id) === normKey(s) || normKey(b.name) === normKey(s))?.id;
}
function resolveCharacter(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = toNum(v);
  if (n !== undefined && typeof v !== "string") {
    return CHARACTERS[Math.floor(n)]?.id;
  }
  const s = String(v).trim();
  if (CHARACTERS.some((c) => c.id === s)) return s;
  const byName = CHARACTERS.find((c) => normKey(c.name) === normKey(s));
  if (byName) return byName.id;
  const asNum = toNum(s);
  return asNum !== undefined ? CHARACTERS[Math.floor(asNum)]?.id : undefined;
}

/** Daftar id dari array / JSON teks / string koma. */
function toList(v) {
  const parsed = parseMaybeJson(v);
  if (Array.isArray(parsed)) return parsed;
  if (typeof parsed === "string") return parsed.split(",").map((x) => x.trim()).filter(Boolean);
  if (parsed && typeof parsed === "object") return Object.keys(parsed);
  return [];
}

// ---------- deteksi skema sumber ----------
const PLAYER_TABLES = ["players", "player", "users", "user", "saves", "save", "accounts", "account", "guests", "guest", "profiles"];
const NICK_ALIASES = ["nickname", "username", "player_name", "display_name", "nick", "name"];
const BLOB_ALIASES = ["data", "save_data", "state", "save_json", "profile_json", "json", "blob", "save"];
const INVENTORY_TABLES = ["inventory", "inventory_items", "items", "fish", "catches", "player_inventory", "player_fish"];
const FISHDEX_TABLES = ["fishdex", "dex", "caught_species", "species_log", "collection", "player_fishdex"];
const QUEST_TABLES = ["quest_progress", "player_quests", "quests", "quest", "daily_quests"];
const REF_ALIASES = ["player_id", "player", "owner_id", "owner", "user_id", "nickname", "username", "player_name"];
const SPECIES_ALIASES = ["species_id", "species", "fish_id", "fish", "species_name", "type", "id"];

function describeSchema(db) {
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).all().map((r) => r.name);
  return tables.map((name) => ({
    name,
    columns: db.prepare(`PRAGMA table_info("${name.replace(/"/g, '""')}")`).all().map((c) => c.name),
  }));
}

function hasAnyCol(table, aliases) {
  const cols = new Set(table.columns.map(normKey));
  return aliases.some((a) => cols.has(normKey(a)));
}

function schemaListing(schema) {
  if (schema.length === 0) return "(tidak ada tabel)";
  return schema.map((t) => `  - ${t.name}(${t.columns.join(", ")})`).join("\n");
}

// ---------- normalisasi satu pemain ----------
function normalizeInventoryEntry(entry, warnings) {
  const obj = typeof entry === "object" && entry !== null ? entry : { species: entry };
  const rawSpecies = pick(obj, SPECIES_ALIASES);
  const species = findSpecies(rawSpecies);
  if (!species) {
    warnings.push(`ikan spesies tidak dikenal di-skip: ${JSON.stringify(rawSpecies)}`);
    return null;
  }
  let weightKg = toNum(pick(obj, ["weight_kg", "weightKg", "weight", "kg", "size"]));
  if (weightKg === undefined || weightKg <= 0) {
    weightKg = species.minWeightKg;
    warnings.push(`berat ${species.id} tidak valid, pakai minimum ${weightKg}kg`);
  }
  weightKg = Math.min(1000, Math.round(weightKg * 100) / 100);
  let value = toNum(pick(obj, ["value", "price", "sell_price", "sellPrice", "coins"]));
  if (value === undefined || value < 1) {
    // Formula bundle tanpa multiplier bait (bait saat tangkap tidak diketahui):
    // base * (0.7 + posisiBerat * 0.9), sama seperti catchService.
    const pos = Math.min(1, Math.max(0,
      (weightKg - species.minWeightKg) / Math.max(0.001, species.maxWeightKg - species.minWeightKg)));
    value = Math.max(1, Math.round(species.baseValue * (0.7 + pos * 0.9)));
    warnings.push(`nilai jual ${species.id} tidak ada, dihitung dari baseValue`);
  }
  const caughtAt = toIso(pick(obj, ["caught_at", "caughtAt", "created_at", "ts", "timestamp", "time"])) ?? nowIso();
  return { speciesId: species.id, rarity: species.rarity, weightKg, value: Math.floor(value), caughtAt };
}

function normalizePlayer(merged, childRows) {
  const warnings = [];
  const nicknameRaw = pick(merged, NICK_ALIASES);
  const nickname = typeof nicknameRaw === "string" ? nicknameRaw.trim() : "";
  if (!nickname) return { skip: "nickname kosong/tidak ditemukan" };
  if (nickname.length < 2 || nickname.length > 16 || !NICKNAME_RE.test(nickname)) {
    return { skip: `nickname "${nickname}" tidak valid untuk login guest baru (2-16 karakter, huruf/angka/spasi/_.-)` };
  }

  // Koin / XP / level dengan cap anti-cheat yang sama seperti server baru.
  let coins = toNum(pick(merged, ["coins", "coin", "gold", "money", "balance", "currency"]));
  if (coins === undefined) {
    coins = STARTING_COINS;
    warnings.push(`coins tidak ditemukan, pakai saldo awal ${STARTING_COINS}`);
  } else if (coins < 0 || coins > MAX_COINS) {
    warnings.push(`coins ${coins} di-clamp ke rentang 0..${MAX_COINS}`);
  }
  coins = clampInt(coins, 0, MAX_COINS);

  let level = toNum(pick(merged, ["level", "lvl"])) ?? 1;
  if (level < 1 || level > MAX_LEVEL) warnings.push(`level ${level} di-clamp ke 1..${MAX_LEVEL}`);
  level = clampInt(level, 1, MAX_LEVEL);
  let xp = Math.max(0, Math.floor(toNum(pick(merged, ["xp", "exp", "experience"])) ?? 0));
  let totalXp = toNum(pick(merged, ["total_xp", "totalXp", "lifetime_xp"]));
  // XP sumber bisa kumulatif; normalisasi ke (level, xp-di-level) memakai
  // kurva yang sama dengan GameDb.addXp supaya konsisten.
  const need = (lv) => Math.round(45 * Math.pow(Math.max(1, lv), 1.25));
  if (xp >= need(level) && level < MAX_LEVEL) {
    warnings.push("xp terlihat kumulatif, dinormalisasi ke level+ sisa xp");
    while (xp >= need(level) && level < MAX_LEVEL) { xp -= need(level); level++; }
  }
  if (totalXp === undefined) {
    totalXp = xp;
    warnings.push("total_xp tidak ditemukan, leaderboard memakai xp saat ini (bisa underestimate)");
  }
  totalXp = Math.max(Math.floor(totalXp), xp);

  const energyRaw = toNum(pick(merged, ["energy", "stamina"]));
  const energy = energyRaw === undefined ? 100 : clampInt(energyRaw, 0, 100);
  const characterId = resolveCharacter(pick(merged, ["character_id", "characterId", "character", "char_id", "char"])) ?? "char0";
  const tutorialStep = clampInt(toNum(pick(merged, ["tutorial_step", "tutorialStep", "tutorial"])) ?? 0, 0, 20);
  const pityCounter = clampInt(toNum(pick(merged, ["pity_counter", "pityCounter", "pity"])) ?? 0, 0, 1000);

  // --- gear: rod/bait/kapal terpilih + yang dimiliki ---
  const gear = new Map(); // itemId -> {equipped, quantity}
  const grant = (itemId, equipped, quantity = 1) => {
    if (!itemId) return;
    const prev = gear.get(itemId);
    gear.set(itemId, {
      equipped: Boolean(prev?.equipped || equipped),
      quantity: Math.max(prev?.quantity ?? 0, quantity),
    });
  };
  grant("rod_1", false); grant("boat_1", false); // gear awal semua pemain
  const ownedRods = toList(pick(merged, ["owned_rods", "rods", "rod_inventory"]));
  const ownedBoats = toList(pick(merged, ["owned_boats", "boats", "boat_inventory"]));
  for (const r of ownedRods) {
    const id = resolveRod(typeof r === "object" ? pick(r, ["id", "rod", "tier", "name"]) : r);
    if (id) grant(id, false); else warnings.push(`rod dimiliki tidak dikenal di-skip: ${JSON.stringify(r)}`);
  }
  for (const b of ownedBoats) {
    const id = resolveBoat(typeof b === "object" ? pick(b, ["id", "boat", "tier", "name"]) : b);
    if (id) grant(id, false); else warnings.push(`kapal dimiliki tidak dikenal di-skip: ${JSON.stringify(b)}`);
  }
  const rodRaw = pick(merged, ["rod_id", "rodId", "current_rod", "equipped_rod", "rod", "rod_tier"]);
  const boatRaw = pick(merged, ["boat_id", "boatId", "current_boat", "equipped_boat", "boat", "boat_tier"]);
  const rodId = resolveRod(rodRaw);
  const boatId = resolveBoat(boatRaw);
  if (rodRaw !== undefined && !rodId) warnings.push(`rod terpilih tidak dikenal: ${JSON.stringify(rodRaw)}, pakai rod_1`);
  if (boatRaw !== undefined && !boatId) warnings.push(`kapal terpilih tidak dikenal: ${JSON.stringify(boatRaw)}, pakai boat_1`);
  grant(rodId ?? "rod_1", true);
  grant(boatId ?? "boat_1", true);

  // Bait: hitungan per jenis bila ada; kalau cuma yang terpilih, kuantitas
  // tidak diketahui -> 1 pack (10), sama seperti pemain baru.
  const baitCounts = parseMaybeJson(pick(merged, ["baits", "bait_inventory", "bait_counts"]));
  let baitKnown = false;
  if (baitCounts && typeof baitCounts === "object" && !Array.isArray(baitCounts)) {
    for (const [k, v] of Object.entries(baitCounts)) {
      const id = resolveBait(k);
      const qty = toNum(typeof v === "object" && v !== null ? pick(v, ["quantity", "count", "qty"]) : v);
      if (id && qty !== undefined) { grant(`bait:${id}`, false, Math.max(0, Math.floor(qty))); baitKnown = true; }
      else if (!id) warnings.push(`bait tidak dikenal di-skip: ${JSON.stringify(k)}`);
    }
  } else if (Array.isArray(baitCounts)) {
    for (const entry of baitCounts) {
      const id = resolveBait(typeof entry === "object" ? pick(entry, ["id", "bait", "name"]) : entry);
      const qty = typeof entry === "object" ? toNum(pick(entry, ["quantity", "count", "qty"])) : undefined;
      if (id) { grant(`bait:${id}`, false, qty === undefined ? 10 : Math.max(0, Math.floor(qty))); baitKnown = true; }
    }
  }
  const baitRaw = pick(merged, ["bait_id", "baitId", "current_bait", "equipped_bait", "bait"]);
  const baitId = resolveBait(baitRaw);
  if (baitRaw !== undefined && !baitId) warnings.push(`bait terpilih tidak dikenal: ${JSON.stringify(baitRaw)}, pakai worm`);
  const equippedBait = baitId ?? "worm";
  if (!gear.has(`bait:${equippedBait}`)) {
    grant(`bait:${equippedBait}`, true, 10);
    if (!baitKnown) warnings.push("kuantitas bait tidak diketahui, diberi 10 (1 pack) untuk bait terpilih");
  } else {
    grant(`bait:${equippedBait}`, true, gear.get(`bait:${equippedBait}`).quantity);
  }

  // --- inventory ikan: tabel terpisah didahulukan atas JSON di baris pemain ---
  let inventory = [];
  const jsonInv = parseMaybeJson(pick(merged, ["inventory", "fish_inventory", "items", "catches", "fish"]));
  if (childRows.inventory.length > 0) {
    inventory = childRows.inventory.map((r) => normalizeInventoryEntry(r, warnings)).filter(Boolean);
    if (Array.isArray(jsonInv) && jsonInv.length > 0) {
      warnings.push("inventory ada di tabel terpisah DAN JSON pemain; yang dipakai tabel (hindari dobel)");
    }
  } else if (Array.isArray(jsonInv)) {
    inventory = jsonInv.map((r) => normalizeInventoryEntry(r, warnings)).filter(Boolean);
  } else if (jsonInv && typeof jsonInv === "object") {
    // Bentuk peta {speciesId: jumlah} — berat/nilai tidak diketahui.
    for (const [k, v] of Object.entries(jsonInv)) {
      const count = clampInt(toNum(v) ?? 0, 0, 10000);
      for (let i = 0; i < count; i++) {
        const item = normalizeInventoryEntry({ species: k }, warnings);
        if (item) inventory.push(item);
      }
    }
    if (inventory.length > 0) warnings.push("inventory bentuk peta jumlah; berat pakai minimum spesies");
  }

  // --- fishdex: eksplisit digabung turunan inventory (ambil yang terbesar) ---
  const dex = new Map();
  const dexUpsert = (speciesId, count, best, firstAt) => {
    const prev = dex.get(speciesId);
    dex.set(speciesId, {
      speciesId,
      catchCount: Math.max(prev?.catchCount ?? 0, count ?? 0),
      bestWeightKg: Math.max(prev?.bestWeightKg ?? 0, best ?? 0),
      firstCaughtAt: [prev?.firstCaughtAt, firstAt].filter(Boolean).sort()[0] ?? nowIso(),
    });
  };
  const dexEntries = [...childRows.fishdex];
  const jsonDex = parseMaybeJson(pick(merged, ["fishdex", "dex", "collection", "caught_species"]));
  if (Array.isArray(jsonDex)) dexEntries.push(...jsonDex);
  else if (jsonDex && typeof jsonDex === "object") {
    for (const [k, v] of Object.entries(jsonDex)) {
      dexEntries.push(typeof v === "object" && v !== null ? { species: k, ...v } : { species: k, count: v });
    }
  }
  for (const entry of dexEntries) {
    const obj = typeof entry === "object" && entry !== null ? entry : { species: entry };
    const species = findSpecies(pick(obj, SPECIES_ALIASES));
    if (!species) { warnings.push(`fishdex spesies tidak dikenal di-skip: ${JSON.stringify(pick(obj, SPECIES_ALIASES))}`); continue; }
    dexUpsert(
      species.id,
      toNum(pick(obj, ["catch_count", "catchCount", "count", "caught"])) ?? 1,
      toNum(pick(obj, ["best_weight_kg", "bestWeightKg", "best_weight", "best", "max_weight"])) ?? 0,
      toIso(pick(obj, ["first_caught_at", "firstCaughtAt", "first_at", "created_at"])),
    );
  }
  const invBySpecies = new Map();
  for (const item of inventory) {
    const agg = invBySpecies.get(item.speciesId) ?? { count: 0, best: 0, first: item.caughtAt };
    agg.count++; agg.best = Math.max(agg.best, item.weightKg);
    if (item.caughtAt < agg.first) agg.first = item.caughtAt;
    invBySpecies.set(item.speciesId, agg);
  }
  for (const [speciesId, agg] of invBySpecies) dexUpsert(speciesId, agg.count, agg.best, agg.first);
  const fishdex = [...dex.values()].map((d) => ({
    ...d,
    catchCount: Math.max(1, Math.floor(d.catchCount)),
    bestWeightKg: d.bestWeightKg > 0 ? d.bestWeightKg : (findSpecies(d.speciesId)?.minWeightKg ?? 0),
  }));

  // --- quest: hanya id yang dikenal server baru (dicek saat keputusan) ---
  const questMap = new Map();
  const questEntries = [...childRows.quests];
  const jsonQuests = parseMaybeJson(pick(merged, ["quests", "quest_progress", "daily_quests"]));
  if (Array.isArray(jsonQuests)) questEntries.push(...jsonQuests);
  else if (jsonQuests && typeof jsonQuests === "object") {
    for (const [k, v] of Object.entries(jsonQuests)) {
      questEntries.push(typeof v === "object" && v !== null ? { quest_id: k, ...v } : { quest_id: k, progress: v });
    }
  }
  for (const entry of questEntries) {
    if (!entry || typeof entry !== "object") continue;
    const questId = pick(entry, ["quest_id", "questId", "id", "quest"]);
    if (typeof questId !== "string" || !questId) continue;
    const progress = Math.max(0, Math.floor(toNum(pick(entry, ["progress", "count", "value"])) ?? 0));
    const claimedRaw = pick(entry, ["claimed_at", "claimedAt", "claimed", "completed_at"]);
    const claimedAt = claimedRaw === true || claimedRaw === 1 ? nowIso() : toIso(claimedRaw);
    const prev = questMap.get(questId);
    questMap.set(questId, {
      questId,
      progress: Math.max(prev?.progress ?? 0, progress),
      claimedAt: prev?.claimedAt ?? claimedAt ?? null,
    });
  }

  return {
    payload: {
      nickname, lower: nickname.toLowerCase(), coins, level, xp, totalXp, energy,
      characterId, tutorialStep, pityCounter,
      createdAt: toIso(pick(merged, ["created_at", "createdAt", "joined_at"])) ?? nowIso(),
      lastSeenAt: toIso(pick(merged, ["last_seen_at", "lastSeenAt", "updated_at", "last_login"])) ?? nowIso(),
      gear: [...gear.entries()].map(([itemId, g]) => ({ itemId, ...g })),
      inventory, fishdex, quests: [...questMap.values()],
    },
    warnings: [...new Set(warnings)],
  };
}

/** Gabung JSON blob + kolom baris; kolom non-null menang, null tidak menimpa blob. */
function mergeRow(blob, row) {
  const merged = { ...(blob && typeof blob === "object" && !Array.isArray(blob) ? blob : {}) };
  for (const [k, v] of Object.entries(row)) if (v !== null && v !== undefined) merged[k] = v;
  return merged;
}

// ---------- baca sumber ----------
function readSource(sourcePath) {
  if (!existsSync(sourcePath)) throw new MigrationError(`File sumber tidak ditemukan: ${sourcePath}`);
  let db;
  try {
    db = new DatabaseSync(sourcePath, { readOnly: true });
  } catch (e) {
    throw new MigrationError(`Tidak bisa membuka sumber sebagai SQLite: ${e.message}`);
  }
  try {
    let schema;
    try {
      schema = describeSchema(db);
    } catch (e) {
      throw new MigrationError(`File sumber bukan database SQLite yang valid: ${e.message}`);
    }
    const playerTable = schema
      .filter((t) => hasAnyCol(t, NICK_ALIASES) || hasAnyCol(t, BLOB_ALIASES))
      .sort((a, b) => {
        const score = (t) =>
          (PLAYER_TABLES.includes(t.name.toLowerCase()) ? 2 : 0) + (hasAnyCol(t, NICK_ALIASES) ? 1 : 0);
        return score(b) - score(a);
      })[0];
    if (!playerTable || (!hasAnyCol(playerTable, NICK_ALIASES) && !hasAnyCol(playerTable, BLOB_ALIASES))) {
      throw new MigrationError(
        "Format sumber tidak dikenali: tidak ada tabel pemain dengan kolom nickname " +
        `(${NICK_ALIASES.join("/")}) atau kolom JSON save (${BLOB_ALIASES.join("/")}).\n` +
        `Tabel/kolom yang ditemukan:\n${schemaListing(schema)}\n` +
        "Kirim dump asli + contoh barisnya supaya mapping ditambah (docs/MIGRATION_B2.md).",
      );
    }
    const rowsOf = (name) => db.prepare(`SELECT * FROM "${name.replace(/"/g, '""')}"`).all();
    const consumed = new Set([playerTable.name]);
    const childTable = (names, extraCheck) => {
      const t = schema.find((x) => x.name !== playerTable.name
        && names.includes(x.name.toLowerCase()) && hasAnyCol(x, REF_ALIASES) && extraCheck(x));
      if (t) consumed.add(t.name);
      return t ? rowsOf(t.name) : [];
    };
    const inventoryRows = childTable(INVENTORY_TABLES, (t) => hasAnyCol(t, SPECIES_ALIASES));
    const fishdexRows = childTable(FISHDEX_TABLES, (t) => hasAnyCol(t, SPECIES_ALIASES));
    const questRows = childTable(QUEST_TABLES, (t) => hasAnyCol(t, ["quest_id", "questId", "quest", "progress"]));

    const playerRows = rowsOf(playerTable.name);
    // Peta referensi anak -> indeks pemain (lewat id sumber atau nickname).
    const refToIndex = new Map();
    playerRows.forEach((row, i) => {
      const blob = parseMaybeJson(pick(row, BLOB_ALIASES));
      const merged = mergeRow(blob, row);
      const id = pick(row, ["id", "player_id", "uid"]);
      if (id !== undefined) refToIndex.set(String(id), i);
      const nick = pick(merged, NICK_ALIASES);
      if (typeof nick === "string") refToIndex.set(nick.trim().toLowerCase(), i);
    });
    const childByPlayer = playerRows.map(() => ({ inventory: [], fishdex: [], quests: [] }));
    let orphanChildRows = 0;
    const attach = (rows, key) => {
      for (const row of rows) {
        const ref = pick(row, REF_ALIASES);
        const idx = ref === undefined ? undefined
          : refToIndex.get(String(ref)) ?? refToIndex.get(String(ref).trim().toLowerCase());
        if (idx === undefined) orphanChildRows++;
        else childByPlayer[idx][key].push(row);
      }
    };
    attach(inventoryRows, "inventory");
    attach(fishdexRows, "fishdex");
    attach(questRows, "quests");

    const players = [];
    const seenLower = new Map();
    playerRows.forEach((row, i) => {
      const blob = parseMaybeJson(pick(row, BLOB_ALIASES));
      const merged = mergeRow(blob, row);
      // Kolom blob mentah jangan ikut terbaca sebagai field (mis. "data").
      for (const k of Object.keys(merged)) if (BLOB_ALIASES.some((b) => normKey(b) === normKey(k))) delete merged[k];
      const { payload, warnings, skip } = normalizePlayer(merged, childByPlayer[i]);
      if (skip) { players.push({ nickname: String(pick(merged, NICK_ALIASES) ?? "(tanpa nickname)"), status: "skip", reason: skip, warnings: [] }); return; }
      if (seenLower.has(payload.lower)) {
        players.push({ nickname: payload.nickname, status: "skip", reason: `nickname duplikat di sumber (case-insensitive) dengan baris "${seenLower.get(payload.lower)}"`, warnings });
        return;
      }
      seenLower.set(payload.lower, payload.nickname);
      players.push({ nickname: payload.nickname, status: "pending", payload, warnings });
    });

    return {
      schema,
      playerTable: playerTable.name,
      players,
      orphanChildRows,
      unmigratedTables: schema.map((t) => t.name).filter((n) => !consumed.has(n)),
    };
  } finally {
    db.close();
  }
}

// ---------- keadaan target ----------
function seededQuestIds() {
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const d = today.toISOString().slice(0, 10);
  return new Map([[`daily-${d}`, "daily"], [`shared-${d}`, "shared"]]);
}

function readTargetState(targetPath) {
  const empty = { exists: false, playersByLower: new Map(), fingerprints: new Map(), questKinds: seededQuestIds() };
  if (!existsSync(targetPath)) return empty;
  const db = new DatabaseSync(targetPath, { readOnly: true });
  try {
    const tables = new Set(describeSchema(db).map((t) => t.name));
    if (!tables.has("players")) return { ...empty, exists: true };
    const playersByLower = new Map();
    for (const r of db.prepare("SELECT id, username, username_lower, email FROM players").all()) {
      playersByLower.set(r.username_lower, r);
    }
    const fingerprints = new Map();
    if (tables.has("audit_log")) {
      for (const r of db.prepare(
        "SELECT player_id, detail FROM audit_log WHERE action='migration_b2' ORDER BY id",
      ).all()) {
        try {
          const detail = JSON.parse(r.detail ?? "{}");
          if (detail.fingerprint) fingerprints.set(r.player_id, detail.fingerprint);
        } catch { /* abaikan baris audit rusak */ }
      }
    }
    const questKinds = new Map();
    if (tables.has("quests")) {
      for (const r of db.prepare("SELECT id, kind FROM quests").all()) questKinds.set(r.id, r.kind);
    }
    for (const [id, kind] of seededQuestIds()) if (!questKinds.has(id)) questKinds.set(id, kind);
    return { exists: true, playersByLower, fingerprints, questKinds };
  } finally {
    db.close();
  }
}

// ---------- tulis target (apply) ----------
async function applyMigration(targetPath, decisions, sourceName) {
  let GameDb;
  try {
    ({ GameDb } = await import("../dist/db/database.js"));
  } catch {
    throw new MigrationError(
      "Build API belum ada (apps/api/dist). Jalankan dulu: cd packages/shared && npm run build && cd ../../apps/api && npm run build",
    );
  }
  const gdb = new GameDb(targetPath); // membuat skema + seed quest bila belum ada
  const db = gdb.db;
  try {
    gdb.tx(() => {
      for (const d of decisions) {
        if (d.status !== "create" && d.status !== "update") continue;
        const p = d.payload;
        const ts = nowIso();
        let playerId;
        if (d.status === "create") {
          playerId = `mig-${sha(p.lower).slice(0, 32)}`;
          db.prepare(`INSERT INTO players(id,username,username_lower,character_id,level,xp,total_xp,coins,energy,pity_counter,tutorial_step,created_at,updated_at,last_seen_at)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
            .run(playerId, p.nickname, p.lower, p.characterId, p.level, p.xp, p.totalXp, p.coins,
              p.energy, p.pityCounter, p.tutorialStep, p.createdAt, ts, p.lastSeenAt);
        } else {
          playerId = d.existingId;
          db.prepare(`UPDATE players SET username=?,character_id=?,level=?,xp=?,total_xp=?,coins=?,energy=?,pity_counter=?,tutorial_step=?,updated_at=?,last_seen_at=? WHERE id=?`)
            .run(p.nickname, p.characterId, p.level, p.xp, p.totalXp, p.coins, p.energy,
              p.pityCounter, p.tutorialStep, ts, p.lastSeenAt, playerId);
          // --force-update: ganti total data turunan pemain ini.
          db.prepare("DELETE FROM inventory_items WHERE player_id=?").run(playerId);
          db.prepare("DELETE FROM player_gear WHERE player_id=?").run(playerId);
          db.prepare("DELETE FROM fishdex WHERE player_id=?").run(playerId);
        }
        const insGear = db.prepare("INSERT INTO player_gear(player_id,item_id,equipped,quantity) VALUES(?,?,?,?)");
        for (const g of p.gear) insGear.run(playerId, g.itemId, g.equipped ? 1 : 0, g.quantity);
        const insItem = db.prepare(
          "INSERT INTO inventory_items(id,player_id,species_id,rarity,weight_kg,value,caught_at) VALUES(?,?,?,?,?,?,?)");
        p.inventory.forEach((item, i) => {
          const itemId = `mig-${sha(`${p.lower}|${i}|${item.speciesId}|${item.weightKg}|${item.caughtAt}`).slice(0, 32)}`;
          insItem.run(itemId, playerId, item.speciesId, item.rarity, item.weightKg, item.value, item.caughtAt);
        });
        const insDex = db.prepare(
          "INSERT INTO fishdex(player_id,species_id,first_caught_at,best_weight_kg,catch_count) VALUES(?,?,?,?,?)");
        for (const f of p.fishdex) insDex.run(playerId, f.speciesId, f.firstCaughtAt, f.bestWeightKg, f.catchCount);
        for (const q of d.questsToWrite) {
          if (q.kind === "shared") {
            db.prepare(`INSERT INTO quest_progress(quest_id,player_id,progress) VALUES(?,'',?)
              ON CONFLICT(quest_id,player_id) DO UPDATE SET progress=MAX(progress,excluded.progress)`)
              .run(q.questId, q.progress);
          } else {
            db.prepare(`INSERT INTO quest_progress(quest_id,player_id,progress,claimed_at) VALUES(?,?,?,?)
              ON CONFLICT(quest_id,player_id) DO UPDATE SET progress=MAX(progress,excluded.progress),
                claimed_at=COALESCE(quest_progress.claimed_at,excluded.claimed_at)`)
              .run(q.questId, playerId, q.progress, q.claimedAt);
            continue;
          }
          if (q.claimedAt) {
            db.prepare(`INSERT INTO quest_progress(quest_id,player_id,progress,claimed_at) VALUES(?,?,?,?)
              ON CONFLICT(quest_id,player_id) DO UPDATE SET claimed_at=COALESCE(quest_progress.claimed_at,excluded.claimed_at)`)
              .run(q.questId, playerId, q.progress, q.claimedAt);
          }
        }
        gdb.audit(playerId, "migration_b2", p.coins, {
          source: sourceName, fingerprint: d.fingerprint, mode: d.status,
          inventory: p.inventory.length, fishdex: p.fishdex.length,
        });
        d.playerId = playerId;
      }
    });
  } finally {
    gdb.close();
  }
}

// ---------- orkestrasi ----------
export async function migrate({ sourcePath, targetPath = DEFAULT_TARGET, apply = false, forceUpdate = false }) {
  const source = resolve(sourcePath);
  const target = resolve(targetPath);
  if (source === target) throw new MigrationError("Sumber dan target sama — ditolak, sumber tidak boleh ditimpa.");
  if (targetPath === ":memory:") throw new MigrationError("Target :memory: tidak masuk akal untuk migrasi.");

  const src = readSource(source);
  const tgt = readTargetState(target);

  const decisions = src.players.map((entry) => {
    if (entry.status === "skip") return entry;
    const p = entry.payload;
    // Fingerprint tanpa timestamp volatil (default "sekarang" untuk caught_at
    // yang hilang dll) supaya apply ulang sumber sama = benar-benar no-op.
    const fingerprint = sha(JSON.stringify({
      ...p, createdAt: undefined, lastSeenAt: undefined,
      inventory: p.inventory.map(({ caughtAt, ...rest }) => rest),
      fishdex: p.fishdex.map(({ firstCaughtAt, ...rest }) => rest),
      quests: p.quests.map((q) => ({ questId: q.questId, progress: q.progress, claimed: Boolean(q.claimedAt) })),
    }));
    const warnings = [...entry.warnings];
    const questsToWrite = [];
    for (const q of p.quests) {
      const kind = tgt.questKinds.get(q.questId);
      if (!kind) warnings.push(`quest "${q.questId}" tidak dikenal server baru, di-skip (quest lama tidak dibuat ulang)`);
      else questsToWrite.push({ ...q, kind });
    }
    const base = { nickname: p.nickname, payload: p, fingerprint, questsToWrite, warnings };
    const existing = tgt.playersByLower.get(p.lower);
    if (!existing) return { ...base, status: "create" };
    if (existing.email) {
      return { ...base, status: "skip", reason: "nickname sudah dipakai akun terdaftar (email) di server baru — tidak ditimpa" };
    }
    const prevFingerprint = tgt.fingerprints.get(existing.id);
    if (!prevFingerprint) {
      return { ...base, status: "skip", reason: "nickname sudah ada di server baru tapi bukan hasil migrasi B2 — tidak ditimpa (cek manual)" };
    }
    if (prevFingerprint === fingerprint) {
      return { ...base, status: "skip", reason: "sudah termigrasi, data sumber tidak berubah (idempotent)", existingId: existing.id };
    }
    if (!forceUpdate) {
      return { ...base, status: "skip", reason: "sudah termigrasi tapi data sumber berubah — pakai --force-update bila memang mau menimpa progres di server baru", existingId: existing.id };
    }
    return { ...base, status: "update", existingId: existing.id };
  });

  if (apply) await applyMigration(target, decisions, source.split("/").pop());

  const totals = { create: 0, update: 0, skip: 0, inventory: 0, fishdex: 0 };
  for (const d of decisions) {
    totals[d.status]++;
    if (d.status === "create" || d.status === "update") {
      totals.inventory += d.payload.inventory.length;
      totals.fishdex += d.payload.fishdex.length;
    }
  }
  return {
    mode: apply ? "apply" : "dry-run",
    source: { path: source, playerTable: src.playerTable, schema: src.schema },
    target: { path: target, existedBefore: tgt.exists },
    players: decisions.map((d) => ({
      nickname: d.nickname,
      status: d.status,
      reason: d.reason,
      playerId: d.playerId ?? d.existingId,
      coins: d.payload?.coins, level: d.payload?.level, xp: d.payload?.xp,
      inventory: d.payload?.inventory.length,
      gear: d.payload?.gear.map((g) => `${g.itemId}${g.equipped ? "*" : ""}${g.quantity > 1 ? `x${g.quantity}` : ""}`),
      fishdex: d.payload?.fishdex.length,
      quests: d.questsToWrite?.length,
      warnings: d.warnings ?? [],
    })),
    orphanChildRows: src.orphanChildRows,
    unmigratedTables: src.unmigratedTables,
    totals,
  };
}

function printReport(report) {
  const verb = report.mode === "apply" ? "" : "akan ";
  console.log(`=== Migrasi B2 (${report.mode === "apply" ? "APPLY" : "DRY-RUN — tidak menulis apa pun"}) ===`);
  console.log(`Sumber : ${report.source.path} (tabel pemain: ${report.source.playerTable})`);
  console.log(`Target : ${report.target.path}${report.target.existedBefore ? "" : " (belum ada, akan dibuat saat --apply)"}`);
  console.log(`Skema sumber: ${report.source.schema.map((t) => `${t.name}(${t.columns.join(",")})`).join(" | ")}`);
  for (const p of report.players) {
    if (p.status === "skip") {
      console.log(`- SKIP   ${p.nickname}: ${p.reason}`);
    } else {
      console.log(`- ${verb}${p.status === "create" ? "DIBUAT " : "DIPERBARUI"} ${p.nickname}: ` +
        `coins=${p.coins} level=${p.level} xp=${p.xp} inventory=${p.inventory} fishdex=${p.fishdex} ` +
        `quest=${p.quests} gear=[${p.gear.join(", ")}] (*=terpilih)`);
    }
    for (const w of p.warnings) console.log(`    ! ${w}`);
  }
  if (report.orphanChildRows > 0) {
    console.log(`! ${report.orphanChildRows} baris inventory/fishdex/quest yatim (pemainnya tidak ketemu) di-skip`);
  }
  if (report.unmigratedTables.length > 0) {
    console.log(`! Tabel sumber TIDAK dimigrasi: ${report.unmigratedTables.join(", ")} ` +
      "(chat/session/market listing memang tidak dipindah — lihat docs/MIGRATION_B2.md)");
  }
  const t = report.totals;
  console.log(`Total: ${verb}dibuat=${t.create} ${verb}diperbarui=${t.update} skip=${t.skip} ` +
    `inventory=${t.inventory} fishdex=${t.fishdex}`);
  if (report.mode === "dry-run") console.log("Jalankan ulang dengan --apply untuk menulis.");
}

// ---------- CLI ----------
const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const args = process.argv.slice(2);
  const positional = [];
  const flagValues = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--target") flagValues["--target"] = args[++i];
    else if (!args[i].startsWith("--")) positional.push(args[i]);
  }
  const flagValue = (name) => flagValues[name];
  if (args.includes("--help") || positional.length !== 1) {
    console.log("Pakai: node scripts/migrate-python-save.mjs <sumber.db> [--target <tujuan.db>] [--apply] [--force-update] [--json]");
    console.log("Default DRY-RUN. Target default: apps/api/data/strike-harbor.db (atau DATABASE_URL).");
    process.exit(args.includes("--help") ? 0 : 2);
  }
  const envTarget = process.env.DATABASE_URL?.replace(/^file:/, "");
  migrate({
    sourcePath: positional[0],
    targetPath: flagValue("--target") ?? (envTarget ? resolve(envTarget) : DEFAULT_TARGET),
    apply: args.includes("--apply"),
    forceUpdate: args.includes("--force-update"),
  }).then((report) => {
    if (args.includes("--json")) console.log(JSON.stringify(report, null, 2));
    else printReport(report);
  }).catch((e) => {
    console.error(`ERROR: ${e.message}`);
    process.exit(e instanceof MigrationError ? 2 : 1);
  });
}
