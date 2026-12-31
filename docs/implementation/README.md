Status: BERJALAN

# Rencana implementasi (Fase 2)

Desain acuan: `docs/design/01`–`11` (semua disetujui 2026-12-20). Granularitas: **per lapisan/fitur yang bisa diuji sendiri**, urut dari fondasi → data → fitur Must → PWA → deploy, lalu fitur Could.

Lingkungan uji user: **Windows, PowerShell** (skrip uji ditulis untuk PowerShell 5.1+). Node.js dipakai hanya untuk tes & server lokal pengembangan.

## Tabel tracking

| Langkah | Judul | Cakupan fitur | Status | Dikonfirmasi user | Log |
|---|---|---|---|---|---|
| 01 | [Fondasi proyek](step-01-foundation.md) | Git, struktur `app/`, shell HTML, router hash, gaya dasar, helper DOM, CSP, manifest, tes runner | Selesai | 2026-12-20 | [log](logs/step-01-foundation-log.md) |
| 02 | [Lapisan data](step-02-data-layer.md) | IndexedDB v1 + migrasi, modul `entries`, `AppError`, validasi | Selesai | 2026-12-21 | [log](logs/step-02-data-layer-log.md) |
| 03 | [Pencarian AniList](step-03-anilist-search.md) | Modul `anilist`, view Cari | Selesai | 2026-12-21 | [log](logs/step-03-anilist-search-log.md) |
| 04 | [Catatan & diary](step-04-entries-diary.md) | Editor (bintang setengah, spoiler), Detail, Diary, filter, urungkan hapus | Selesai | 2026-12-21 | [log](logs/step-04-entries-diary-log.md) |
| 05 | [Kartu Instagram Story](step-05-story-card.md) | `storycard` (3 tema), `share`, view Kartu Story; selama tinjauan: nama Cinescope, desain "layar lebar", rating 1,0–10,0 | Selesai | 2026-12-21 | [log](logs/step-05-story-card-log.md) |
| 06 | [Ulasan Panjang (carousel TikTok)](step-06-long-review.md) | Fitur baru: ulasan panjang per catatan (Per bagian / Per slide), rating aspek, slide kutipan, peringatan spoiler, skema v3, bagikan banyak slide | Selesai | 2026-12-21 | [log](logs/step-06-long-review-log.md) |
| 07 | [Backup & pengaturan](step-07-backup-settings.md) | Ekspor/impor JSON (termasuk `longReviews`), kesehatan, log error, persist, pengingat backup | Selesai | 2026-12-21 | [log](logs/step-07-backup-settings-log.md) |
| 08 | [PWA & offline](step-08-pwa-offline.md) | Service worker, cache cover, banner versi baru, install | Selesai | 2026-12-21 | [log](logs/step-08-pwa-offline-log.md) |
| 09 | [Deploy & rilis 1.0.0](step-09-deploy.md) | GitHub Actions, uji performa 5.000 catatan, rilis 1.0.0–1.0.2, ikon CS | Selesai | 2026-12-21 | [log](logs/step-09-deploy-log.md) |
| 10 | [Statistik](step-10-stats.md) | F13 (Could): halaman Statistik, tab keempat, rilis 1.1.0 | Selesai | 2026-12-21 | [log](logs/step-10-stats-log.md) |
| 11 | [List (awalnya Peringkat ala Podiums)](step-11-rankings.md) | F12 (Could): list berperingkat / tanpa peringkat, jumlah bebas, editor seret, kartu Story, skema v4, filter format Diary, rilis 1.2.0–1.3.1 | Selesai | 2026-12-21 | [log](logs/step-11-rankings-log.md) |
| 12 | [Model judul umum, skema v5](step-12-titles-model.md) | F16: kunci judul per sumber, migrasi v4→v5 dengan tawaran backup, backup skema 5, rilis 2.0.0 | Selesai | 2026-12-21 | [log](logs/step-12-titles-model-log.md) |
| 13 | [Film dan TV series](step-13-film-series.md) | F16: TMDB + input manual, series per musim, filter dan statistik per jenis, rilis 2.1.0 | Selesai | 2026-12-21 | [log](logs/step-13-film-series-log.md) |
| 14 | [Pemain dan kru](step-14-credits.md) | F16: karakter/pemain dan kru di halaman catatan dan judul, dari AniList dan TMDB, rilis 2.2.0 | Selesai | 2026-12-21 | [log](logs/step-14-credits-log.md) |
| 15 | [Blog publik](step-15-blog.md) | F17: terbitkan review pilihan ke GitHub Pages milik user, rilis 2.6.0 | Menunggu konfirmasi | – | – |
| 16 | [Cinescope hanya mengirim data blog](step-16-blog-kirim-data.md) | F17: review dan List dikirim sebagai data, halaman dibuat app blog, rating di List hanya bila dipilih, rilis 2.7.0 | Menunggu konfirmasi | – | – |

Status: Belum → Sedang dikerjakan → Menunggu konfirmasi → Selesai.

## Catatan perubahan rencana

- **2026-12-21:** fitur baru *Ulasan Panjang* (permintaan user setelah Langkah 05) disisipkan sebagai Langkah 06. Langkah lama 06–10 bergeser menjadi 07–11 (file diganti nama). Dokumen rencana dan log lama yang menyebut "Langkah 06–10" memakai penomoran lama.
- **2026-12-31, revisi F15 (2.8.0):** gambar ulasan panjang bisa dibuat 9:16 atau 3:4. Detail: [Langkah 06](step-06-long-review.md).
