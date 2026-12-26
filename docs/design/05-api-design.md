Status: DISETUJUI user (2026-12-20)

# Langkah 5 — API design

Aplikasi ini **tidak punya server**, jadi tidak ada endpoint HTTP milik sendiri. "API" di proyek ini adalah empat kontrak:

| # | Kontrak | Konsumen | Gaya |
|---|---|---|---|
| A | Rute halaman (hash URL) | User, tautan bookmark, share sheet | URL hash |
| B | Antarmuka modul internal (`entries`, `anilist`, `storycard`, `share`, `backup`) | View UI | Fungsi JS async (RPC lokal) |
| C | Format file backup JSON | User sendiri (pindah HP, arsip) | File data berversi |
| D | AniList GraphQL (eksternal, dikonsumsi) | Modul `anilist` | GraphQL |

## Style guide (diterapkan & penyesuaiannya)

| Aturan default | Penerapan di proyek ini | Alasan menyimpang |
|---|---|---|
| Field JSON camelCase | Dipakai di semua objek modul dan file backup (`animeId`, `watchedOn`, `createdAt`) | — |
| Error terstruktur `{ error: { code, message, details } }` | Modul melempar `AppError` dengan `code`, `message`, `details`; bentuk JSON-nya `{ "error": { ... } }` dipakai saat error ditampilkan/dicatat | Tidak ada response HTTP; bentuk dipertahankan |
| Versioning lewat path `/v1/...` | **Diganti** `format` + `schemaVersion` di file backup; rute hash tidak diberi versi | Tidak ada path HTTP. Yang perlu kompatibel lintas versi hanyalah file backup |
| Pagination `page`/`limit` + total | Dipakai di `entries.listDiary({ page, limit })` → `{ items, page, limit, total, totalPages }` | — |

Kode error (dipakai bersama semua modul, huruf besar dengan garis bawah):

| `code` | Dari | Arti untuk user |
|---|---|---|
| `VALIDATION_FAILED` | entries, backup | Isian tidak valid; `details.fields` berisi daftar field |
| `ENTRY_NOT_FOUND` | entries | Catatan sudah dihapus / tidak ada |
| `ANIME_NOT_FOUND` | anilist, entries | ID AniList tidak ditemukan |
| `NETWORK_OFFLINE` | anilist, storycard | Tidak ada internet |
| `RATE_LIMITED` | anilist | Terlalu banyak pencarian; `details.retryAfterSec` |
| `UPSTREAM_ERROR` | anilist | AniList error 5xx / respons tak terduga |
| `STORAGE_FAILED` | store | IndexedDB gagal (kuota penuh, mode privat) |
| `IMPORT_UNSUPPORTED_VERSION` | backup | File dari versi app yang lebih baru |
| `IMPORT_INVALID_FILE` | backup | Bukan file backup Anime diary / rusak |
| `SHARE_UNSUPPORTED` | share | Browser tak bisa share file → fallback unduh |
| `SHARE_CANCELLED` | share | User menutup share sheet (bukan error untuk ditampilkan) |

## A. Rute halaman

| Rute | View | Keterangan |
|---|---|---|
| `#/diary` (default) | Diary | Query opsional: tidak ada (filter disimpan di state, bukan URL) |
| `#/cari` | Cari anime | |
| `#/catatan/baru/<animeId>` | Editor (tambah) | Snapshot anime diambil dari hasil cari / AniList |
| `#/catatan/<entryId>` | Detail | |
| `#/catatan/<entryId>/ubah` | Editor (ubah) | |
| `#/anime/<animeId>` | Semua catatan satu anime + rata-rata rating | |
| `#/story/<entryId>` | Kartu Story | |
| `#/pengaturan` | Pengaturan & backup | |

Rute tak dikenal → `#/diary`. `<entryId>` yang tidak ada → halaman "Catatan tidak ditemukan" dengan tautan kembali.

## B. Antarmuka modul internal

Tipe ringkas (notasi TypeScript, hanya untuk dokumentasi; kode tetap JavaScript):

