Status: DISETUJUI user (2026-12-20)

# Langkah 9 — Trade-off analysis

Setiap keputusan besar ditulis sebagai opsi + pro/kontra **dalam konteks proyek ini** (1 pengguna, data lokal, mobile-first, Rp0, tanpa build step, kartu IG Story sebagai fitur utama). Keputusan yang sudah diambil user di langkah sebelumnya dicantumkan ringkas sebagai rekap; keputusan baru ditandai **Perlu keputusan user**.

## Ringkasan keputusan

| # | Topik | Keputusan (usulan) | Status |
|---|---|---|---|
| T1 | Bentuk app | PWA | Rekap (Langkah 1) |
| T2 | Lokasi data | Lokal (IndexedDB) | Rekap (Langkah 1–2) |
| T3 | Teknologi UI | JavaScript tanpa framework, tanpa build | **Perlu keputusan user** |
| T4 | Sumber data anime | AniList | **Perlu keputusan user** |
| T5 | Cara membuat kartu Story | Canvas 2D digambar manual | **Perlu keputusan user** |
| T6 | Hosting | GitHub Pages | **Perlu keputusan user** |
| T7 | Bahasa & cek tipe | JavaScript + komentar JSDoc | Teknis (AI) |
| T8 | Pengujian | `node --test` untuk logika + checklist manual di HP | Teknis (AI) |
| T9 | Model data | Normalisasi (anime terpisah) | Rekap (Langkah 4) |
| T10 | Konsistensi vs ketersediaan | Tidak relevan (satu perangkat) | Rekap |

---

## T3 — Teknologi UI

| Opsi | Pro (konteks proyek) | Kontra (konteks proyek) |
|---|---|---|
| **A. JavaScript tanpa framework, tanpa build** | Sesuai N10 (deploy = salin file); ukuran app terkecil (< 200 KB, B8); tanpa dependensi → rantai pasok aman (S4); CSP ketat mudah (tanpa inline) | Lebih banyak kode manual untuk merender ulang UI (form editor, filter diary); risiko kode berantakan bila fitur bertambah (F12–F14) |
| B. Preact/Lit dari file vendor, tanpa build | Komponen & state lebih rapi; tetap tanpa build (htm/Lit template) | +10–20 KB; satu dependensi yang harus di-vendor & dipantau; perlu belajar pola library |
| C. React/Svelte + Vite (dengan build) | Ekosistem besar, DX bagus, komponen jelas | Melanggar N10 (build step, `node_modules`, CI build); dependensi ratusan paket (S4); berlebihan untuk 5 view |

**Usulan: A**, dengan disiplin struktur: satu helper DOM `h()` (juga mitigasi XSS S1), satu modul per view, state sederhana per view. **Titik tinjau ulang:** bila setelah F12 (peringkat drag) kode view > ±1.500 baris atau sulit dirawat → pindah ke B tanpa mengubah modul data.

## T4 — Sumber data anime

| Opsi | Pro | Kontra |
|---|---|---|
| **A. AniList GraphQL** | Gratis tanpa key; CORS untuk API **dan gambar** (sudah diuji) → kartu Story bisa memakai cover langsung; field `color` untuk tema kartu; query fleksibel | Rate limit saat ini 30/menit; `pageInfo.total` tidak akurat (sudah diatasi) |
| B. Jikan (API tak resmi MyAnimeList) | Data MAL yang familiar; gratis tanpa key | Gambar `cdn.myanimelist.net` tidak menjamin header CORS → canvas "tainted", kartu tidak bisa diekspor tanpa proxy (butuh server, melanggar arsitektur); rate limit 3/detik & 60/menit; layanan tak resmi |
| C. Kitsu | Gratis, JSON:API | Komunitas & kelengkapan data lebih kecil; pencarian kurang akurat untuk judul romaji |

**Usulan: A.** Faktor penentu: CORS gambar untuk kartu Story. Simpan `animeId` AniList sebagai kunci; ID MAL (`idMal`) bisa ditambahkan ke snapshot nanti bila ingin tautan ke MAL.

## T5 — Cara membuat kartu Story

