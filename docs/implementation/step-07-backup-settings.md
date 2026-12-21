Status: SEDANG DIKERJAKAN

# Langkah 07 — Backup & pengaturan

## Cakupan
- `backup.exportAll`, `inspect`, `importAll` (merge/replace) untuk semua store, termasuk `longReviews` (Langkah 06), validasi aman (S3), batas 50 MB.
- Pengaturan: ekspor/impor dengan pratinjau, kesehatan (versi, jumlah, penyimpanan, persist, backup terakhir), log 50 error + Salin, pengingat backup 30 hari, `navigator.storage.persist()`.

## Selesai bila
Uji pemulihan: ekspor → hapus data situs → impor → data identik; file jahat ditolak/dilewati sesuai aturan.
