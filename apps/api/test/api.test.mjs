import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../dist/app.js";
import { loadEnv } from "../dist/config/env.js";
import { rollCatch } from "../dist/services/catchService.js";

let app, base, token, playerId;
const auth = () => ({ authorization: `Bearer ${token}` });

before(async () => {
  app = await buildApp(loadEnv({ databasePath: ":memory:", nodeEnv: "test", port: 0,
    authRequireWallet: false, entryGateEnabled: false }));
  await app.listen({ port: 0, host: "127.0.0.1" });
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { await app.close(); });

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method, headers: { "content-type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

test("health", async () => {
  const r = await call("GET", "/health");
  assert.equal(r.status, 200);
  assert.equal(r.json.status, "ok");
});

test("auth guest + me + nickname akun terdaftar ditolak", async () => {
  const r = await call("POST", "/auth/guest", { nickname: "TesterSatu" });
  assert.equal(r.status, 201);
  token = r.json.data.token; playerId = r.json.data.player.id;
  assert.ok(token.length >= 32);
  assert.equal(r.json.data.player.coins, 40);
  const me = await call("GET", "/auth/me", null, auth());
  assert.equal(me.json.data.player.username, "TesterSatu");
  const noAuth = await call("GET", "/auth/me");
  assert.equal(noAuth.status, 401);
  const again = await call("POST", "/auth/guest", { nickname: "testersatu" });
  assert.equal(again.json.data.returning, true);
  assert.equal(again.json.data.player.id, playerId);
});

test("save/load + gear awal", async () => {
  const save = await call("POST", "/save", { characterId: "char2", tutorialStep: 3, coins: 999999 }, auth());
  assert.equal(save.json.data.player.characterId, "char2");
  assert.equal(save.json.data.player.tutorialStep, 3);
  assert.equal(save.json.data.player.coins, 40, "koin dari client diabaikan");
  const me = await call("GET", "/players/me", null, auth());
  assert.ok(me.json.data.gear.some((g) => g.itemId === "rod_1" && g.equipped));
  assert.ok(me.json.data.quests.length >= 2);
});

test("shop buy validasi saldo & level", async () => {
  const poor = await call("POST", "/shop/buy", { itemId: "boat_2" }, auth());
  assert.equal(poor.status, 409); // level/saldo
  const rod = await call("POST", "/shop/buy", { itemId: "rod_2" }, auth());
  assert.equal(rod.status, 409);
  assert.equal(rod.json.error.code, "LEVEL_REQUIRED");
  const bait = await call("POST", "/shop/buy", { itemId: "bait:worm" }, auth());
  assert.equal(bait.status, 409);
  assert.equal(bait.json.error.code, "INSUFFICIENT_COINS");
});

test("catch REST roll server + sell + idempotency", async () => {
  const c = await call("POST", "/inventory/catch", { spotId: "beach" }, auth());
  assert.equal(c.status, 201);
  const item = c.json.data.item;
  assert.ok(item.speciesId && item.value >= 1);
  const inv = await call("GET", "/inventory", null, auth());
  assert.equal(inv.json.data.total, 1);
  const key = { ...auth(), "idempotency-key": "sell-1" };
  const s1 = await call("POST", `/inventory/${item.id}/sell`, {}, key);
  const s2 = await call("POST", `/inventory/${item.id}/sell`, {}, key);
  assert.equal(s1.json.data.balance, 40 + item.value);
  assert.deepEqual(s2.json.data, s1.json.data, "idempotent: tidak dobel");
});

test("market list + buy antar pemain + self-buy ditolak", async () => {
  const c = await call("POST", "/inventory/catch", { spotId: "dock" }, auth());
  const item = c.json.data.item;
  const list = await call("POST", "/market/list", { inventoryItemId: item.id, price: 30 }, auth());
  assert.equal(list.status, 201);
  const listingId = list.json.data.listing.id;
  const self = await call("POST", `/market/${listingId}/buy`, {}, auth());
  assert.equal(self.status, 409);
  const buyer = await call("POST", "/auth/guest", { nickname: "PembeliDua" });
  const bToken = buyer.json.data.token;
  // beri saldo pembeli lewat jual tangkapan sendiri berkali-kali tidak perlu:
  // harga 30 <= saldo awal 40.
  const buy = await call("POST", `/market/${listingId}/buy`, {}, { authorization: `Bearer ${bToken}` });
  assert.equal(buy.status, 200);
  assert.equal(buy.json.data.balance, 10);
  const again = await call("POST", `/market/${listingId}/buy`, {}, { authorization: `Bearer ${bToken}` });
  assert.equal(again.status, 409);
  const market = await call("GET", "/market", null, auth());
  assert.equal(market.json.data.listings.length, 0);
});

test("leaderboard + quest claim belum selesai ditolak", async () => {
  const lb = await call("GET", "/leaderboard");
  assert.ok(lb.json.data.total >= 2);
  assert.ok(lb.json.data.items[0].score >= lb.json.data.items[1].score);
  const q = await call("GET", "/quests", null, auth());
  const daily = q.json.data.daily[0];
  if (daily.progress < daily.target) {
    const claim = await call("POST", `/quests/${daily.id}/claim`, {}, auth());
    assert.equal(claim.status, 409);
  }
});

test("pity: hook ke-17 dijamin Rare+", () => {
  for (let i = 0; i < 50; i++) {
    const roll = rollCatch("beach", "worm", 16);
    assert.ok(["rare", "epic", "legendary"].includes(roll.species.rarity), roll.species.id);
    assert.equal(roll.pityAfter, 0);
  }
});

function wsClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http", "ws") + "/ws");
    const queue = []; const waiters = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      const w = waiters.findIndex((x) => x.type === msg.type);
      if (w >= 0) waiters.splice(w, 1)[0].resolve(msg);
      else queue.push(msg);
    };
    ws.onerror = reject;
    ws.onopen = () => resolve({
      ws,
      send: (type, payload) => ws.send(JSON.stringify({ type, payload })),
      waitFor: (type, timeout = 4000) => new Promise((res, rej) => {
        const i = queue.findIndex((m) => m.type === type);
        if (i >= 0) return res(queue.splice(i, 1)[0]);
        const timer = setTimeout(() => rej(new Error(`timeout ${type}`)), timeout);
        waiters.push({ type, resolve: (m) => { clearTimeout(timer); res(m); } });
      }),
    });
  });
}

