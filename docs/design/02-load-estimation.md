Status: DISETUJUI user (2026-12-20)

# Langkah 2 — Estimasi beban

Tujuan: menentukan batas teknis yang benar-benar perlu dikejar, supaya arsitektur tidak overkill. Semua beban terjadi **di perangkat user** (tidak ada server aplikasi), jadi yang diukur adalah ukuran data lokal, kuota penyimpanan browser, permintaan ke AniList, dan kerja CPU di HP.

## Ringkasan

| Besaran | Perkiraan realistis | Target desain (headroom) |
|---|---|---|
| Pengguna | 1 | 1 |
| Catatan baru | 50–150 per tahun | 500 per tahun |
| Total catatan (10 tahun) | ±1.500 | **5.000** |
| Ukuran satu catatan | ±1,5 KB | 2 KB |
| Total data catatan | ±2,5 MB | **10 MB** |
| Cover tersimpan offline | ±1.500 × 40 KB ≈ 60 MB | maks. ±80 MB (dibatasi) |
| Permintaan AniList | 5–20 per sesi tambah catatan | < 30 per menit (batas AniList saat ini) |
| Kartu Story dibuat | beberapa per minggu | 1 kartu < 1,5 detik di HP menengah |
| Ukuran app (HTML+CSS+JS) | — | < 200 KB tanpa gambar |

## Asumsi dasar

- Anime yang ditonton: rata-rata 1–3 judul/season per minggu ⇒ 50–150 catatan per tahun. Target desain dinaikkan ke 500/tahun dan 5.000 total untuk menampung tonton ulang dan impor riwayat lama sekaligus.
- Panjang review rata-rata ±400 karakter; sebagian kosong, sebagian panjang (sampai 5.000 karakter).

## Rincian ukuran satu catatan

| Bagian | Isi | Perkiraan |
|---|---|---|
| Snapshot anime | id AniList, judul (romaji/inggris/native), tahun, format, episode, genre, URL cover, warna cover | ±600 B |
| Penilaian | rating, status, tanggal tonton, suka, tonton ulang, spoiler, timestamp | ±150 B |
| Review | teks bebas, rata-rata 400 karakter (UTF-8) | ±500 B–1 KB |
| **Total** | | **±1,5 KB** (dibulatkan 2 KB untuk target) |

5.000 catatan × 2 KB = **10 MB**. File ekspor JSON dengan ukuran yang sama tetap mudah disimpan/dibagikan.

## Temuan penting: localStorage tidak cukup

- `localStorage` dibatasi ±5 MB per situs dan bersifat sinkron (memblokir UI saat data besar ditulis). Target 10 MB melewati batas itu.
- **Kesimpulan untuk Langkah 3–4:** simpan catatan di **IndexedDB** (kuota ratusan MB sampai GB, asinkron). localStorage hanya untuk preferensi kecil (tema, urutan sortir, tanggal backup terakhir).

## Cover anime

Ukuran diukur langsung dari CDN AniList (2026-12-20, contoh: Frieren):

| Varian | Ukuran | Dipakai untuk |
|---|---|---|
| `medium` | ±40 KB | Thumbnail di diary/daftar |
| `large`/`extraLarge` | ±136 KB | Halaman detail dan kartu Story |

- Thumbnail di-cache oleh service worker agar diary tampil offline: 1.500 × 40 KB ≈ 60 MB. Cache dibatasi **2.000 gambar** (≈ 80 MB) dengan penghapusan yang paling lama tidak dipakai.
- Cover besar tidak di-cache permanen (hanya sementara, maks. ±50 gambar ≈ 7 MB), karena hanya dibutuhkan saat membuka detail atau membuat kartu.
- Kuota browser: Chrome Android memberi sampai ±60% ruang kosong disk per situs; Safari iOS ±1 GB sebelum bertanya. Total ±100 MB aman di keduanya.

## Permintaan ke AniList

- Batas saat ini: **30 request/menit** (header `X-RateLimit-Limit: 30`, diukur 2026-12-20; dokumentasi resmi menyebut normalnya 90, sedang diturunkan).
- Pencarian memakai jeda ketik (debounce) 400 ms dan minimal 2 huruf ⇒ satu pencarian ±1–3 request. Satu sesi menambah catatan ±5–20 request: jauh di bawah batas.
- Bila kena batas (HTTP 429), tampilkan pesan dan coba lagi setelah waktu di header `Retry-After`; tidak ada retry otomatis berulang.
- Tidak ada sinkronisasi massal ke AniList. Impor riwayat (kalau nanti ada) harus diantrekan ≤ 25 request/menit.

## Beban CPU di perangkat

| Pekerjaan | Ukuran kerja | Target |
|---|---|---|
| Membuka app & menampilkan diary | baca ≤ 5.000 catatan dari IndexedDB, render bertahap per bulan | tampil pertama < 2 detik |
| Cari/filter koleksi sendiri | filter di memori atas ≤ 5.000 objek | < 100 ms per ketikan |
| Membuat kartu Story | canvas 1080×1920, 1 gambar cover, teks | < 1,5 detik; PNG ±1–3 MB |
| Ekspor JSON | serialisasi ±10 MB | < 2 detik |

Diary tidak perlu virtual scrolling di target 5.000; cukup render per bulan secara bertahap (lazy) dan gambar `loading="lazy"`.

## Hosting statis

- Ukuran app < 200 KB, dikunjungi 1 orang: bandwidth bulanan < 50 MB. Jauh di bawah batas gratis GitHub Pages (100 GB/bulan) atau Netlify/Vercel (100 GB/bulan).

## Batas yang sengaja tidak dikejar

- Banyak pengguna bersamaan, sinkronisasi, atau server: tidak relevan untuk tahap pribadi.
- Virtual scrolling, Web Worker, atau kompresi data: baru dipertimbangkan bila koleksi > 5.000 catatan.

## Ringkasan dampak ke langkah berikutnya

1. Penyimpanan utama **IndexedDB**, bukan localStorage.
2. Service worker dengan cache thumbnail terbatas (2.000 gambar) dan cache cover besar kecil.
3. Klien AniList dengan debounce, penanganan 429, dan tanpa retry beruntun.
4. Diary dirender bertahap per bulan; tanpa optimasi lebih jauh.
