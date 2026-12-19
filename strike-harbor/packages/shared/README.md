# @strike-harbor/shared

Types & konstanta bersama untuk `apps/web` dan `apps/api` Strike Harbor:
`Player`, `FishSpecies`, `InventoryItem`, `Rarity`, `LeaderboardEntry`,
envelope `ApiResponse<T>`, event WebSocket, dan konstanta rarity tiers.

> ⚠️ Isinya masih generik/placeholder. Field dan angka balancing ditandai
> `TODO` — sesuaikan dengan data game asli begitu ekstraksi frontend final.

## Build

Package ini dikonsumsi lewat hasil build (`dist/`), jadi build dulu sebelum
dipakai app lain:

```bash
cd packages/shared
npm install   # sekali saja (typescript)
npm run build
```

## Cara import

Dari `apps/api` (sudah terdaftar sebagai dependency `file:../../packages/shared`
di `apps/api/package.json`):

```ts
import type { Player, ApiResponse, Rarity } from "@strike-harbor/shared";
import { RARITY_TIERS, WS_PATH } from "@strike-harbor/shared";
```

Dari `apps/web`: tambahkan dependency yang sama, lalu import dengan cara
identik. Kalau nanti root monorepo pakai npm/pnpm workspaces, ganti versi
`file:...` menjadi `"@strike-harbor/shared": "*"` (atau `workspace:*` di pnpm)
— kode import tidak berubah.

Catatan: setelah mengubah `src/`, jalankan ulang `npm run build` di sini
supaya `dist/` (yang dibaca app lain) ikut ter-update.
