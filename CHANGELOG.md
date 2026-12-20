# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/), versi mengikuti semver (lihat `docs/design/10-deployment-maintenance.md`).

## [0.1.0] - 2026-12-20

### Ditambahkan
- Fondasi app: shell dengan navigasi (Diary, Cari, Pengaturan), router hash untuk 8 rute, view placeholder.
- Helper DOM `h()` tanpa HTML mentah, CSP ketat, `referrer: no-referrer`.
- Gaya dasar mobile-first, tema gelap/terang mengikuti sistem, font lokal (Inter, Zen Kaku Gothic New).
- Manifest PWA dan ikon.
- Tes `node --test` (router, keamanan), cek keamanan, server pengembangan lokal.
