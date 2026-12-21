Status: SELESAI (dikonfirmasi user 2026-12-21)

# Langkah 03 — Pencarian AniList

## Cakupan
- Modul `anilist`: `search`, `getById`, pemetaan ke `AnimeSnapshot`, penanganan offline/429/5xx, timeout 10 detik, 1× retry jaringan.
- View Cari: debounce 400 ms, minimal 2 huruf, batalkan request lama, cache sesi 5 menit, "Muat lagi" via `hasNextPage`, cover lazy, pilih → editor baru.

## Selesai bila
Tes pemetaan & error lulus; mencari "frieren" di browser menampilkan hasil dengan cover; mode offline menampilkan pesan yang benar.
