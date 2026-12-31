Status: DISETUJUI user (2026-12-20)

# Langkah 4 — Database design

Database: **IndexedDB** di browser (keputusan Langkah 2–3). Nama DB `anime-diary`, versi skema awal **1**. IndexedDB bukan database relasional: tidak ada JOIN, foreign key, atau constraint. Relasi dan aturan dijaga oleh modul `entries` (satu-satunya penulis), dan join dilakukan di memori — aman karena seluruh data ≤ 10 MB (Langkah 2).

## Entitas inti

| Entitas | Arti | Jumlah (target) |
|---|---|---|
| **Anime** | Snapshot metadata satu entri AniList (judul, cover, tahun, genre). Dibuat saat pertama kali dicatat | ≤ 4.000 |
| **Catatan (entry)** | Satu kali menonton satu anime: rating, status, tanggal, review. Tonton ulang = catatan baru | ≤ 5.000 |
| **Peringkat (ranking)** | Daftar urut anime ala Podiums (Top 10, podium 1-2-3). Fitur Could, skema disiapkan di versi 2 | puluhan |
| **Meta** | Pasangan kunci-nilai milik app: versi skema, tanggal backup terakhir | < 10 |

Relasi: Anime **1 — N** Catatan; Peringkat **N — N** Anime (lewat daftar urut di dalam peringkat).

## Object store

### `anime` — keyPath `id`

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | number | ya | ID AniList (unik secara alami, dipakai sebagai kunci) |
| `title` | object `{romaji, english, native}` | ya | `english`/`native` boleh `null` |
| `year` | number \| null | | `seasonYear` AniList |
| `season` | string \| null | | `WINTER`/`SPRING`/`SUMMER`/`FALL` |
| `format` | string \| null | | `TV`, `MOVIE`, `OVA`, `ONA`, `SPECIAL`, ... |
| `episodes` | number \| null | | |
| `genres` | string[] | ya | boleh kosong |
| `cover` | object `{medium, large, color}` | ya | URL cover; `color` hex atau `null` |
| `fetchedAt` | number (epoch ms) | ya | Kapan snapshot diambil dari AniList |

Index: tidak ada (akses selalu lewat `id`, atau semua dimuat ke `Map` di memori).

### `entries` — keyPath `id`

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `id` | string | ya | `crypto.randomUUID()` |
| `animeId` | number | ya | Rujukan ke `anime.id` |
| `rating` | number \| null | | **Bilangan bulat 1–10 = setengah bintang** (7 ⇒ 3,5★). `null` = tanpa rating |
| `status` | string | ya | `completed` \| `watching` \| `dropped` |
| `watchedOn` | string `YYYY-MM-DD` | ya | Tanggal lokal (bukan UTC); default hari ini |
| `liked` | boolean | ya | default `false` |
| `rewatch` | boolean | ya | default otomatis `true` bila sudah ada catatan lain untuk anime yang sama; bisa diubah user |
| `review` | string | ya | boleh kosong; maks. 10.000 karakter |
| `spoiler` | boolean | ya | hanya bermakna bila `review` tidak kosong |
| `createdAt` | number (epoch ms) | ya | |
| `updatedAt` | number (epoch ms) | ya | |

Index:

| Nama | keyPath | Unik | Untuk |
|---|---|---|---|
| `byWatched` | `['watchedOn', 'createdAt']` | tidak | Diary urut tanggal (Q1), tie-break catatan di hari yang sama |
| `byAnime` | `animeId` | tidak | Semua catatan satu anime (Q2), cek tonton ulang, hapus anime yatim |

Filter rating/status/tahun **tidak** diberi index: dilakukan di memori atas ≤ 5.000 objek (< 100 ms, Langkah 2). Index tambahan memperlambat setiap tulis dan menambah kode migrasi tanpa manfaat terasa.

