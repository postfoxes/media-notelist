Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 09 — Deploy & rilis 1.0.0

## Yang dikerjakan

- **`.github/workflows/deploy.yml`**: pada push ke `main` (dan manual), job `check` menjalankan `npm test`, `scripts/check-security.mjs`, dan `scripts/check-version.mjs`, lalu mengunggah folder `app/` sebagai artefak Pages; job `deploy` menerbitkannya ke GitHub Pages. Tanpa secret, izin hanya `contents: read`, `pages: write`, `id-token: write`.
- **`scripts/check-version.mjs`**: gagal bila ada file `app/` yang berubah sejak commit sebelumnya tanpa menaikkan `APP_VERSION` (desain 10, K10). Diuji pada riwayat lama (lulus untuk 0.7.0 → 0.8.0, gagal untuk perubahan nama di kartu tanpa naik versi).
- **`scripts/gen-test-data.mjs`**: backup sintetis (bawaan 5.000 catatan, 4.000 anime) ke `local-data/` (di-.gitignore).
- **Performa diary dengan ribuan catatan**: `content-visibility: auto` per baris, 12 baris pertama digambar dulu lalu sisanya pada frame berikutnya, urutan diary di-cache sampai ada penulisan, judul untuk pencarian disiapkan sekali per snapshot anime (`WeakMap`).
- **Perbaikan dari Lighthouse**: kunjungan pertama tidak lagi reload saat service worker pertama kali mengambil alih (reload hanya setelah Muat ulang); nama aksesibel logo memuat teks yang terlihat.
- **Rilis**: 1.0.0, lalu 1.0.1 (manifest ikon PNG saja, ikon maskable terpisah, `id`) dan 1.0.2 (ikon app huruf CS dari logo header, `tools/icons/build_icons.py`).
- **Repo dan Pages**: repo publik https://github.com/postfoxes/media-notelist, app di https://postfoxes.github.io/media-notelist/.
- Skrip uji `scripts/manual-test/step-09.ps1`; README berisi URL app dan cara rilis.

## Commit

- `84ab9e2` — workflow deploy, uji performa 5.000 catatan, rilis 1.0.0
- `a8899b2` — skrip uji manual
- `5892330` — perbarui rujukan hash commit setelah ganti email
- `45ac5e1` — perbarui versi action GitHub
- `9d968a6` — catat URL app dan hasil deploy
- `32a3655` — perbaiki ikon layar utama Android (1.0.1)
- `4b2f214` — ikon app jadi huruf CS (1.0.2)

## Pengujian

- Performa (Edge headless, 390×844, CPU 4× lebih lambat, 5.000 catatan): buka diary 1,2–1,5 s; simpan 4–30 ms; kartu Story 0,27–0,95 s; ekspor 0,39–1,7 s; ketik di cari diary median ± 70 ms, puncak 110–150 ms (sedikit di atas target 100 ms, hanya pada CPU diperlambat). Rincian di [step-09-deploy.md](../step-09-deploy.md).
- Diary 5.000 catatan: urutan baris sama dengan `listDiary`, tidak ada bulan ganda setelah render bertahap, hasil filter sama.
- Lighthouse 12 mobile lokal: Performance 89, Accessibility 100, Best Practices 100.
- Tiga run workflow hijau; URL Pages: installable, tanpa error konsol, terbuka offline, versi yang benar.
- User memasang app di Android (Chrome) dan memastikan ikon CS tampil.

## Masalah yang ditemui

- Diary 5.000 catatan butuh 2,2 s untuk tampil dan ± 400 ms per ketikan pada CPU 4× lebih lambat; penyebabnya layout/paint 100 baris dan sort ulang tiap ketikan, bukan IndexedDB. Diperbaiki dengan butir performa di atas.
- Run pertama memberi peringatan Node.js 20 deprecated untuk action v4/v5; dinaikkan ke checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5.
- Ikon: permintaan user "logonya adalah logo CS" pertama kali dibaca sebagai keluhan ikon cadangan huruf CS dari Chrome (1.0.1); maksud sebenarnya ikon harus huruf CS (1.0.2).

## Perubahan keputusan dari rancangan

- Atas persetujuan user, sebelum push pertama email penulis semua commit diganti ke email noreply GitHub (`git filter-branch`, isi file identik); hash commit berubah dan rujukan di log lama diperbarui. Cadangan riwayat lama ada di branch lokal `backup-sebelum-noreply` (tidak di-push).
- Ikon app diganti dari layar + bintang menjadi huruf CS (permintaan user).
- Target ketik-filter < 100 ms belum sepenuhnya tercapai pada CPU 4× lebih lambat; diterima, dengan virtual scrolling sebagai langkah berikut bila terasa lambat (pemicu tinjau ulang desain 06).

Catatan revisi ditambahkan ke desain 06 dan 10.
