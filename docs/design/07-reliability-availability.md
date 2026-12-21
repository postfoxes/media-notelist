Status: DISETUJUI user (2026-12-20)

# Langkah 7 — Reliability & availability

## SLA/SLO dari user

Ditetapkan user: **"jalan saat dipakai"**, tanpa target uptime. Diterjemahkan menjadi tujuan yang bisa diperiksa:

| Tujuan | Ukuran |
|---|---|
| **O1 — Data tidak hilang** (paling penting) | Catatan yang sudah disimpan tidak hilang karena bug app, pembaruan app, atau pembersihan browser, selama user punya backup ≤ 30 hari |
| O2 — App bisa dibuka kapan pun | Terbuka offline dari cache setelah kunjungan pertama, tidak bergantung pada GitHub Pages atau AniList |
| O3 — Gangguan luar tidak merusak | AniList/GitHub Pages mati ⇒ hanya pencarian/pembaruan yang tertunda; diary, editor, kartu Story, backup tetap jalan |
| O4 — Gagal dengan jelas | Setiap kegagalan menampilkan pesan Bahasa Indonesia + langkah selanjutnya, bukan layar kosong |

Tidak ada SLO uptime atau latensi server: semua berjalan di perangkat.

## Mode kegagalan & mitigasi

| # | Kegagalan | Dampak | Kemungkinan | Mitigasi |
|---|---|---|---|---|
| K1 | Browser menghapus data situs (cache dibersihkan, ruang disk penuh, Safari iOS menghapus data situs yang tidak dibuka 7 hari bila **tidak** di-install) | Semua catatan hilang | Sedang | (a) Minta `navigator.storage.persist()` saat catatan pertama disimpan; (b) dorong "Add to Home Screen" (PWA ter-install tidak terkena aturan 7 hari Safari); (c) pengingat backup; (d) tampilkan status "Penyimpanan permanen: ya/tidak" di Pengaturan |
| K2 | User lupa backup | Tidak ada pemulihan dari K1/K5 | Tinggi | Banner pengingat bila `lastBackupAt` > 30 hari **dan** ada catatan baru sejak backup; ekspor 1 ketukan langsung ke share sheet (Google Drive, Files, WhatsApp ke diri sendiri) |
| K3 | Migrasi skema gagal di tengah jalan | DB rusak / app tidak terbuka | Rendah | Migrasi berjalan di transaksi `versionchange` IndexedDB yang otomatis batal seluruhnya bila error; sebelum migrasi, app menawarkan ekspor; fungsi migrasi diuji unit dengan data versi lama |
| K4 | Penulisan ganda store gagal (anime + catatan) | Catatan yatim | Rendah | Satu transaksi `readwrite` (Langkah 4, Q6); validasi sebelum tulis |
| K5 | Bug app menimpa/menghapus data | Data rusak | Rendah | Hanya modul `entries` yang menulis; urungkan hapus 5 detik (R6); impor `replace` meminta konfirmasi + menawarkan ekspor dulu; tes unit modul data |
| K6 | IndexedDB tidak tersedia (mode privat lama, kuota penuh) | Tidak bisa menyimpan | Rendah | Deteksi saat start; error `STORAGE_FAILED` dengan pesan "Penyimpanan tidak tersedia — keluar dari mode privat / kosongkan ruang"; app tidak pura-pura menyimpan |
| K7 | AniList down / lambat / 429 | Tidak bisa mencari | Sedang | Timeout 10 detik; pesan sesuai kode error (Langkah 5); tombol "Coba lagi" manual; tidak ada retry otomatis berulang (menghindari memperparah 429). Satu-satunya retry otomatis: 1× setelah 1 detik untuk kegagalan jaringan sementara (bukan 429/4xx) |
| K8 | URL cover AniList berubah / gambar hilang | Thumbnail kosong | Sedang | Gambar gagal ⇒ blok warna `cover.color` + inisial judul; snapshot diperbarui saat dibuka bila > 30 hari (R8) |
| K9 | GitHub Pages down | Tidak bisa install/memperbarui app | Rendah | App yang sudah ter-cache tetap jalan (O2) |
| K10 | Service worker menyajikan versi lama / versi baru rusak | App macet di versi buggy | Sedang | Versi cache per rilis; saat SW baru siap, tampilkan "Versi baru tersedia — Muat ulang" (tidak memaksa di tengah mengetik); rilis darurat bisa mengganti `sw.js` dengan versi yang membersihkan cache & unregister diri; data di IndexedDB tidak tersentuh oleh pembaruan SW |
| K11 | Share ke Instagram gagal / tidak didukung | Kartu tidak terkirim | Sedang | Fallback unduh PNG (Langkah 5); kartu tetap bisa dibuat ulang kapan saja |
| K12 | File impor rusak / dari app lain | Impor gagal | Rendah | `inspect()` memeriksa & menampilkan pratinjau sebelum menulis; validasi per catatan; mode `merge` sebagai default |

## Retry logic (ringkas)

| Operasi | Retry |
|---|---|
| AniList: error jaringan/timeout | 1× otomatis setelah 1 detik, lalu tombol "Coba lagi" |
| AniList: 429 | Tidak otomatis; tunggu `Retry-After` dan tampilkan hitung mundur |
| AniList: 4xx lain / `errors` GraphQL | Tidak |
| Memuat cover untuk kartu Story | 1× otomatis; lalu kartu dibuat tanpa gambar |
| Tulis IndexedDB | Tidak (transaksi atomik; error ditampilkan) |

## Failover

Tidak ada server, jadi failover = **degradasi bertahap**: app shell dari cache → data dari IndexedDB → fitur jaringan dinonaktifkan dengan label "Butuh internet". Tidak ada redundansi aktif-pasif yang perlu dirancang.

