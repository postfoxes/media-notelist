Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 02 — Lapisan data

## Yang dikerjakan

- `app/js/errors.js`: `AppError` (`code`, `message`, `details`, `toJSON()` → `{ error: {...} }`) dan 11 kode error bersama dengan pesan Bahasa Indonesia.
- `app/js/logic/rules.js` (murni, dites di Node): `validateEntryInput` (R1, R5, batas review, spoiler dipaksa `false` bila review kosong), `normalizeAnime` (salin field yang dikenal saja, URL cover hanya `https://s4.anilist.co/`, warna hex), `shouldReplaceAnime` (R8), `compareDiary`, `filterEntries`, `paginate`, `averageRating`, `todayLocal`, `isIsoDate`.
- `app/js/store.js`: `openDB` dengan daftar migrasi berurutan (v1: `anime`, `entries` + `byWatched`/`byAnime`, `meta`), `tx()` atomik (gagal ⇒ abort), `closeDB`.
- `app/js/entries.js`: `create` (R2 tonton ulang otomatis, anime + catatan satu transaksi), `update`, `remove` + `undo` sekali dalam 6 detik (R6, R7), `get`, `listDiary`, `listByAnime`, `checkDuplicate` (R3), `counts`, `onChange`, `invalidate`; cache seluruh data di memori.
- `app/js/views/devtools.js`: panel "Alat pengembang" sementara di Pengaturan.
- Tes: `tests/rules.test.mjs` (14 tes) — total 21 lulus. Diuji di browser dengan IndexedDB asli.

## Commit

- `1cc75de` — Langkah 02: lapisan data IndexedDB dan modul entries

## Perubahan keputusan dari desain

- **Diary dibaca dari cache memori, bukan cursor index `byWatched`.** Desain 04 (Q1) menyebut cursor per halaman; karena desain 06 (B2/B3) sudah memutuskan seluruh data dimuat ke memori untuk filter & join, diary memakai salinan memori yang sama lalu diurut dengan `compareDiary` (urutan identik dengan index). Index `byWatched` tetap dibuat untuk opsi optimasi bila koleksi > 5.000. Dampak: tidak ada; performa diukur di Langkah 08.
- **Jendela urungkan 6 detik di modul** (UI menampilkan 5 detik) sebagai toleransi waktu; R6 tetap terpenuhi.
- **`update()` menerima snapshot anime opsional** untuk R8 (pembaruan snapshot saat catatan disimpan), tambahan kecil pada kontrak desain 05.

Catatan revisi ditambahkan ke `docs/design/04-database-design.md` dan `05-api-design.md`.
