Status: DISETUJUI user (2026-12-20)

# Langkah 3 — Arsitektur umum (High Level Design)

## Ringkasan keputusan

Aplikasi adalah **PWA statis tanpa backend**: semua logika berjalan di browser, data disimpan di IndexedDB perangkat, data anime diambil langsung dari AniList, dan kartu Story dibuat di `<canvas>` lalu diserahkan ke menu share sistem operasi. Satu-satunya "server" adalah hosting file statis (GitHub Pages).

Alasan utama (dari Langkah 1–2): 1 pengguna, data pribadi tetap di perangkat (N5), biaya Rp0 (N6), offline (N2), dan beban kecil (≤ 10 MB data) sehingga server tidak memberi manfaat.

## Gambaran komponen

```
┌──────────────────────────── Perangkat user (browser / PWA) ────────────────────────────┐
│                                                                                         │
│  UI (views)                       Layanan (modul JS)                  Penyimpanan       │
│  ─────────                        ──────────────────                  ───────────       │
│  Diary ─────────────┐             entries  (aturan bisnis catatan) ─► IndexedDB         │
│  Cari anime ────────┼──► router ─► anilist (klien GraphQL)            (catatan, meta)   │
│  Detail / Editor ───┤             storycard (render canvas)           localStorage      │
│  Kartu Story ───────┤             share    (Web Share / unduh)        (preferensi)      │
│  Pengaturan/Backup ─┘             backup   (ekspor/impor JSON)                          │
│                                                                                         │
│  Service worker: cache app shell + cache cover (thumbnail ≤ 2.000, besar ≤ 50)          │
└──────────────┬───────────────────────────────┬───────────────────────────┬──────────────┘
               │ HTTPS: file app                │ HTTPS: GraphQL search     │ Share sheet OS
               ▼                                ▼                           ▼
       GitHub Pages (statis)          AniList API + CDN cover          Instagram → Story
```

## Komponen dan tanggung jawab

### Di perangkat

| Komponen | Tanggung jawab | Catatan |
|---|---|---|
| **UI shell & router** | Satu `index.html`; pindah view lewat hash (`#/diary`, `#/cari`, `#/catatan/<id>`, `#/story/<id>`, `#/pengaturan`) | Hash routing tidak butuh konfigurasi server, cocok untuk GitHub Pages |
| **View Diary** | Daftar catatan per bulan, filter/cari koleksi sendiri (F5, F11) | Render bertahap per bulan (Langkah 2) |
| **View Cari anime** | Input pencarian, hasil dari AniList, pilih untuk dicatat (F1) | Debounce 400 ms |
| **View Detail/Editor** | Rating bintang setengah, status, tanggal, suka, tonton ulang, review, spoiler; ubah/hapus (F2–F4, F6, F7) | Satu form untuk tambah & ubah |
| **View Kartu Story** | Pratinjau kartu, pilih tema, tombol Bagikan / Unduh (F8, F9, F14) | |
| **View Pengaturan** | Ekspor/impor JSON, info penyimpanan, pengingat backup (F10, N7) | |
| **Modul `entries`** | Aturan bisnis catatan: validasi rating, snapshot anime, timestamp, query diary | Satu-satunya yang menulis ke store |
| **Modul `store`** | Pembungkus IndexedDB (buka DB, migrasi versi, CRUD, transaksi) | Skema detail di Langkah 4 |
| **Modul `anilist`** | Kirim query GraphQL, petakan hasil ke format internal, tangani 429 & offline | Tidak menyimpan apa pun |
| **Modul `storycard`** | Gambar kartu 1080×1920 di canvas: cover (CORS), judul, bintang, kutipan review, tanggal, tema warna | Font dibundel lokal supaya hasil konsisten & offline |
| **Modul `share`** | `navigator.canShare({files})` → `navigator.share`; fallback unduh PNG | Butuh HTTPS + gestur user |
| **Modul `backup`** | Ekspor seluruh DB ke JSON berversi; impor dengan validasi & pilihan gabung/ganti | Format file di Langkah 5 |
| **Service worker** | Pre-cache file app (offline), cache-first untuk thumbnail cover dengan batas jumlah, network-only untuk API AniList | Versi cache dinaikkan tiap rilis |
| **Manifest PWA** | Nama, ikon, warna, `display: standalone` | Syarat "Add to Home Screen" |

### Di luar perangkat