```ts
type AnimeSnapshot = {
  id: number; title: { romaji: string; english: string|null; native: string|null };
  year: number|null; season: string|null; format: string|null; episodes: number|null;
  genres: string[]; cover: { medium: string; large: string; color: string|null }; fetchedAt: number;
};
type Entry = {
  id: string; animeId: number; rating: number|null /* 1–10 */; status: 'completed'|'watching'|'dropped';
  watchedOn: string /* YYYY-MM-DD */; liked: boolean; rewatch: boolean; review: string; spoiler: boolean;
  createdAt: number; updatedAt: number;
};
type EntryInput = Omit<Entry, 'id'|'createdAt'|'updatedAt'|'rewatch'> & { rewatch?: boolean };
type EntryView = Entry & { anime: AnimeSnapshot };
type Page<T> = { items: T[]; page: number; limit: number; total: number; totalPages: number };
```

### `entries`

| Fungsi | Masukan | Keluaran | Error |
|---|---|---|---|
| `create(input, anime)` | `EntryInput`, `AnimeSnapshot` | `EntryView` | `VALIDATION_FAILED`, `STORAGE_FAILED` |
| `update(id, patch)` | `id`, sebagian `EntryInput` | `EntryView` | `ENTRY_NOT_FOUND`, `VALIDATION_FAILED` |
| `remove(id)` | `id` | `{ undo: () => Promise<EntryView> }` (berlaku ±5 detik, R6) | `ENTRY_NOT_FOUND` |
| `get(id)` | `id` | `EntryView` | `ENTRY_NOT_FOUND` |
| `listDiary({ page=1, limit=100, filter })` | `filter: { q?, status?, ratingMin?, ratingMax?, year?, liked? }` | `Page<EntryView>` urut `watchedOn` lalu `createdAt` menurun | — |
| `listByAnime(animeId)` | `animeId` | `{ anime, entries: Entry[], avgRating: number\|null }` | `ANIME_NOT_FOUND` |
| `checkDuplicate(animeId, watchedOn)` | | `boolean` (R3, peringatan saja) | — |
| `stats()` | | `{ perYear, ratingHistogram, topGenres, total }` | — |

Aturan validasi (`VALIDATION_FAILED`, `details.fields`): `rating` null atau bilangan bulat 1–10; `status` salah satu dari tiga nilai; `watchedOn` tanggal valid `YYYY-MM-DD` dan tidak di masa depan; `review` ≤ 10.000 karakter; `spoiler` dipaksa `false` bila `review` kosong.

### `anilist`

| Fungsi | Masukan | Keluaran | Error |
|---|---|---|---|
| `search(query, { page=1, limit=20 })` | teks ≥ 2 huruf | `Page<AnimeSnapshot> & { hasNextPage }` (`total`/`totalPages` dari `pageInfo`, hanya perkiraan) | `NETWORK_OFFLINE`, `RATE_LIMITED`, `UPSTREAM_ERROR` |
| `getById(id)` | ID AniList | `AnimeSnapshot` | `ANIME_NOT_FOUND`, + di atas |

Debounce (400 ms) dan pembatalan pencarian lama (`AbortController`) dilakukan di view Cari, bukan di modul.

### `storycard`

| Fungsi | Masukan | Keluaran |
|---|---|---|
| `render(entryView, { theme })` | `theme`: `cover` (warna dari cover) \| `dark` \| `light` | `HTMLCanvasElement` 1080×1920 |
| `toFile(canvas)` | | `File` PNG bernama `anime-diary-<judul-singkat>.png` |

Isi kartu: cover besar, judul (romaji, + inggris bila beda), tahun & format, bintang, ikon hati bila disukai, label "tonton ulang", tanggal tonton, kutipan review ≤ 280 karakter (disembunyikan bila `spoiler`, diganti "Review mengandung spoiler"), tanda kecil "Anime diary". Semua teks berada di area aman (250 px dari atas dan bawah, N9). Cover gagal dimuat → kartu tetap dibuat dengan latar warna cover.

### `share`

| Fungsi | Masukan | Keluaran | Error |
|---|---|---|---|
| `shareFile(file, { title })` | `File` | `'shared'` | `SHARE_UNSUPPORTED`, `SHARE_CANCELLED` |
| `download(file)` | `File` | `'downloaded'` | — |

View memanggil `shareFile`; bila `SHARE_UNSUPPORTED` → `download`. Harus dipanggil langsung dari gestur klik.

### `backup`

| Fungsi | Masukan | Keluaran | Error |
|---|---|---|---|
| `exportAll()` | | `File` JSON `anime-diary-YYYY-MM-DD.json`; mencatat `meta.lastBackupAt` | `STORAGE_FAILED` |
| `inspect(file)` | `File` | `{ schemaVersion, exportedAt, counts: { anime, entries, rankings }, newEntries }` (pratinjau sebelum impor) | `IMPORT_INVALID_FILE`, `IMPORT_UNSUPPORTED_VERSION` |
| `importAll(file, { mode })` | `mode`: `merge` \| `replace` | `{ added, skipped, replaced }` | sama + `VALIDATION_FAILED` |

