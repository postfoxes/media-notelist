Status: DISETUJUI user (2026-12-20)

# Langkah 1 — Brainstorm: Requirements

Aplikasi pribadi untuk mencatat penilaian (rating) dan komentar terhadap anime yang sudah/sedang ditonton, terinspirasi Letterboxd (diary + review) dan Podiums (peringkat favorit), dengan kemampuan membagikan kartu penilaian ke Instagram Story.

## Konteks & keputusan awal dari user

| Topik | Keputusan | Dampak |
|---|---|---|
| Platform | Web app / PWA, mobile-first | Satu kode untuk HP & laptop, bisa di-install ke home screen |
| Penyimpanan | Lokal di perangkat | Tanpa server/akun; perlu ekspor/impor backup |
| Deploy | Hosting statis gratis (GitHub Pages/Netlify/Vercel) | HTTPS gratis, syarat Web Share API di HP |
| Skala & SLA | 1 pengguna, santai, tanpa target uptime | Tidak perlu backend, cache, atau monitoring |
| Pengguna | Hanya pemilik (pribadi) | Tidak ada autentikasi, tidak ada fitur sosial |

## Sumber data anime

- **AniList GraphQL API** (`https://graphql.anilist.co`): gratis, tanpa API key, mendukung CORS. Dipakai untuk pencarian judul, cover, tahun, jumlah episode, genre, dan warna dominan cover.
- Gambar cover AniList (`s4.anilist.co`) mengirim header CORS — sudah diuji — sehingga bisa digambar ke `<canvas>` untuk kartu Instagram Story tanpa proxy.
- Data anime yang dipakai disalin (snapshot) ke catatan lokal, supaya daftar tetap tampil saat offline.

## Functional requirements

Prioritas memakai MoSCoW: **M** = Must, **S** = Should, **C** = Could.

| ID | Kebutuhan | Prioritas |
|---|---|---|
| F1 | Cari anime berdasarkan judul (romaji/inggris/native) dari AniList, tampilkan cover, tahun, format, episode | M |
| F2 | Tambah catatan penilaian: rating 0,5–5 bintang (kelipatan setengah), tanggal tonton, status (Selesai / Sedang ditonton / Drop) | M |
| F3 | Tulis komentar/review teks bebas pada setiap catatan, dengan penanda "mengandung spoiler" | M |
| F4 | Tandai "suka" (hati) dan "tonton ulang" (rewatch) pada catatan | S |
| F5 | Diary: daftar catatan urut tanggal tonton terbaru, dikelompokkan per bulan | M |
| F6 | Lihat detail, ubah, dan hapus catatan | M |
| F7 | Satu anime bisa punya lebih dari satu catatan (tonton ulang = catatan baru, seperti Letterboxd) | S |
| F8 | Buat kartu Instagram Story 1080×1920 dari satu catatan: cover, judul, tahun, bintang, kutipan review, tanggal | M |
| F9 | Bagikan kartu lewat menu share HP (Web Share API, pilih Instagram → Story); fallback unduh PNG | M |
| F10 | Ekspor seluruh data ke file JSON dan impor kembali (backup/pindah perangkat) | M |
| F11 | Filter & cari di koleksi sendiri: berdasarkan judul, rating, status, tahun tonton | S |
| F12 | Peringkat favorit ala Podiums: susun Top 10 / podium juara 1-2-3 dengan drag, bisa dibagikan sebagai kartu Story | C |
| F13 | Statistik sederhana: jumlah ditonton per tahun, distribusi rating, genre terbanyak | C |
| F14 | Pilihan tema kartu Story (warna diambil dari warna cover, atau gelap/terang) | C |

## Non-functional requirements

| ID | Kebutuhan | Ukuran keberhasilan |
|---|---|---|
| N1 | Mobile-first & responsif | Nyaman dipakai di layar 360 px sampai desktop |
| N2 | Offline | Diary, detail, dan edit tetap jalan tanpa internet; hanya pencarian AniList dan cover baru yang butuh internet |
| N3 | Installable (PWA) | Ada manifest + service worker; bisa "Add to Home Screen" |
| N4 | Performa | Buka aplikasi < 2 detik di HP menengah; daftar 2.000 catatan tetap lancar di-scroll |
| N5 | Privasi | Data penilaian tidak pernah dikirim ke server mana pun; satu-satunya permintaan keluar adalah pencarian ke AniList dan unduh cover |
| N6 | Biaya | Rp0: tanpa backend, tanpa layanan berbayar |
| N7 | Ketahanan data | Ekspor JSON kapan saja; pengingat backup bila belum ekspor > 30 hari |
| N8 | Bahasa UI | Bahasa Indonesia |
| N9 | Kualitas kartu Story | PNG 1080×1920, teks terbaca, aman dari area UI Instagram (±250 px atas & bawah) |
| N10 | Kemudahan rawat | Kode sederhana tanpa build step berat; mudah di-deploy ulang ke hosting statis |

## Di luar cakupan (tahap ini)

- Akun, login, sinkronisasi antar perangkat.
- Fitur sosial (follow, like review orang lain, feed).
- Aplikasi native Android/iOS.
- Pelacakan per episode secara detail (cukup status + tanggal).

## Batasan & risiko yang sudah diketahui

