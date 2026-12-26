Status: DISETUJUI user (2026-12-20)

# Langkah 10 — Deployment & maintenance

## Keputusan dari user

| Topik | Keputusan |
|---|---|
| Lingkungan deploy | Hosting statis gratis: **GitHub Pages, repo publik** (Langkah 1, T6) |
| Frekuensi rilis | **Usulan: ad-hoc** — rilis kapan saja satu fitur/perbaikan selesai, perkiraan beberapa kali per bulan saat pengembangan aktif, lalu jarang. Disetujui user 2026-12-20. |

Konsekuensi: pipeline cukup **satu workflow sederhana**; tanpa staging, tanpa container, tanpa orkestrasi.

## Struktur repo

```
media-notelist/
├── app/                 # SATU-SATUNYA folder yang di-deploy
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── version.js       # APP_VERSION, dipakai juga sebagai nama cache SW
│   ├── css/  js/  fonts/  icons/
├── tests/               # node --test (tidak di-deploy)
├── scripts/             # generator data uji, skrip uji manual (tidak di-deploy)
├── docs/  tools/        # dokumentasi & viewer (tidak di-deploy)
├── .github/workflows/deploy.yml
├── CHANGELOG.md
└── .gitignore
```

Folder `docs/` dipakai untuk dokumentasi, jadi **tidak** memakai opsi Pages "deploy dari folder /docs"; deploy dilakukan oleh GitHub Actions dari `app/`. Semua URL di app relatif (`./js/...`) supaya jalan di path `https://<user>.github.io/media-notelist/`.

## Pipeline CI/CD

`.github/workflows/deploy.yml` — dipicu push ke `main` (dan manual `workflow_dispatch`):

| Tahap | Isi | Gagal ⇒ |
|---|---|---|
| 1. Checkout | `actions/checkout` | — |
| 2. Tes | `node --test tests/` dengan `actions/setup-node` (Node LTS) | Deploy dibatalkan |
| 3. Cek keamanan | `grep` pola terlarang (`innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`) di `app/js/` (S1) | Deploy dibatalkan |
| 4. Cek versi | `APP_VERSION` di `app/version.js` harus berubah dibanding deploy terakhir bila ada file `app/` yang berubah (supaya cache SW diperbarui, K10) | Deploy dibatalkan |
| 5. Upload & deploy | `actions/upload-pages-artifact` (path `app/`) → `actions/deploy-pages` | — |

Biaya: menit GitHub Actions gratis tak terbatas untuk repo publik. Tanpa secret: deploy memakai izin bawaan `pages: write` + `id-token: write`.

## Versi & rilis

- **Semantic versioning** di `app/version.js` (mis. `1.2.0`): MAJOR = perubahan format backup/skema yang tidak kompatibel, MINOR = fitur, PATCH = perbaikan.
- `CHANGELOG.md` diperbarui di setiap rilis (ditulis di commit yang sama).
- Tag git `vX.Y.Z` dan push hanya atas permintaan user (aturan Fase 2).
- Nama cache service worker = `anime-diary-<APP_VERSION>`; SW baru menghapus cache app lama saat aktif, tetapi **tidak** menyentuh cache cover dan IndexedDB.

### Checklist rilis

1. `node --test` lulus di lokal.
2. Naikkan `APP_VERSION`, tulis `CHANGELOG.md`.
3. Cek di Chrome desktop (DevTools mobile) + HP: buka, tambah catatan, buat kartu, ekspor.
4. Bila skema berubah: uji migrasi dengan file backup versi lama (K3).
5. Push ke `main` → workflow hijau → buka URL Pages, pastikan banner "Versi baru tersedia" muncul di HP yang sudah ter-install.

## Rollback

1. `git revert <commit>` → naikkan PATCH → push. Workflow men-deploy ulang dalam ±1–2 menit.
2. HP yang ter-install menerima versi baru lewat banner pembaruan SW.
3. Bila versi rusak sampai SW tidak bisa memperbarui diri: deploy `sw.js` "pembersih" (hapus cache app + `unregister`) sebagai rilis darurat (K10). Data IndexedDB aman.

