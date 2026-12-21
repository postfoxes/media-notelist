Status: SELESAI (dikonfirmasi user 2026-12-20)

# Log Langkah 01 — Fondasi proyek

## Yang dikerjakan

- Repo git (`main`), `.gitignore` menolak file backup/data lokal (desain 08 S6).
- `app/`: `index.html` dengan CSP ketat + `no-referrer`, shell (bilah atas, navigasi bawah Diary/Cari/Pengaturan, samping di ≥ 900 px), router hash 8 rute, view placeholder.
- `app/js/dom.js`: helper `h()`/`mount()`/`icon()` tanpa parsing HTML.
- Gaya dasar (`app/css/app.css`): tema gelap/terang mengikuti sistem, warna latar `#140f1f`/`#f7f4fa`, aksen `#ff5d73`, bintang `#ffc845`.
- Font lokal: Inter variable (latin, 48 KB) dan Zen Kaku Gothic New 700 (latin, 10 KB), lisensi OFL dicatat di `app/fonts/LICENSE.txt`.
- Manifest PWA + ikon SVG, PNG 192/512 (dirender dari SVG).
- `scripts/dev-server.mjs`, `scripts/check-security.mjs`, `scripts/manual-test/step-01.ps1`; `package.json` tanpa dependensi.
- Tes `node --test`: router (parse & href, rute jahat → diary) dan keamanan (pola terlarang, CSP) — 7 lulus.

## File utama

`app/index.html`, `app/css/app.css`, `app/js/{main,router,dom}.js`, `app/js/views/placeholders.js`, `app/version.js`, `app/manifest.webmanifest`, `app/icons/*`, `app/fonts/*`, `scripts/*`, `tests/*`, `package.json`, `CHANGELOG.md`, `README.md`.

## Commit

- `8fd4477` — Dokumen desain Fase 1 dan rencana implementasi
- `d801332` — Langkah 01: fondasi app, shell, router, dan tes

## Perubahan keputusan dari desain

- **Font Jepang tidak dibundel.** Hanya subset Latin; judul `native` (kanji/kana) memakai font sistem. Sesuai catatan B8 di desain 06, tidak mengubah desain.
- **Navigasi bawah hanya 3 tab** (Diary, Cari, Pengaturan); rute lain adalah sub-halaman dengan tombol kembali. Desain 05 tidak menentukan tata letak navigasi, jadi ini bukan penyimpangan.
- **`package.json` ditambahkan** hanya sebagai pintasan skrip (`npm test`, `npm run dev`), tanpa dependensi; tetap sesuai T7/T8 (tanpa build step).

## Catatan

User menanyakan apakah tampilan saat ini final: belum — UI final dibentuk di Langkah 03–06; user memilih lanjut tanpa mockup terlebih dahulu.
