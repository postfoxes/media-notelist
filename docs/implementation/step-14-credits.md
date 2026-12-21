Status: SELESAI DIKERJAKAN, menunggu konfirmasi user (2026-12-21)

# Langkah 14 — Pemain dan kru di halaman catatan

Revisi dari user (2026-12-21) saat meninjau rancangan film dan TV series: informasi **kru dan pemain** tampil di halaman catatan, di bawah tombol Kartu Story / Ulasan panjang / Ubah / Hapus. Berlaku untuk anime, film, dan musim series. Dikerjakan setelah [Langkah 12](step-12-titles-model.md) dan [Langkah 13](step-13-film-series.md), karena memakai kunci judul (`titleId`) dan klien TMDB dari kedua langkah itu.

## Isi bagian "Pemain & kru"

| Jenis | Pemain / karakter | Kru |
|---|---|---|
| Anime (AniList) | Karakter: gambar, nama, peran (Utama / Pendukung), dan pengisi suara Jepang (nama + foto). Karakter utama dulu. | Studio; Sutradara, Komposisi seri, Naskah, Musik, Desain karakter, karya asli (bila ada) |
| Film (TMDB) | Pemain: foto, nama aktor, nama karakter, sesuai urutan kredit | Sutradara, Penulis (Screenplay / Writer), Musik, Sinematografi, Produser |
| Musim series (TMDB) | Pemain musim itu (kredit per musim) | Pembuat series, lalu kru utama musim itu (Sutradara, Penulis, Musik) |
| Isian manual | Bagian tidak ditampilkan | — |

Tampilan:

- **Pemain**: satu baris kartu yang bisa digeser ke samping (foto potret, nama, peran). Awalnya 12 orang, tombol **Lihat semua** menampilkan sisanya dalam kisi.
- **Kru**: daftar ringkas "Jabatan — Nama, Nama". Satu orang dengan beberapa jabatan ditulis sekali per jabatan.
- Tanpa foto: lingkaran berisi inisial, seperti sampul huruf.
- Nama orang dan karakter hanya teks, tidak menjadi tautan (halaman orang tidak termasuk langkah ini).
- Bagian yang sama juga tampil di halaman judul (`#/judul/<titleId>`).

## Pengambilan dan penyimpanan

- Diambil **saat halaman catatan dibuka**, tidak saat mencatat, supaya mencatat tetap cepat dan bisa offline.
- AniList: satu query GraphQL (`characters` dengan `sort: [ROLE, RELEVANCE]`, maks 25 per halaman, plus `staff` dan `studios(isMain: true)`). TMDB: `/movie/{id}/credits` atau `/tv/{id}/season/{n}/credits`, ditambah `created_by` dari data series.
- Hasil yang sudah dinormalkan disimpan di store baru **`credits`** (`keyPath: 'titleId'`; `cast[]` ≤ 50, `crew[]` ≤ 40, `studios[]`, `fetchedAt`). Store ini dibuat sekaligus di migrasi v5 (Langkah 12), jadi tidak ada migrasi tambahan.
- Data dipakai dari store bila umurnya < 30 hari; lebih tua dari itu dipakai dulu lalu diperbarui di belakang. Offline tanpa data: tulisan "Pemain dan kru tampil saat online."
- `credits` **tidak ikut backup** (bisa diambil ulang) dan dihapus bersama snapshot judulnya (R7). Tombol "Hapus data pemain & kru" di Pengaturan → Kesehatan untuk mengosongkannya.
- Film/series tanpa token TMDB: bagian menampilkan ajakan mengisi token di Pengaturan.

## Keamanan

- Foto dari `s4.anilist.co` dan `image.tmdb.org`, yang sudah diizinkan CSP; tidak ada host baru.
- Semua teks dirender lewat `textContent`; respons dinormalkan (hanya field yang dikenal, panjang nama ≤ 120, URL foto harus dari host yang diizinkan).
- Foto orang di-cache service worker dengan aturan yang sama seperti cover.

## Pengujian