### `rankings` — keyPath `id` (direncanakan di skema versi 2, bersama fitur F12)

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | string | UUID |
| `title` | string | mis. "Top 10 sepanjang masa", "Podium Fall 2026" |
| `kind` | string | `podium` (3 slot) \| `top` (N slot) |
| `items` | number[] | Daftar `animeId` berurutan; posisi = peringkat |
| `createdAt`, `updatedAt` | number | |

### `meta` — keyPath `key`

| key | value |
|---|---|
| `lastBackupAt` | epoch ms ekspor terakhir (untuk pengingat N7) |
| `persistRequested` | boolean, hasil `navigator.storage.persist()` |

Preferensi UI kecil (tema, urutan sortir, tema kartu terakhir) disimpan di **localStorage**, bukan IndexedDB, karena dibaca sinkron saat start dan tidak termasuk data yang perlu di-backup.

## Aturan bisnis (perlu konfirmasi user)

| # | Aturan | Usulan default |
|---|---|---|
| R1 | Rating opsional; skala 0,5–5★ disimpan sebagai 1–10 | ya |
| R2 | Satu anime boleh punya banyak catatan; catatan kedua dst. otomatis ditandai tonton ulang | ya, bisa diubah manual |
| R3 | Catatan dengan anime & tanggal yang sama persis: diizinkan, tapi app menampilkan peringatan "sudah ada catatan di tanggal ini" | peringatan, bukan larangan |
| R4 | "Suka" melekat pada catatan, bukan pada anime. Sebuah anime dianggap disukai bila minimal satu catatannya disukai | ya |
| R5 | Status `watching` tetap butuh `watchedOn` (diartikan tanggal terakhir diperbarui) | ya |
| R6 | Hapus catatan: langsung terhapus, dengan tombol **Urungkan** selama ±5 detik | ya |
| R7 | Saat catatan terakhir sebuah anime dihapus, snapshot anime ikut dihapus, kecuali anime itu ada di peringkat | ya |
| R8 | Snapshot anime diperbarui dari AniList hanya saat user membuka/menyimpan catatan anime itu dan snapshot berumur > 30 hari (mis. URL cover berubah) | ya |

## Skenario query

| # | Kebutuhan | Cara | Biaya (5.000 catatan) |
|---|---|---|---|
| Q1 | Diary terbaru, per bulan | Cursor `byWatched` arah `prev`, ambil per halaman ±100; anime dari `Map` di memori | ms per halaman |
| Q2 | Semua catatan satu anime | `byAnime.getAll(animeId)` | < 5 ms |
| Q3 | Cari di koleksi sendiri (judul) | Filter `Map` anime di memori, lalu Q2 | < 50 ms |
| Q4 | Filter rating/status/tahun tonton | `entries.getAll()` sekali, filter di memori | < 100 ms |
| Q5 | Statistik (per tahun, distribusi rating, genre) | Agregasi di memori dari hasil Q4 | < 100 ms |
| Q6 | Simpan catatan baru | Satu transaksi `readwrite` atas `anime` + `entries`: `put` anime (bila baru/kedaluwarsa) lalu `add` catatan | < 10 ms |
| Q7 | Ekspor | `getAll` semua store dalam satu transaksi `readonly` | < 1 detik |
| Q8 | Impor (gabung) | Satu transaksi; `put` anime; `add` catatan yang `id`-nya belum ada | < 2 detik |

## Trade-off: normalisasi vs denormalisasi (kasus proyek ini)

**Opsi A — denormalisasi:** snapshot anime disalin ke setiap catatan.
- (+) Diary cukup satu query; ekspor dan tampilan catatan mandiri.
- (+) Snapshot "membeku" sesuai saat ditonton.
- (−) Tonton ulang menggandakan ±600 B per catatan — kecil (≈ 300 KB bila 10% tonton ulang), tidak masalah.
- (−) Saat URL cover di AniList berubah (cukup sering: URL memuat hash), harus memperbarui semua catatan anime itu; fitur peringkat (F12) tetap butuh data anime yang berdiri sendiri.