## C. Format file backup

```json
{
  "format": "anime-diary-backup",
  "schemaVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "2026-12-20T21:30:00+07:00",
  "data": {
    "anime":    [ { "id": 154587, "title": { "romaji": "Sousou no Frieren", "english": "Frieren: Beyond Journey’s End", "native": "葬送のフリーレン" }, "year": 2023, "season": "FALL", "format": "TV", "episodes": 28, "genres": ["Adventure", "Drama", "Fantasy"], "cover": { "medium": "https://s4.anilist.co/...", "large": "https://s4.anilist.co/...", "color": "#bbf1a1" }, "fetchedAt": 1797777000000 } ],
    "entries":  [ { "id": "3f2c…", "animeId": 154587, "rating": 9, "status": "completed", "watchedOn": "2026-12-18", "liked": true, "rewatch": false, "review": "…", "spoiler": false, "createdAt": 1797777000000, "updatedAt": 1797777000000 } ],
    "rankings": []
  }
}
```

Aturan:
- `format` wajib persis `anime-diary-backup`, kalau tidak → `IMPORT_INVALID_FILE`.
- `schemaVersion` lebih besar dari versi app → `IMPORT_UNSUPPORTED_VERSION`; lebih kecil → dimigrasi dengan fungsi migrasi Langkah 4.
- Setiap catatan divalidasi dengan aturan `entries`; catatan tidak valid dilewati dan dilaporkan, bukan menggagalkan seluruh impor. Catatan yang `animeId`-nya tidak ada di `data.anime` juga dilewati.
- `merge`: catatan dengan `id` yang sudah ada dilewati; anime ditimpa bila `fetchedAt` di file lebih baru. `replace`: kosongkan semua store lalu tulis isi file, dalam satu transaksi.
- `exportedAt` ISO 8601 dengan offset lokal; timestamp lain epoch ms.

## D. AniList GraphQL (eksternal)

Endpoint: `POST https://graphql.anilist.co`, `Content-Type: application/json`, tanpa autentikasi.

```graphql
query Search($q: String, $page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { total currentPage lastPage hasNextPage }
    media(search: $q, type: ANIME, sort: SEARCH_MATCH, isAdult: false) {
      id title { romaji english native } seasonYear season format episodes genres
      coverImage { medium large extraLarge color }
    }
  }
}

query ById($id: Int) {
  Media(id: $id, type: ANIME) {
    id title { romaji english native } seasonYear season format episodes genres
    coverImage { medium large extraLarge color }
  }
}
```

Pemetaan ke `AnimeSnapshot`: `seasonYear → year`; `coverImage.medium → cover.medium`; `coverImage.extraLarge ?? large → cover.large`; `coverImage.color → cover.color`; `fetchedAt = Date.now()`.

Penanganan respons:

| Kondisi | Hasil |
|---|---|
| `fetch` gagal / `navigator.onLine === false` | `NETWORK_OFFLINE` |
| HTTP 429 | `RATE_LIMITED`, `details.retryAfterSec` dari header `Retry-After` (default 60) |
| HTTP 404 atau `Media: null` | `ANIME_NOT_FOUND` |
| HTTP 5xx, `errors` di body, atau JSON tak terduga | `UPSTREAM_ERROR` (pesan asli di `details`) |

Catatan (diuji 2026-12-20): `pageInfo.total` dari AniList bukan angka pasti (pencarian "frieren" mengembalikan 5000), jadi UI memakai `hasNextPage` untuk tombol "Muat lagi" dan tidak menampilkan total hasil.

`isAdult: false` menyaring konten dewasa dari hasil pencarian (bisa dijadikan pengaturan nanti).

## Tinjauan konsistensi

Semua kontrak di atas sudah diperiksa ulang: penamaan field camelCase, satu daftar kode error bersama, pagination `page`/`limit` + `total`/`totalPages` di `listDiary` dan `anilist.search`. Penyimpangan satu-satunya dari style guide adalah versioning (file backup, bukan path URL), dengan alasan di atas.

## Komponen berbayar