test("WS auth/join/move/chat/teleport reject", async () => {
  const a = await wsClient(); const b = await wsClient();
  await a.waitFor("welcome"); await b.waitFor("welcome");
  a.send("auth", { token }); await a.waitFor("auth:ok");
  const other = await call("POST", "/auth/guest", { nickname: "WsTeman" });
  b.send("auth", { token: other.json.data.token }); await b.waitFor("auth:ok");
  a.send("join", {}); await a.waitFor("world:snapshot");
  b.send("join", {});
  const snap = await b.waitFor("world:snapshot");
  assert.ok(snap.payload.players.some((p) => p.username === "TesterSatu"));
  a.send("move", { pos: [1, 0, 1], rotY: 0, state: "walk" });
  const mv = await b.waitFor("player:move");
  assert.deepEqual(mv.payload.pos, [1, 0, 1]);
  await new Promise((r) => setTimeout(r, 150));
  a.send("move", { pos: [500, 0, 500], rotY: 0, state: "walk" });
  const err = await a.waitFor("error");
  assert.equal(err.payload.code, "TELEPORT_REJECTED");
  a.send("chat:send", { text: "halo harbor" });
  const chat = await b.waitFor("chat:message");
  assert.equal(chat.payload.text, "halo harbor");
  a.ws.close(); b.ws.close();
});

test("WS fishing cast/hook/land roll server", async () => {
  const a = await wsClient();
  await a.waitFor("welcome");
  a.send("auth", { token }); await a.waitFor("auth:ok");
  a.send("join", {}); await a.waitFor("world:snapshot");
  a.send("fishing:cast", { spotId: "beach", power: 0.5 });
  await a.waitFor("fishing:bite", 6000);
  a.send("fishing:hook", {});
  await new Promise((r) => setTimeout(r, 100));
  a.send("fishing:land", {});
  const result = await a.waitFor("catch:result");
  assert.ok(result.payload.item.speciesId);
  a.ws.close();
});
