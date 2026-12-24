/**
 * Menu server list: tampilkan server (room) + jumlah pemain, pilih server
 * yang sama dengan teman. Pilihan disimpan localStorage `shServer` dan
 * dikirim ke POST /api/servers/select (token bundle `shToken`), lalu WS
 * bundle (window.__mp) di-reconnect supaya masuk room pilihan.
 * HUD pill selalu menunjukkan server aktif + pemain online di server itu.
 */

const LS_SERVER = "shServer";
const DEFAULT_SERVER = "harbor-1";
let servers = [];
let currentId = localStorage.getItem(LS_SERVER) || DEFAULT_SERVER;
let panelOpen = false;

const style = document.createElement("style");
style.textContent = `
#shServerBtn{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:50%;
 transform:translateX(-50%);z-index:260;border:2px solid rgba(255,255,255,.35);
 background:rgba(6,40,61,.82);color:#fff;border-radius:999px;padding:7px 14px;
 font:600 13px system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(4px)}
#shServerPanel{position:fixed;top:calc(env(safe-area-inset-top,0px) + 52px);left:50%;
 transform:translateX(-50%);z-index:261;width:min(320px,92vw);border-radius:16px;
 background:#fff8ec;color:#173042;box-shadow:0 12px 40px rgba(0,0,0,.35);
 font:14px system-ui,sans-serif;padding:14px;display:none}
#shServerPanel.open{display:block}
#shServerPanel h3{margin:0 0 4px;font-size:16px}
#shServerPanel p{margin:0 0 10px;font-size:12px;opacity:.75}
.shSrvRow{display:flex;align-items:center;gap:10px;padding:10px;border:2px solid #e5d9c3;
 border-radius:12px;margin-bottom:8px;background:#fff}
.shSrvRow.cur{border-color:#f2b705;background:#fff3d6}
.shSrvRow b{flex:1}
.shSrvRow span{font-size:12px;opacity:.75}
.shSrvRow button{border:0;border-radius:999px;padding:7px 14px;font-weight:700;
 background:#0b6e99;color:#fff;cursor:pointer}
.shSrvRow button:disabled{background:#b9ac93;cursor:default}
`;
document.head.appendChild(style);

const btn = document.createElement("button");
btn.id = "shServerBtn";
btn.type = "button";
btn.textContent = "🌐 Server…";
const panel = document.createElement("div");
panel.id = "shServerPanel";
document.body.append(btn, panel);

function current() {
  return servers.find((s) => s.id === currentId);
}

function render() {
  const cur = current();
  btn.textContent = cur
    ? `🌐 ${cur.name} · ${cur.players} online`
    : "🌐 Server…";
  panel.innerHTML = `<h3>Choose a server</h3>
    <p>Pick the same server as your friend to meet in game.</p>` +
    servers.map((s) => `
    <div class="shSrvRow${s.id === currentId ? " cur" : ""}">
      <b>${s.name}</b><span>${s.players}/${s.capacity} players</span>
      <button type="button" data-srv="${s.id}" ${s.id === currentId ? "disabled" : ""}>
        ${s.id === currentId ? "Here" : "Join"}</button>
    </div>`).join("");
  panel.querySelectorAll("button[data-srv]").forEach((el) => {
    el.addEventListener("click", () => joinServer(el.dataset.srv));
  });
}

async function refresh() {
  try {
    const res = await fetch("/api/servers");
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.servers)) {
      servers = data.servers;
      render();
    }
  } catch { /* offline/dev tanpa API: pill diam saja */ }
}

async function selectOnServer(serverId) {
  const token = localStorage.getItem("shToken");
  if (!token) return false;
  try {
    const res = await fetch("/api/servers/select", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, serverId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function joinServer(serverId) {
  currentId = serverId;
  localStorage.setItem(LS_SERVER, serverId);
  panelOpen = false;
  panel.classList.remove("open");
  render();
  const mp = window.__mp;
  if (mp?.ws) {
    // Matikan auto-reconnect bundle, pilih server dulu, baru reconnect.
    mp.retry = 99;
    try { mp.ws.close(); } catch { /* abaikan */ }
    await selectOnServer(serverId);
    mp.retry = 0;
    window.__mpAutoStart?.();
  } else {
    await selectOnServer(serverId);
    window.__mpAutoStart?.();
  }
  setTimeout(refresh, 1200);
}

btn.addEventListener("click", () => {
  panelOpen = !panelOpen;
  panel.classList.toggle("open", panelOpen);
  if (panelOpen) refresh();
});

// Terapkan pilihan tersimpan begitu token bundle muncul (sebelum/awal main).
if (currentId !== DEFAULT_SERVER) {
  const timer = setInterval(async () => {
    if (localStorage.getItem("shToken")) {
      clearInterval(timer);
      if (await selectOnServer(currentId)) {
        const mp = window.__mp;
        if (mp?.ws && mp.online) joinServer(currentId);
      }
    }
  }, 1000);
  setTimeout(() => clearInterval(timer), 60_000);
}

refresh();
setInterval(refresh, 10_000);
