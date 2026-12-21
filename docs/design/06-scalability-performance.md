Status: DISETUJUI user (2026-12-20)

# Langkah 6 — Scalability & performance

## Target dari user

Ditetapkan user saat klarifikasi awal: **pemakaian pribadi santai** — 1 pengguna, ratusan sampai ribuan catatan, tanpa target uptime. Angka turunan dari Langkah 2:

| Metrik | Target |
|---|---|
| Total catatan yang tetap lancar | 5.000 |
| Data catatan | ≤ 10 MB |
| Buka app (HP menengah, data sudah ada, dari cache) | tampil diary < 2 detik |
| Filter/cari koleksi sendiri | < 100 ms per ketikan |
| Simpan catatan | < 100 ms sampai kembali ke diary |
| Buat kartu Story | < 1,5 detik |
| Ekspor 5.000 catatan | < 2 detik |
| Ukuran app terkirim (HTML+CSS+JS+font) | < 200 KB tanpa cover, < 350 KB dengan font |
| Permintaan AniList | < 30 per menit (batas AniList) |

"HP menengah" = acuan Android kelas menengah (±4 GB RAM) dan Chrome terbaru; diuji dengan throttling CPU 4× di DevTools.

Skala "banyak pengguna" **tidak** ditargetkan: setiap pengguna menjalankan app di perangkatnya sendiri dan hosting statis tidak terbebani oleh jumlah data.

## Bottleneck potensial & penanganannya

| # | Bottleneck | Kapan terasa | Penanganan yang diambil |
|---|---|---|---|
| B1 | Render diary panjang (ribuan elemen DOM + gambar) | > 500 catatan | Render per halaman 100 catatan (`listDiary` page/limit) dengan tombol/sentinel "muat lagi" (`IntersectionObserver`); `<img loading="lazy" decoding="async">` dengan ukuran tetap supaya tata letak tidak melompat |
| B2 | Join anime ↔ catatan | setiap start | Seluruh store `anime` dimuat sekali ke `Map` saat start (≈ 2,4 MB, < 100 ms) dan diperbarui saat tulis |
| B3 | Filter & statistik | saat mengetik | `entries.getAll()` sekali lalu disimpan di memori; disegarkan setelah tulis. Input cari diberi debounce 150 ms |
| B4 | Pencarian AniList (jaringan + rate limit) | setiap ketikan | Debounce 400 ms, minimal 2 huruf, batalkan request lama (`AbortController`), cache hasil per kata kunci di memori selama sesi (5 menit) |
| B5 | Memuat cover (40–136 KB per gambar) | diary pertama kali, jaringan lambat | Thumbnail `medium` di diary; service worker cache-first dengan batas 2.000 gambar; cover besar hanya di detail & kartu |
| B6 | Kartu Story di canvas | membuat kartu | Satu canvas 1080×1920 dipakai ulang; font dibundel & `document.fonts.load()` sebelum menggambar; cover besar dimuat via `fetch` → `createImageBitmap` (decode di luar main thread bila didukung) |
| B7 | Ekspor/impor besar | backup | Satu transaksi `getAll`; `JSON.stringify` sekali. Impor menulis dalam satu transaksi agar cepat dan atomik |
| B8 | Start pertama (unduh app) | kunjungan pertama | Tanpa framework & tanpa library; font di-subset ke Latin + Latin Extended (karakter Jepang di judul native memakai font sistem); semua file di-pre-cache service worker setelah kunjungan pertama |

## Strategi caching (service worker)

| Sumber | Strategi | Batas |
|---|---|---|
| File app (HTML, CSS, JS, font, ikon) | Pre-cache saat install; cache-first; versi cache naik tiap rilis | ± 350 KB |
| Thumbnail cover AniList (`/cover/medium/`) | Cache-first, simpan saat pertama dimuat | 2.000 entri, hapus yang tertua |
| Cover besar (`/cover/large/`) | Network-first, fallback cache | 50 entri |
| API AniList (`graphql.anilist.co`) | Network-only (tidak di-cache SW) | — |

Catatan: respons gambar lintas origin dengan CORS bisa dibaca isinya oleh SW (bukan opaque), sehingga ukurannya terhitung wajar di kuota.

## Index & partisi

- Index IndexedDB tetap dua (`byWatched`, `byAnime`) sesuai Langkah 4. Partisi data tidak relevan di skala ini.

## Rencana pengukuran (load test versi app ini)

