Status: SEDANG DIKERJAKAN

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

## Pengujian

- 81 tes lulus, cek keamanan lulus.
- Edge headless (profil kosong): database v3 berisi satu catatan dibuka app versi baru → versi 4, catatan tetap ada. Buat Top 10, tambah 5 anime lewat pemilih (termasuk dengan pencarian), naikkan dengan tombol, seret posisi 5 ke posisi 1, ganti judul → urutan dan judul tersimpan sama dengan tampilan. Hapus semua catatan anime juara 1 → snapshot tetap, baris menampilkan "Tidak ada di koleksi". Ganti ke Podium 3 dengan konfirmasi → 3 anime. Ekspor → file skema 4 berisi 1 peringkat → impor Ganti semua → peringkat kembali. Hapus peringkat → Urungkan → kembali. Tanpa error konsol.
- Kartu Story dirender untuk Top 10 penuh dengan judul dua baris, Top 6, Podium 3, dan Podium berisi 2 (tempat kosong bergaris putus), di ketiga tema.