**Opsi B — normalisasi (dipilih):** store `anime` terpisah, catatan hanya menyimpan `animeId`.
- (+) Satu tempat untuk memperbarui cover/judul (R8); peringkat F12 merujuk anime langsung.
- (+) Halaman "anime ini" (semua catatan + rata-rata rating) alami.
- (−) Perlu join manual. Diatasi dengan memuat seluruh `anime` ke `Map` saat start: ≤ 4.000 × 600 B ≈ 2,4 MB, sekali baca ±50–100 ms.
- (−) Penulisan catatan baru menyentuh dua store → wajib satu transaksi (Q6) agar tidak ada catatan yatim.

Alasan memilih B: biaya join praktis nol di skala ini (Langkah 2), sementara A menimbulkan pekerjaan sinkronisasi cover dan menyulitkan F12. Konsistensi kuat hanya dibutuhkan pada pasangan anime–catatan, dan itu dijamin transaksi IndexedDB.

**Rating sebagai bilangan bulat 1–10**, bukan desimal 0,5–5: menghindari galat pembulatan saat rata-rata/filter, dan validasi cukup "bilangan bulat 1–10".

**Tanggal tonton sebagai string `YYYY-MM-DD` lokal**, bukan timestamp: tanggal tonton adalah tanggal kalender, bukan momen; string mengurut benar secara leksikal untuk index, dan tidak bergeser bila zona waktu berubah.

## Migrasi skema

- Versi dibaca/ditingkatkan lewat `indexedDB.open('anime-diary', N)`; `onupgradeneeded` menjalankan langkah migrasi berurutan `v0→v1→v2...`, jadi DB lama selalu bisa naik versi.
- v1: `anime`, `entries` (+ index), `meta`. v2: tambah `rankings`.
- File ekspor mencantumkan `schemaVersion`; impor dari versi lebih lama dikonversi oleh fungsi migrasi yang sama, dan impor dari versi yang lebih baru ditolak dengan pesan jelas.

## Komponen berbayar

