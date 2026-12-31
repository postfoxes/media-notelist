# Changelog

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/), versi mengikuti semver (lihat `docs/design/10-deployment-maintenance.md`).

## [2.8.0] - 2026-12-31

### Ditambahkan
- **Ukuran gambar ulasan panjang bisa dipilih** di halaman slide: **9:16** (1080×1920, tetap jadi bawaan) atau **3:4** (1080×1440). Pilihan disimpan per ulasan dan ikut file backup. Ulasan lama tetap 9:16.
- Slide 3:4 memakai lebar penuh karena tidak perlu menghindari tombol TikTok. Pembagian teks, penghitung baris, dan pratinjau di editor mengikuti ukuran yang dipilih. Nama file 3:4 diberi tanda `-3x4`.

## [2.7.0] - 2026-12-26

### Ditambahkan
- **List bisa diterbitkan ke blog**, diperbarui, dan ditarik dari halaman List. Pilihan **Sertakan rating** mati secara bawaan; bila dinyalakan, app menyebutkan dulu berapa rating yang berasal dari catatan yang reviewnya tidak diterbitkan.
- Review dan List yang ditarik lewat app blog tampil sebagai **Disembunyikan di blog**. Pengaturan → Blog punya tombol **Muat ulang status**.

### Diubah
- **Halaman blog sekarang dibuat oleh app blog; Cinescope hanya mengirim data.** Judul, nama penulis, dan tampilan blog diatur di sana, jadi isian nama blog di Pengaturan dihapus.
- Repo harus sudah disiapkan app blog. Pengguna blog 2.6.0 perlu menghubungkan ulang di Pengaturan → Blog. Catatan, List, dan token GitHub tidak berubah.
- Riwayat repo blog tidak lagi memuat judul di pesan commit, dan memakai alamat email noreply GitHub.
- Saat menarik, app menyebutkan bahwa isi lama masih bisa ditemukan di riwayat repo publik.

## [2.6.0] - 2026-12-26

### Ditambahkan
- **Blog publik.** Review pendek pilihanmu bisa diterbitkan ke blog di GitHub Pages milikmu sendiri lewat tombol **Terbitkan** di halaman catatan. Tiap review punya tautan sendiri; review bertanda spoiler tertutup sampai pembaca membukanya.
- Review yang sudah terbit bisa diperbarui, dibagikan tautannya, atau ditarik.
- Pengaturan → Blog: panduan menyiapkan repo dan token GitHub, nama blog, dan daftar review yang terbit. Token hanya disimpan di perangkat ini.

## [2.5.0] - 2026-12-26

### Ditambahkan
- Pengaturan → Aplikasi: **versi terpasang** dan tombol **Cek versi terbaru**. Bila ada versi baru, tombolnya menjadi **Perbarui ke …**. Menggantikan tautan kecil "Cek pembaruan".

### Diperbaiki
- Cek versi menunggu sampai unduhan selesai, dan kegagalan tidak lagi dilaporkan sebagai "Sudah versi terbaru".
- Versi baru terdeteksi segera setelah rilis, tidak tertahan cache browser sampai 10 menit.

## [2.4.0] - 2026-12-26

### Diubah
- **Ulasan di kartu Story bisa sampai 12 baris** (sebelumnya 5). Untuk ulasan lebih dari 5 baris, sampul mengecil dan judul, info, serta rating pindah ke sampingnya supaya ulasan mendapat ruang. Kartu dengan ulasan sampai 5 baris tidak berubah.

## [2.3.0] - 2026-12-22

### Ditambahkan
- **Cara menonton** di catatan series: **Binge** (banyak episode sekaligus) atau **Langsung** (mengikuti episodenya saat tayang). Opsional, bisa diubah kapan saja, dan tampil di halaman catatan serta halaman judul. Ikut file backup. Catatan lama tetap "Tidak diisi".

## [2.2.1] - 2026-12-21

### Diubah
- Ikon app: huruf **CS** lebih kecil di tengah dan tidak lagi melebar ke kiri dan kanan.

## [2.2.0] - 2026-12-21

