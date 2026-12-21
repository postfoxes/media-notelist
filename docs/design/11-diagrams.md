Status: DISETUJUI user (2026-12-20)

# Penutup Fase 1 — Diagram arsitektur & skema database

Dua diagram ini merangkum keputusan yang **benar-benar diambil** di Langkah 3–10. Sumber Mermaid (`.mmd`) adalah acuan; `.svg`/`.png` adalah hasil render (`mmdc`).

## 1. Diagram arsitektur sistem

Sumber: [`diagrams/architecture.mmd`](diagrams/architecture.mmd)

![Diagram arsitektur](diagrams/architecture.svg)

### Legenda

| Bentuk / kelompok | Arti |
|---|---|
| Kotak | Proses / modul / layanan |
| Silinder | Penyimpanan data |
| Jajaran genjang | File yang dibawa user (backup JSON) |
| Kapsul | Aktor manusia (user) |
| Kelompok "Perangkat user … (tepercaya)" | Semua yang berjalan di browser user: UI, modul, service worker, penyimpanan lokal |
| Kelompok "Luar perangkat — data tidak tepercaya" | Batas kepercayaan (Langkah 8): semua data dari sini divalidasi dan dirender sebagai teks |
| Kelompok "Sistem operasi HP" | Di luar kendali app (share sheet, Instagram) |
| Label panah | Data/aksi yang mengalir; `<-->` = permintaan dan balasan |

Komponen berbayar: **tidak ada** — semua komponen di diagram berada di tier gratis ([pricing-estimate.md](pricing-estimate.md)), jadi tidak ada penanda `$`.

### Rujukan ke dokumen sumber

| Bagian diagram | Dokumen |
|---|---|
| View UI, modul layanan, alur A–D | [03-architecture.md](03-architecture.md), [05-api-design.md](05-api-design.md) |
| IndexedDB / localStorage | [04-database-design.md](04-database-design.md) |
| Service worker & cache cover | [06-scalability-performance.md](06-scalability-performance.md) |
| Backup, log error lokal | [07-reliability-availability.md](07-reliability-availability.md) |
| Batas kepercayaan | [08-security.md](08-security.md) |
| AniList, Canvas 2D, GitHub Pages | [09-tradeoff-analysis.md](09-tradeoff-analysis.md) |
| GitHub Actions → GitHub Pages | [10-deployment-maintenance.md](10-deployment-maintenance.md) |

## 2. Diagram skema database

Sumber: [`diagrams/database-schema.mmd`](diagrams/database-schema.mmd) — IndexedDB `anime-diary`.

![Diagram skema database](diagrams/database-schema.svg)

Catatan:
- IndexedDB tidak punya foreign key; `ENTRIES.animeId → ANIME.id` dijaga modul `entries` dalam satu transaksi (Langkah 4, Q6).
- `RANKINGS` baru dibuat di **skema versi 2** (fitur F12). Relasinya N–N lewat array `items` berurutan, bukan tabel penghubung.
- Tipe `object`/`stringArray`/`numberArray` adalah nilai bertingkat dalam satu record, bukan tabel terpisah.

### Index, constraint, dan aturan yang tidak tergambar

| Store | Index / aturan | Keterangan |
|---|---|---|
| `entries` | Index `byWatched` = `['watchedOn', 'createdAt']`, tidak unik | Diary urut tanggal (Q1) |
| `entries` | Index `byAnime` = `animeId`, tidak unik | Catatan per anime, cek tonton ulang (Q2, R2, R7) |
| `entries` | `rating` null atau bilangan bulat 1–10 | Validasi `entries` (R1) |
| `entries` | `status` ∈ {completed, watching, dropped}; `watchedOn` tanggal valid ≤ hari ini | Validasi `entries` |
| `entries` | `review` ≤ 10.000 karakter; `spoiler` = false bila review kosong | Validasi `entries` |
| `anime` | Dihapus otomatis bila catatan terakhirnya dihapus & tidak ada di peringkat | R7 |
| `anime` | Diperbarui dari AniList bila `fetchedAt` > 30 hari saat dibuka/disimpan | R8 |
| semua | Migrasi berurutan di transaksi `versionchange` (atomik) | Langkah 4, K3 |
| — | Tidak ada trigger (IndexedDB tidak mendukung); semua aturan di modul `entries` | |

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). Diagram arsitektur dirender ulang dengan nama DB `cinescope`. Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 06 (ulasan panjang):** diagram arsitektur ditambah view Ulasan panjang, modul `slides + longreviews`, TikTok di sistem operasi HP, dan IndexedDB v3; skema database ditambah `LONG_REVIEWS` (relasi 1–0..1 ke `ENTRIES`), rating catatan 10–100, peringkat v4. Detail: [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 11 (list):** skema database: `RANKINGS` kini ada di skema v4 sebagai store fitur **List** (`kind` ranked | plain, jumlah item bebas); R7 berlaku untuk catatan dan list. Detail: [log Langkah 11](../implementation/logs/step-11-rankings-log.md).
- **2026-12-21, Langkah 12 (model judul umum):** skema database: `ANIME` menjadi `TITLES` (kunci teks per sumber, `kind`, `seasonNumber`), `ENTRIES.titleId`, `RANKINGS.items` berisi `titleId`, store baru `CREDITS` (disiapkan untuk Langkah 14). Detail: [log Langkah 12](../implementation/logs/step-12-titles-model-log.md).
- **2026-12-21, Langkah 13 (film dan series):** diagram arsitektur ditambah TMDB API, CDN poster TMDB, modul `tmdb` dan `sources`, view Pilih musim / Isi manual, serta IndexedDB v5. Detail: [log Langkah 13](../implementation/logs/step-13-film-series-log.md).
- **2026-12-21, Langkah 14:** entitas CREDITS di diagram skema database dilengkapi (`source`, isi `cast` dan `crew`, `studios`, aturan 30 hari). Detail: [log Langkah 14](../implementation/logs/step-14-credits-log.md).
