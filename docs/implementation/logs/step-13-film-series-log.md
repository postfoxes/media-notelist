Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 13 — Film dan TV series (TMDB dan isi manual)

## Yang dikerjakan

- **`app/js/tmdb.js`**: klien TMDB, yaitu `searchMovies`, `searchShows`, `getMovie`, `getShow` (musim urut, Spesial terakhir), `getSeason`, dan `test` (Uji koneksi). Token dikirim hanya di header `Authorization`. Galat jaringan diulang sekali seperti AniList. Kode galat baru: `TMDB_NO_TOKEN` dan `TMDB_TOKEN_INVALID`. Poster hanya diterima dari path TMDB di `image.tmdb.org` (`w342` untuk daftar, `w780` untuk kartu). Hasil `getShow` dan `getMovie` diingat 5 menit.
- **Token** di `localStorage` (`cs.tmdbToken`, `prefs.js`). Tidak ikut backup. Laporan error menyamarkan `Bearer …` dan `eyJ…`, serta id angka dan UUID di rute.
- **`app/js/sources.js`**: `loadTitle(titleId)` memilih sumber menurut kunci judul, dengan cadangan salinan tersimpan saat offline. Dipakai editor untuk catatan baru dan penyegaran snapshot lama (R8).
- **Tampilan**:
  - Cari: pilihan Anime / Film / Series, pesan token, "Tidak ketemu? Isi manual", atribusi TMDB.
  - Pilih musim (`#/series/<id>`).
  - Isi manual (`#/judul/baru/<jenis>`) dan Ubah judul manual (`#/judul/manual:<uuid>/ubah`). Judul manual baru disimpan di memori (`entries.stageTitle`) sampai catatan pertamanya disimpan.
  - Diary: filter Jenis, Format anime, jenis kecil di bawah judul film dan series.
  - Statistik: pilihan Jenis dan bagian Per jenis (`stats({ year, kind })` → `byKind`).
  - List: saringan jenis di pemilih judul.
  - Pengaturan: bagian Film & series (TMDB).
- **Kartu**: `metaLine` dan `listWords` di `logic/card.js`. Musim pindah dari judul ke baris info kartu Story dan slide pembuka.
- **CSP** ditambah `api.themoviedb.org` dan `image.tmdb.org`. **Service worker** menyimpan poster TMDB seperti cover AniList.
- Rilis 2.1.0; skrip uji `scripts/manual-test/step-13.ps1`.

## Commit

- `ea6e577` — Langkah 13: film dan TV series lewat TMDB dan isi manual (2.1.0)

## Pengujian

- 99 tes lulus (baru: `tests/tmdb.test.mjs`; tambahan di `stats` dan `router`), cek keamanan lulus, cek versi lulus (2.0.0 → 2.1.0).
- Edge headless dengan respons TMDB tiruan. Semua alur berikut lulus:
  - tanpa token: muncul penjelasan dan Isi manual;
  - Pengaturan: token pendek ditolak, token benar diuji lalu tersimpan;
  - Cari: catat film; pilih Musim 2 sebuah series lalu catat;
  - judul manual: catat, lalu ubah judulnya;
  - Diary: filter Jenis bekerja dan Format anime tersembunyi;
  - Statistik: bagian Per jenis tampil;
  - List: list campur bisa dibuat;
  - kartu Story series menulis musim di baris info;
  - token tidak pernah ada di URL, di file backup, maupun di laporan error;
  - tanpa error konsol.
- Uji ulang List, filter format, statistik, kartu, dan migrasi v4: tanpa error.
- User menjalankan `step-13.ps1` dan mengonfirmasi selesai.

## Perubahan keputusan dari rancangan

- TMDB dipanggil dengan `language=en-US`, bukan `id-ID`, supaya nama genre sebahasa dengan AniList dan Statistik tidak memecah genre yang sama.
- Isi manual juga tersedia untuk anime, karena modelnya sama.
- Judul manual baru tidak langsung masuk database: disimpan bersama catatan pertama, supaya form yang ditinggal tidak meninggalkan judul yatim (R7).
- Filter Jenis hanya tampil bila koleksi berisi lebih dari satu jenis.

Catatan revisi ditambahkan ke desain 01, 03, 05, 07, 08, dan 11; diagram arsitektur diperbarui.
