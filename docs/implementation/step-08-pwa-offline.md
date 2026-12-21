Status: SELESAI (dikonfirmasi user 2026-12-21)

# Langkah 08 — PWA & offline

## Cakupan
- Service worker: pre-cache app shell per versi, cover medium cache-first (≤ 2.000), cover besar network-first (≤ 50), API network-only.
- Banner "Versi baru tersedia — Muat ulang"; ajakan install.

## Selesai bila
Lighthouse: installable; app terbuka offline dengan diary & cover yang pernah dilihat.

## Hasil implementasi

- `app/sw.js`: pre-cache file app per versi (cache-first, navigasi → `index.html`), thumbnail cover cache-first ≤ 2.000, cover besar network-first ≤ 50, selain itu tidak disentuh; hanya respons CORS yang disimpan; cache lama `cinescope-*` dihapus saat aktif.
- `app/sw-manifest.js` dibuat `scripts/gen-sw-manifest.mjs`; `tests/sw-manifest.test.mjs` memastikan selalu sesuai.
- `app/js/pwa.js`: pendaftaran (mati di server lokal kecuali `?sw=1`), "Versi baru tersedia → Muat ulang", ajakan pasang (`beforeinstallprompt`), status online/offline.
- Bar atas: label Offline; strip pembaruan di bawah bar. Pengaturan → Aplikasi: Pasang, petunjuk iOS, status offline, Cek pembaruan.
- Diuji di Edge headless (profil kosong): tidak ada error installability; app + diary + cover terbuka saat offline; 0.7.0 → 0.8.0 menampilkan banner, Muat ulang mengganti cache. Pane browser bawaan Claude tidak bisa mendaftarkan service worker sama sekali, jadi tidak dipakai untuk uji ini.
