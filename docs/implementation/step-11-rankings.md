Status: SELESAI (dikonfirmasi user 2026-12-21)

# Langkah 11 — Peringkat ala Podiums (Could)

## Cakupan
Skema v4 (`rankings`; v2 dipakai migrasi rating 1,0–10,0 di Langkah 05, v3 dipakai ulasan panjang di Langkah 06), migrasi + format backup ikut naik, view peringkat (podium 1-2-3, Top N, urut ulang drag/tombol), kartu Story peringkat.

## Hasil implementasi

- **Skema v4** (`store.js`): store `rankings` (`keyPath: 'id'`). Migrasi v3→v4 hanya membuat store kosong. Tawaran ekspor sebelum migrasi (desain 07 K3) tidak dibuat untuk v4: migrasi ini tidak mengubah atau menghapus data lama dan berjalan dalam transaksi `versionchange` yang batal seluruhnya bila gagal.
- **`logic/ranking.js`** (murni, `tests/ranking.test.mjs` 6 tes): `KINDS` (`podium` 3, `top` 10), `validateRanking` (judul ≤ 60, anime unik, maks sesuai jenis), `moveItem`, `changeKind`, `removedIds`, `candidates` (satu per anime, rating tontonan terbaru, terbaik dulu), `rankingFileName`.
- **`rankings.js`**: `list`, `get`, `create`, `save` (simpan otomatis, urutan tulis dijaga), `remove` dengan urungkan. Anime yang keluar dari peringkat dan tidak punya catatan lagi dihapus snapshot-nya (R7).
- **`entries.remove`**: snapshot anime tidak ikut terhapus bila anime masih ada di peringkat (R7). `entries.rankCandidates()` untuk pemilih anime.
- **Backup**: file berisi `data.rankings`; impor memvalidasi tiap peringkat (hanya field yang dikenal, posisi tanpa anime di file dibuang, podium berisi > 3 dipotong ke 3), anime yang hanya dipakai peringkat ikut disimpan; Gabungkan menambah peringkat yang id-nya belum ada. `tests/backup.test.mjs` +4 tes.
- **Tampilan**: tab Peringkat (ikon podium, kedua di menu bawah); daftar peringkat; editor dengan judul, jenis (Top 10 / Podium 3, konfirmasi bila posisi akan hilang), podium 1-2-3, daftar urutan dengan seret (pointer events, jalan dengan sentuhan) dan tombol ↑ ↓ ✕, pemilih anime dari koleksi dengan pencarian; pengumuman pembaca layar untuk setiap perpindahan.
- **Kartu Story peringkat** (`rankingcard.js`): 1080×1920, area aman sama dengan kartu catatan; ukuran podium dan baris menyesuaikan supaya judul dua baris + 10 anime tetap muat.
- Versi 1.2.0.

### Revisi dari user (2026-12-21): peringkat menjadi list

Setelah 1.2.0 dicoba, user meminta fitur Peringkat diganti menjadi **List**: ada list berperingkat dan list tanpa peringkat, dan jumlah anime di dalamnya bebas (tidak lagi 3 atau 10). Rilis 1.3.0:

- `logic/ranking.js`: `KINDS` sekarang `['ranked', 'plain']` (label Berperingkat / Tanpa peringkat). Batas jumlah anime hanya pengaman data rusak (`LIST_MAX` 1000), bukan batas produk. `changeKind` dihapus karena ganti jenis tidak lagi membuang anime. Jenis lama `podium` / `top` dibaca sebagai `ranked` (`normalizeKind`) saat dibaca dari database, saat disimpan, dan saat impor backup, jadi list buatan 1.2.0 dan file backup 1.2.0 tetap jalan tanpa migrasi skema.
- Store IndexedDB tetap bernama `rankings` dan modul tetap `rankings.js`; hanya nama yang terlihat user yang berubah. Mengganti nama store butuh migrasi v5 tanpa manfaat bagi user.
- Tampilan: tab **List** (ikon daftar), alamat `#/list`, `#/list/<id>`, `#/list/<id>/story` (alamat lama `#/peringkat…` tetap dibuka). Tombol "Buat list berperingkat" dan "Buat list biasa". List tanpa peringkat tidak menampilkan podium dan nomor posisi; urutannya tetap bisa diatur. Ganti jenis langsung, tanpa konfirmasi.
- Kartu Story: list berperingkat tetap podium 1-2-3 lalu baris 4 dan seterusnya sebanyak yang muat, dengan baris "+N lainnya" untuk sisanya; label kanan atas `TOP <jumlah>`. List tanpa peringkat digambar sebagai kisi cover yang ukurannya menyesuaikan jumlah (1 sampai 6 kolom), sel terakhir "+N" bila tidak muat; label `<jumlah> ANIME`, kaki "LIST ANIME".
- Tes: `tests/ranking.test.mjs` diperbarui (jumlah bebas, jenis lama), tes backup podium > 3 diganti tes impor jenis lama. 82 tes lulus.

## Pengujian

- 81 tes lulus, cek keamanan lulus.
- Edge headless (profil kosong): database v3 berisi satu catatan dibuka app versi baru → versi 4, catatan tetap ada. Buat Top 10, tambah 5 anime lewat pemilih (termasuk dengan pencarian), naikkan dengan tombol, seret posisi 5 ke posisi 1, ganti judul → urutan dan judul tersimpan sama dengan tampilan. Hapus semua catatan anime juara 1 → snapshot tetap, baris menampilkan "Tidak ada di koleksi". Ganti ke Podium 3 dengan konfirmasi → 3 anime. Ekspor → file skema 4 berisi 1 peringkat → impor Ganti semua → peringkat kembali. Hapus peringkat → Urungkan → kembali. Tanpa error konsol.
- 1.3.0: alur yang sama diulang dengan jenis baru (berperingkat → tanpa peringkat: podium dan nomor hilang, 5 anime tetap), record jenis `top` dari 1.2.0 dibaca dan disimpan sebagai `ranked`. Kartu dirender untuk list berperingkat 32 anime ("+23 lainnya"), 10 dan 3 anime, serta list biasa 2, 9, dan 32 anime di ketiga tema.
- Kartu Story dirender untuk Top 10 penuh dengan judul dua baris, Top 6, Podium 3, dan Podium berisi 2 (tempat kosong bergaris putus), di ketiga tema.
