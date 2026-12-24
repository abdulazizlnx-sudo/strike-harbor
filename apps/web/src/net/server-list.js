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
const GLOBE_SVG = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.7 2.6 4 5.7 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.7-4-9s1.3-6.4 4-9z"/></svg>`;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let currentId = DEFAULT_SERVER;
try { currentId = localStorage.getItem(LS_SERVER) || DEFAULT_SERVER; } catch { /* storage blocked: default server */ }
let panelOpen = false;

const style = document.createElement("style");
style.textContent = `
#shServerBtn{position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;
 transform:translateX(-50%);z-index:260;min-height:44px;border:1px solid rgba(140,220,255,.32);
 background:rgba(6,32,50,.95);color:#f4fbff;border-radius:999px;padding:10px 16px;
 font:700 13px system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(2,12,22,.34);
 display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
#shServerBtn svg{flex:none;color:#39d3c0}
#shServerBtn{-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#shServerBtn:active{transform:translateX(-50%) scale(.96);background:rgba(245,184,76,.24)}
/* Landscape phone: 7 icon buttons own the top-right, so the server
   pill sits in the free centre-left gap instead of under them. */
@media (orientation:landscape) and (max-height:520px) and (max-width:980px){
 #shServerBtn{left:calc(50% - 72px);padding:8px 13px;font-size:12.5px}
 #shServerPanel{left:calc(50% - 72px);top:calc(env(safe-area-inset-top,0px) + 56px)}}
body.shForceRotate #shServerBtn{left:calc(50% - 72px);top:8px;padding:8px 13px;font-size:12.5px}
body.shForceRotate #shServerPanel{left:calc(50% - 72px);top:56px;
 width:min(340px,calc(var(--shVH)*.5))}
#shServerBtn:focus-visible,.shSrvRow button:focus-visible{outline:2px solid #f5b84c;outline-offset:2px}
#shServerPanel{position:fixed;top:calc(env(safe-area-inset-top,0px) + 60px);left:50%;
 transform:translateX(-50%);z-index:261;width:min(340px,92vw);border-radius:20px;
 background:rgba(6,34,52,.98);color:#f4fbff;border:1px solid rgba(140,220,255,.28);
 box-shadow:0 18px 44px rgba(0,0,0,.44);font:14px system-ui,sans-serif;padding:16px;display:none}
#shServerPanel.open{display:block}
#shServerPanel h3{margin:0 0 4px;font-size:17px}
#shServerPanel p{margin:0 0 12px;font-size:12.5px;line-height:1.45;color:#c4e3f2}
.shSrvRow{display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;
 border:1px solid rgba(140,220,255,.18);border-radius:14px;margin-bottom:8px;
 background:rgba(255,255,255,.05)}
.shSrvRow.cur{border-color:#f5b84c;background:rgba(245,184,76,.14);box-shadow:inset 0 0 0 1px #f5b84c}
.shSrvRow b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shSrvRow span{font-size:12px;color:#c4e3f2;white-space:nowrap}
.shSrvRow button{min-height:44px;border:1px solid rgba(255,255,255,.4);border-radius:12px;
 padding:10px 16px;font-weight:800;background:#f2b04a;color:#2b1a02;cursor:pointer;font:inherit}
.shSrvRow button:disabled{background:rgba(255,255,255,.1);border-color:rgba(140,220,255,.24);
 color:#c4e3f2;cursor:not-allowed}
`;
document.head.appendChild(style);

const btn = document.createElement("button");
btn.id = "shServerBtn";
btn.type = "button";
btn.innerHTML = `${GLOBE_SVG}<span>Server…</span>`;
const panel = document.createElement("div");
panel.id = "shServerPanel";
document.body.append(btn, panel);

function current() {
  return servers.find((s) => s.id === currentId);
}

let lastRenderKey = "";
function render() {
  const key = currentId + "|" + servers.map((s) => `${s.id}:${s.name}:${s.players}/${s.capacity}`).join(",");
  if (key === lastRenderKey) return;
  lastRenderKey = key;
  const cur = current();
  btn.innerHTML = cur
    ? `${GLOBE_SVG}<span>${esc(cur.name)} · ${cur.players} online</span>`
    : `${GLOBE_SVG}<span>Server…</span>`;
  panel.innerHTML = `<h3>Choose a server</h3>
    <p>Pick the same server as your friend to meet in game.</p>` +
    servers.map((s) => `
    <div class="shSrvRow${s.id === currentId ? " cur" : ""}">
      <b>${esc(s.name)}</b><span>${s.players}/${s.capacity} players</span>
      <button type="button" data-srv="${esc(s.id)}" ${s.id === currentId ? "disabled" : ""}>
        ${s.id === currentId ? "Here" : "Join"}</button>
    </div>`).join("");
  panel.querySelectorAll("button[data-srv]").forEach((el) => {
    el.addEventListener("click", () => joinServer(el.dataset.srv));
  });
}

let refreshing = false;
async function refresh() {
  if (refreshing || document.hidden) return;
  refreshing = true;
  try {
    const res = await fetch("/api/servers");
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.servers)) {
      servers = data.servers;
      render();
    }
  } catch { /* offline/dev tanpa API: pill diam saja */ }
  finally { refreshing = false; }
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

let joining = false;
async function joinServer(serverId) {
  if (joining) return;
  joining = true;
  try {
  currentId = serverId;
  try { localStorage.setItem(LS_SERVER, serverId); } catch { /* storage blocked */ }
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
  } finally { joining = false; }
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
