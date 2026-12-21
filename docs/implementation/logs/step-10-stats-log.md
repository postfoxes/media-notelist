Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 10 — Statistik

## Yang dikerjakan

- **`app/js/logic/stats.js`**: `computeStats(entries, animeById, { year })` dan `ratingBucket`. Menghasilkan total catatan, anime unik, jumlah berating, rata-rata, disukai, tonton ulang, jumlah per status, distribusi rating 1–10, per tahun (atau 12 bulan bila satu tahun dipilih), dan 8 genre teratas dengan rata-ratanya. Diuji `tests/stats.test.mjs` (7 tes).
- **`entries.stats({ year })`**: dihitung dari cache memori, tanpa baca IndexedDB tambahan.
- **`app/js/views/stats.js`**: halaman `#/statistik`, tab keempat (ikon batang) di menu bawah. Kolom distribusi terbanyak berwarna lampu; baris tahun membuka Diary dengan filter tahun itu (`diaryForYear` di `views/diary.js`); halaman ikut diperbarui bila ada catatan berubah.
- **`h()`**: kunci `style` yang diawali `--` diset sebagai custom property CSS.
- Versi 1.1.0, skrip uji `scripts/manual-test/step-10.ps1`.

## Commit

- `3bb6d1b` — Langkah 09: log dan catatan revisi
- `582f164` — Langkah 10: halaman Statistik

## Pengujian

- 71 tes lulus, cek keamanan lulus.
- Edge headless, 5.000 catatan, CPU 4× lebih lambat: `stats()` 22 ms (semua tahun), 4 ms (satu tahun); target desain < 100 ms.
- Tema terang/gelap, keadaan kosong, pilih tahun (12 bulan), ketuk tahun → Diary terfilter (445 dari 5.000); tanpa error konsol.
- Workflow hijau; URL Pages versi 1.1.0 menampilkan tab Statistik.

## Perubahan keputusan dari rancangan

- Bentuk hasil `stats()` lebih lengkap dari desain 05 (`{ perYear, ratingHistogram, topGenres, total }`): `perYear` menjadi `perPeriod` (per tahun atau per bulan), ditambah `anime`, `rated`, `average`, `liked`, `rewatch`, `status`; setiap baris membawa `average`.
- Statistik mendapat tab sendiri di menu bawah (rancangan tidak menentukan letaknya).
- Distribusi rating memakai 10 kelompok bilangan bulat karena rating kini 1,0–10,0 (bukan bintang setengah seperti rancangan awal).

Catatan revisi ditambahkan ke desain 05.