### Ditambahkan
- **Pemain & kru** di halaman catatan dan halaman judul, di bawah tombol Kartu Story / Ulasan panjang / Ubah / Hapus.
  - Anime: karakter (utama dulu) dengan pengisi suara Jepang, studio, karya asli, sutradara, komposisi seri, naskah, desain karakter, musik. Data dari AniList.
  - Film: pemain sesuai urutan kredit, dengan nama karakternya; karya asli, sutradara, penulis, musik, sinematografi, produser. Data dari TMDB.
  - Musim series: pemain musim itu, pembuat series, lalu sutradara, penulis, dan musik musim itu.
  - 12 orang tampil dulu dalam satu baris yang bisa digeser; **Lihat semua** menampilkan sisanya.
- Data pemain & kru disimpan di perangkat selama 30 hari lalu diperbarui sendiri; bisa dibuka offline setelah sekali dimuat. Tidak ikut file backup.
- Pengaturan → Kesehatan: jumlah judul dengan data pemain & kru, dan tombol Hapus.

## [2.1.0] - 2026-12-21

### Ditambahkan
- **Film dan TV series.** Halaman Cari punya pilihan Anime / Film / Series. Film dan series dicari lewat TMDB dengan token TMDB milikmu sendiri (gratis), diisi di Pengaturan → Film & series. Token hanya disimpan di perangkat ini.
- Series dinilai **per musim**: pilih series, lalu pilih musimnya (Spesial di paling bawah). Judulnya tampil seperti "Severance · Musim 2".
- **Isi manual** untuk judul yang tidak ada di TMDB atau saat belum ada token: jenis, judul, tahun, musim, episode, genre. Judul manual bisa diubah dari halaman judulnya.
- Filter **Jenis** di Diary dan Statistik, serta bagian "Per jenis" di Statistik. Pemilih judul di List bisa disaring per jenis.

### Diubah
- Filter Format di Diary menjadi **Format anime** dan hanya tampil saat jenis Semua atau Anime.
- Kartu Story dan slide ulasan panjang menulis jenis dan musim di baris info ("SERIES · MUSIM 2 · 2025"). Kartu List menulis "PERINGKAT FILM", "LIST SERIES", dan seterusnya bila isinya satu jenis.
- Poster TMDB ikut disimpan untuk dibuka offline, seperti cover AniList.

## [2.0.0] - 2026-12-21

### Diubah
- **Model data umum untuk anime, film, dan TV series** (skema database 5). Koleksi sekarang menyimpan "judul" dengan kunci per sumber (`anilist:21`, nanti `tmdb-movie:550`, `tmdb-tv:1399:2`, `manual:<uuid>`). Belum ada pencarian film dan series; itu Langkah 13 (2.1.0).
- Halaman judul pindah ke `#/judul/<kunci>`. Tautan lama `#/anime/<id>` dan `#/catatan/baru/<id>` tetap terbuka.
- File backup sekarang skema 5 (`data.titles`). File dari versi 0.x dan 1.x tetap bisa diimpor.

### Ditambahkan
- Layar **Pembaruan data** sekali saat membuka 2.0.0 pertama kali, bila sudah ada catatan: tombol "Unduh backup dulu" menyimpan data dalam bentuk lama sebelum diubah, lalu "Lanjutkan".

## [1.3.1] - 2026-12-21

### Ditambahkan
- Filter **Format** di Diary: Serial TV, Film, OVA, ONA, dan format lain yang ada di koleksimu. Bisa digabung dengan filter status, rating, tahun, dan Disukai.

### Diubah
- Format "TV" di hasil pencarian sekarang ditulis "Serial TV", sama dengan filter.

## [1.3.0] - 2026-12-21

### Diubah
- **Peringkat menjadi List.** Tab Peringkat sekarang bernama List (`#/list`). Buat list berperingkat (podium 1-2-3 dan nomor posisi) atau list biasa tanpa peringkat. Jumlah anime bebas, tidak lagi 3 atau 10. Ganti jenis tidak mengeluarkan anime.
- Kartu Story list berperingkat menampilkan sebanyak mungkin posisi, sisanya ditulis "+N lainnya". List biasa digambar sebagai kisi cover yang ukurannya mengikuti jumlah anime.
- Podium 3 dan Top 10 buatan 1.2.0, termasuk di file backup, otomatis menjadi list berperingkat.

