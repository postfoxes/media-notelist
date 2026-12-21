Status: SEDANG DIKERJAKAN

# Langkah 09 — Deploy & rilis 1.0.0

## Cakupan
- `.github/workflows/deploy.yml` (tes, cek keamanan, cek versi, deploy `app/`).
- Generator 5.000 catatan uji; ukur target Langkah 6; Lighthouse mobile.
- Rilis `1.0.0`, CHANGELOG. Push hanya atas permintaan user.

## Selesai bila
Workflow hijau di GitHub; app terbuka di URL Pages dari HP; target performa tercapai.

## Hasil uji performa (5.000 catatan, 4.000 anime)

Edge headless, viewport HP 390×844, **CPU diperlambat 4×** (acuan "HP menengah" desain 06), data dari `scripts/gen-test-data.mjs`.

| Metrik | Target | Hasil |
|---|---|---|
| Buka app dari cache sampai diary tampil (diukur di halaman) | < 2 detik | 1,2–1,5 detik |
| Filter koleksi (hitung) | < 100 ms per ketikan | 4–94 ms |
| Ketik di kolom cari diary (tugas terpanjang per ketikan) | < 100 ms | median ± 70 ms, puncak 110–150 ms |
| Simpan catatan | < 100 ms | 4–30 ms |
| Buat kartu Story | < 1,5 detik | 0,27–0,95 detik |
| Ekspor 5.000 catatan (3,0 MB) | < 2 detik | 0,39–1,7 detik |
| Ukuran app terkirim | < 200 KB tanpa font, < 350 KB dengan font | 74 KB gzip tanpa font (204 KB mentah), font 69 KB; Lighthouse: 279 KiB total |
| Impor 5.000 catatan | — | ± 1,4 detik |

Angka berfluktuasi antar-run di laptop ini (beban lain); rentang di atas dari beberapa run. Puncak saat mengetik sedikit di atas target pada CPU 4× lebih lambat; di CPU normal semua di bawah 40 ms.

Lighthouse 12 mobile (lokal, simulasi 4G lambat, tanpa kompresi server lokal): Performance 89, Accessibility 100, Best Practices 100; TBT 0 ms, CLS 0. Temuan yang diperbaiki: reload sekali saat kunjungan pertama (service worker) dan label aksesibel logo. `bf-cache` gagal hanya karena server lokal mengirim `Cache-Control: no-store`.

## Persiapan push (2026-12-21)

- Atas persetujuan user, email penulis/committer di semua commit lokal (belum pernah di-push) diganti dari email pribadi ke email noreply GitHub dengan `git filter-branch --env-filter`; isi file tidak berubah (tree commit terakhir identik). `git config user.email` repo ini diset ke noreply untuk commit berikutnya.
- Karena hash commit berubah, rujukan hash di log Langkah 01–08 dan `scripts/manual-test/step-09.ps1` diganti ke hash baru.
- Repo publik `postfoxes/media-notelist`, Pages bersumber GitHub Actions.

## Hasil deploy

- Repo publik https://github.com/postfoxes/media-notelist, Pages bersumber GitHub Actions: https://postfoxes.github.io/media-notelist/
- Workflow run pertama hijau (tes, keamanan, cek versi, upload, deploy); peringatan Node.js 20 → action dinaikkan ke checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5; run kedua hijau tanpa peringatan.
- Diuji di Edge headless terhadap URL Pages: versi 1.0.0, service worker aktif tanpa `?sw=1`, tidak ada error installability, tidak ada error konsol, terbuka lagi saat offline.
- Belum diuji: buka dari HP, pasang ke layar utama, bagikan kartu/slide ke Instagram/TikTok (butuh HTTPS, sekarang tersedia).

## Perbaikan setelah uji di HP (1.0.1)

User memasang app di Android (Chrome) dan ikon layar utama berupa huruf "CS" polos, bukan ikon layar + bintang. Chrome membuat ikon huruf dari `short_name` bila tidak memakai ikon dari manifest. Perbaikan: daftar ikon manifest hanya PNG (SVG `sizes: any` dilepas), ikon `maskable` terpisah (`icon-maskable-192/512.png`, sumber `tools/icons/icon-maskable.svg`, latar penuh, gambar di lingkaran aman 80%), dan `id: "./"`. Ikon lama di HP tidak berubah sendiri: hapus app dari layar utama, lalu pasang lagi.

## Ikon CS (1.0.2)

Ternyata maksud user: ikon app justru harus huruf "CS", bukan layar + bintang. Ikon dibuat ulang dari logo header (Archivo 900, lebar 125%, "C" warna `--bar-ink`, "S" warna `--lamp`, latar `--bar`) oleh `tools/icons/build_icons.py`, yang mengubah huruf jadi path SVG lalu PNG dirender dengan browser headless. Versi maskable memakai latar penuh dan huruf di dalam lingkaran aman 80%. Perbaikan manifest dari 1.0.1 (PNG saja, ikon maskable terpisah, `id`) tetap dipakai.
