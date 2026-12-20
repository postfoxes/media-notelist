Status: SELESAI (dikonfirmasi user 2026-12-21)

# Langkah 02 — Lapisan data

## Cakupan
- `AppError` + daftar kode error (Langkah 5).
- `store`: buka IndexedDB `anime-diary` v1, migrasi berurutan, helper transaksi.
- `entries`: validasi (R1–R5), `create`/`update`/`remove`+undo/`get`/`listDiary` (page/limit/filter)/`listByAnime`/`checkDuplicate`; R2 tonton ulang otomatis, R7 hapus anime yatim.
- Logika murni (validasi, filter, urut, pagination) dipisah agar bisa dites di Node.
- Halaman debug sementara di Pengaturan untuk menambah catatan contoh (dihapus di Langkah 06).

## Selesai bila
Tes unit lulus; di browser, catatan contoh tersimpan, tetap ada setelah reload, dan terlihat di DevTools → IndexedDB.
