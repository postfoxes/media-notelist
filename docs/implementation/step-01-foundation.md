Status: SELESAI (dikonfirmasi user 2026-12-20)

# Langkah 01 — Fondasi proyek

## Tujuan
App bisa dibuka di browser lokal: shell dengan navigasi bawah, 5 view placeholder yang berpindah lewat hash, gaya visual dasar, dan fondasi kode yang dipakai langkah berikutnya.

## Cakupan
- `git init`, `.gitignore` (data backup, `node_modules`, file lokal), commit dokumen Fase 1.
- Struktur `app/` sesuai Langkah 10; `app/version.js` (`0.1.0`); `CHANGELOG.md`.
- `index.html` dengan CSP meta & `referrer` (Langkah 8 S2, S9), viewport, manifest.
- Router hash (`#/diary`, `#/cari`, `#/catatan/...`, `#/anime/...`, `#/story/...`, `#/pengaturan`; rute tak dikenal → diary) — Langkah 5 A.
- Helper DOM `h()` tanpa `innerHTML` (S1).
- Gaya dasar mobile-first, tema gelap/terang mengikuti sistem, font lokal (Inter, Zen Kaku Gothic New, subset Latin).
- `manifest.webmanifest` + ikon SVG/PNG.
- Tes: `node --test` untuk router (parse rute) dan `h()` tidak memakai HTML mentah; skrip `scripts/dev-server.mjs` (server statis lokal tanpa dependensi).
- Skrip cek keamanan `scripts/check-security.mjs` (grep pola terlarang).

## Selesai bila
- `node --test` lulus; cek keamanan lulus.
- Membuka `http://127.0.0.1:5173/` menampilkan shell; ketuk tiap tab navigasi berpindah view; alamat acak kembali ke Diary; console bebas error/CSP.
