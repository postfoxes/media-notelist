Status: SELESAI (dikonfirmasi user 2026-12-21)

# Langkah 06 — Ulasan Panjang (carousel TikTok)

Fitur baru yang diminta user setelah Langkah 05 (2026-12-21): menulis ulasan panjang tentang satu catatan, lalu mengubahnya menjadi beberapa slide 1080×1920 yang bisa diposting sebagai **postingan foto (carousel) TikTok**. Keputusan user:

- Ulasan panjang terikat ke **satu catatan** (satu tontonan). Tonton ulang = catatan baru = bisa punya ulasan sendiri.
- Ikut dibuat: **bagian dengan rating per aspek**, **slide kutipan**, **peringatan spoiler**.
- Tidak dibuat sekarang: generator caption + hashtag.
- Dikerjakan sebagai Langkah 06; langkah lama 06–10 bergeser ke 07–11.

## Data (IndexedDB skema v3)

Store baru `longReviews`, `keyPath: 'entryId'`. Terpisah dari `entries` supaya teks panjang tidak ikut dimuat ke cache memori diary (B2/B3 di desain 06).

| Field | Tipe | Aturan |
|---|---|---|
| `entryId` | string (UUID) | PK; catatan harus ada |
| `hook` | string | ≤ 140 karakter; kalimat pembuka di slide pertama; boleh kosong |
| `sections` | array, ≤ 8 | lihat di bawah; minimal 1 bagian berisi agar bisa dibuat slide |
| `pullQuote` | string | ≤ 160 karakter; slide kutipan; boleh kosong (slide tidak dibuat) |
| `theme` | `'cover'\|'dark'\|'light'` | sama dengan kartu Story |
| `createdAt`, `updatedAt` | number (ms) | |

Bagian (`sections[i]`):

| Field | Tipe | Aturan |
|---|---|---|
| `id` | string | id lokal untuk urutan dan fokus |
| `title` | string | ≤ 40 karakter; usulan bawaan: Cerita, Karakter, Animasi, Musik, Kesimpulan; boleh diganti |
| `body` | string | ≤ 3.000 karakter; paragraf dipisah baris kosong |
| `rating` | integer 10–100 \| null | rating aspek, skala sama dengan rating catatan (1,0–10,0) |
| `spoiler` | boolean | bagian berisi spoiler |

Batas total isi: 12.000 karakter. Rating keseluruhan tetap rating catatan (tidak dihitung otomatis dari aspek).

Aturan bisnis baru:

- **R9.** Menghapus catatan ikut menghapus ulasan panjangnya; Urungkan (R6) memulihkan keduanya.
- **R10.** Ulasan panjang disimpan otomatis (jeda 800 ms setelah berhenti mengetik); tidak ada tombol Simpan. Ulasan yang semua bagiannya kosong dihapus.
- **R11.** Spoiler pada bagian tidak tergantung spoiler review pendek.

Migrasi v2 → v3 hanya membuat store baru; tidak menyentuh data lama. Backup (Langkah 07) wajib ikut mengekspor/mengimpor `longReviews`.

## Slide

Ukuran 1080×1920 (9:16), PNG. **Area aman TikTok** berbeda dari Instagram: atas 220 px (tab Mengikuti/Untuk Anda), bawah 500 px (caption, nama, musik), kanan 160 px (tombol suka/komentar/bagikan). Isi slide memakai lebar 832 px dari kiri.

Urutan slide dibuat otomatis oleh fungsi murni `planSlides()` (dites):

1. **Pembuka:** cover, judul, angka rating besar, `hook`.
2. **Bagian**, satu per satu: judul bagian + rating aspek di slide pertama bagian itu; isi dipecah per baris yang muat (± 14 baris per slide), tidak memotong di tengah kata; paragraf yang terpotong berlanjut ke slide berikutnya.
3. **Peringatan spoiler** sebelum bagian spoiler pertama: "Spoiler di slide berikutnya". Bagian spoiler dikumpulkan di belakang bagian bebas spoiler supaya cukup satu peringatan.
4. **Kutipan** (bila `pullQuote` diisi), diletakkan setelah bagian pertama.
5. **Penutup:** rating keseluruhan, daftar rating aspek, tanggal tonton, tanda CINESCOPE.

Setiap slide diberi nomor "n/N" di pojok atas. Batas 20 slide (TikTok mengizinkan 35); bila lebih, editor menampilkan peringatan "Terlalu panjang: N slide, maks 20" dan tombol bagikan dinonaktifkan.

## Bagikan

- `share.shareFiles(files, {title})`: Web Share Level 2 dengan banyak file sekaligus. Bila perangkat tidak bisa membagikan banyak file, jatuh ke unduh semua (browser bisa meminta izin unduh berganda).
- Nama file: `cinescope-<slug>-<tanggal>-01.png` … `-NN.png`, supaya urutan di galeri benar.
- Apakah TikTok menerima banyak gambar langsung dari menu bagikan HP belum bisa dipastikan sebelum HTTPS (Langkah 09). Jalur cadangan selalu: unduh, lalu unggah dari galeri di TikTok (mode foto).