- **Share langsung ke Instagram Story** dari web hanya lewat menu share sistem (Web Share API Level 2 dengan file). Didukung Chrome Android dan Safari iOS ≥ 15; di desktop jatuh ke unduh PNG. Butuh HTTPS.
- **Data lokal bisa hilang** bila cache browser dibersihkan atau Safari iOS menghapus data situs yang lama tidak dibuka (kebijakan 7 hari untuk situs yang tidak di-install). Mitigasi: install sebagai PWA, minta `navigator.storage.persist()`, dan backup JSON.
- **AniList rate limit** ±90 request/menit; pencarian diberi jeda ketik (debounce) supaya jauh di bawah batas.

## Keputusan atas pertanyaan terbuka

User menyetujui dokumen tanpa jawaban khusus, sehingga dipakai usulan default berikut. Bisa diubah kapan saja sebelum implementasi fitur terkait.

1. Skala rating: **0,5–5 bintang** (kelipatan setengah, gaya Letterboxd). Rating boleh kosong.
2. Peringkat ala Podiums (F12): tetap **Could**, dikerjakan setelah fitur Must selesai.
3. Satuan catatan: **per entri AniList** (tiap season sudah entri terpisah); tidak ada pelacakan per episode.
4. Field tambahan: **tidak ada** untuk tahap pertama; tag bebas dicatat sebagai kandidat Could.

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). Isi requirement tidak berubah. Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 05 (skala rating):** keputusan #1 (skala 0,5–5★) diganti atas permintaan user menjadi **1,0–10,0 dengan satu desimal** (gaya Podiums, mis. 6,1). F2 dan F8 mengikuti: catatan memakai skala ini, dan kartu Story menampilkan angka besar "6,1 /10", bukan bintang. Rating tetap boleh kosong. Detail: [desain 04](04-database-design.md) dan [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 06 (fitur baru):** atas permintaan user ditambahkan **F15 Ulasan Panjang (Should)**: tulisan panjang per catatan dengan bagian dan rating aspek opsional, slide kutipan, dan peringatan spoiler, dijadikan carousel 1080×1920 untuk postingan foto TikTok (maks 20 slide), dibagikan sekaligus atau diunduh bernomor. Generator caption/hashtag tidak dibuat. Detail: [rencana Langkah 06](../implementation/step-06-long-review.md) dan [log Langkah 06](../implementation/logs/step-06-long-review-log.md).
- **2026-12-21, Langkah 07 (nama di kartu):** atas permintaan user, kartu Story dan slide pembuka/penutup ulasan panjang memuat nama penulis (bawaan "Miftah Ilman"), diatur di Pengaturan → Kartu & slide dan disimpan di localStorage `cs.author` (preferensi, tidak ikut backup). Detail: [log Langkah 07](../implementation/logs/step-07-backup-settings-log.md).
- **2026-12-21, Langkah 11 (F12 menjadi List):** atas permintaan user, F12 tidak lagi "Top 10 / podium juara 1-2-3" melainkan **List**: kumpulan anime dari koleksi, berperingkat (podium 1-2-3 dan nomor posisi) atau tanpa peringkat, dengan jumlah anime bebas; urutan diatur dengan seret atau tombol, dan bisa dibagikan sebagai kartu Story. Diary juga mendapat filter **Format** (Serial TV, Film, OVA, …). Detail: [log Langkah 11](../implementation/logs/step-11-rankings-log.md).
- **2026-12-21, setelah Langkah 11 (fitur baru, menunggu persetujuan):** atas permintaan user ditambahkan **F16 Film dan TV series (Should)**: selain anime, koleksi bisa berisi film dan TV series. Film dan series dicari di TMDB dengan API token milik user (disimpan hanya di perangkat), atau diisi manual. TV series dicatat dan dinilai **per musim**. Semua fitur yang ada (catatan, ulasan panjang, kartu Story, List, Statistik, backup) berlaku untuk ketiga jenis. Rencana: [Langkah 12](../implementation/step-12-titles-model.md) dan [Langkah 13](../implementation/step-13-film-series.md).
- **2026-12-21, revisi rencana F16:** halaman catatan dan halaman judul menampilkan **pemain dan kru** (anime: karakter, pengisi suara, staf, studio dari AniList; film dan series: pemain dan kru dari TMDB, per musim untuk series). Rencana: [Langkah 14](../implementation/step-14-credits.md).
- **2026-12-21, Langkah 13 (F16 selesai sebagian):** film dan series bisa dicari lewat TMDB (token milik user) atau diisi manual; series dinilai per musim. Filter dan statistik per jenis, kartu dan List untuk semua jenis. Pemain dan kru menyusul di Langkah 14. Detail: [log Langkah 13](../implementation/logs/step-13-film-series-log.md).
- **2026-12-21, Langkah 14 (F16 selesai):** halaman catatan dan halaman judul menampilkan pemain dan kru untuk anime, film, dan musim series; judul manual tidak. Detail: [log Langkah 14](../implementation/logs/step-14-credits-log.md).
- **2026-12-26, Langkah 15 (fitur baru):** atas permintaan user ditambahkan **F17 Blog publik (Should)**: review pendek yang dipilih user diterbitkan ke blog di GitHub Pages miliknya. Catatan lain tetap privat di perangkat. Rencana: [Langkah 15](../implementation/step-15-blog.md).
- **2026-12-26, Langkah 16 (F17 berubah):** List juga bisa diterbitkan, dengan rating hanya bila user memilihnya. Halaman blog dibuat oleh app blog yang terpisah; Cinescope hanya mengirim data. Rencana: [Langkah 16](../implementation/step-16-blog-kirim-data.md).
