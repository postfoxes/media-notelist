Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 04 — Catatan & diary

## Yang dikerjakan

- `app/js/views/ui.js`: bintang tampil (setengah bintang lewat lebar isian), input bintang (`role="slider"`, ketuk sisi kiri/kanan, panah/Home/End/Delete), toast dengan aksi Urungkan, dialog konfirmasi `<dialog>`, format tanggal `id-ID`, label status.
- `app/js/views/editor.js`: satu form untuk tambah & ubah. Tonton ulang otomatis bila anime sudah pernah dicatat (R2), peringatan tanggal ganda (R3), spoiler hanya aktif bila review berisi, pesan validasi per isian, fallback ke snapshot tersimpan saat offline, refresh snapshot > 30 hari diam-diam (R8).
- `app/js/views/detail.js`: detail catatan (hero berwarna cover, spoiler tersamar sampai diketuk, Ubah/Hapus/Kartu Story, hapus → konfirmasi → toast Urungkan, R6) dan halaman anime (rata-rata, semua catatan, "Catat lagi").
- `app/js/views/diary.js`: grup per bulan, 100 per halaman dengan muat otomatis (IntersectionObserver) + tombol "Muat lagi", filter judul/status/rating/tahun/disukai, filter & posisi scroll bertahan saat kembali, empty state.
- `entries.getAnime()`, `entries.watchedYears()`; filter `unrated` di `rules.filterEntries` (+ tes).
- `dom.icon`: ikon star, heart, rewatch, review, edit, trash, share, plus, filter, close, external.
- CSS: komponen form, bintang, detail, diary, toast, dialog; `[hidden]` selalu menang.
- Diuji di browser (375×812 gelap, 1200×800 terang): simpan, validasi tanggal masa depan, R2/R3, ubah (spoiler lepas saat review dikosongkan), halaman anime, hapus + urungkan, semua filter.

## Commit

- `77bc72d` — Langkah 04: editor catatan, detail, halaman anime, dan diary

## Perubahan keputusan dari desain

- **Filter "Tanpa rating"** ditambahkan ke `filterEntries` sebagai `unrated: true`. Desain 05 hanya menyebut `ratingMin/ratingMax`; catatan tanpa rating (R1) perlu bisa dicari.
- **Fungsi baca tambahan di modul `entries`**: `getAnime(animeId)` (editor offline untuk anime yang sudah ada) dan `watchedYears()` (pilihan filter tahun).
- **Pagination diary**: tetap 100 per halaman, tetapi halaman berikutnya dimuat otomatis saat scroll mendekati bawah (tombol "Muat lagi" tetap ada sebagai cadangan).
- **Konfirmasi hapus memakai `<dialog>`** di dalam halaman, bukan `window.confirm`, supaya tampilannya sama dan andal di PWA terpasang.

Catatan revisi ditambahkan ke `docs/design/05-api-design.md`.
