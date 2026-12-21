#!/usr/bin/env python3
"""STRIKE HARBOR multiplayer beta server — stdlib only, single process/port.
Serves static game + REST API + WebSocket. SQLite persistence.
Altare free: 4GiB RAM, 125% CPU. Designed tens of concurrent players, NOT thousands.
No real ETH/token/payout. Beta economy only."""
import os, json, time, math, hmac, hashlib, secrets, sqlite3, threading, base64, struct, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get('SH_DB', os.path.join(ROOT, 'strike-harbor.db'))
STATIC = os.environ.get('SH_STATIC', os.path.join(ROOT, 'index.html'))
PORT = int(os.environ.get('SERVER_PORT', os.environ.get('PORT', '25443')))
MAX_PLAYERS = 80
lock = threading.RLock()
clients = {}  # username -> Client
shared = {'market': [], 'quest': {'goal': 100, 'progress': 0, 'day': ''}, 'chat': []}

def db():
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA journal_mode=WAL')
    return c

def init_db():
    with db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, passhash TEXT, salt TEXT, created REAL);
        CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, username TEXT, expires REAL);
        CREATE TABLE IF NOT EXISTS saves(username TEXT PRIMARY KEY, data TEXT, updated REAL);
        CREATE TABLE IF NOT EXISTS shared(k TEXT PRIMARY KEY, data TEXT);
        ''')
        row = c.execute("SELECT data FROM shared WHERE k='state'").fetchone()
        if row:
            try: shared.update(json.loads(row['data']))
            except Exception: pass

def persist_shared():
    with db() as c:
        c.execute("INSERT OR REPLACE INTO shared VALUES('state',?)", (json.dumps(shared),))

RESERVED_NICKS={'admin','administrator','moderator','mod','system','server',
 'fishing battle','fishingbattle','strike harbor','strikeharbor','guest',
 'player','npc','pak tua','official','support'}
def clean_nick(v):
    if not isinstance(v,str): return ''
    n=re.sub(r'\s+',' ',v).strip()[:16]
    if len(n)<3 or n.lower() in RESERVED_NICKS: return ''
    if not re.fullmatch(r'[\w ]+',n,flags=re.UNICODE): return ''
    return n

def hash_pw(pw, salt):
    return hashlib.pbkdf2_hmac('sha256', pw.encode(), bytes.fromhex(salt), 120000).hex()

def valid_username(u):
    return isinstance(u, str) and 3 <= len(u) <= 20 and all(ch.isalnum() or ch in '_ ' for ch in u)

def auth_user(handler):
    tok = handler.headers.get('Authorization', '').replace('Bearer ', '').strip()
    if not tok:
        q = parse_qs(urlparse(handler.path).query)
        tok = (q.get('token') or [''])[0]
    if not tok: return None
    th = hashlib.sha256(tok.encode()).hexdigest()
    with db() as c:
        r = c.execute('SELECT username,expires FROM sessions WHERE token_hash=?', (th,)).fetchone()
    return r['username'] if r and r['expires'] > time.time() else None

def sanitize_save(data, prev):
    """Anti-cheat sanity: clamp fields, cap coin/level gains per save interval."""
    if not isinstance(data, dict): return None, 'save must be object'
    out = dict(prev or {})
    def num(k, d, a, b):
        try: v = float(data.get(k, out.get(k, d)))
        except Exception: v = d
        return max(a, min(b, v)) if math.isfinite(v) else d
    now = time.time()
    prev_coins = float((prev or {}).get('coins', 40))
    coins = num('coins', 40, 0, 10_000_000)
    # max +5000 coins per save, and saves are rate-limited client-side; beta cap
    if coins > prev_coins + 5000: coins = prev_coins + 5000
    out['coins'] = int(coins)
    prev_level = int((prev or {}).get('level', 1))
    out['level'] = int(min(num('level', 1, 1, 999), prev_level + 5))
    out['xp'] = num('xp', 0, 0, 1e9); out['totalXp'] = num('totalXp', 0, 0, 1e9)
    out['total'] = int(num('total', 0, 0, 1e7)); out['casts'] = int(num('casts', 0, 0, 1e7))
    out['rod'] = int(num('rod', 1, 1, 5)); out['boat'] = int(num('boat', 1, 1, 4))
    out['energy'] = num('energy', 100, 0, 100)
    if isinstance(data.get('character'), dict):
        ch = data['character']
        out['character'] = {'name': str(ch.get('name', 'Kapten'))[:16],
                            'characterId': int(max(0, min(5, ch.get('characterId', 1) or 0)))}
    if isinstance(data.get('caught'), list):
        out['caught'] = [f for f in data['caught'][-200:] if isinstance(f, dict)]
    for k in ('bait','baitEquipped','spot','camMode','gfx','water','sound','missions',
              'ownedRods','ownedBoats','questsClaimed','best','characterCreated','econV'):
        if k in data: out[k] = data[k]
    out['_serverUpdated'] = now
    return out, None

# ---------- WebSocket (RFC6455, server side, text frames) ----------
class Client:
    def __init__(self, username, conn):
        self.username = username; self.conn = conn; self.alive = True
        self.state = {'x':0,'y':2,'z':8,'h':0,'anim':'idle','char':1,'boat':0,'fish':'idle','spot':'beach'}
        self.last_t = time.time(); self.last_chat = 0; self.travel_until = 0
        self.send_lock = threading.Lock()
    def send(self, obj):
        if not self.alive: return
        payload = json.dumps(obj, separators=(',',':')).encode()
        header = bytearray([0x81])
        n = len(payload)
        if n < 126: header.append(n)
        elif n < 65536: header.append(126); header += struct.pack('>H', n)
        else: header.append(127); header += struct.pack('>Q', n)
        try:
            with self.send_lock: self.conn.sendall(bytes(header) + payload)
        except Exception: self.alive = False

def ws_recv(conn):
    def read(n):
        buf = b''
        while len(buf) < n:
            chunk = conn.recv(n - len(buf))
            if not chunk: raise ConnectionError
            buf += chunk
        return buf
    b1, b2 = read(2)
    opcode = b1 & 0x0f; masked = b2 & 0x80; n = b2 & 0x7f
    if n == 126: n = struct.unpack('>H', read(2))[0]
    elif n == 127: n = struct.unpack('>Q', read(8))[0]
    if n > 65536: raise ValueError('frame too large')
    mask = read(4) if masked else b'\0\0\0\0'
    data = bytearray(read(n)) if n else bytearray()
    for i in range(len(data)): data[i] ^= mask[i % 4]
    return opcode, bytes(data)

def broadcast(obj, exclude=None):
    with lock: targets = list(clients.values())
    for c in targets:
        if c is not exclude: c.send(obj)

def snapshot():
    with lock:
        return [{'name': c.username, **c.state} for c in clients.values() if c.alive]

def handle_ws(handler, username):
    key = handler.headers.get('Sec-WebSocket-Key', '')
    accept = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
    handler.send_response(101); handler.send_header('Upgrade', 'websocket')
    handler.send_header('Connection', 'Upgrade'); handler.send_header('Sec-WebSocket-Accept', accept)
    handler.end_headers()
    conn = handler.connection; conn.settimeout(90)
    client = Client(username, conn)
    with lock:
        old = clients.get(username)
        if old: old.alive = False
        if len(clients) >= MAX_PLAYERS and username not in clients:
            client.send({'t':'error','msg':'server full (beta cap)'}); return
        clients[username] = client
    client.send({'t':'welcome','name':username,'players':snapshot(),
                 'market':shared['market'],'quest':shared['quest'],'chat':shared['chat'][-30:]})
    broadcast({'t':'join','name':username,'state':client.state}, exclude=client)
    try:
        while client.alive:
            opcode, data = ws_recv(conn)
            if opcode == 8: break
            if opcode == 9:  # ping -> pong
                with client.send_lock: conn.sendall(b'\x8a\x00')
                continue
            if opcode != 1: continue
            try: msg = json.loads(data.decode())
            except Exception: continue
            t = msg.get('t')
            if t == 'state':
                now = time.time(); dt = max(0.05, now - client.last_t); client.last_t = now
                try:
                    x,y,z = float(msg['x']), float(msg['y']), float(msg['z'])
                except Exception: continue
                if not all(math.isfinite(v) and abs(v) < 5000 for v in (x,y,z)): continue
                dist = math.hypot(x-client.state['x'], z-client.state['z'])
                max_speed = 30 if msg.get('boat') else 12  # m/s, boat faster
                if dist > max_speed*dt + 2 and now > client.travel_until:
                    client.send({'t':'correct','state':client.state}); continue
                client.state = {'x':round(x,2),'y':round(y,2),'z':round(z,2),
                    'h':round(float(msg.get('h',0))%6.283,3),
                    'anim':str(msg.get('anim','idle'))[:16],
                    'char':int(max(0,min(5,msg.get('char',1) or 0))),
                    'boat':int(max(0,min(4,msg.get('boat',0) or 0))),
                    'fish':str(msg.get('fish','idle'))[:16],
                    'spot':str(msg.get('spot','beach'))[:16],
                    'nick':clean_nick(msg.get('nick'))}
                broadcast({'t':'state','name':username,'state':client.state}, exclude=client)
            elif t == 'travel':
                client.travel_until = time.time() + 5
            elif t == 'chat':
                now = time.time()
                if now - client.last_chat < 1: continue
                client.last_chat = now
                text = str(msg.get('text','')).strip()[:200]
                if not text: continue
                entry = {'name':client.state.get('nick') or username,'user':username,'text':text,'ts':int(now)}
                with lock:
                    shared['chat'] = (shared['chat'] + [entry])[-100:]; persist_shared()
                broadcast({'t':'chat', **entry})
            elif t == 'catch':
                # validated reward report: cap coins, shared quest progress
                coins = int(max(0, min(2500, msg.get('coins',0) or 0)))
                with lock:
                    shared['quest']['progress'] = min(shared['quest']['goal'],
                        shared['quest']['progress'] + 1); persist_shared()
                broadcast({'t':'catch','name':client.state.get('nick') or username,'fish':str(msg.get('fish',''))[:40],
                           'coins':coins,'quest':shared['quest']})
            elif t == 'market_list':
                price = int(max(1, min(100000, msg.get('price',0) or 0)))
                item = {'id':secrets.token_hex(4),'seller':username,
                        'fish':str(msg.get('fish',''))[:40],'price':price}
                with lock:
                    shared['market'] = (shared['market'] + [item])[-50:]; persist_shared()
                broadcast({'t':'market','market':shared['market']})
            elif t == 'market_buy':
                with lock:
                    item = next((m for m in shared['market'] if m['id']==msg.get('id')), None)
                    if item and item['seller'] != username:
                        shared['market'].remove(item); persist_shared()
                    else: item = None
                if item: broadcast({'t':'market','market':shared['market'],
                                    'sold':item,'buyer':username})
            elif t == 'ping':
                client.send({'t':'pong','ts':msg.get('ts')})
    except Exception:
        pass
    finally:
        client.alive = False
        with lock:
            if clients.get(username) is client: del clients[username]
        broadcast({'t':'leave','name':username})

class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code); self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(body))); self.end_headers()
        self.wfile.write(body)
    def body_json(self):
        n = int(self.headers.get('Content-Length',0) or 0)
        if n > 2_000_000: return None
        try: return json.loads(self.rfile.read(n).decode() or '{}')
        except Exception: return None
    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/health':
            return self.reply(200, {'ok':True,'players':len(clients),'cap':MAX_PLAYERS})
        if path == '/ws':
            user = auth_user(self)
            if not user: return self.reply(401, {'error':'login required'})
            return handle_ws(self, user)
        if path == '/api/save':
            user = auth_user(self)
            if not user: return self.reply(401, {'error':'login required'})
            with db() as c:
                r = c.execute('SELECT data FROM saves WHERE username=?',(user,)).fetchone()
            return self.reply(200, {'save': json.loads(r['data']) if r else None})
        if path == '/api/state':
            return self.reply(200, {'players':snapshot(),'market':shared['market'],'quest':shared['quest']})
        # static game
        target = STATIC if path in ('/','/index.html','/fishing-battle.html') else None
        if target and os.path.exists(target):
            data = open(target,'rb').read()
            self.send_response(200); self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(data)))
            self.send_header('Cache-Control','no-cache'); self.end_headers()
            self.wfile.write(data); return
        self.reply(404, {'error':'not found'})
    def do_POST(self):
        path = urlparse(self.path).path
        data = self.body_json()
        if data is None: return self.reply(400, {'error':'bad json'})
        if path in ('/api/register','/api/login'):
            user = str(data.get('username','')).strip(); pw = str(data.get('password',''))
            if not valid_username(user): return self.reply(400, {'error':'username 3-20 chars'})
            if len(pw) < 6: return self.reply(400, {'error':'password min 6 chars'})
            with db() as c:
                r = c.execute('SELECT * FROM users WHERE username=?',(user,)).fetchone()
                if path == '/api/register':
                    if r: return self.reply(409, {'error':'username taken'})
                    salt = secrets.token_hex(16)
                    c.execute('INSERT INTO users VALUES(?,?,?,?)',(user,hash_pw(pw,salt),salt,time.time()))
                else:
                    if not r or not hmac.compare_digest(hash_pw(pw,r['salt']), r['passhash']):
                        return self.reply(401, {'error':'wrong username/password'})
                token = secrets.token_urlsafe(32)
                c.execute('INSERT INTO sessions VALUES(?,?,?)',
                    (hashlib.sha256(token.encode()).hexdigest(), user, time.time()+30*86400))
            return self.reply(200, {'token':token,'username':user})
        if path == '/api/save':
            user = auth_user(self)
            if not user: return self.reply(401, {'error':'login required'})
            with db() as c:
                r = c.execute('SELECT data FROM saves WHERE username=?',(user,)).fetchone()
                prev = json.loads(r['data']) if r else None
                clean, err = sanitize_save(data.get('save'), prev)
                if err: return self.reply(400, {'error':err})
                c.execute('INSERT OR REPLACE INTO saves VALUES(?,?,?)',
                          (user, json.dumps(clean), time.time()))
            return self.reply(200, {'ok':True,'save':clean})
        self.reply(404, {'error':'not found'})

def backup_loop():
    while True:
        time.sleep(3600)
        try:
            src = db(); dst = sqlite3.connect(DB_PATH + '.bak')
            src.backup(dst); dst.close(); src.close()
        except Exception: pass

if __name__ == '__main__':
    init_db()
    threading.Thread(target=backup_loop, daemon=True).start()
    print(f'STRIKE HARBOR multiplayer beta on :{PORT} db={DB_PATH} static={STATIC}', flush=True)
    ThreadingHTTPServer(('0.0.0.0', PORT), Handler).serve_forever()
