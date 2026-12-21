# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/), versi mengikuti semver (lihat `docs/design/10-deployment-maintenance.md`).

## [0.4.0] - 2026-12-21

### Ditambahkan
- Editor catatan: rating setengah bintang (ketuk sisi kiri/kanan, panah keyboard), status, tanggal, suka, tonton ulang otomatis, review 10.000 karakter dengan tanda spoiler, peringatan tanggal ganda, pesan validasi per isian. Bisa dibuka offline untuk anime yang sudah ada di diary.
- Detail catatan: cover, info anime, rating, review dengan spoiler tersamar, tombol Ubah/Hapus/Kartu Story; hapus dengan konfirmasi dan Urungkan.
- Halaman anime: rata-rata rating dan semua catatan untuk anime itu.
- Diary: dikelompokkan per bulan, 100 per halaman dengan muat otomatis, filter judul/status/rating/tahun/disukai, filter tetap saat kembali.
- Filter `unrated` di aturan diary.

### Diperbaiki
- Atribut `hidden` kini selalu menyembunyikan elemen (sebelumnya kalah oleh gaya tombol).

## [0.3.0] - 2026-12-21

### Ditambahkan
- Klien AniList GraphQL: pencarian & ambil per ID, pemetaan ke snapshot anime, timeout 10 detik, 1× coba ulang saat jaringan gagal, penanganan offline / 429 (hitung mundur) / error AniList.
- Halaman Cari: debounce 400 ms, minimal 2 huruf, batalkan pencarian lama, cache sesi 5 menit, "Muat lagi", cover dengan fallback warna + inisial, lencana "Sudah dicatat", hasil tetap ada saat kembali.
- Pratinjau anime terpilih di rute catatan baru (editor lengkap di 0.4.0).

## [0.2.0] - 2026-12-20

### Ditambahkan
- Lapisan data: IndexedDB `anime-diary` skema v1 (store `anime`, `entries` + index `byWatched`/`byAnime`, `meta`) dengan migrasi berurutan.
- Modul `entries`: tambah, ubah, hapus dengan urungkan, ambil, diary berhalaman + filter, catatan per anime + rata-rata rating, cek duplikat tanggal.
- Aturan bisnis R1–R8 dan validasi isian; `AppError` dengan kode error bersama.
- Panel "Alat pengembang" sementara di Pengaturan untuk menguji penyimpanan.

## [0.1.0] - 2026-12-20

### Ditambahkan
- Fondasi app: shell dengan navigasi (Diary, Cari, Pengaturan), router hash untuk 8 rute, view placeholder.
- Helper DOM `h()` tanpa HTML mentah, CSP ketat, `referrer: no-referrer`.
- Gaya dasar mobile-first, tema gelap/terang mengikuti sistem, font lokal (Inter, Zen Kaku Gothic New).
- Manifest PWA dan ikon.
- Tes `node --test` (router, keamanan), cek keamanan, server pengembangan lokal.