## Modul dan tampilan

| Modul | Isi |
|---|---|
| `app/js/logic/longreview.js` | validasi `validateLongReview`, `planSlides(review, entry, measure)`, batas-batas (murni, dites) |
| `app/js/longreviews.js` | `get(entryId)`, `save(entryId, data)` (autosave), `remove(entryId)`; dipakai `entries.remove` untuk R9 |
| `app/js/slides.js` | render satu slide ke canvas (memakai ulang palet `themeColors`, font, cover dari `storycard`) |
| `app/js/views/longreview.js` | editor: hook, daftar bagian (tambah, hapus, naik/turun, judul, isi, rating aspek, spoiler), kutipan, status "Tersimpan" |
| `app/js/views/slides.js` | pratinjau slide yang bisa digeser, pilih tema, Bagikan / Unduh semua |

Rute baru:

- `#/catatan/:id/ulasan` — editor ulasan panjang.
- `#/catatan/:id/ulasan/slide` — pratinjau dan bagikan.

Detail catatan mendapat tombol **"Ulasan panjang"** (atau **"Lanjut menulis"** bila sudah ada), di sebelah "Kartu Story".

## Performa

Render 20 slide berurutan ≈ 2–4 detik (≈ 100–200 ms per slide). Pratinjau merender slide yang terlihat lebih dulu; file PNG baru dibuat semua saat tombol Bagikan/Unduh siap. Memori puncak ± 20 × 2 MB.

## Keamanan

Tidak ada sumber data baru dari luar. Semua teks ke kanvas atau lewat `textContent` (S4). Tidak ada `innerHTML` (dijaga `check-security.mjs`). PNG kanvas tanpa EXIF (S7).

## Selesai bila

- Ulasan dengan 3 bagian (salah satunya spoiler, satu dengan rating aspek), hook, dan kutipan menghasilkan slide urut yang benar: pembuka, bagian, kutipan, peringatan spoiler, bagian spoiler, penutup, bernomor n/N.
- Teks panjang terpecah rapi tanpa memotong kata, tidak ada teks di area aman TikTok.
- Tulisan tersimpan otomatis dan tetap ada setelah tab ditutup lalu dibuka lagi.
- Hapus catatan lalu Urungkan mengembalikan ulasan panjangnya.
- Unduh semua menghasilkan file bernomor urut; di HP (setelah deploy) bisa dibagikan atau diunggah ke TikTok mode foto.

## Revisi selama tinjauan (2026-12-21)

Atas permintaan user ditambahkan cara menulis kedua. Di atas editor ada pilihan **Per bagian** / **Per slide**:

- **Per bagian**: seperti rancangan di atas (bagian dengan rating aspek, dipecah otomatis).
- **Per slide**: setiap kartu tulisan = tepat satu slide, urut sesuai tulisan. Setiap slide punya judul opsional, isi (≤ 1.500 karakter), dan tanda spoiler; maksimal 16 slide sendiri (20 dikurangi pembuka, kutipan, peringatan, penutup). Penanda kapasitas "12/17 baris" (14 baris bila ada judul) berubah merah bila kepenuhan; teks tidak dipotong diam-diam, dan Bagikan/Unduh dinonaktifkan sampai semua slide muat. Pratinjau kecil tiap slide di editor. Peringatan spoiler muncul tepat sebelum slide spoiler pertama; urutan tidak diubah. Pembuka, kutipan (setelah slide pertama), dan penutup tetap otomatis; penutup tanpa daftar rating aspek.
- Pindah ke Per slide pertama kali membagi tulisan per bagian (urut sesuai tulisan) menjadi slide awal yang muat. Kedua versi disimpan (`sections` dan `slides`), field baru `mode`, jadi bisa pindah balik tanpa kehilangan isi. Tidak perlu migrasi skema: record lama tanpa `mode` dibaca sebagai `sections`.

## Revisi 2026-12-31: ukuran gambar (2.8.0)

Atas permintaan user, halaman slide punya pilihan **Ukuran gambar**. Field baru `format` di record `longReviews`; record lama tanpa `format` dibaca sebagai `9:16`, jadi tidak perlu migrasi skema.

| | `9:16` (bawaan) | `3:4` |
|---|---|---|
| Ukuran | 1080×1920 | 1080×1440 |
| Batas isi | area aman TikTok: atas 220, bawah 500, kanan 160 px | margin biasa: kiri dan kanan 88, bawah 90 px |
| Lebar teks isi | 832 px | 868 px |
| Baris per slide (dengan judul / tanpa) | 14 / 17 | 14 / 18 |

- Angka tata letak ada di `FORMATS` (`logic/longreview.js`); `planSlides`, `slideFit`, dan `slides.js` membacanya dari situ.
- Slide sendiri yang muat di 9:16 selalu muat di 3:4. Sebaliknya bisa kepenuhan; pesan dan pemblokiran Bagikan/Unduh yang sudah ada berlaku.
- Nama file 3:4: `cinescope-<slug>-<tanggal>-3x4-01.png`.
