Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 14 — Pemain dan kru

## Yang dikerjakan

- **`app/js/logic/credits.js`** (murni, dites di Node): memetakan respons AniList dan TMDB ke satu bentuk rekaman.
  - Rekaman: `{ titleId, source, cast ≤ 50, crew ≤ 40, studios, fetchedAt }`.
  - Jabatan diterjemahkan ke label Indonesia dengan urutan tetap. Satu baris per pasangan jabatan dan nama, maks 6 nama per jabatan.
  - Foto hanya dari `s4.anilist.co/file/anilistcdn/(character|staff)/…` dan path profil TMDB (`w185`). Nama dan peran maks 120 karakter.
  - Aturan umur 30 hari (`isStale`).
- **Klien**:
  - `anilist.getCredits(id)`: query `Credits` (karakter urut peran dengan pengisi suara Jepang, staf, studio utama).
  - `tmdb.getMovieCredits(id)` dan `tmdb.getSeasonCredits(showId, n)`. Data series kini menyimpan `createdBy` untuk baris Pembuat.
- **`app/js/credits.js`**: `load(titleId, { onUpdate })`.
  - Mengambil saat halaman dibuka; menyimpan di store `credits` hanya bila judulnya masih ada (R7).
  - Data berumur ≥ 30 hari dipakai dulu, lalu diperbarui di belakang.
  - Satu permintaan per judul.
  - Keadaan yang mungkin: offline, tanpa token TMDB, galat dengan Coba lagi. 404 tampil sebagai "belum ada data".
- **Tampilan** `views/credits.js`: bagian Pemain & kru di halaman catatan dan halaman judul.
  - 12 kartu yang bisa digeser; Lihat semua mengubahnya jadi kisi.
  - Daftar kru per jabatan, dengan studio di baris pertama.
  - Inisial bila tanpa foto; sumber data ditulis di bawah.
- **Pengaturan → Kesehatan**: baris "Data pemain & kru" dengan tombol Hapus. `backup.health()` menghitung store `credits`.
- **Service worker** menyimpan foto orang bersama thumbnail cover (batas 2.000).
- Rilis 2.2.0; skrip uji `scripts/manual-test/step-14.ps1`.

## Commit

- `fe81648` — Langkah 14: pemain dan kru di halaman catatan dan judul (2.2.0)

## Pengujian

- 104 tes lulus (baru: `tests/credits.test.mjs`). Cek keamanan lulus. Cek versi lulus (2.1.0 → 2.2.0).
- Edge headless dengan respons AniList dan TMDB tiruan. Semua skenario lulus, tanpa error konsol:
  - film tanpa token: muncul ajakan isi token;
  - anime: 12 kartu, lalu Lihat semua (18) jadi kisi;
  - film dan musim series: pemain dan kru benar;
  - halaman judul memakai data tersimpan;
  - catatan manual tanpa bagian ini;
  - offline: data tersimpan tetap tampil; tanpa data muncul pesan "tampil saat online";
  - data berumur lebih dari 30 hari diperbarui sendiri;
  - file backup tanpa data pemain;
  - hapus catatan terakhir ikut menghapus kredit judulnya.
- Uji ulang film/series, kartu, statistik, dan List: lulus.
- User menjalankan `step-14.ps1` dan mengonfirmasi selesai.

## Perubahan keputusan dari rancangan

- Studio ditulis sebagai baris pertama daftar kru.
- Film juga menampilkan "Karya asli" (Novel, Story, Characters, Comic Book).
- Jabatan yang sama untuk orang yang sama (mis. Naskah per rentang episode) digabung jadi satu nama.
- Judul yang tidak dikenal lagi oleh sumbernya (404) tidak dianggap galat: bagian menulis "Belum ada data pemain dan kru".

Catatan revisi ditambahkan ke desain 01, 04, 05, 07, 08, dan 11; diagram skema database diperbarui.
