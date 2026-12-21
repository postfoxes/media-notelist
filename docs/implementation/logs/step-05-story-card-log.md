Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 05 — Kartu Instagram Story

## Yang dikerjakan

- `app/js/logic/card.js` (fungsi murni, dites): ukuran kartu 1080×1920, area aman 250 px atas/bawah, `clipQuote` (≤ 280 karakter), `wrapText` (memangkas kata utuh sebelum menambah "…"), `luminance`/`contrast`, `themeColors` (tema cover menggelapkan warna cover sampai teks putih ≥ 7:1), `cardFileName` (`cinescope-<slug>-<tanggal>.png`).
- `app/js/storycard.js`: kartu Canvas 2D dengan tiga tema (warna cover kabur, gelap, terang), cover dengan fallback inisial, judul huruf lebar (mengecil untuk judul panjang), subjudul Inggris, meta, angka rating besar "6,1 /10", hati, tonton ulang, kutipan review sampai 5 baris, label "REVIEW BERISI SPOILER" bila review spoiler.
- `app/js/share.js`: `canShareFiles`, `shareFile` (Web Share Level 2; batal = bukan error), `download` lewat object URL.
- `app/js/views/story.js`: pratinjau, pilihan tema (tersimpan di `localStorage`), Bagikan (disembunyikan bila perangkat tidak bisa berbagi file) dan Unduh PNG. File disiapkan sebelum tombol ditekan supaya `share()` jalan langsung di dalam klik (aturan gesture Safari).
- Selama tinjauan, atas permintaan user:
  - Nama aplikasi menjadi **Cinescope**, disingkat **CS** di UI; DB IndexedDB `cinescope`.
  - Desain UI baru "layar lebar": layar perak di antara pita hitam (top bar), font Archivo (variabel, subset Latin, 71 KB) menggantikan Inter + Zen Kaku, teks penjelas dipangkas di semua halaman, ikon aplikasi baru.
  - Menu Diary/Cari/Pengaturan menjadi pil ikon mengambang di tengah bawah (tanpa teks), ikon Pengaturan roda gerigi.
  - Kolom cari membulat dengan ikon kaca pembesar.
  - **Skala rating 1,0–10,0 dengan satu desimal** (gaya Podiums) menggantikan 0,5–5 bintang; editor memakai slider + tombol −/+ 0,1; tampilan angka saja.
  - Pita hitam di kartu Story dihapus; latar tema memenuhi kartu.
  - Review di kartu selalu sampai 5 baris; cover mengecil lebih dulu bila ruang sempit.
- Diuji di browser (mobile 375×812 terang, desktop 1280×800 gelap): render kartu 97–281 ms, berbagi dengan mock (`AbortError` tidak memicu unduh, error lain jatuh ke unduh), tiga tema, judul pendek/panjang, review kosong/panjang/spoiler, migrasi rating v1 → v2 dengan data versi lama.

## Commit

- `b9599a9` — Langkah 05: kartu Instagram Story dan bagikan
- `11eaa6b` — Langkah 05: ganti nama aplikasi menjadi Cinescope (CS)
- `6617041` — Langkah 05: revisi desain UI "layar lebar" dan pangkas teks
- `bebeb4d` — Langkah 05: menu ikon mengambang di tengah bawah
- `289ecb8` — Langkah 05: rating 1,0-10,0 desimal dan kolom cari membulat
- `879ccb5` — Langkah 05: hapus pita hitam di kartu Story
- `ca25617` — Langkah 05: review kartu Story selalu 5 baris

## Masalah yang ditemui

- **Cover tidak muncul di kartu (CORS).** CDN cover AniList (`s4.anilist.co`) hanya mengirim header CORS bila permintaan membawa `Origin` (`Vary: origin`). Salinan cover yang sudah di-cache oleh `<img>` biasa (tanpa header CORS) membuat `fetch` kanvas gagal. Perbaikan: `<img crossorigin="anonymous">` di seluruh aplikasi, dan `fetch` kanvas mencoba sekali lagi dengan `cache: 'reload'`.
- **Cover di diary jadi inisial setelah `crossorigin` ditambahkan.** Muatan `crossorigin` gagal untuk salinan cache lama yang sama. Perbaikan: saat `<img>` gagal pertama kali, atribut `crossorigin` dilepas lalu dicoba ulang; baru gagal kedua kali menampilkan inisial.
- **CSP memblokir `fetch(blob:)`** saat pengujian (bukan di kode aplikasi). Pengujian diganti memeriksa `img.naturalWidth`.

## Perubahan keputusan dari desain

- **Nama aplikasi Cinescope (CS)**, DB `cinescope`. Tanpa migrasi dari `anime-diary` karena belum ada data pengguna nyata. Catatan revisi di desain 01, 03, 04, 05, 08, 10, 11; diagram arsitektur dirender ulang.
- **Font Archivo** menggantikan Inter + Zen Kaku Gothic New (58 KB → 71 KB; total aplikasi ≈ 188 KB, masih di bawah target 350 KB). Catatan revisi di desain 06.
- **Skala rating 1,0–10,0 satu desimal**, disimpan sebagai bilangan bulat persepuluhan 10–100. `SCHEMA_VERSION` 2 dengan migrasi ×10 (3,5★ = 7 ⇒ 7,0 = 70). R1, filter rating, rata-rata (dibulatkan ke persepuluhan), dan kartu ikut berubah. Catatan revisi di desain 01 dan 04. Konsekuensi: rencana peringkat (Langkah 11) memakai skema v4, bukan v2.
- **Kartu tanpa pita hitam**: desain 05 tidak mengatur latar area aman; latar tema kini penuh, isi tetap di luar area 250 px.
- **Kutipan review selalu 5 baris**: cover mengecil (min 260 px), lalu subjudul Inggris dan judul dipangkas barisnya bila ruang kurang.

## Belum bisa diuji

- Bagikan ke Instagram Story dari HP asli butuh HTTPS; diuji setelah deploy (Langkah 09, sebelumnya 08).