Tidak ada. AniList gratis tanpa API key. [pricing-estimate.md](pricing-estimate.md) tidak berubah.

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 02:** `entries.update(id, patch, animeSnapshot?)` menerima snapshot anime opsional untuk memperbarui data anime (R8); `entries.remove` memberi `{ undo, expiresAt }` dengan jendela 6 detik (UI 5 detik); ditambah `entries.counts()`, `onChange()`, `invalidate()`. Detail: [log Langkah 02](../implementation/logs/step-02-data-layer-log.md).
- **2026-12-21, Langkah 03:** waktu tunggu 429 dibaca dari `X-RateLimit-Reset` karena `Retry-After` tidak diekspos CORS oleh AniList (fallback 60 detik); hasil pencarian yang rusak dilewati; `getById` memakai memo hasil pencarian 5 menit. Detail: [log Langkah 03](../implementation/logs/step-03-anilist-search-log.md).
- **2026-12-21, Langkah 04:** `filterEntries` menerima `unrated: true` (filter "Tanpa rating"); modul `entries` menambah `getAnime(animeId)` dan `watchedYears()`; diary memuat halaman berikutnya otomatis saat scroll. Detail: [log Langkah 04](../implementation/logs/step-04-entries-diary-log.md).
- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). Nama file kartu `cinescope-<judul>-<tanggal>.png`, file backup `cinescope-YYYY-MM-DD.json`, `format` backup `cinescope-backup`, tanda di kartu "CINESCOPE" (nama lengkap, karena penonton Story tidak mengenal singkatan CS). Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 06 (ulasan panjang):** modul baru `logic/longreview` (validasi, `planSlides`, murni dan dites), `longreviews` (`get`, `has`, `save`), `slides` (render slide, `renderAll`); `share.canShareFiles`/`shareFile` menerima array file dan ada `downloadAll`; `storycard` mengekspor helper gambar bersama. Rute baru `#/catatan/:id/ulasan` dan `#/catatan/:id/ulasan/slide`. `entries.remove` ikut menghapus/memulihkan `longReviews` (R9). Detail: [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 06 (cara tulis per slide):** `logic/longreview` menambah `slideFit`, `sectionsToSlides`, `isShareable`, dan `planSlides` bercabang menurut `mode`; `slides.ready()` memberi pengukur teks untuk penanda baris di editor. Detail: [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 07 (backup):** `exportAll()` hanya membuat file; `lastBackupAt` dicatat lewat `markBackedUp()` setelah file benar-benar dibagikan atau diunduh (bukan saat dibuat), supaya membatalkan menu bagikan tidak dihitung sebagai backup. `inspect` mengembalikan `counts: { anime, entries, longReviews }` (bukan `rankings`, yang baru ada di Langkah 11) plus `newEntries`, `stored`, dan daftar `skipped` beserta alasannya. `importAll` mengembalikan juga `longReviews`. File berisi `data.longReviews`; `data.rankings` ditulis sebagai `[]`. Fungsi tambahan: `getMeta`, `setMeta`, `health`, `requestPersist`, `ensurePersistOnce`; logika murni di `logic/backup.js`. Detail: [log Langkah 07](../implementation/logs/step-07-backup-settings-log.md).
- **2026-12-21, Langkah 10 (statistik):** `stats({ year })` mengembalikan `{ year, total, anime, rated, average, liked, rewatch, status, ratingHistogram, perPeriod, topGenres }`. `perPeriod` berisi per tahun (terbaru dulu) atau 12 bulan bila `year` diisi; `ratingHistogram` 10 kelompok (1 = 1,0–1,9 … 10 = 10,0); `topGenres` maksimal 8, tiap baris membawa `count` dan `average`. Logika murni di `app/js/logic/stats.js`. Detail: [log Langkah 10](../implementation/logs/step-10-stats-log.md).
- **2026-12-21, Langkah 11 (list):** modul `rankings` (nama tetap, di UI disebut List): `list()` (terbaru diubah dulu), `get(id)`, `create({ kind, title })`, `save(id, { title?, kind?, items? })` (validasi, setiap `animeId` harus punya snapshot), `remove(id)` → `{ expiresAt, undo }`; galat baru `RANKING_NOT_FOUND`. `entries.rankCandidates()` memberi anime di koleksi dengan rating tontonan terakhir. Backup: `data.rankings` kini diisi; `inspect` menghitung `counts.rankings`; Gabungkan menambah list yang id-nya belum ada. `listDiary` menerima filter `format`; `entries.watchedFormats()` memberi format yang ada di koleksi. Detail: [log Langkah 11](../implementation/logs/step-11-rankings-log.md).
- **2026-12-21, Langkah 12 (model judul umum):** modul `entries` memakai nama judul: `listByTitle(titleId)` → `{ work, entries, avgRating }`, `getTitle`, `countsByTitle`, `checkDuplicate(titleId, …)`, `watchedKinds()`, `counts()` → `{ titles, entries }`; record dari `get`/`listDiary` membawa `work` (dulu `anime`). `create(input, workRaw)` memvalidasi dengan `normalizeTitle`. Galat baru `TITLE_NOT_FOUND`. `stats()` mengembalikan `titles` (dulu `anime`). Backup skema 5 berisi `data.titles`; impor menerima skema 1–5. Rute `#/judul/:titleId` dan `#/catatan/baru/:titleId`; alamat lama `#/anime/:id` tetap dibuka. Logika murni baru `logic/titles.js` dan `logic/migrate.js`. Detail: [log Langkah 12](../implementation/logs/step-12-titles-model-log.md).
- **2026-12-21, Langkah 13 (film dan series):** modul `tmdb`: `searchMovies`, `searchShows` (hasil berupa ringkasan series), `getMovie`, `getShow`, `getSeason`, `test`; galat `TMDB_NO_TOKEN`, `TMDB_TOKEN_INVALID`. Modul `sources.loadTitle(titleId)`. `entries`: `stageTitle`, `manualTitleId`, `updateTitle` (hanya judul manual), `stats({ year, kind })` → `byKind`; `listDiary` menerima filter `kind`. Rute baru: `#/series/:showId`, `#/judul/baru/:jenis`, `#/judul/manual:<uuid>/ubah`. Parameter TMDB `language=en-US` (genre sebahasa dengan AniList). Detail: [log Langkah 13](../implementation/logs/step-13-film-series-log.md).
- **2026-12-21, Langkah 14 (pemain dan kru):** `anilist.getCredits(id)` (query `Credits`), `tmdb.getMovieCredits(id)`, `tmdb.getSeasonCredits(showId, n)` (`/tv/{id}/season/{n}/credits` + `created_by` dari data series). Modul `credits`: `load(titleId, { onUpdate })` → `ok | offline | noToken | error | none`, `count()`, `clearAll()`. 404 dari sumber ditampilkan sebagai "belum ada data". Detail: [log Langkah 14](../implementation/logs/step-14-credits-log.md).
- **2026-12-22, cara menonton series:** `EntryInput` menerima `watchMode?: 'binge' | 'live' | null`. `create`, `update`, dan impor backup mengosongkannya bila judulnya bukan series (`watchModeFor` di `logic/rules.js`). Nilai tak dikenal di file backup dibaca sebagai null, catatannya tetap diimpor.
- **2026-12-26, ulasan panjang di kartu Story:** kutipan review di kartu sampai 12 baris (dulu 5 baris / 280 karakter). Lebih dari 5 baris memakai tata letak samping: sampul kecil dengan judul, info, dan rating di sebelahnya, ulasan selebar kartu di bawahnya. Mulai 10 baris ukuran huruf ulasan 38 px (dari 42 px). `QUOTE_MAX` menjadi 1.000 karakter; batas baris yang memotong.
- **2026-12-26, Langkah 15 (blog publik):** modul `blog`: `test(token, repo)`, `publish(entry)`, `unpublish(id)`, `stateOf(entry)` → `null | { url, publishedAt, changed }`, `published()`. Logika murni di `logic/blog.js`. Galat baru `BLOG_NOT_SET`, `BLOG_TOKEN_INVALID`, `BLOG_REPO_UNUSABLE`. Data blog: `reviews.json` (`format: cinescope-blog`, `version: 1`). Rencana: [Langkah 15](../implementation/step-15-blog.md).
- **2026-12-26, Langkah 16 (data blog):** modul `blog`: `connect(token, repo)`, `disconnect()`, `refresh()`, `publish(entry)`, `unpublish(id)`, `publishList(list)`, `unpublishList(id)`, `stateOf(entry)` → `null | { url, publishedAt, changed, hidden }`, `listState(id)`, `publishedReviews()`, `publishedLists()`. Data: `cinescope-blog` versi 2 dan `cinescope-lists` versi 1. `candidates()` kini menyertakan `entryId`. Rencana: [Langkah 16](../implementation/step-16-blog-kirim-data.md).
