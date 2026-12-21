# STRIKE HARBOR Multiplayer Full Beta
Tuan option 2, 18 Dec 2026. Altare free Singapore 4GiB/125% CPU, tens concurrent, NOT thousands.
## Architecture
Single Python stdlib process, same port: static game + REST + WebSocket RFC6455.
SQLite WAL persistence, hourly backup copy .bak, pbkdf2 passwords, hashed session tokens 30d.
Accounts/login, server save (sanitized, coin +5000/save cap, level +5 cap),
realtime state 10Hz position/heading/anim/character/boat/fishing/spot, remote GLB avatars+name+boat,
real global chat (rate-limited), shared market listings/buy, shared quest progress,
catch validation cap 2500, movement speed/teleport anti-cheat with travel grace,
reconnect backoff, cap 80 players, single-player fallback offline.
No ETH/token/payout. Beta economy only.
## Deploy Altare (parent browser)
Upload to app root: fishing-battle.html, server.py
Startup command: cp -f fishing-battle.html index.html && python3 server.py
Env: SERVER_PORT provided by Altare; SH_DB defaults ./strike-harbor.db; SH_STATIC ./index.html
Verify: /health {"ok":true}, public START screen, register/login via ONLINE button, 2 clients see each other.
## Tests
python3 multiplayer/test_multiplayer.py => 16 pass 0 fail incl 40-client load.
Regression 57 + browser specs 14/0.
## Limits
Phone real NOT TESTED. Thousands NOT supported. Anti-cheat basic beta, not money-grade.
Remote animation names Idle/Walk/Run; fishing state synced, rod of remote not rendered.