## Monitoring & logging

Sesuai Langkah 7, tanpa layanan eksternal:

- Status deploy: tab **Actions** di GitHub (email otomatis bila workflow gagal — fitur bawaan GitHub, gratis).
- Kesehatan app: halaman Pengaturan (versi, jumlah catatan, penyimpanan, backup terakhir) + log 50 error lokal yang bisa disalin.
- Tidak ada analytics/telemetri (privasi N5).

## Pemeliharaan berkala

| Kapan | Tugas |
|---|---|
| Setiap rilis | Checklist rilis di atas |
| Setiap 3 bulan | Buka app di HP; cek pencarian AniList masih jalan (skema/rate limit API bisa berubah); ekspor backup |
| Setiap 6 bulan | Cek perubahan dukungan Web Share/PWA di Chrome & Safari; perbarui versi action GitHub (`actions/*`) bila ada peringatan deprecation |
| Bila AniList berubah | Perbaiki modul `anilist` saja (pemetaan terisolasi, Langkah 5); tes pemetaan di `tests/` |
| Bila koleksi > 5.000 / pindah ke publik | Lihat pemicu tinjau ulang Langkah 6 |

## Scaling ke depan

Tidak ada pekerjaan scaling server. Arah evolusi yang mungkin, sudah disiapkan oleh desain:

1. Sinkronisasi antar perangkat → tambah backend (mis. Supabase) + akun; skema `updatedAt` sudah mendukung last-write-wins (T10). Akan mengubah Langkah 3, 7, 8 dan biaya.
2. Domain sendiri → tambahkan file `CNAME` di `app/` + DNS; ±$1–15/tahun.
3. Framework UI (T3 opsi B) bila kode view membesar.

## Komponen berbayar

Tidak ada yang baru: GitHub Actions gratis untuk repo publik. Ringkasan biaya total ditutup di [pricing-estimate.md](pricing-estimate.md).

## Catatan revisi saat implementasi

- **2026-12-21, Langkah 05 (ganti nama):** aplikasi berganti nama dari *Anime diary* menjadi **Cinescope**, ditampilkan sebagai **CS** di UI (judul tab, merek di top bar, `short_name` manifest). Nama cache service worker menjadi `cinescope-<APP_VERSION>`. Detail: [log Langkah 05](../implementation/logs/step-05-story-card-log.md).
- **2026-12-21, Langkah 08:** setiap rilis yang mengubah `app/` wajib menaikkan `APP_VERSION` **dan** menjalankan `node scripts/gen-sw-manifest.mjs`; `npm test` gagal bila `app/sw-manifest.js` tertinggal, jadi pengecekan versi di CI (Langkah 09) ikut tertutup tes itu. Nama cache: `cinescope-<versi>` (file app), `cinescope-covers-medium`, `cinescope-covers-large`. Detail: [log Langkah 08](../implementation/logs/step-08-pwa-offline-log.md).
- **2026-12-21, Langkah 09 (deploy):** workflow memakai checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5 (versi awal memicu peringatan Node.js 20). Cek versi dilakukan `scripts/check-version.mjs` terhadap commit sebelum push. App: https://postfoxes.github.io/media-notelist/. Manifest hanya mencantumkan ikon PNG (Chrome Android tidak memakai SVG untuk layar utama) dengan ikon maskable terpisah; ikon app berupa huruf CS, dibuat oleh `tools/icons/build_icons.py`. Email commit memakai noreply GitHub. Detail: [log Langkah 09](../implementation/logs/step-09-deploy-log.md).
- **2026-12-26, cek versi manual:** Pengaturan → Aplikasi menampilkan versi terpasang dan tombol Cek versi terbaru / Perbarui ke X. Service worker didaftarkan dengan `updateViaCache: 'none'`, karena yang berubah tiap rilis hanya `sw-manifest.js` (diimpor `sw.js`) dan GitHub Pages memberi cache 10 menit. `checkForUpdate()` menunggu pemasangan selesai dan melempar galat bila gagal.
