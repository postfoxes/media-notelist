Status: DISETUJUI user (2026-12-20)

# Langkah 8 — Security

> Dokumen ini disusun dengan bantuan AI. AI bisa melewatkan konteks spesifik proyek; bagian yang ditandai **[review manual]** perlu dicek sendiri sebelum dan sesudah implementasi.

## Threat model (perlu konfirmasi user)

### Aset & sensitivitas

| Aset | Sensitivitas | Alasan |
|---|---|---|
| Catatan: rating, tanggal tonton, status | Rendah | Selera tontonan; tidak memuat identitas |
| Review/komentar | Rendah–sedang | Opini pribadi; bisa memuat hal personal bila user menulisnya |
| File backup JSON | Sama dengan isi catatan | Salinan lengkap seluruh data |
| Kartu Story PNG | Publik setelah dibagikan | Sengaja dipublikasikan oleh user |
| Akun GitHub (pemilik repo & hosting) | **Tinggi** | Siapa pun yang menguasainya bisa mengganti kode app yang dijalankan di HP user |

Tidak ada kata sandi, token, data pembayaran, atau data identitas di dalam app.

### Siapa yang boleh mengakses

| Pihak | Akses | Keputusan |
|---|---|---|
| Pemilik (user) | Penuh, dari perangkatnya sendiri | Tanpa login (keputusan Langkah 1) |
| Orang yang memegang HP tak terkunci | Penuh | **Diterima sebagai risiko**: perlindungan bergantung pada kunci layar HP. Kunci PIN di dalam app tidak memberi keamanan nyata karena data IndexedDB tetap terbaca lewat DevTools |
| Pengunjung lain URL GitHub Pages | Hanya kode app; data mereka sendiri (kosong) | Data tidak pernah ada di server |
| AniList | Hanya kata kunci pencarian & ID anime | |
| Penonton Story Instagram | Isi kartu yang dibagikan | |

### Penyerang yang dipertimbangkan

1. **Data berbahaya dari luar**: judul/genre dari AniList atau file impor yang berisi HTML/skrip (XSS).
2. **File impor jahat**: JSON yang dirancang untuk merusak data atau membuat app hang.
3. **Rantai pasok**: kode pihak ketiga yang dimuat app berubah jadi jahat.
4. **Pengambilalihan akun GitHub** → app di-deploy ulang dengan kode jahat.
5. **Kebocoran tak sengaja**: backup/data uji ter-commit ke repo publik, spoiler/privasi lewat kartu Story, isi review masuk log.

Di luar cakupan: penyerang dengan akses fisik ke HP tak terkunci atau malware di perangkat.

## Celah umum & mitigasi

| # | Ancaman | Mitigasi |
|---|---|---|
| S1 | **XSS** dari data AniList, review, atau file impor | Semua data dirender dengan `textContent` / `createElement`, **tidak pernah** `innerHTML` dengan data. Satu helper `h(tag, attrs, children)` untuk membangun DOM. Atribut `href`/`src` hanya diisi URL yang lolos cek: `https://s4.anilist.co/` untuk cover, `https://anilist.co/anime/<id>` untuk tautan. **[review manual]**: grep `innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write` sebelum rilis |
| S2 | **Content Security Policy** sebagai lapisan kedua | `<meta http-equiv="Content-Security-Policy">` (GitHub Pages tidak bisa memasang header): `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https://s4.anilist.co blob: data:; connect-src 'self' https://graphql.anilist.co https://s4.anilist.co; font-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'`. Tanpa skrip/gaya inline |
| S3 | **File impor jahat** | Batas ukuran 50 MB sebelum dibaca; `JSON.parse` lalu **salin field yang dikenal saja** ke objek baru (bukan spread/assign objek mentah → mencegah `__proto__`/prototype pollution); validasi tipe & panjang tiap field (Langkah 5); string dipotong ke batas (judul 500, review 10.000); pratinjau sebelum menulis |
| S4 | **Rantai pasok** | Tanpa dependensi runtime dari npm/CDN: semua kode & font ada di repo. Alat pengembangan (tes) memakai Node bawaan. Bila nanti ada library, di-vendor dengan versi tetap dan dicek manual |
| S5 | **Akun GitHub diambil alih** | **[review manual — tindakan user]**: aktifkan 2FA di akun GitHub, jangan pakai token akses yang tidak perlu, aktifkan branch protection untuk branch yang di-deploy |
| S6 | **Backup/data pribadi ter-commit** | `.gitignore` memuat `*.backup.json`, `anime-diary-*.json`, folder `local-data/`; data uji hanya sintetis; cek `git status` sebelum commit (aturan Fase 2) |
| S7 | **Spoiler / privasi lewat kartu Story** | Review bertanda spoiler tidak ditampilkan di kartu; kutipan dibatasi 280 karakter; pratinjau penuh sebelum Bagikan; PNG dari canvas tidak membawa metadata lokasi/EXIF |
| S8 | **Isi review bocor ke log** | Log error lokal hanya berisi kode, pesan teknis, rute, versi; tidak ada isi review atau judul |
| S9 | **Kebocoran via referrer** | `<meta name="referrer" content="no-referrer">` agar AniList tidak menerima URL halaman (yang bisa memuat ID catatan) |
| S10 | **Tautan eksternal** | Tautan ke AniList memakai `rel="noopener noreferrer"` |
| S11 | **Service worker menyajikan konten salah** | SW hanya menangani same-origin + daftar origin AniList yang diizinkan; respons cover di-cache hanya bila `ok` dan `Content-Type` `image/*` |
| S12 | **Clickjacking** | Risiko rendah (tidak ada aksi berbahaya satu-klik tanpa konfirmasi); `frame-ancestors` tidak bisa lewat meta. Aksi destruktif (impor `replace`, hapus) butuh konfirmasi |
| S13 | **Konten dewasa di hasil cari** | `isAdult: false` di query AniList (Langkah 5) |