- Tes Node: normalisasi kredit AniList dan TMDB (urutan, peran, jabatan digabung, URL asing ditolak, batas jumlah), aturan umur 30 hari.
- Edge headless dengan respons tiruan: halaman catatan anime, film, dan musim series menampilkan pemain dan kru; Lihat semua; offline dengan dan tanpa data tersimpan; catatan manual tanpa bagian ini; hapus catatan terakhir menghapus kreditnya.
- Rilis **2.2.0**.

## Hasil implementasi (2026-12-21)

Rilis 2.2.0. Yang dibuat:

- `app/js/logic/credits.js` (murni, dites di Node): `fromAniListCredits`, `fromTmdbCredits`, `tidyCrew` (satu baris per jabatan dan nama, maks 6 nama per jabatan, maks 40 baris, urutan jabatan tetap), `crewGroups`, `isStale` (30 hari), `isEmpty`. Foto orang hanya diterima dari `s4.anilist.co/file/anilistcdn/(character|staff)/…` dan path TMDB (`w185`). Nama dan peran dipotong 120 karakter.
- `anilist.getCredits(id)`: satu query `Credits` (karakter `sort: [ROLE, RELEVANCE, ID]` maks 25 dengan pengisi suara Jepang, staf maks 50, studio utama). `tmdb.getMovieCredits(id)` dan `tmdb.getSeasonCredits(showId, n)`; data series sekarang menyimpan `createdBy`.
- `app/js/credits.js`: `load(titleId, { onUpdate })` memberi keadaan `ok` / `offline` / `noToken` / `error` / `none` (manual). Data < 30 hari dipakai langsung; lebih tua dipakai dulu lalu diperbarui di belakang. Satu permintaan per judul walau dua halaman memintanya. Rekaman hanya disimpan bila judulnya masih ada di koleksi (R7). Judul yang tidak dikenal sumbernya lagi (404) tampil sebagai "belum ada data", bukan galat.
- `app/js/views/credits.js`: bagian **Pemain & kru** di halaman catatan dan halaman judul. Baris kartu yang bisa digeser (12 dulu, Lihat semua → kisi), daftar kru "Jabatan — Nama, Nama", inisial bila tanpa foto, sumber data di bawah. Semua teks lewat `h()`.
- Pengaturan → Kesehatan: baris "Data pemain & kru" (jumlah judul) dengan tombol Hapus.
- Service worker menyimpan foto orang (`/character/medium/`, `/staff/medium/`, TMDB `w185`) bersama thumbnail cover. Tidak ada host baru di CSP.

Perbedaan dari rencana:

- Studio ditulis sebagai baris pertama daftar kru, tidak terpisah.
- Untuk film, "Karya asli" (Novel, Story, Characters, Comic Book) ikut ditampilkan, karena jabatan ini sering ada di kredit TMDB dan selaras dengan anime.
- Jabatan yang sama untuk orang yang sama (mis. Naskah ep 1-3 dan ep 4-6) digabung jadi satu baris nama.

Hasil uji:

- `npm test`: 104 lulus (baru `tests/credits.test.mjs`: pemetaan AniList dan TMDB, foto asing ditolak, jabatan digabung, batas jumlah, aturan 30 hari, query yang dikirim klien).
- Edge headless dengan respons AniList dan TMDB tiruan: film tanpa token menampilkan ajakan isi token; anime 12 kartu lalu Lihat semua (18) jadi kisi; film dan musim series menampilkan pemain dan kru yang benar; halaman judul memakai data tersimpan; catatan manual tanpa bagian ini; offline dengan data tersimpan tetap tampil, tanpa data menampilkan "Pemain dan kru tampil saat online."; data berumur lebih dari 30 hari diperbarui sendiri; file backup tanpa data pemain; hapus catatan terakhir sebuah judul ikut menghapus kreditnya; tanpa error konsol.
- Uji ulang film/series, kartu, statistik, dan List: tanpa error selain 404 dari respons tiruan.
- Skrip uji manual: `scripts/manual-test/step-14.ps1`.