| Opsi | Pro | Kontra |
|---|---|---|
| **A. Canvas 2D digambar manual** | Kontrol penuh atas 1080×1920 & area aman; tanpa library; hasil sama di semua browser; cepat (< 1,5 detik) | Tata letak teks (wrap, potong judul panjang) ditulis sendiri |
| B. Rancang kartu sebagai HTML/CSS lalu tangkap dengan html2canvas / dom-to-image | Desain kartu mudah diubah dengan CSS | Library ±40–200 KB (melanggar S4/B8); hasil tangkapan sering beda antar browser (font, blur, `object-fit`); lebih lambat di HP |
| C. SVG → gambar → canvas | Tata letak deklaratif | Font & gambar eksternal di dalam SVG sering gagal/taint saat dirasterkan; Safari bermasalah |

**Usulan: A**, dengan 2–3 templat kartu terpisah sebagai fungsi gambar (tema `cover`/`dark`/`light`, F14).

## T6 — Hosting statis

| Opsi | Pro | Kontra |
|---|---|---|
| **A. GitHub Pages** | Gratis; satu tempat dengan repo; deploy = push; HTTPS otomatis | Tidak bisa set header HTTP (CSP via meta saja, S2); repo privat butuh GitHub Pro; URL `<user>.github.io/<repo>/` (perlu path dasar relatif) |
| B. Cloudflare Pages / Netlify | Bisa set header (`_headers`) → CSP + `frame-ancestors` penuh; preview per branch; repo privat gratis | Satu akun & layanan tambahan; build/deploy terhubung ke GitHub (tambahan permukaan serangan S5) |
| C. Vercel | Mirip B, DX bagus | Berorientasi framework; tidak ada manfaat lebih untuk situs statis murni |

**Usulan: A** untuk kesederhanaan. Pilih **B** bila kamu ingin repo tetap **privat** tanpa GitHub Pro, atau ingin header keamanan penuh. Pertanyaan untuk user: **repo boleh publik?** (kode saja; data tidak pernah ada di repo).

## T7 — Bahasa & cek tipe (teknis)

JavaScript murni dengan anotasi JSDoc untuk tipe di modul data. Pengecekan `tsc --checkJs` bisa dijalankan sesekali dari mesin pengembang tanpa menjadi bagian build. TypeScript penuh ditolak karena membutuhkan build step (N10).

## T8 — Pengujian (teknis)

| Lapisan | Alat | Cakupan |
|---|---|---|
| Logika murni (validasi catatan, pemetaan AniList, format & migrasi backup, statistik) | `node --test` bawaan Node | Otomatis, tanpa dependensi |
| IndexedDB & UI | Checklist manual di Chrome desktop + HP nyata, dengan skrip siap salin per langkah | Manual |
| E2E otomatis (Playwright) | Ditolak untuk sekarang | Ratusan MB dependensi; nilai kecil untuk 1 pengguna. Ditinjau ulang bila regresi UI sering terjadi |

## T9 — Normalisasi model data (rekap)

Dipilih store `anime` terpisah dari `entries` (Langkah 4): join di memori murah, memudahkan pembaruan cover dan fitur peringkat.

## T10 — Konsistensi vs ketersediaan (rekap)

Pilihan klasik CAP tidak berlaku: hanya satu replika data (perangkat user), tanpa sinkronisasi. Konsistensi lokal dijamin transaksi IndexedDB; "ketersediaan" dijamin offline-first. Pertanyaan ini baru muncul bila sinkronisasi antar perangkat ditambahkan (opsi sinkron last-write-wins per catatan via `updatedAt` cukup untuk 1 pengguna).

## Yang perlu kamu putuskan

1. **T3**: Setuju JavaScript tanpa framework (A)?
2. **T4**: Setuju AniList (A)?
3. **T5**: Setuju kartu Story digambar manual di canvas (A)?
4. **T6**: Repo boleh **publik** di GitHub Pages (A), atau ingin repo **privat** di Cloudflare Pages/Netlify (B)?

## Keputusan user (2026-12-20)

- T3: **A** — JavaScript tanpa framework, tanpa build.
- T4: **A** — AniList.
- T5: **A** — kartu Story digambar manual di Canvas 2D.
- T6: **A** — GitHub Pages dengan **repo publik**.

## Komponen berbayar

Tidak ada yang baru. Opsi B di T6 juga gratis (tier gratis Cloudflare Pages/Netlify). [pricing-estimate.md](pricing-estimate.md) tidak berubah.
