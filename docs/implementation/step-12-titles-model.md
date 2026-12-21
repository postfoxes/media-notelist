Status: SELESAI DIKERJAKAN, menunggu konfirmasi user (2026-12-21)

# Langkah 12 — Model "judul" umum dan migrasi skema v5

Bagian pertama dari fitur baru **F16 Film dan TV series** yang diminta user setelah Langkah 11 (2026-12-21). Langkah ini belum menambah pencarian film/series. Isinya menyiapkan data supaya satu koleksi bisa berisi anime, film, dan musim TV series, tanpa kehilangan data yang sudah ada. Pencarian, input manual, dan tampilan baru ada di [Langkah 13](step-13-film-series.md).

Keputusan user:

- Sumber data film dan series: **TMDB, dengan input manual** bila judul tidak ketemu atau belum ada API key. Anime tetap dari AniList.
- TV series dicatat **per musim**: tiap musim punya catatan dan rating sendiri, mis. "Severance · Musim 2".

## Kenapa model data harus berubah

Sekarang setiap judul disimpan di store `anime` dengan kunci **ID AniList** (angka). ID TMDB juga angka, dan film serta series TMDB punya deret ID sendiri. Kalau semuanya dipakai sebagai kunci, ID bisa bentrok (anime 1399 ≠ series 1399). Musim series juga butuh kunci sendiri. Kunci baru berupa teks dengan awalan sumber:

| Jenis | Kunci (`id`) | Contoh |
|---|---|---|
| Anime (AniList) | `anilist:<id>` | `anilist:154587` |
| Film (TMDB) | `tmdb-movie:<id>` | `tmdb-movie:550` |
| Musim series (TMDB) | `tmdb-tv:<id>:<musim>` | `tmdb-tv:95396:2` |
| Isian manual | `manual:<uuid>` | `manual:3f2a…` |

Opsi lain yang dipertimbangkan:

- **Angka dengan rentang berbeda per sumber** (mis. film = 1.000.000.000 + id): tidak perlu ganti tipe kunci, tapi aturannya tersembunyi, mudah salah, dan tidak cocok untuk musim series atau isian manual. Ditolak.
- **Store terpisah per jenis** (`anime`, `films`, `seasons`): diary, list, dan statistik harus menggabungkan tiga store di setiap query, dan catatan butuh dua field (jenis + id). Ditolak.

## Data (IndexedDB skema v5)

### Store `titles` (pengganti `anime`), keyPath `id`

| Field | Tipe | Keterangan |
|---|---|---|
| `id` | string | kunci di atas |
| `kind` | `'anime'\|'film'\|'series'` | jenis yang tampil di app |
| `source` | `'anilist'\|'tmdb'\|'manual'` | asal data |
| `sourceId` | number \| null | ID di AniList/TMDB; `null` untuk manual |
| `title` | `{ main, english, native }` | `main` wajib (anime: romaji; TMDB: judul berbahasa Indonesia bila ada, jika tidak judul Inggris); `english`, `native` (judul asli) boleh `null` |
| `seasonNumber` | number \| null | hanya musim series |
| `year` | number \| null | anime: tahun tayang; film: tahun rilis; musim: tahun musim itu mulai tayang |
| `season` | string \| null | musim tayang anime (`WINTER`…), seperti sekarang |
| `format` | string \| null | anime: `TV`, `MOVIE`, `OVA`, …; film: `MOVIE`; series: `TV` |
| `episodes` | number \| null | anime dan musim series |
| `genres` | string[] | |
| `cover` | `{ medium, large, color }` | URL boleh `null` (isian manual memakai sampul huruf seperti sekarang) |
| `fetchedAt` | number | |

### Perubahan store lain

- `entries`: field `animeId` (angka) menjadi **`titleId`** (teks). Index `byAnime` diganti `byTitle`.
- `rankings` (List): `items[]` berisi `titleId` (teks). Jumlah tetap bebas.
- `longReviews`, `meta`: tidak berubah.
- Store baru **`credits`** (`keyPath: 'titleId'`), kosong, untuk data pemain dan kru dari [Langkah 14](step-14-credits.md). Dibuat sekarang supaya Langkah 14 tidak butuh migrasi lagi. Tidak ikut backup.
- Aturan bisnis tetap; R7 berlaku untuk `titles` (snapshot dihapus bila tidak dipakai catatan maupun list).

### Migrasi v4 → v5

Dalam satu transaksi `versionchange` (batal seluruhnya bila ada yang gagal):

1. buat store `titles`, salin tiap anime sebagai `anilist:<id>` dengan `kind: 'anime'`, `source: 'anilist'`, `title.main` = romaji;
2. tulis ulang setiap catatan: `animeId` → `titleId`; ganti index `byAnime` dengan `byTitle`;
3. tulis ulang `items` setiap list;
4. hapus store `anime`.
5. buat store kosong `credits`.

Logika konversi ditulis sebagai fungsi murni (`logic/migrate.js`) dan dipakai juga oleh impor backup lama, sehingga bisa diuji di Node.

### Tawaran backup sebelum migrasi (desain 07 K3)

Ini migrasi pertama yang **mengubah** data, jadi K3 dibuat sekarang. Saat app dibuka dan database masih v4 serta berisi catatan, muncul layar "Pembaruan data" **sebelum** migrasi berjalan:

