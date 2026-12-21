Status: SELESAI DIKERJAKAN, menunggu konfirmasi user (2026-12-21)

# Langkah 13 — Film dan TV series (TMDB dan input manual)

Bagian kedua dari fitur **F16 Film dan TV series**. Dibangun di atas model `titles` dari [Langkah 12](step-12-titles-model.md).

## Sumber data: TMDB

[TMDB](https://www.themoviedb.org/) dipakai untuk mencari film dan series: judul, judul asli, tahun, genre, poster, daftar musim, dan jumlah episode per musim.

- **Gratis** untuk pemakaian pribadi non-komersial, dengan syarat mencantumkan atribusi TMDB. Tidak menambah biaya (lihat estimasi biaya).
- **Butuh API key milikmu sendiri.** Kamu membuat akun TMDB, lalu menyalin *API Read Access Token* dari halaman Settings → API di situs TMDB, dan menempelkannya di Pengaturan app. Key **tidak** ada di repo atau situs; app tidak bisa memakai TMDB tanpa key darimu.
- Panggilan: `GET https://api.themoviedb.org/3/search/movie`, `/3/search/tv`, `/3/tv/{id}` (daftar musim), `/3/movie/{id}` (genre), dengan `language=id-ID` (judul Indonesia bila ada, selain itu judul Inggris) dan `include_adult=false`. Token dikirim di header `Authorization: Bearer …`, bukan di URL, supaya tidak ikut tercatat di riwayat atau log.
- Poster dari `https://image.tmdb.org/t/p/w342…` (daftar) dan `/w780…` (kartu Story).
- Batas rate TMDB jauh di atas pemakaian app (ketik dengan jeda 400 ms, hasil disimpan sementara 5 menit seperti pencarian AniList).
- Respons dinormalkan seperti `normalizeAnime`: hanya field yang dikenal, panjang teks dibatasi, URL poster harus dari `image.tmdb.org`.

## Input manual

Untuk judul yang tidak ada di TMDB, atau bila belum ada API key:

- isian: jenis (Film / Series), judul, tahun (opsional), nomor musim (untuk series), genre (opsional);
- sampul memakai sampul huruf berwarna seperti sekarang;
- judul manual bisa diubah lagi dari halaman judulnya (judul AniList/TMDB tidak bisa diubah karena diperbarui dari sumbernya).

## Series per musim

Memilih series di hasil pencarian membuka daftar musim (poster musim, tahun, jumlah episode). Memilih musim membuka form catatan untuk judul `tmdb-tv:<id>:<musim>`. Musim 0 ("Specials") ditampilkan paling bawah. Judul tampil sebagai "Severance · Musim 2".

## Tampilan

- **Cari**: pilihan Anime / Film / Series di atas kolom cari. Film/Series tanpa key menampilkan cara mengisi key dan tombol **Isi manual**. Di bawah hasil selalu ada tautan "Tidak ketemu? Isi manual".
- **Diary**: filter **Jenis** (Semua / Anime / Film / Series). Filter Format yang ada sekarang menjadi **Format anime** dan hanya tampil saat Jenis Semua atau Anime. Baris catatan menampilkan jenisnya kecil di bawah judul untuk film dan series.
- **Halaman judul**: menampilkan jenis, musim, dan sumber; judul manual bisa diubah.
- **Statistik**: pilihan Jenis (Semua / Anime / Film / Series) di samping pilihan tahun, dan jumlah catatan per jenis.
- **List**: pemilih judul bisa mencari semua jenis dengan saringan jenis; list boleh campur. Kaki kartu Story: "PERINGKAT FILM", "LIST SERIES", dan sejenisnya bila semua isinya satu jenis; "PERINGKAT" atau "LIST" bila campur.
- **Kartu Story catatan dan slide ulasan panjang**: baris info menampilkan jenis, musim, dan tahun ("Series · Musim 2 · 2025").
- **Pengaturan**: bagian **Film & series (TMDB)** berisi kolom token (tersembunyi), Simpan, Uji koneksi, Hapus token, penjelasan bahwa token hanya disimpan di perangkat ini, dan atribusi TMDB ("This product uses the TMDB API but is not endorsed or certified by TMDB.") dengan tautan ke situs TMDB.
- Teks di app yang menyebut "anime" untuk hal umum diganti "judul" (mis. "Cari judul", "Belum ada catatan").

## Keamanan dan privasi

- Token TMDB disimpan di `localStorage` (`cs.tmdbToken`). Tidak ikut backup, tidak dicatat di log error, dan hanya dikirim ke `api.themoviedb.org`.
- Kebijakan konten (CSP): `connect-src` ditambah `https://api.themoviedb.org`, `img-src` ditambah `https://image.tmdb.org`.
- Service worker menyimpan poster `image.tmdb.org` dengan aturan yang sama seperti cover AniList (cache-first, kuota yang sama).
- Isi dari TMDB tetap dirender lewat `textContent` (tidak ada `innerHTML`, dicek `check-security.mjs`).

## Pengujian

- Tes Node: normalisasi respons TMDB (film, series, musim, poster asing ditolak, judul sangat panjang), isian manual, filter Jenis, statistik per jenis, label kaki kartu List.
- Edge headless dengan respons TMDB tiruan (tanpa key sungguhan): cari film → catat → muncul di Diary dengan filter Jenis; cari series → pilih Musim 2 → catat; isi manual tanpa key; list campur dan kartunya; Statistik per jenis; Pengaturan simpan/hapus token; tidak ada token di file backup.
- Uji dengan token TMDB milikmu di HP: cari, catat, bagikan kartu.
- Rilis **2.1.0**.

## Hasil implementasi (2026-12-21)

Rilis 2.1.0. Yang dibuat:

- `app/js/tmdb.js`: `searchMovies`, `searchShows`, `getMovie`, `getShow` (musim urut, Spesial terakhir), `getSeason`, `test` (Uji koneksi lewat `/3/authentication`). Token dikirim hanya di header `Authorization`; satu kali ulang untuk galat jaringan seperti AniList; 401 → `TMDB_TOKEN_INVALID`, tanpa token → `TMDB_NO_TOKEN`. Poster hanya dari path `/xxx.jpg` di `image.tmdb.org` (`w342` daftar, `w780` kartu).
- `app/js/sources.js`: `loadTitle(titleId)` memilih sumber menurut kunci (AniList, TMDB film, TMDB musim, manual) dengan cadangan salinan tersimpan saat offline. Editor memakai ini, termasuk penyegaran snapshot lama (R8) untuk TMDB.
- `app/js/views/titles.js`: halaman **Pilih musim** (`#/series/<id>`), **Isi manual** (`#/judul/baru/<jenis>`), dan **Ubah judul** manual (`#/judul/manual:<uuid>/ubah`). Judul manual baru disimpan di memori (`entries.stageTitle`) dan baru masuk database bersama catatan pertamanya, jadi form yang ditinggal tidak meninggalkan judul yatim (R7).
- Cari: pilihan Anime / Film / Series, pesan token dengan tombol ke Pengaturan dan Isi manual, tautan "Tidak ketemu? Isi manual", atribusi TMDB.
- Diary: filter Jenis (hanya muncul bila koleksi punya lebih dari satu jenis), Format menjadi Format anime, jenis kecil di bawah judul film/series. Statistik: pilihan Jenis dan bagian "Per jenis" (`stats({ year, kind })` → `byKind`). List: saringan jenis di pemilih judul.
- Kartu: `metaLine` dan `listWords` di `logic/card.js`. Judul kartu Story dan slide memakai judul utama; musim pindah ke baris info.
- Pengaturan → Film & series (TMDB): token tersembunyi, Simpan (diuji dulu ke TMDB), Uji koneksi, Hapus token, atribusi TMDB.
- Keamanan: CSP `connect-src` + `api.themoviedb.org`, `image.tmdb.org`; `img-src` + `image.tmdb.org`. Service worker menyimpan poster `w342` cache-first dan `w780` network-first, di cache yang sama dengan cover AniList. Laporan error menyamarkan token (`Bearer …`, `eyJ…`) dan id di rute.

Perbedaan dari rencana:

- TMDB dipanggil dengan `language=en-US`, bukan `id-ID`: nama genre jadi sama bahasanya dengan AniList (Statistik menghitung "Drama" sekali, bukan "Drama" dan "Drama" versi Indonesia), dan judul Indonesia di TMDB jarang ada.
- Isi manual juga boleh untuk anime (pilihan jenis Anime/Film/Series), karena modelnya sama.
- Teks halaman Cari dan Statistik yang umum ("Cari judul") diganti; Pencarian anime tetap menulis "Judul anime".

Hasil uji:

- `npm test`: 99 lulus (baru `tests/tmdb.test.mjs`: pemetaan film/series/musim, poster asing ditolak, token hanya di header, galat 401/404/429/5xx, ulang sekali, memo 5 menit, `metaLine`, `listWords`, penyamaran token; statistik per jenis; rute baru).
- Edge headless dengan respons TMDB tiruan: tanpa token muncul penjelasan; token pendek ditolak, token benar diuji lalu tersimpan; cari film → catat; cari series → Musim 1, Musim 2, Spesial → catat Musim 2; isi manual film → catat → ubah judulnya; Diary filter Jenis Film menampilkan 2 film dan menyembunyikan Format anime; Statistik per jenis (Film 2, Series 1); list campur; kartu Story series "SERIES · MUSIM 2 · 2025 · 10 EPS"; file backup dan laporan error tanpa token; token tidak pernah ada di URL; tanpa error konsol.
- Uji ulang List, filter format, statistik, kartu, dan migrasi v4: tanpa error.
- Skrip uji manual: `scripts/manual-test/step-13.ps1`.
