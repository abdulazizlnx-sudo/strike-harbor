/**
 * Test migrasi B2 dengan DB SINTETIS — meniru dugaan format server Python
 * (tabel players kolom langsung + satu pemain JSON blob + tabel inventory/
 * fishdex/quest_progress terpisah). Ini BUKAN data pemain asli; format asli
 * belum diketahui sampai ada dump dari pemilik (docs/MIGRATION_B2.md).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "../scripts/migrate-python-save.mjs";
import { GameDb } from "../dist/db/database.js";
import { buildApp } from "../dist/app.js";
import { loadEnv } from "../dist/config/env.js";

const execFileAsync = promisify(execFile);
const dir = mkdtempSync(join(tmpdir(), "sh-migration-sintetis-"));
const sourcePath = join(dir, "python-save-SINTETIS.db");
const targetPath = join(dir, "target.db");
const today = new Date().toISOString().slice(0, 10);
const dailyQuestId = `daily-${today}`;
const sharedQuestId = `shared-${today}`;

function buildSyntheticSource() {
  const db = new DatabaseSync(sourcePath);
  db.exec(`
    CREATE TABLE players (
      id INTEGER PRIMARY KEY, nickname TEXT, coins INTEGER, xp INTEGER, level INTEGER,
      character_id INTEGER, rod INTEGER, bait TEXT, boat TEXT,
      owned_rods TEXT, baits TEXT, data TEXT, created_at TEXT
    );
    CREATE TABLE inventory (id INTEGER PRIMARY KEY, player_id INTEGER, species TEXT, weight REAL, value INTEGER, caught_at TEXT);
    CREATE TABLE fishdex (player_id INTEGER, species TEXT, count INTEGER, best_weight REAL);
    CREATE TABLE quest_progress (player_id INTEGER, quest_id TEXT, progress INTEGER, claimed INTEGER);
    CREATE TABLE chat_log (id INTEGER PRIMARY KEY, nickname TEXT, text TEXT);
  `);
  const ins = db.prepare(`INSERT INTO players(id,nickname,coins,xp,level,character_id,rod,bait,boat,owned_rods,baits,data,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  // 1) Kolom langsung lengkap.
  ins.run(1, "KaptenSintetis", 12345, 100, 7, 2, 3, "shrimp", "boat_2",
    JSON.stringify(["rod_1", "rod_2", "rod_3"]), JSON.stringify({ worm: 4, shrimp: 7 }),
    null, "2026-12-01 10:00:00");
  // 2) Save sebagai JSON blob di kolom data (dugaan bentuk server Python stdlib).
  ins.run(2, "BlobSintetis", null, null, null, null, null, null, null, null, null,
    JSON.stringify({
      coins: 777, level: 3, xp: 50, rod: "Fly Fishing Rod", boat: 1, bait: "leech",
      inventory: [{ species: "gold", weightKg: 5, value: 300, caughtAt: "2026-12-10T00:00:00.000Z" }],
      fishdex: ["gold", "bass"],
      quests: { [sharedQuestId]: { progress: 42, claimed: true } },
    }), null);
  // 3) Duplikat nickname beda huruf besar/kecil -> skip.
  ins.run(3, "kaptensintetis", 999, 0, 1, 0, 1, "worm", "boat_1", null, null, null, null);
  // 4) Nickname tidak valid untuk login guest baru -> skip.
  ins.run(4, "Bad!Name", 10, 0, 1, 0, 1, "worm", "boat_1", null, null, null, null);
  // 5) Koin di atas cap + XP kumulatif -> di-clamp/dinormalisasi.
  ins.run(5, "SultanSintetis", 5_000_000_000, 500, 2, 0, 1, "worm", "boat_1", null, null, null, null);
  // 6) Bentrok dengan pemain yang sudah ada di server baru -> tidak ditimpa.
  ins.run(6, "KonflikSintetis", 55555, 0, 9, 0, 1, "worm", "boat_1", null, null, null, null);

  const inv = db.prepare("INSERT INTO inventory(player_id,species,weight,value,caught_at) VALUES(?,?,?,?,?)");
  inv.run(1, "bass", 1.2, 9, "2026-12-05 08:00:00");
  inv.run(1, "tuna", 20, null, "2026-12-06 08:00:00"); // value dihitung dari baseValue
  inv.run(1, "ikan_gaib", 3, 100, "2026-12-06 09:00:00"); // spesies tak dikenal -> skip
  inv.run(999, "bass", 1, 5, "2026-12-06 10:00:00"); // yatim -> skip
  db.prepare("INSERT INTO fishdex(player_id,species,count,best_weight) VALUES(?,?,?,?)")
    .run(1, "bass", 5, 1.8);
  const qp = db.prepare("INSERT INTO quest_progress(player_id,quest_id,progress,claimed) VALUES(?,?,?,?)");
  qp.run(1, dailyQuestId, 3, 0);
  qp.run(1, "quest_lama_tak_dikenal", 9, 1);
  db.prepare("INSERT INTO chat_log(nickname,text) VALUES(?,?)").run("KaptenSintetis", "halo (sintetis)");
  db.close();
}

const hashFile = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
let sourceHashBefore;

before(() => {
  buildSyntheticSource();
  sourceHashBefore = hashFile(sourcePath);
  // Target sudah punya satu pemain guest (bukan hasil migrasi).
  const gdb = new GameDb(targetPath);
  gdb.createGuest("KonflikSintetis");
  gdb.close();
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("migrasi SINTETIS: dry-run tidak menulis, laporan per pemain + skip", async () => {
  const report = await migrate({ sourcePath, targetPath });
  assert.equal(report.mode, "dry-run");
  assert.equal(report.source.playerTable, "players");
  assert.deepEqual(report.unmigratedTables, ["chat_log"]);
  assert.equal(report.orphanChildRows, 1);
  const byName = new Map(report.players.map((p) => [p.nickname, p]));
  assert.equal(byName.get("KaptenSintetis").status, "create");
  assert.equal(byName.get("KaptenSintetis").coins, 12345);
  assert.equal(byName.get("KaptenSintetis").inventory, 2, "ikan_gaib di-skip");
  assert.equal(byName.get("BlobSintetis").status, "create");
  assert.equal(byName.get("BlobSintetis").coins, 777);
  assert.equal(byName.get("kaptensintetis").status, "skip");
  assert.match(byName.get("kaptensintetis").reason, /duplikat/);
  assert.equal(byName.get("Bad!Name").status, "skip");
  assert.match(byName.get("Bad!Name").reason, /tidak valid/);
  assert.equal(byName.get("SultanSintetis").coins, 1_000_000_000, "coins di-clamp ke MAX_COINS");
  assert.ok(byName.get("SultanSintetis").level > 2, "xp kumulatif dinormalisasi naik level");
  assert.equal(byName.get("KonflikSintetis").status, "skip");
  assert.match(byName.get("KonflikSintetis").reason, /bukan hasil migrasi/);
  assert.ok(byName.get("KaptenSintetis").warnings.some((w) => w.includes("quest_lama_tak_dikenal")));

  const gdb = new GameDb(targetPath);
  assert.equal(gdb.getPlayerByNameLower("kaptensintetis"), null, "dry-run tidak menulis pemain");
  gdb.close();
});

test("migrasi SINTETIS: apply masuk skema baru + idempotent + bisa login guest", async () => {
  const first = await migrate({ sourcePath, targetPath, apply: true });
  assert.equal(first.totals.create, 3);
  assert.equal(first.totals.skip, 3);

  const countAll = () => {
    const db = new DatabaseSync(targetPath, { readOnly: true });
    const c = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
    const counts = {
      players: c("players"), inventory: c("inventory_items"), gear: c("player_gear"),
      fishdex: c("fishdex"), audit: db.prepare("SELECT COUNT(*) c FROM audit_log WHERE action='migration_b2'").get().c,
    };
    db.close();
    return counts;
  };
  const afterFirst = countAll();
  assert.equal(afterFirst.players, 4, "3 migrasi + 1 konflik lama");
  assert.equal(afterFirst.inventory, 3, "2 Kapten + 1 Blob");
  assert.equal(afterFirst.audit, 3);

  const second = await migrate({ sourcePath, targetPath, apply: true });
  assert.equal(second.totals.create, 0, "apply ulang tidak membuat dobel");
  assert.equal(second.totals.update, 0);
  for (const name of ["KaptenSintetis", "BlobSintetis", "SultanSintetis"]) {
    const entry = second.players.find((p) => p.nickname === name);
    assert.match(entry.reason, /sudah termigrasi, data sumber tidak berubah/, name);
  }
  assert.deepEqual(countAll(), afterFirst, "apply ulang tidak mengubah baris apa pun");
  assert.equal(hashFile(sourcePath), sourceHashBefore, "file sumber tidak disentuh");

  // Pemain hasil migrasi bisa masuk lagi lewat guest login (parity B1)
  // dan save-nya terbaca API.
  const app = await buildApp(loadEnv({ databasePath: targetPath, nodeEnv: "test", port: 0,
    authRequireWallet: false, entryGateEnabled: false }));
  await app.listen({ port: 0, host: "127.0.0.1" });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const login = await fetch(`${base}/auth/guest`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname: "KaptenSintetis" }),
    }).then((r) => r.json());
    assert.equal(login.data.returning, true);
    assert.equal(login.data.player.coins, 12345);
    assert.equal(login.data.player.level, 7);
    assert.equal(login.data.player.characterId, "char2");
    const auth = { authorization: `Bearer ${login.data.token}` };
    const me = await fetch(`${base}/players/me`, { headers: auth }).then((r) => r.json());
    const gear = new Map(me.data.gear.map((g) => [g.itemId, g]));
    assert.equal(gear.get("rod_3").equipped, true);
    assert.equal(gear.get("boat_2").equipped, true);
    assert.equal(gear.get("bait:shrimp").equipped, true);
    assert.equal(gear.get("bait:shrimp").quantity, 7);
    assert.equal(gear.get("bait:worm").quantity, 4);
    const bassDex = me.data.fishdex.find((f) => f.species_id === "bass");
    assert.equal(bassDex.catch_count, 5, "fishdex eksplisit menang atas turunan inventory");
    assert.equal(bassDex.best_weight_kg, 1.8);
    assert.ok(me.data.fishdex.some((f) => f.species_id === "tuna"), "fishdex tuna dari inventory");
    const daily = me.data.quests.find((q) => q.id === dailyQuestId);
    assert.equal(daily.progress, 3, "progress quest harian terbawa");
    const inv = await fetch(`${base}/inventory`, { headers: auth }).then((r) => r.json());
    assert.equal(inv.data.total, 2);
    assert.ok(inv.data.items.every((i) => i.value >= 1));

    const blobLogin = await fetch(`${base}/auth/guest`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname: "BlobSintetis" }),
    }).then((r) => r.json());
    assert.equal(blobLogin.data.player.coins, 777);
    const blobMe = await fetch(`${base}/players/me`, {
      headers: { authorization: `Bearer ${blobLogin.data.token}` },
    }).then((r) => r.json());
    assert.ok(blobMe.data.gear.some((g) => g.itemId === "rod_3" && g.equipped), "rod dari nama di JSON blob");
    assert.ok(blobMe.data.gear.some((g) => g.itemId === "bait:leech" && g.equipped));
    const shared = blobMe.data.quests.find((q) => q.id === sharedQuestId);
    assert.equal(shared.progress, 42, "progress shared quest terbawa");
    assert.equal(shared.claimed, true);

    const konflik = await fetch(`${base}/auth/guest`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname: "KonflikSintetis" }),
    }).then((r) => r.json());
    assert.equal(konflik.data.player.coins, 40, "pemain lama server baru tidak ditimpa migrasi");
  } finally {
    await app.close();
  }
});

test("migrasi SINTETIS: format tak dikenal -> error jelas menyebut tabel/kolom", async () => {
  const weirdPath = join(dir, "aneh-SINTETIS.db");
  const db = new DatabaseSync(weirdPath);
  db.exec("CREATE TABLE foo(bar TEXT, baz INTEGER); CREATE TABLE config(key TEXT, value TEXT)");
  db.close();
  await assert.rejects(
    migrate({ sourcePath: weirdPath, targetPath: join(dir, "target2.db") }),
    (e) => /tidak dikenali/.test(e.message) && e.message.includes("foo(bar, baz)"),
  );
  await assert.rejects(
    migrate({ sourcePath: join(dir, "tidak-ada.db"), targetPath }),
    /tidak ditemukan/,
  );
  await assert.rejects(
    migrate({ sourcePath, targetPath: sourcePath, apply: true }),
    /Sumber dan target sama/,
  );
});

test("migrasi SINTETIS: CLI dry-run default, target belum ada tidak dibuat", async () => {
  const freshTarget = join(dir, "fresh-target.db");
  const { stdout } = await execFileAsync(process.execPath, [
    join(import.meta.dirname, "..", "scripts", "migrate-python-save.mjs"),
    sourcePath, "--target", freshTarget,
  ]);
  assert.match(stdout, /DRY-RUN/);
  assert.match(stdout, /KaptenSintetis/);
  assert.match(stdout, /SKIP\s+Bad!Name/);
  assert.equal(existsSync(freshTarget), false, "dry-run tidak membuat file target");
});
