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
| 05 | [Kartu Instagram Story](step-05-story-card.md) | `storycard` (3 tema), `share`, view Kartu Story | Sedang dikerjakan | — | — |
| 06 | [Backup & pengaturan](step-06-backup-settings.md) | Ekspor/impor JSON, kesehatan, log error, persist, pengingat backup | Belum | — | — |
| 07 | [PWA & offline](step-07-pwa-offline.md) | Service worker, cache cover, banner versi baru, install | Belum | — | — |
| 08 | [Deploy & rilis 1.0.0](step-08-deploy.md) | GitHub Actions, uji performa 5.000 catatan, rilis | Belum | — | — |
| 09 | [Statistik](step-09-stats.md) | F13 (Could) | Belum | — | — |
| 10 | [Peringkat ala Podiums](step-10-rankings.md) | F12 (Could), skema v2 | Belum | — | — |

Status: Belum → Sedang dikerjakan → Menunggu konfirmasi → Selesai.