Karena tidak ada server, "load test" = uji dengan data besar di perangkat:

1. **Skrip data uji**: membuat 5.000 catatan & 4.000 anime sintetis (judul acak, cover placeholder lokal) langsung ke IndexedDB, dari halaman pengaturan tersembunyi di mode pengembangan atau lewat file impor JSON hasil generator (`scripts/` di Fase 2).
2. **Ukur** dengan `performance.mark/measure` di titik: start → diary tampil, ketik filter → hasil, simpan → diary, klik kartu → canvas siap, ekspor selesai. Hasil dicetak ke console.
3. **Lingkungan**: Chrome DevTools dengan CPU throttling 4× dan jaringan "Fast 4G"; lalu sekali di HP Android nyata.
4. **Lighthouse** (mode mobile) untuk halaman diary: Performance ≥ 90, PWA installable.
5. Lulus bila semua target di tabel atas tercapai. Hasil dicatat di log langkah implementasi terkait.

## Yang sengaja tidak dilakukan (menghindari over-engineering)

| Usulan umum | Kenapa ditolak |
|---|---|
| Virtual scrolling / windowing | Pagination 100 per halaman sudah cukup untuk 5.000 catatan |
| Web Worker untuk filter/ekspor | Pekerjaan < 100 ms–2 detik; tidak sebanding dengan kompleksitasnya |
| CDN tambahan / edge cache | GitHub Pages sudah di belakang CDN; app < 350 KB |
| Bundler, minifier, code splitting | Total kode kecil; N10 meminta tanpa build step |
| Backend cache / proxy AniList | Tidak ada server; rate limit AniList jauh dari tersentuh |
| Kompresi data di IndexedDB | 10 MB jauh di bawah kuota |

## Pemicu untuk meninjau ulang

- Koleksi > 5.000 catatan atau pengukuran gagal target → pertimbangkan virtual scrolling dan index tambahan.
- Aplikasi dibuka untuk orang lain / butuh sinkronisasi → desain ulang dengan backend (di luar cakupan tahap ini).
- AniList menurunkan rate limit lagi (< 20/menit) → naikkan debounce dan tambah cache hasil pencarian ke IndexedDB.

## Komponen berbayar

Tidak ada. Caching memakai service worker bawaan browser; GitHub Pages sudah menyertakan CDN. [pricing-estimate.md](pricing-estimate.md) tidak berubah.

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 05 (revisi desain UI):** tampilan diganti ke arah "layar lebar" (layar perak di antara pita letterbox hitam). Font Inter + Zen Kaku Gothic New (58 KB) diganti satu font variabel Archivo (berat 400–900, lebar 100–125 %, subset Latin, 71 KB); ukuran app tetap jauh di bawah target 350 KB. Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 06 (ulasan panjang):** slide dirender berurutan ke satu kanvas lalu PNG, dan tampil satu per satu begitu siap. Di pane browser yang tersembunyi `toBlob` tertahan ± 1 detik per slide (9 slide ± 10 detik); saat terlihat 4 slide selesai ± 1,2 detik. Teks panjang tidak masuk cache memori diary. Detail: [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 08 (service worker):** strategi cache sesuai tabel di atas. Hanya respons CORS yang disimpan (respons *opaque* tidak bisa digambar di kanvas dan dihitung jauh lebih besar terhadap kuota). Batas jumlah dijaga dengan menghapus entri tertua setiap kali menyimpan. Daftar pre-cache 40 file (± 350 KB) dibuat oleh `scripts/gen-sw-manifest.mjs` ke `app/sw-manifest.js` (classic script untuk `importScripts`, karena service worker modul belum didukung semua browser); tes memastikan daftar itu selalu sesuai isi `app/`. Detail: [log Langkah 08](../implementation/logs/step-08-pwa-offline-log.md).
- **2026-12-21, Langkah 09 (uji 5.000 catatan):** diukur di Edge headless dengan CPU 4× lebih lambat. Semua target tercapai kecuali ketik di kolom cari diary (median ± 70 ms, puncak 110–150 ms). Diary kini memakai `content-visibility: auto` per baris, menggambar 12 baris pertama dulu, menyimpan urutan diary sampai ada penulisan, dan menyiapkan teks judul untuk pencarian sekali per anime. Virtual scrolling belum dipakai; jadi pilihan berikutnya bila pemicu di atas terpenuhi. Detail: [log Langkah 09](../implementation/logs/step-09-deploy-log.md).
