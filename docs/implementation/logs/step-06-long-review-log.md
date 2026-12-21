Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 06 — Ulasan Panjang (carousel TikTok)

Fitur baru yang diminta user setelah Langkah 05; rancangan di [step-06-long-review.md](../step-06-long-review.md) disetujui user sebelum dikerjakan.

## Yang dikerjakan

- **Data:** store `longReviews` (skema v3, `keyPath: 'entryId'`), terpisah dari cache diary. `entries.remove` menghapus ulasan panjang dalam transaksi yang sama dan Urungkan memulihkannya (R9). Simpan otomatis 800 ms setelah berhenti mengetik; ulasan tanpa isi dihapus (R10).
- **`app/js/logic/longreview.js`** (murni, 14 tes): `validateLongReview`, `isEmptyLongReview`, `bodyLines`, `paginateLines`, `planSlides` (dua mode), `slideFit`, `sectionsToSlides`, `isShareable`, `slideFileName`.
- **`app/js/longreviews.js`:** `get`, `has`, `save`.
- **`app/js/slides.js`:** render slide 1080×1920 (pembuka, bagian/lanjutan, kutipan, peringatan spoiler, penutup) dengan area aman TikTok (atas 220, bawah 500, kanan 160 px), tiga tema, `renderAll` ke PNG bernomor, `ready()` untuk pengukur teks.
- **Editor `#/catatan/:id/ulasan`:** pilihan cara menulis **Per bagian** (judul, isi, rating aspek, spoiler, naik/turun/hapus dengan Urungkan) atau **Per slide** (satu kartu = satu slide, penanda baris, pratinjau kecil); pembuka, kutipan, status "Tersimpan", jumlah slide.
- **Pratinjau `#/catatan/:id/ulasan/slide`:** strip slide yang bisa digeser, tampil satu per satu, pilih tema, Bagikan semua file sekaligus atau Unduh semua; diblokir bila > 20 slide atau ada slide kepenuhan.
- `share` menerima banyak file + `downloadAll`; `storycard` mengekspor helper gambar; tombol "Ulasan panjang"/"Lanjut menulis" di detail; ikon `up`, `down`, `slides`.
- Diagram arsitektur dan skema database diperbarui dan dirender ulang; versi 0.6.0.
- Revisi kecil dari user di akhir: judul anime yang sangat panjang di hero detail/halaman anime dipotong (line-clamp) agar tidak lebih tinggi dari cover, judul lengkap lewat tooltip.

## Commit

- `2cd441d` — Langkah 05: log dan catatan revisi; rancangan Langkah 06
- `ebe1c4c` — Langkah 06: ulasan panjang dan carousel slide TikTok
- `2f4e5b6` — Langkah 06: cara tulis per slide untuk ulasan panjang
- `5906ec5` — Langkah 06: potong judul panjang setinggi cover

## Masalah yang ditemui

- **Render slide lambat di pane browser tersembunyi:** `canvas.toBlob` tertahan ± 1 detik per slide (PNG maupun JPEG sama), sedangkan menggambar hanya 1–2 ms. Saat pane terlihat, 4 slide selesai ± 1,2 detik. Penanganan: slide ditampilkan satu per satu begitu siap, render dibatalkan bila tema diganti. Kecepatan di HP asli belum diukur.
- **Teks sulit dibaca di tema warna cover** pada slide teks panjang (cover terang). Selubung latar dinaikkan dari 0,66 (kartu Story) ke 0,86 khusus slide.
- **Pratinjau editor memakai satu kanvas bersama:** pembaruan pratinjau dijalankan berurutan (rantai promise) supaya gambar slide tidak tertukar.
- **Judul hero berulang hitung ulang:** pemotongan judul mengubah tinggi elemen; ResizeObserver hanya menghitung ulang saat lebar berubah.

## Perubahan keputusan dari rancangan

- **Cara tulis Per slide** (permintaan user saat tinjauan): field `mode`, `slides[]` (≤ 16, isi ≤ 1.500 karakter), kapasitas 17 baris (14 bila berjudul), slide kepenuhan ditandai dan tidak dipotong diam-diam, peringatan spoiler tepat sebelum slide spoiler pertama tanpa mengubah urutan. Kedua versi disimpan; tanpa migrasi (record lama tanpa `mode` = `sections`). Rating aspek hanya di Per bagian.
- **Selubung latar lebih gelap** untuk slide (lihat di atas).
- **Pratinjau bertahap** dan pembatalan render saat tema diganti (rancangan hanya menyebut "slide yang terlihat lebih dulu").
- **Judul hero dipotong** setinggi cover (revisi user; bukan bagian rancangan).

Catatan revisi ditambahkan ke desain 01, 04, 05, 06, 11 dan rencana Langkah 06.

## Belum bisa diuji

- Membagikan banyak gambar langsung ke TikTok dari menu bagikan HP; diuji setelah HTTPS di Langkah 09. Jalur Unduh semua → unggah dari galeri sudah berfungsi.