## [1.2.1] - 2026-12-21

### Diperbaiki
- Menu bawah tidak lagi bergeser beberapa piksel saat membuka halaman panjang seperti Pengaturan di layar dengan scrollbar (desktop). Jalur scrollbar kini selalu disediakan.

## [1.2.0] - 2026-12-21

### Ditambahkan
- **Peringkat ala Podiums** (tab baru, `#/peringkat`): buat Top 10 atau Podium 3 dari anime di koleksi, susun dengan menyeret ⠿ atau tombol ↑ ↓, ganti judul dan jenis, tersimpan otomatis. Podium 1-2-3 tampil di atas daftar urutan. Hapus peringkat bisa diurungkan.
- **Kartu Story peringkat** (`#/peringkat/<id>/story`): podium dengan cover, judul, dan rating, lalu posisi 4–10; tema Warna cover / Gelap / Terang; Bagikan atau Unduh PNG.
- Skema database v4 (store `rankings`). Migrasi dari v3 hanya menambah store kosong; data lama tidak diubah.
- Backup memuat peringkat (`data.rankings`); pratinjau impor dan Kesehatan menampilkan jumlah peringkat. Gabungkan menambah peringkat yang belum ada.

### Diubah
- Snapshot anime tetap disimpan selama anime ada di peringkat, walau semua catatannya dihapus (R7).

### Diperbaiki
- Garis hitam melintang di bawah konten halaman pendek (cincin fokus `main` setelah pindah halaman).

## [1.1.0] - 2026-12-21

### Ditambahkan
- Halaman **Statistik** (tab baru di menu bawah, `#/statistik`): jumlah catatan, anime, rata-rata rating, disukai; distribusi rating 1–10 (kolom terbanyak menyala kuning); catatan dan rata-rata per tahun (ketuk tahun untuk membuka Diary tahun itu) atau per bulan bila satu tahun dipilih; 8 genre teratas; jumlah per status dan tonton ulang.
- `h()` menerima custom property CSS (`style: { '--w': '40%' }`).

## [1.0.2] - 2026-12-21

### Diubah
- Ikon app (layar utama, favicon) kini huruf **CS** seperti logo di header: "C" terang, "S" kuning lampu, di latar gelap. Menggantikan ikon layar + bintang. Dibuat oleh `tools/icons/build_icons.py`.

## [1.0.1] - 2026-12-21

### Diperbaiki
- Ikon di layar utama Android: Chrome menampilkan ikon huruf "CS" buatan sendiri. Manifest kini hanya berisi PNG (SVG dilepas dari daftar ikon, tetap dipakai sebagai favicon), dengan ikon `maskable` terpisah berlatar penuh dan gambar di area aman 80%, plus `id` app yang tetap.

## [1.0.0] - 2026-12-21

Rilis pertama yang siap dipakai di HP lewat GitHub Pages.

### Ditambahkan
- Workflow GitHub Actions `.github/workflows/deploy.yml`: tes, cek keamanan, cek versi (file `app/` berubah tanpa menaikkan `APP_VERSION` menggagalkan deploy), lalu deploy folder `app/` ke GitHub Pages.
- `scripts/gen-test-data.mjs`: membuat file backup sintetis (bawaan 5.000 catatan) di `local-data/` untuk uji performa.

### Diperbaiki
- Kunjungan pertama tidak lagi memuat ulang halaman sekali saat service worker mulai aktif; muat ulang hanya terjadi setelah mengetuk Muat ulang untuk versi baru.
- Nama aksesibel logo CS memuat teks yang terlihat ("CS Cinescope, ke Diary").

### Diubah
- Diary dengan ribuan catatan lebih ringan: baris di luar layar tidak digambar sampai mendekat (`content-visibility`), layar pertama digambar lebih dulu, urutan diary disimpan sampai ada perubahan, dan judul untuk pencarian disiapkan sekali per anime.

## [0.8.0] - 2026-12-21