| Komponen | Peran | Biaya |
|---|---|---|
| **GitHub Pages** | Menyajikan file statis via HTTPS | Gratis |
| **AniList GraphQL API** (`graphql.anilist.co`) | Pencarian & metadata anime | Gratis, 30 req/menit |
| **AniList CDN** (`s4.anilist.co`) | Gambar cover, mendukung CORS | Gratis |
| **Share sheet OS → Instagram** | Menerima PNG dan membuka editor Story | Gratis; di luar kendali app |

## Alur utama

### A. Menambah catatan
1. User mengetik judul di **Cari** → `anilist.search()` (debounce) → daftar hasil.
2. User memilih anime → buka **Editor** dengan snapshot anime terisi.
3. User mengisi rating/status/tanggal/review → `entries.save()` → `store` menulis ke IndexedDB.
4. Kembali ke **Diary**; thumbnail cover dimuat dan di-cache oleh service worker.

### B. Membagikan ke Instagram Story
1. Dari Detail, buka **Kartu Story** → `storycard.render(entry, theme)` memuat cover besar (CORS) dan menggambar canvas.
2. Tombol **Bagikan** → `canvas.toBlob()` → `share.shareImage(file)`.
3. HP menampilkan share sheet → user memilih Instagram → Story.
4. Bila Web Share file tidak didukung (desktop): PNG diunduh dan user mengunggah manual.

### C. Backup & pindah perangkat
1. **Pengaturan → Ekspor** → `backup.export()` membaca semua catatan → file `anime-diary-YYYY-MM-DD.json` (dibagikan via share sheet atau diunduh).
2. Di perangkat lain: **Impor** → validasi versi & isi → gabung (lewati duplikat berdasarkan id) atau ganti semua.

### D. Offline
- App shell dari cache service worker; Diary, Detail, Editor, Ekspor tetap jalan.
- Cari anime menampilkan "Butuh internet". Kartu Story bisa dibuat bila cover besar ada di cache; bila tidak, kartu tetap dibuat dengan latar warna cover tanpa gambar.

## Pilihan teknologi (usulan)

| Area | Usulan | Alasan singkat |
|---|---|---|
| Bahasa & UI | **JavaScript ES modules tanpa framework dan tanpa build step** | Sesuai N10; app kecil (5 view); deploy cukup salin file |
| Penyimpanan | IndexedDB (dengan pembungkus kecil buatan sendiri) | Kuota besar & asinkron (Langkah 2) |
| Font | Dibundel lokal (woff2) | Canvas butuh font yang pasti termuat; offline |
| Tes | Tes unit ringan untuk modul murni (`entries`, `backup`, pemetaan AniList) dengan runner bawaan Node (`node --test`) | Tanpa dependensi tambahan |
| Hosting | GitHub Pages dari branch/folder repo | Gratis, HTTPS otomatis |

Pertimbangan framework (mis. Preact/Svelte) vs tanpa framework dibahas tuntas di Langkah 9 (trade-off).

## Batas kepercayaan & data

- Data catatan **tidak pernah keluar perangkat** kecuali user sendiri mengekspor atau membagikan kartu.
- Permintaan ke AniList hanya berisi kata kunci pencarian / id anime.
- Input dari AniList dan dari file impor dianggap **tidak tepercaya**: dirender sebagai teks (bukan HTML) dan divalidasi. Detail di Langkah 8.

## Komponen berbayar

Tidak ada. Lihat [pricing-estimate.md](pricing-estimate.md).

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). Nama file ekspor menjadi `cinescope-YYYY-MM-DD.json`. Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 13 (film dan series):** komponen baru `tmdb` (klien REST TMDB, token user di header) dan `sources` (memilih sumber judul untuk editor). Layanan luar baru: TMDB API (`api.themoviedb.org`) dan CDN poster (`image.tmdb.org`), keduanya dianggap tidak tepercaya seperti AniList. View baru: Pilih musim dan Isi manual. Diagram arsitektur diperbarui. Detail: [log Langkah 13](../implementation/logs/step-13-film-series-log.md).
- **2026-12-26, Langkah 15 (blog publik):** app menulis halaman blog statis ke repo GitHub terpisah milik user lewat GitHub REST API (Git Data). Tetap tanpa backend; diagram arsitektur diperbarui. Rencana: [Langkah 15](../implementation/step-15-blog.md).
- **2026-12-26, Langkah 16 (data blog):** app tidak lagi menulis halaman. Ia hanya menulis `cinescope/reviews.json` dan `cinescope/lists.json` di repo blog; app blog membuat halamannya lewat GitHub Actions. Rencana: [Langkah 16](../implementation/step-16-blog-kirim-data.md).