Tidak ada (IndexedDB bawaan browser). [pricing-estimate.md](pricing-estimate.md) tidak berubah.

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 02:** diary (Q1) dibaca dari salinan data di memori (bukan cursor `byWatched`), konsisten dengan B2/B3 di desain 06; index `byWatched` tetap dibuat. Detail: [log Langkah 02](../implementation/logs/step-02-data-layer-log.md).
- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). Nama DB IndexedDB menjadi `cinescope` (belum ada data pengguna nyata, jadi tanpa migrasi dari `anime-diary`). Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 05 (skala rating):** atas permintaan user, skala rating diganti dari 0,5–5★ (kelipatan setengah) ke **1,0–10,0 dengan satu desimal** gaya Podiums (mis. 6,1). Nilai disimpan sebagai **bilangan bulat persepuluhan 10–100** (6,1 ⇒ 61), jadi alasan asli "bilangan bulat supaya tanpa galat pembulatan" tetap berlaku. `SCHEMA_VERSION` naik ke **2**; migrasi v1→v2 mengalikan rating lama ×10 (3,5★ = 7 ⇒ 7,0 = 70); `null` tetap `null`. R1 kini: "rating opsional; skala 1,0–10,0 disimpan sebagai 10–100". Rata-rata (Q2) dibulatkan ke persepuluhan terdekat. Tampilan memakai angka saja (tanpa bintang), input memakai slider dengan tombol −/+ 0,1. Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 06 (ulasan panjang):** `SCHEMA_VERSION` **3**: store baru `longReviews` (`keyPath: 'entryId'`, satu per catatan; `hook`, `sections[]` ≤ 8 dengan `title`/`body` ≤ 3.000/`rating` 10–100 atau null/`spoiler`, `pullQuote`, `theme`, `createdAt`, `updatedAt`). Disimpan terpisah dari `entries` supaya teks panjang tidak ikut cache diary. Aturan baru: **R9** hapus catatan ikut menghapus ulasan panjangnya dalam satu transaksi, Urungkan memulihkan keduanya; **R10** simpan otomatis, ulasan tanpa isi dihapus; **R11** spoiler per bagian lepas dari spoiler review pendek. Peringkat (dulu "skema v2") kini direncanakan v4. Diagram skema diperbarui. Detail: [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 06 (cara tulis per slide):** record `longReviews` mendapat `mode` (`sections` | `slides`) dan `slides[]` (≤ 16: `id`, `title` ≤ 40, `body` ≤ 1.500, `spoiler`). Kedua daftar disimpan berdampingan; record tanpa `mode` dibaca sebagai `sections`, jadi skema tetap v3 tanpa migrasi. Detail: [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 11 (list):** `SCHEMA_VERSION` **4**: store baru `rankings` (`keyPath: 'id'`; `title` ≤ 60, `kind`, `items[]` berisi `animeId` berurutan, `createdAt`, `updatedAt`). Migrasi v3→v4 hanya membuat store kosong. Atas permintaan user fitur ini menjadi **List**: `kind` bernilai `ranked` | `plain` dan jumlah item bebas (batas 1.000 hanya pengaman data rusak). Nilai lama `podium` / `top` dari rilis 1.2.0 dibaca sebagai `ranked`, jadi tanpa migrasi tambahan; nama store tetap `rankings`. **R7** diperluas: snapshot anime dihapus hanya bila tidak dipakai catatan maupun list. Diagram skema diperbarui. Detail: [log Langkah 11](../implementation/logs/step-11-rankings-log.md).
- **2026-12-21, Langkah 12 (model judul umum, F16):** `SCHEMA_VERSION` **5**: store `titles` menggantikan `anime`. Kunci teks per sumber: `anilist:<id>`, `tmdb-movie:<id>`, `tmdb-tv:<id>:<musim>` (satu record per musim, karena series dinilai per musim), `manual:<uuid>`. Field: `kind` (anime \| film \| series), `source`, `sourceId`, `seasonNumber`, `title` `{ main, english, native }` (dulu `romaji`), `year`, `season`, `format`, `episodes`, `genres`, `cover`, `fetchedAt`. `entries.animeId` menjadi `titleId` (index `byTitle` menggantikan `byAnime`); `rankings.items` berisi `titleId`. Store kosong `credits` (kunci `titleId`) disiapkan untuk Langkah 14 dan tidak ikut backup. Migrasi v4→v5 mengonversi semua record dalam satu transaksi `versionchange`; snapshot lama yang tidak lolos validasi tetap dipakai dengan judul seadanya supaya catatannya tidak terlepas. Diagram skema diperbarui. Detail: [log Langkah 12](../implementation/logs/step-12-titles-model-log.md).
- **2026-12-21, Langkah 14 (store `credits` mulai diisi):** rekaman `{ titleId, source, cast ≤ 50, crew ≤ 40, studios, fetchedAt }`; `cast[]` berisi `name, role, photo, voice`, `crew[]` berisi `job, name`. Disimpan hanya bila judulnya ada, dihapus bersama judulnya (R7), dan dikosongkan saat impor. Tidak ikut backup. Tidak ada migrasi baru (store dibuat di v5). Diagram skema diperbarui. Detail: [log Langkah 14](../implementation/logs/step-14-credits-log.md).
- **2026-12-22, cara menonton series:** `entries` mendapat field opsional `watchMode` (`binge` | `live` | null). Hanya diisi untuk judul berjenis `series`; jenis lain selalu null. Catatan lama tanpa field ini dibaca sebagai null, jadi `SCHEMA_VERSION` tetap 5 tanpa migrasi.
- **2026-12-31 (ukuran gambar ulasan):** record `longReviews` mendapat `format` (`9:16` | `3:4`); tanpa field ini dibaca `9:16`. Tidak ada migrasi skema.
