Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 11 — List (awalnya Peringkat ala Podiums)

## Yang dikerjakan

- **Skema v4** (`store.js`): store `rankings` (`keyPath: 'id'`). Migrasi v3→v4 hanya membuat store kosong.
- **`app/js/logic/ranking.js`**: validasi list (judul ≤ 60, anime unik, jenis `ranked` | `plain`, maksimal 1.000 anime sebagai pengaman data rusak), `moveItem`, `removedIds`, `candidates`, `normalizeKind` untuk jenis lama, nama file kartu. Diuji `tests/ranking.test.mjs` (6 tes).
- **`app/js/rankings.js`**: `list`, `get`, `create`, `save` (simpan otomatis, urutan tulis dijaga), `remove` dengan Urungkan. Snapshot anime yang tidak lagi dipakai catatan maupun list dihapus (R7). `entries.remove` tidak menghapus snapshot anime yang masih ada di list.
- **Backup**: file berisi `data.rankings`; impor memvalidasi tiap list, membuang posisi yang animenya tidak ada di file, dan menyimpan anime yang hanya dipakai list; Gabungkan menambah list yang id-nya belum ada. Pratinjau impor dan Kesehatan menampilkan jumlah list. `tests/backup.test.mjs` +4 tes.
- **Tampilan**: tab **List** (kedua di menu bawah, `#/list`; `#/peringkat` tetap dibuka). Daftar list, editor dengan judul, jenis Berperingkat / Tanpa peringkat, podium 1-2-3 untuk list berperingkat, urutan dengan seret (pointer events, jalan dengan sentuhan) dan tombol ↑ ↓ ✕, pemilih anime dari koleksi dengan pencarian, pengumuman pembaca layar.
- **Kartu Story list** (`rankingcard.js`): list berperingkat berupa podium lalu posisi 4 dan seterusnya sebanyak yang muat, sisanya "+N lainnya"; list tanpa peringkat berupa kisi cover 1–6 kolom yang mengikuti jumlah anime. Tema Warna cover / Gelap / Terang.
- **Perbaikan dari masukan user selama ditinjau:**
  - menu bawah bergeser beberapa piksel di halaman panjang (Pengaturan) karena scrollbar desktop: `html { scrollbar-gutter: stable; }`;
  - fitur Peringkat (Podium 3 / Top 10) diganti menjadi List dengan jumlah anime bebas;
  - filter **Format** (Serial TV, Film, OVA, ONA, …) di Diary; hanya format yang ada di koleksi yang ditampilkan.
- Rilis 1.2.0 → 1.2.1 → 1.3.0 → 1.3.1; skrip uji `scripts/manual-test/step-11.ps1`.

## Commit

- `35a1eae` — Langkah 10: log dan catatan revisi
- `8a77d18` — Langkah 11: peringkat ala Podiums dan kartu Story peringkat
- `f857007` — Langkah 11: perbaiki menu bawah bergeser di halaman panjang
- `7cf0d81` — Langkah 11: peringkat menjadi list dengan jumlah anime bebas
- `b478ac8` — Langkah 11: filter format (Serial TV, Film, dll.) di Diary

## Pengujian

- 82 tes lulus, cek keamanan lulus, cek versi lulus.
- Edge headless (profil kosong):
  - database v3 berisi satu catatan dibuka app baru → versi 4, catatan tetap ada;
  - buat list, tambah 5 anime lewat pemilih (termasuk pencarian), naikkan dengan tombol, seret posisi 5 ke atas → urutan dan judul tersimpan sama dengan tampilan;
  - hapus semua catatan anime nomor 1 → snapshot tetap, baris menampilkan "Tidak ada di koleksi";
  - ganti ke Tanpa peringkat → podium dan nomor hilang, 5 anime tetap; record jenis `top` dari 1.2.0 dibaca dan disimpan sebagai `ranked`;
  - ekspor → file skema 4 berisi 1 list → impor Ganti semua → list kembali; hapus → Urungkan → kembali;
  - filter Format "Film" pada 40 catatan uji → 12 dari 40, sama dengan hitungan langsung dari data;
  - tanpa error konsol.
- Kartu dirender untuk list berperingkat 32, 10, dan 3 anime serta list biasa 2, 9, dan 32 anime di ketiga tema; semua isi di dalam area aman.
- Pusat menu bawah sama di Diary, List, Statistik, dan Pengaturan setelah perbaikan scrollbar.
- Workflow hijau untuk setiap push; URL Pages menampilkan versi 1.3.0 (1.3.1 menunggu push).

## Perubahan keputusan dari rancangan

- **F12 berubah dari "peringkat Top 10 / podium" menjadi "list"** atas permintaan user: list berperingkat atau tanpa peringkat, jumlah anime bebas. Jenis `podium` / `top` dari 1.2.0 dibaca sebagai `ranked` di database dan saat impor, jadi tidak perlu migrasi v5.
- Nama store (`rankings`) dan modul tetap; hanya nama yang terlihat user yang berubah.
- Tawaran ekspor sebelum migrasi (desain 07 K3) tidak dibuat untuk v4: migrasinya hanya menambah store kosong dan berjalan dalam satu transaksi `versionchange` yang batal seluruhnya bila gagal.
- R7 diperluas: snapshot anime dihapus hanya bila tidak dipakai catatan **dan** list.
- `listDiary` menerima filter `format` (desain 05 Q1); label format dipakai bersama oleh Diary dan Cari ("TV" menjadi "Serial TV").

Catatan revisi ditambahkan ke desain 01, 04, 05, dan 07; diagram skema database diperbarui.
