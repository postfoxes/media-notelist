Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 07 — Backup & pengaturan

## Yang dikerjakan

- **`app/js/logic/backup.js`** (murni, 10 tes): format `cinescope-backup`, `buildBackup`, `parseBackup` (validasi aman S3 + migrasi file v1: rating ×10), `planMerge`, `needsBackupReminder`, `backupFileName`, `localIso`.
- **`app/js/backup.js`:** `exportAll`, `markBackedUp`, `inspect`, `importAll` (merge/replace dalam satu transaksi), `getMeta`/`setMeta`, `health`, `requestPersist`, `ensurePersistOnce`.
- **`app/js/errorlog.js`:** 50 error terakhir di localStorage (kode, pesan teknis, rute tanpa id, versi) + handler `error`/`unhandledrejection`; dipakai juga di simpan catatan, simpan ulasan panjang, dan Pengaturan.
- **`app/js/views/settings.js`:** Kartu & slide (nama di kartu), Backup, Pulihkan dari backup (pratinjau, Gabungkan, Ganti semua dengan dialog), Kesehatan, Laporan error (Salin, Hapus log).
- **`app/js/views/banner.js`:** banner Diary untuk pengingat backup (Nanti = 7 hari) dan penyimpanan > 80%.
- **`app/js/prefs.js`:** nama penulis (`cs.author`, bawaan "Miftah Ilman") untuk kartu Story dan slide pembuka/penutup.
- Panel sementara "Alat pengembang" dihapus. File uji sintetis di `scripts/manual-test/fixtures/` (contoh, jahat, versi baru, bukan backup); skrip `scripts/manual-test/step-07.ps1`.
- Versi 0.7.0.

## Commit

- `ef785f2` — Langkah 06: log dan catatan revisi
- `d6d98cf` — Langkah 07: backup, pemulihan, dan halaman Pengaturan
- `02acd14` — Langkah 07: nama penulis di kartu Story dan slide
- `5b9ce8e` — Langkah 07: perbaiki letak catatan revisi nama di kartu

## Pengujian

- Uji pemulihan di browser: ekspor → hapus database → impor (Gabungkan) → ekspor ulang: isi identik (selain `exportedAt`).
- File jahat: `__proto__`, HTML di judul/review, URL cover asing, rating 500, status salah, anime hilang, id berisi HTML → 1 catatan valid masuk, 4 dilewati, prototype tidak tercemar, HTML tampil sebagai teks (dicek user di Diary).
- File versi lebih baru → `IMPORT_UNSUPPORTED_VERSION`; JSON rusak dan bukan backup → `IMPORT_INVALID_FILE`.
- Ganti semua lewat dialog konfirmasi; banner pengingat muncul untuk catatan > 30 hari tanpa backup dan Nanti menundanya.

## Masalah yang ditemui

- `fetch()` ke blob URL unduhan gagal di pane browser saat pengujian; isi file diambil dengan membungkus `URL.createObjectURL`. Tidak memengaruhi app.
- Slide penutup dengan 7–8 rating aspek sudah menimpa baris tanggal sejak Langkah 06; ketahuan saat menambah nama penulis. Baris aspek kini dirapatkan (86 → min 56 px).
- Catatan revisi nama di kartu sempat ditulis ke dokumen yang salah (06), dipindah ke 01.

## Perubahan keputusan dari rancangan

- `lastBackupAt` dicatat setelah file dibagikan/diunduh (`markBackedUp`), bukan saat `exportAll` membuat file.
- `inspect` melaporkan `longReviews` (bukan `rankings`, yang baru ada di Langkah 11) dan daftar data yang dilewati beserta alasannya.
- Pengingat backup juga untuk yang belum pernah backup (30 hari setelah catatan pertama); bisa ditunda 7 hari.
- Banner "penyimpanan tidak permanen" tidak ditampilkan di Diary, hanya status + Minta izin di Pengaturan.
- Tawaran ekspor sebelum migrasi skema ditunda ke migrasi v4 (Langkah 11).
- File impor yang salah tidak dicatat di log error.
- Fitur tambahan atas permintaan user: nama penulis di kartu Story dan slide.

Catatan revisi ditambahkan ke desain 01, 05, 07, 08.
