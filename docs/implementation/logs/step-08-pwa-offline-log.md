Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 08 — PWA & offline

## Yang dikerjakan

- **`app/sw.js`**: pre-cache file app per versi (cache-first; semua navigasi dilayani `index.html` dari cache), thumbnail cover AniList cache-first (maks 2.000), cover besar network-first dengan cadangan cache (maks 50), API AniList dan situs lain tidak disentuh. Hanya respons CORS yang disimpan. Saat aktif, cache `cinescope-*` versi lama dihapus; cache cover dan IndexedDB dibiarkan.
- **`app/sw-manifest.js`** (dibuat `scripts/gen-sw-manifest.mjs`): versi + 40 file pre-cache, classic script untuk `importScripts`. `tests/sw-manifest.test.mjs` gagal bila tertinggal.
- **`app/js/pwa.js`**: pendaftaran service worker, versi baru menunggu sampai user mengetuk **Muat ulang** (`SKIP_WAITING` → `controllerchange` → reload sekali), cek pembaruan saat app kembali ke depan (maks 1×/jam), ajakan pasang (`beforeinstallprompt`), status online/offline.
- **UI**: label OFFLINE di bar; strip "Versi baru tersedia" di bawah bar; Pengaturan → Aplikasi (Pasang di perangkat, petunjuk iPhone/iPad, Bisa dibuka offline, Koneksi, Cek pembaruan).
- Skrip uji `scripts/manual-test/step-08.ps1`. Versi 0.8.0.

## Commit

- `013702b` — Langkah 07: log dan catatan revisi
- `4113f4c` — Langkah 08: PWA, mode offline, dan banner versi baru

## Pengujian

Di Edge headless (puppeteer-core, profil kosong, data user tidak tersentuh):
- `Page.getInstallabilityErrors` kosong, manifest tanpa error; `beforeinstallprompt` muncul (tombol Pasang tampil).
- Online: controller aktif, 40 file di `cinescope-0.7.0`, 1 cover di `cinescope-covers-medium`.
- Offline (`setOfflineMode`): Diary terbuka dengan 1 baris dan covernya, label OFFLINE tampil, Pengaturan menunjukkan "Bisa dibuka offline: Ya / Koneksi: Offline".
- Pembaruan: versi dinaikkan 0.7.0 → 0.8.0 + manifest dibuat ulang → banner muncul, halaman tetap 0.7.0 sampai Muat ulang diketuk → cache tinggal `cinescope-0.8.0`, banner hilang.

## Masalah yang ditemui

- **Pane browser bawaan Claude tidak bisa mendaftarkan service worker** ("An unknown error occurred when fetching the script") walau `sw.js` tersaji 200. Pengujian dipindah ke Edge headless.
- **Service worker mengganggu pengembangan lokal** (cache-first menyajikan file lama setelah diedit). Di 127.0.0.1/localhost service worker mati secara bawaan; `?sw=1` menyalakan, `?sw=0` mematikan dan menghapus cache.
- Service worker modul (`type: 'module'`) belum didukung semua browser, jadi versi dan daftar file dimuat lewat `importScripts` dari file yang dibuat skrip.

## Perubahan keputusan dari rancangan

- Daftar pre-cache dibuat skrip + dijaga tes (rancangan tidak menyebut caranya; tanpa build step).
- Service worker mati di server lokal kecuali `?sw=1`.
- Label OFFLINE di bar ditambahkan sebagai bentuk "Butuh internet" yang terlihat di semua halaman.

Catatan revisi ditambahkan ke desain 06, 07, 10.
