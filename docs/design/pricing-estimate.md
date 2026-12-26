Status: DISETUJUI user (2026-12-20) — ditutup di Langkah 10

# Estimasi biaya komponen berbayar

Mata uang: USD per bulan, kecuali disebut lain. Estimasi berdasarkan harga publik per 2026-12-20, bukan quote final.

## Komponen

| Komponen | Diperkenalkan di | Tier/plan | Estimasi biaya | Asumsi penggunaan | Catatan |
|---|---|---|---|---|---|
| GitHub Pages (hosting statis) | Langkah 3, dikonfirmasi T6 | Gratis, repo publik | $0 | < 50 MB bandwidth/bulan, app < 350 KB (Langkah 2, 6) | Batas lunak 100 GB/bulan & 1 GB situs |
| AniList GraphQL API + CDN cover | Langkah 3, dikonfirmasi T4 | Gratis, tanpa API key | $0 | < 30 request/menit, ±5–20 request per sesi | Risiko: batas rate atau ketentuan berubah |
| TMDB API + CDN poster (F16, Langkah 13, dipakai sejak 2.1.0) | Revisi 2026-12-21 | Gratis, pemakaian non-komersial dengan atribusi; token milik user | $0 | Beberapa puluh request per sesi pencarian | Butuh akun TMDB; ketentuan bisa berubah |
| Instagram (share Story) | Langkah 3 | — | $0 | Lewat share sheet OS | Tidak ada API berbayar |
| IndexedDB / service worker | Langkah 4, 6 | Bawaan browser | $0 | ≤ 10 MB data + ≤ 90 MB cache gambar | Memakai kuota penyimpanan HP |
| Penyimpanan backup (Google Drive/Files) | Langkah 7 | Milik user | $0 | File JSON ≤ 10 MB | Masuk kuota Drive gratis 15 GB |
| GitHub Actions (CI/CD) | Langkah 10 | Gratis untuk repo publik | $0 | Beberapa run per bulan, < 1 menit per run | |
| Akun GitHub + 2FA | Langkah 8 | Gratis | $0 | — | |

## Opsional (belum dipilih)

| Komponen | Biaya | Kapan dibutuhkan |
|---|---|---|
| Domain sendiri (mis. `.my.id` / `.com`) | ±$1–15 per tahun | Hanya bila ingin URL selain `<user>.github.io` |
| Backend sinkronisasi (mis. Supabase free tier) | $0 di tier gratis, $25/bulan tier Pro | Hanya bila nanti butuh sinkron antar perangkat (di luar cakupan) |

## Ringkasan total (penutup Langkah 10)

| Periode | Total |
|---|---|
| **Per bulan** | **$0** |
| **Per tahun** | **$0** (atau ±$1–15 bila memakai domain sendiri) |

Seluruh komponen berada di tier gratis. Catatan: ini estimasi dari harga dan batas publik saat ini, bukan quote final. Risiko biaya muncul hanya bila (1) GitHub mengubah kebijakan Pages/Actions untuk repo publik, (2) AniList mengubah syarat akses, atau (3) app berkembang ke sinkronisasi/banyak pengguna — ketiganya akan memicu peninjauan ulang dokumen ini.

- **2026-12-26, Langkah 15 (blog publik):** repo publik dan GitHub Pages gratis; total tetap $0.
