Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 12 — Model judul umum dan migrasi skema v5

## Yang dikerjakan

- **Skema v5** (`store.js`): store `titles` menggantikan `anime`. Kunci judul berupa teks dengan awalan sumber: `anilist:<id>`, `tmdb-movie:<id>`, `tmdb-tv:<id>:<musim>`, `manual:<uuid>`. Catatan memakai `titleId` (index `byTitle` menggantikan `byAnime`); list memakai `titleId` di `items[]`. Store kosong `credits` (kunci `titleId`) disiapkan untuk Langkah 14. Migrasi v4→v5 berjalan dalam satu transaksi `versionchange`.
- **`app/js/logic/titles.js`**: `parseTitleId`, `isTitleId`, `TITLE_ID_PATTERN` (dipakai router), `normalizeTitle` (salin field yang dikenal, `kind` harus cocok dengan kunci, URL cover hanya dari host sumbernya), `fromAniList`, `displayTitle` ("Severance · Musim 2"), `sourceLink`.
- **`app/js/logic/migrate.js`**: `animeToTitle`, `entryToV5`, `rankingToV5`. Dipakai migrasi IndexedDB dan impor backup lama, jadi satu kode yang dites.
- **Layar Pembaruan data** (`upgrade.js`, `main.js`): dicek sebelum database dibuka di versi baru, tanpa membuat database baru. Muncul bila versi tersimpan < 5 dan ada catatan. "Unduh backup dulu" menulis file skema 4 dari isi mentah database. "Lanjutkan" menjalankan migrasi sambil menampilkan "Mengubah data…". Menu bawah disembunyikan selama layar ini.
- **Backup skema 5**: file berisi `data.titles`. Impor menerima skema 1–5; file lama dikonversi dengan fungsi migrasi.
- **Rute** `#/judul/<titleId>`. Alamat lama `#/anime/<id>` dan `#/catatan/baru/<id>` tetap dibuka.
- Semua view, kartu Story, slide, kartu list, statistik, dan pengaturan memakai `titleId`, `work`, dan `title.main`. Teks halaman List memakai "judul".
- Rilis 2.0.0; skrip uji `scripts/manual-test/step-12.ps1` (menyalakan 1.3.1 lalu 2.0.0 di port 5180, supaya migrasi diuji dari data sungguhan).

## Commit

- `86d0505` — Rencana Langkah 12-13: film dan TV series
- `9fb0b07` — Rencana Langkah 14: pemain dan kru di halaman catatan
- `bc69666` — Langkah 12: model judul umum dan migrasi skema v5 (2.0.0)
- `0551fe5` — Langkah 12: perbaiki akhir baris yang berubah ke CRLF

## Pengujian

- 89 tes lulus (baru: `tests/titles.test.mjs`, `tests/syntax.test.mjs`, tes backup untuk file skema 3 dan 5), cek keamanan lulus, cek versi lulus (1.3.1 → 2.0.0).
- Edge headless, database v4 berisi 2 anime (satu snapshot tidak lolos validasi baru), 3 catatan, 1 ulasan panjang, dan 1 list:
  - layar Pembaruan data muncul dan database tetap v4 sebelum user memilih;
  - file backup skema 4 terunduh dengan 2 anime, 3 catatan, 1 ulasan panjang, 1 list;
  - setelah Lanjutkan: database v5, store `titles` dan `credits`, index `byTitle`; catatan, ulasan panjang, dan urutan list tetap;
  - `#/anime/7` membuka halaman judul; layar tidak muncul lagi saat dibuka ulang; file skema 4 tadi bisa diimpor balik; instalasi baru tidak melihat layar.
- 5.000 catatan / 4.000 anime: migrasi sampai Diary tampil ±4,2 detik, sekali saja.
- Uji ulang List, filter Format, Statistik, kartu Story, editor, dan ulasan panjang: tanpa error konsol.
- User menjalankan `step-12.ps1` dan mengonfirmasi selesai.

## Perubahan keputusan dari rancangan

- **Tawaran backup sebelum migrasi (desain 07 K3) akhirnya dibuat**, karena migrasi v5 mengubah data lama (bukan hanya menambah store).
- Snapshot anime lama yang tidak lolos validasi baru tidak menggagalkan migrasi: kuncinya tetap dipakai dengan judul seadanya ("Anime #id" bila kosong), supaya catatannya tetap terhubung.
- Ditambah `tests/syntax.test.mjs` yang mem-parse semua modul `app/`: satu salah sisip `import` di `views/longreview.js` lolos tes unit dan baru ketahuan di browser.
- Memo pencarian AniList dikunci dengan id angka AniList (`sourceId`), bukan kunci judul, karena `getById` dipanggil dengan id angka.
- Teks halaman Cari tetap "anime" sampai Langkah 13 menambah pencarian film dan series.

Catatan revisi ditambahkan ke desain 04, 05, 07, 08, dan 11; diagram skema database diperbarui.