## Strategi backup & pemulihan

| Aspek | Keputusan |
|---|---|
| Apa | Seluruh DB (anime, catatan, peringkat, meta) dalam satu file JSON berversi (Langkah 5) |
| Kapan | Manual oleh user; pengingat setiap 30 hari bila ada perubahan. Juga ditawarkan otomatis sebelum migrasi skema dan sebelum impor `replace` |
| Di mana | Di luar browser: lewat share sheet ke Google Drive / Files / chat ke diri sendiri. Disarankan simpan ≥ 2 file terakhir |
| Pemulihan | Pengaturan → Impor → pratinjau → `merge` atau `replace` |
| Uji pemulihan | Bagian dari tes Fase 2: ekspor → hapus data situs → impor → jumlah & isi catatan identik |
| Backup otomatis ke cloud | Tidak (butuh akun/server; di luar cakupan). Ditinjau ulang bila nanti ada sinkronisasi |

## Monitoring & alerting

Tanpa layanan eksternal (privasi N5, biaya N6):

- **Log error lokal**: 50 error terakhir (kode, pesan, waktu, rute, versi app) disimpan di localStorage; tampil di Pengaturan → "Laporan error" dengan tombol **Salin** untuk dikirim ke pengembang (diri sendiri/AI) saat debugging. Tidak berisi isi review.
- **Indikator kesehatan di Pengaturan**: versi app, jumlah catatan, ukuran penyimpanan terpakai (`navigator.storage.estimate()`), status penyimpanan permanen, tanggal backup terakhir.
- **"Alert"** = banner di dalam app: backup > 30 hari, penyimpanan tidak permanen, versi baru tersedia, penyimpanan hampir penuh (> 80% kuota).

## Komponen berbayar

Tidak ada. Backup memakai penyimpanan milik user (Drive/Files) lewat share sheet; monitoring lokal. [pricing-estimate.md](pricing-estimate.md) tidak berubah.

## Catatan revisi selama implementasi

- **2026-12-21, Langkah 07 (backup & monitoring):** pengingat backup juga muncul bila belum pernah backup sama sekali, 30 hari setelah catatan pertama, dan bisa ditunda 7 hari ("Nanti"). Banner "penyimpanan tidak permanen" tidak ditampilkan di Diary (Chrome sering menolak `persist()` untuk situs yang belum di-install, jadi banner itu akan selalu muncul); statusnya ada di Pengaturan → Kesehatan dengan tombol Minta izin. Tawaran ekspor sebelum migrasi skema belum dibuat: migrasi berjalan saat database dibuka, sebelum UI ada; ditinjau saat migrasi v4 (Langkah 11). Error karena file impor yang salah tidak masuk log error (bukan kesalahan app). Detail: [log Langkah 07](../implementation/logs/step-07-backup-settings-log.md).
- **2026-12-21, Langkah 08 (K10, O2):** versi baru menunggu (`waiting`) sampai user mengetuk **Muat ulang** (`SKIP_WAITING` → `controllerchange` → reload sekali); kunjungan pertama tidak dianggap versi baru. Pembaruan dicek saat app kembali ke depan (paling sering sekali per jam) dan lewat Pengaturan → Cek pembaruan. Di server lokal service worker mati secara bawaan (`?sw=1` untuk menguji). Diuji di Edge headless: app + cover terbuka offline, alur 0.7.0 → 0.8.0 menghapus cache lama dan IndexedDB utuh. Detail: [log Langkah 08](../implementation/logs/step-08-pwa-offline-log.md).
- **2026-12-21, Langkah 11 (migrasi v4):** tawaran ekspor sebelum migrasi (K3) tetap tidak dibuat. Migrasi v3→v4 hanya menambah store kosong `rankings`, tidak mengubah atau menghapus data lama, dan berjalan dalam satu transaksi `versionchange` yang batal seluruhnya bila gagal. Untuk migrasi berikutnya yang mengubah data, tawaran ini perlu ditinjau lagi. Detail: [log Langkah 11](../implementation/logs/step-11-rankings-log.md).
- **2026-12-21, Langkah 12 (K3, migrasi v5):** tawaran ekspor sebelum migrasi **dibuat**, karena v4→v5 mengubah data lama. Saat app dibuka, database diperiksa di versinya sendiri tanpa membuat database baru; bila versinya < 5 dan ada catatan, layar **Pembaruan data** muncul sebelum migrasi. "Unduh backup dulu" menyimpan file skema 4 dari isi mentah database (bisa diimpor balik), "Lanjutkan" menjalankan migrasi sambil menampilkan pesan. 5.000 catatan dimigrasi ±4 detik. Detail: [log Langkah 12](../implementation/logs/step-12-titles-model-log.md).
- **2026-12-21, Langkah 13 (K7, TMDB):** klien TMDB memakai aturan yang sama dengan AniList: timeout 10 detik, satu kali ulang untuk galat jaringan, 429 menampilkan hitung mundur. Editor jatuh ke salinan tersimpan bila TMDB tidak bisa dihubungi atau token belum diisi, jadi catatan judul yang sudah ada tetap bisa diubah offline. Poster TMDB disimpan service worker seperti cover AniList. Detail: [log Langkah 13](../implementation/logs/step-13-film-series-log.md).
- **2026-12-21, Langkah 14 (pemain dan kru):** data diambil saat halaman dibuka, bukan saat mencatat, jadi mencatat tetap bisa offline. Data tersimpan dipakai offline; data ≥ 30 hari dipakai dulu lalu diperbarui di belakang, dan bila gagal salinan lama tetap tampil. Foto orang di-cache service worker bersama thumbnail cover. Detail: [log Langkah 14](../implementation/logs/step-14-credits-log.md).