### Ditambahkan
- **Bisa dibuka offline**: setelah kunjungan pertama, semua file app disimpan oleh service worker. Diary, detail, editor, kartu Story, ulasan panjang, dan backup tetap jalan tanpa internet; cover yang pernah dilihat ikut tampil (thumbnail sampai 2.000 gambar, cover besar sampai 50). Pencarian AniList tetap butuh internet.
- Label **Offline** di bar atas saat koneksi putus.
- **Versi baru tersedia → Muat ulang**: pembaruan app tidak pernah memuat ulang halaman sendiri (tidak mengganggu saat menulis); data di perangkat tidak tersentuh.
- **Pengaturan → Aplikasi**: tombol Pasang di perangkat (Chrome/Edge/Android), petunjuk Tambahkan ke Layar Utama untuk iPhone/iPad, status offline dan koneksi, Cek pembaruan.

### Catatan pengembangan
- Di server lokal (127.0.0.1/localhost) service worker mati secara bawaan supaya perubahan kode langsung terlihat; nyalakan dengan `?sw=1`, matikan dan hapus dengan `?sw=0`.
- Daftar file pre-cache `app/sw-manifest.js` dibuat oleh `node scripts/gen-sw-manifest.mjs`; tes gagal bila daftar atau versinya tertinggal.

## [0.7.0] - 2026-12-21

### Ditambahkan
- **Pengaturan → Backup**: ekspor semua data (catatan, anime, ulasan panjang) ke satu file `cinescope-YYYY-MM-DD.json`, lewat menu bagikan bila browser mendukung, atau diunduh.
- **Pulihkan dari backup**: pilih file, lihat pratinjau (jumlah catatan, berapa yang baru, data yang dilewati beserta alasannya), lalu **Gabungkan** (menambah yang belum ada) atau **Ganti semua data** (dengan konfirmasi). File dari versi lama dikonversi; file dari versi lebih baru, file rusak, dan file bukan backup ditolak dengan pesan jelas. Isi file yang tidak valid dilewati, bukan menggagalkan seluruh impor. Batas 50 MB.
- **Kesehatan**: versi app dan skema, jumlah catatan/anime/ulasan panjang, ruang terpakai, status penyimpanan permanen (dengan tombol Minta izin), backup terakhir.
- **Laporan error**: 50 error terakhir (kode, pesan teknis, waktu, rute, versi; tanpa isi review atau judul) dengan tombol Salin dan Hapus log.
- Banner di Diary: pengingat backup (30 hari tanpa backup dan ada perubahan; atau belum pernah backup 30 hari setelah catatan pertama) dengan pilihan Nanti (7 hari), dan peringatan penyimpanan hampir penuh (> 80%).
- App meminta penyimpanan permanen (`navigator.storage.persist()`) sekali setelah catatan pertama ada.
- **Nama di kartu** (Pengaturan → Kartu & slide, bawaan "Miftah Ilman"): tampil di kaki kartu Story (kanan, sejajar tanggal) serta slide pembuka dan penutup ulasan panjang ("ULASAN MIFTAH ILMAN"). Nama panjang dipotong dengan "…"; dikosongkan berarti tanpa nama. Disimpan di preferensi browser, tidak ikut backup.

### Diperbaiki
- Slide penutup ulasan panjang dengan 7–8 rating aspek tidak lagi menimpa baris tanggal: baris aspek dirapatkan supaya semuanya muat.

### Dihapus
- Panel sementara "Alat pengembang" di Pengaturan (dipakai sejak Langkah 02).

## [0.6.0] - 2026-12-21

### Diperbaiki
- Judul anime yang sangat panjang di detail catatan dan halaman anime dipotong dengan "…" supaya kolom teks tidak lebih tinggi dari cover; judul lengkap muncul saat judul disorot (hover) atau difokus.

