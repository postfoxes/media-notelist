Status: SELESAI (dikonfirmasi user 2026-12-21)

# Langkah 07 — Backup & pengaturan

## Cakupan
- `backup.exportAll`, `inspect`, `importAll` (merge/replace) untuk semua store, termasuk `longReviews` (Langkah 06), validasi aman (S3), batas 50 MB.
- Pengaturan: ekspor/impor dengan pratinjau, kesehatan (versi, jumlah, penyimpanan, persist, backup terakhir), log 50 error + Salin, pengingat backup 30 hari, `navigator.storage.persist()`.

## Selesai bila
Uji pemulihan: ekspor → hapus data situs → impor → data identik; file jahat ditolak/dilewati sesuai aturan.

## Hasil implementasi

- `app/js/logic/backup.js` (murni, 10 tes): format file, `parseBackup` (validasi + migrasi file v1), `planMerge`, `needsBackupReminder`.
- `app/js/backup.js`: `exportAll`, `markBackedUp`, `inspect`, `importAll` (merge/replace dalam satu transaksi), meta, `health`, `requestPersist`, `ensurePersistOnce`.
- `app/js/errorlog.js`: log 50 error di localStorage + handler global.
- `app/js/views/settings.js`: Backup, Pulihkan dari backup (pratinjau, Gabungkan, Ganti semua dengan konfirmasi), Kesehatan, Laporan error. `views/banner.js`: pengingat di Diary.
- Panel "Alat pengembang" dihapus. File uji sintetis di `scripts/manual-test/fixtures/`.
- Diuji di browser: ekspor → hapus database → impor → ekspor ulang identik; file jahat (`__proto__`, HTML di judul/review, URL cover asing, rating 500, status salah, anime hilang) hanya meloloskan 1 catatan yang valid; versi lebih baru dan file bukan backup ditolak; Ganti semua lewat dialog konfirmasi; banner muncul dan Nanti menundanya.
