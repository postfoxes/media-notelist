Status: SEDANG DIKERJAKAN

# Langkah 10 — Statistik (Could)

## Cakupan
`entries.stats()` + view statistik: ditonton per tahun, distribusi rating, genre teratas (bar HTML).

## Hasil implementasi

- `app/js/logic/stats.js` (`computeStats`, `ratingBucket`): logika murni, diuji `tests/stats.test.mjs` (7 tes).
  - Rating dibagi 10 kelompok: 1 = 1,0–1,9 … 9 = 9,0–9,9, 10 = 10,0. Catatan tanpa rating tidak masuk distribusi dan rata-rata.
  - Per tahun (terbaru dulu) atau, bila satu tahun dipilih, 12 bulan (bulan kosong tetap tampil).
  - Genre dihitung per catatan (tonton ulang ikut dihitung), satu kali per genre per catatan, 8 teratas; seri diurutkan dengan rata-rata lalu nama.
- `entries.stats({ year })` menghitung dari cache memori (desain 04 Q5).
- `app/js/views/stats.js`, route `#/statistik`, tab keempat di menu bawah (ikon batang). Pilihan tahun diingat selama app terbuka; baris tahun membuka Diary dengan filter tahun itu. Bar ditulis sebagai elemen HTML dengan lebar/tinggi lewat custom property CSS; setiap baris punya label aksesibel berisi angka.
- Versi 1.1.0.

## Pengujian

- Edge headless, 5.000 catatan sintetis, CPU 4× lebih lambat: `stats()` semua tahun 22 ms, satu tahun 4 ms (target desain < 100 ms). Tanpa error konsol; tema terang dan gelap diperiksa dari screenshot; keadaan kosong menampilkan ajakan Cari anime.
- Ketuk tahun 2026 membuka Diary dengan filter 2026 (445 dari 5.000).