### Ditambahkan
- **Ulasan Panjang**: tulisan panjang untuk satu catatan, dijadikan carousel slide 1080×1920 untuk postingan foto TikTok. Kalimat pembuka, sampai 8 bagian (Cerita, Karakter, Animasi, Musik, Kesimpulan, atau judul sendiri) dengan rating aspek 1,0–10,0 opsional, slide kutipan, dan peringatan spoiler sebelum bagian spoiler. Tersimpan otomatis.
- Slide: pembuka (cover, judul, rating, pembuka), bagian (dipecah per slide tanpa memotong kata), kutipan, peringatan spoiler, penutup (rating akhir, rating aspek, tanggal), bernomor "n/N", maksimal 20 slide. Teks dijauhkan dari tab, tombol kanan, dan caption TikTok.
- Bagikan semua slide sekaligus lewat menu bagikan HP, atau Unduh semua dengan nama file bernomor urut. Tiga tema seperti kartu Story.
- Tombol "Ulasan panjang" / "Lanjut menulis" di detail catatan.
- Dua cara menulis ulasan panjang: **Per bagian** (dipecah otomatis) atau **Per slide** (setiap kartu tulisan = satu slide, dengan penanda baris, pratinjau kecil, maksimal 16 slide sendiri). Slide yang kepenuhan ditandai merah dan tidak bisa dibagikan sampai dipangkas. Pindah ke Per slide membagi tulisan per bagian menjadi slide awal; kedua versi tetap tersimpan.

### Diubah
- Database skema v3 (store baru `longReviews`). Menghapus catatan ikut menghapus ulasan panjangnya; Urungkan memulihkan keduanya.

## [0.5.0] - 2026-12-21

### Diubah
- Kartu Story selalu menampilkan review sampai 5 baris. Bila ruang sempit, cover mengecil lebih dulu, lalu subjudul Inggris dan judul dipangkas barisnya.
- Skala rating 1,0–10,0 dengan satu desimal (mis. 6,1), menggantikan 0,5–5 bintang. Ditampilkan sebagai angka; diisi dengan slider plus tombol −/+ 0,1. Catatan lama otomatis dikonversi (3,5★ menjadi 7,0) lewat migrasi database v2.
- Kolom pencarian di Cari dan Diary berbentuk pil membulat dengan ikon kaca pembesar.
- Desain UI baru "layar lebar": layar perak di antara pita hitam letterbox (top bar dan tab bar), font Archivo (huruf lebar untuk judul, normal untuk teks), aksen kuning lampu proyektor dan merah tirai. Diary tanpa kotak dan pil; filter dilipat di balik tombol Filter; detail memakai satu baris ringkasan (rating, hati, tanggal). Teks penjelas dipangkas di semua halaman.
- Kartu Story: tipografi dan warna mengikuti desain baru; latar tema memenuhi seluruh kartu (pita hitam letterbox atas/bawah sempat dicoba lalu dihapus atas permintaan user), isi tetap di luar area 250 px atas/bawah yang tertutup UI Instagram.
- Ikon aplikasi baru (layar lebar dengan bintang kecil).
- Menu Diary / Cari / Pengaturan menjadi pil ikon mengambang di tengah bawah di semua lebar layar (tanpa teks; nama ada di label aksesibilitas dan tooltip). Ikon Pengaturan menjadi roda gerigi.
- Nama aplikasi menjadi **Cinescope**, disingkat **CS** di UI (judul tab, top bar, nama ikon di layar utama). Kartu Story memakai tanda "CINESCOPE". Nama DB, file kartu, dan file backup memakai awalan `cinescope`.

### Ditambahkan
- Kartu Instagram Story 1080×1920: cover, judul (diperkecil bila panjang), judul Inggris, tahun/format/episode, bintang + angka, hati, tonton ulang, status, kutipan review ≤ 280 karakter, tanggal tonton. Semua teks di dalam area aman 250 px.
- Tiga tema kartu: warna cover (latar diambil dari cover, kontras teks ≥ 7:1), gelap, terang; pilihan tema diingat.
- Bagikan lewat menu share HP (Web Share Level 2) dengan fallback unduh PNG; review berspoiler tidak tampil di kartu.

### Diperbaiki
- Cover dimuat dengan `crossorigin="anonymous"` supaya salinan di cache bisa dipakai canvas; kartu mencoba ulang tanpa cache bila salinan lama tidak punya header CORS.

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