- **Unduh backup dulu**: membaca data v4 apa adanya dan menyimpan file backup biasa (skema 4) yang bisa diimpor app versi baru;
- **Lanjutkan**: menjalankan migrasi lalu membuka Diary.

Database kosong atau baru langsung dimigrasi tanpa layar ini.

## Backup (format skema 5)

- File berisi `data.titles` (bukan `data.anime`); catatan memakai `titleId`; list memakai `titleId`.
- Impor menerima file skema 1–5. File skema 1–4 dikonversi dengan fungsi yang sama dengan migrasi.
- Validasi `titles` seperti `normalizeAnime` sekarang: hanya field yang dikenal, panjang teks dibatasi, URL cover harus `https` dari host yang diizinkan (`s4.anilist.co`, `image.tmdb.org`), `kind`/`source` dari daftar tetap, dan format kunci harus cocok dengan `source`.

## Kode yang ikut berubah

Penggantian nama di seluruh app: `anime` → `titles`, `animeId` → `titleId`, `getAnime` → `getTitle`, `title.romaji` → `title.main`. Rute halaman judul `#/anime/<id>` menjadi `#/judul/<titleId>`; alamat lama tetap dibuka. Rute catatan baru menerima `titleId`. Tidak ada perubahan tampilan di langkah ini selain layar "Pembaruan data".

## Pengujian

- Tes Node: konversi v4 → v5 (anime, catatan, list, ulasan panjang tetap terhubung), impor file skema 1–4 ke model baru, validasi `titles` (kunci tidak cocok dengan sumber, host cover asing, `kind` tidak dikenal), tes lama diperbarui.
- Edge headless: database v4 dengan catatan, ulasan panjang, dan list dibuka app baru → layar Pembaruan data → Unduh backup (file skema 4 valid) → Lanjutkan → semua data tampil sama; impor file backup 1.3.x ke app baru; 5.000 catatan uji tetap memenuhi target waktu buka diary.
- Rilis **2.0.0** (format data dan backup berubah).

## Hasil implementasi (2026-12-21)

Rilis 2.0.0. Yang dibuat:

- `app/js/logic/titles.js`: format kunci (`parseTitleId`, `isTitleId`, `TITLE_ID_PATTERN` dipakai router), `normalizeTitle` (validasi S3 per sumber, host cover per sumber), `fromAniList`, `displayTitle` (judul + "Musim n" untuk series), `sourceLink` (tautan AniList/TMDB di halaman judul).
- `app/js/logic/migrate.js`: `animeToTitle`, `entryToV5`, `rankingToV5`. Dipakai migrasi IndexedDB (`store.js`) dan impor file lama (`logic/backup.js`), jadi satu kode yang dites.
- `app/js/upgrade.js` dan layar **Pembaruan data** di `main.js`: dicek sebelum database dibuka di versi baru. Database dibuka tanpa nomor versi; bila belum ada, pembuatan dibatalkan supaya tidak muncul database kosong. Layar hanya muncul bila versi tersimpan < 5 dan ada catatan. "Unduh backup dulu" menulis file skema 4 dari isi mentah; "Lanjutkan" menjalankan migrasi sambil menampilkan "Mengubah data…". Tab navigasi disembunyikan selama layar ini.
- Semua view, kartu Story, slide, kartu list, statistik, backup, dan router memakai `titleId`, `e.work`, dan `title.main`. Tulisan di halaman List memakai "judul". Teks pencarian tetap "anime" karena pencarian film/series baru ada di Langkah 13.

Perbedaan dari rencana:

- Snapshot anime v4 yang tidak lolos validasi baru tidak menggagalkan migrasi: kuncinya tetap dipakai dengan judul seadanya ("Anime #id" bila kosong), supaya catatannya tidak terlepas. Alasannya: satu snapshot rusak tidak boleh menahan seluruh upgrade.
- Ditambah `tests/syntax.test.mjs` yang mem-parse semua modul `app/`. Alasannya: satu salah sisip `import` di `views/longreview.js` lolos tes unit (modul itu tidak diimpor tes) dan baru ketahuan di browser.
- Memo pencarian AniList sekarang dikunci dengan id angka AniList (`sourceId`), bukan kunci judul, karena `getById` dipanggil dengan id angka.

Hasil uji:

- `npm test`: 89 lulus (termasuk `tests/titles.test.mjs` baru dan tes backup untuk file skema 3, 4, 5).
- Edge headless, database v4 (2 anime, satu snapshot rusak, 3 catatan, 1 ulasan panjang, 1 list): layar muncul, database tetap v4 sebelum dipilih; file `cinescope-2026-12-21-sebelum-v5.json` skema 4 berisi 2/3/1/1 data; setelah Lanjutkan database v5 dengan store `titles` dan `credits`, index `byTitle`, 3 catatan dan urutan list tetap; `#/anime/7` membuka halaman judul; dibuka lagi tanpa layar; file skema 4 tadi bisa diimpor balik; instalasi baru tidak melihat layar.
- 5.000 catatan / 4.000 anime: migrasi sampai Diary tampil ±4,2 detik (sekali saja).
- Uji ulang List, filter format, statistik, kartu Story, editor, ulasan panjang: tanpa error konsol.
- Skrip uji manual: `scripts/manual-test/step-12.ps1` (menyalakan 1.3.1 lalu 2.0.0 di port 5180 supaya migrasi diuji dari data sungguhan).
