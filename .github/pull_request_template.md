## Ringkasan

<!-- Apa yang berubah dan kenapa? Satu-dua kalimat cukup, detail di bawah. -->

## Jenis perubahan

- [ ] Fitur baru (`feature/*`)
- [ ] Perbaikan bug (`fix/*`)
- [ ] Dokumentasi (`docs/*`)
- [ ] Refactoring (`refactor/*`)
- [ ] Lainnya (`chore/*`)

## Area terdampak

- [ ] `apps/web`
- [ ] `apps/api`
- [ ] `packages/shared`
- [ ] `docs/` / repo hygiene (CI, template, dsb.)

## Cara mengetes

<!-- Langkah konkret untuk memverifikasi perubahan ini.
     Contoh: cd apps/api && npm install && npm run dev, lalu ... -->

## Checklist

- [ ] Branch bukan `main` dan nama branch mengikuti konvensi (`feature/*`, `fix/*`, dst.)
- [ ] Commit message mengikuti Conventional Commits (`feat:`, `fix:`, `docs:`, dst.)
- [ ] Tidak ada secret, file `.env`, `node_modules`, hasil build, atau file legacy yang ikut ter-commit
- [ ] Kontrak data web ↔ api (bila berubah) sudah diperbarui di `packages/shared`
- [ ] Dokumentasi diperbarui bila perilaku/konfigurasi berubah
- [ ] CI hijau

## Catatan untuk reviewer

<!-- Hal yang perlu perhatian khusus, keputusan yang ragu, atau tindak lanjut. -->