## Autentikasi & otorisasi

Tidak ada (keputusan Langkah 1). Tidak ada endpoint, sesi, atau token yang bisa dicuri. Bila nanti ada sinkronisasi/akun, bagian ini harus dirancang ulang — **[review manual]** wajib di titik itu.

## Pemeriksaan keamanan di Fase 2

- Tes unit untuk validator impor: file dengan `__proto__`, tipe salah, string sangat panjang, `<script>` di judul.
- Grep sebelum setiap rilis: `innerHTML|insertAdjacentHTML|outerHTML|document\.write|eval\(|new Function`.
- Cek console browser bebas pelanggaran CSP.
- **[review manual]** satu kali oleh user: baca daftar S1–S13 dan cocokkan dengan perilaku app nyata sebelum dipakai rutin.

## Komponen berbayar

Tidak ada. 2FA GitHub gratis; tidak perlu WAF, secret manager, atau layanan scanning. [pricing-estimate.md](pricing-estimate.md) tidak berubah.

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). `.gitignore` ditambah pola `cinescope-*.json` (pola lama tetap ada). Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 07 (S3):** validator impor menyalin field yang dikenal saja ke objek baru, memotong review ke 10.000 dan judul ke 500 karakter, membatasi 100.000 record per store, dan menolak `id` catatan di luar `[A-Za-z0-9-]{1,64}`. Dites dengan `__proto__`, `constructor.prototype`, tipe salah, string sangat panjang, `<script>`/`<img onerror>` di judul dan review (disimpan sebagai teks, dirender dengan `textContent`), serta URL cover non-AniList (dikosongkan). Detail: [log Langkah 07](../implementation/logs/step-07-backup-settings-log.md).
- **2026-12-21, Langkah 12 (S3, judul umum):** validator judul (`normalizeTitle`) memeriksa format kunci dan mencocokkan `kind` dengan kunci, lalu membatasi host cover per sumber: `s4.anilist.co` untuk AniList, `image.tmdb.org` untuk TMDB, tanpa cover untuk judul manual. Kunci judul di rute dicocokkan dengan pola yang sama (`TITLE_ID_PATTERN`). Dites dengan kunci palsu (`imdb:1`), `kind` yang tidak cocok, dan cover dari host lain. Detail: [log Langkah 12](../implementation/logs/step-12-titles-model-log.md).
- **2026-12-21, Langkah 13 (token TMDB):** token API milik user disimpan di `localStorage` (`cs.tmdbToken`), dikirim hanya di header `Authorization` ke `api.themoviedb.org` (CSP `connect-src`), tidak pernah di URL, tidak ikut backup, dan disamarkan di laporan error. Kolom token bertipe password dan token diuji ke TMDB sebelum disimpan. Respons TMDB dinormalkan seperti AniList: field yang dikenal saja, path poster harus berbentuk `/nama.jpg` di `image.tmdb.org`. Dites dengan Edge dan respons tiruan: token tidak ditemukan di URL, file backup, maupun log. Detail: [log Langkah 13](../implementation/logs/step-13-film-series-log.md).
- **2026-12-21, Langkah 14 (pemain dan kru):** respons AniList dan TMDB dinormalkan (field yang dikenal saja, nama ≤ 120 karakter, jumlah dibatasi); foto hanya dari `s4.anilist.co/file/anilistcdn/(character|staff)/…` dan path profil `image.tmdb.org`, sehingga CSP tidak bertambah host. Semua teks lewat `textContent`. Data pemain tidak ikut backup. Detail: [log Langkah 14](../implementation/logs/step-14-credits-log.md).
- **2026-12-26, S7:** atas permintaan user, kutipan review di kartu Story dibatasi 12 baris (dulu 280 karakter). Review bertanda spoiler tetap tidak ditampilkan dan pratinjau penuh tetap ada sebelum Bagikan.
- **2026-12-26, Langkah 15 (blog publik):** hanya fine-grained token (`github_pat_`) yang diterima, supaya aksesnya bisa dibatasi ke repo blog. Token disimpan di `localStorage` (`cs.githubToken`), dikirim hanya ke `api.github.com` (ditambahkan ke `connect-src`), tidak ikut backup, dan disamarkan di log error. App menolak repo privat dan repo yang berisi hal lain. Halaman blog tanpa skrip dengan CSP `default-src 'none'` dan semua teks di-escape, karena blog di `github.io` berbagi origin dengan app. Review yang ditarik tetap ada di riwayat repo; app menyebutkannya sebelum menarik. Rencana: [Langkah 15](../implementation/step-15-blog.md).
- **2026-12-26, Langkah 16 (data blog):** hanya dua berkas di `cinescope/` yang ditulis, dan repo tanpa `blog/site.json` ditolak sebelum penulisan. Rating di List tidak ikut dikirim kecuali dipilih; data diperiksa sekali lagi sebelum dikirim. Commit memakai alamat noreply dan pesan tanpa judul. Token Cinescope tersendiri, bukan token app blog. App blog berbagi origin; kunci `bk.*` dan database `blogkelola` tidak disentuh. Rencana: [Langkah 16](../implementation/step-16-blog-kirim-data.md).
