Status: SELESAI (dikonfirmasi user 2026-12-21)

# Log Langkah 03 — Pencarian AniList

## Yang dikerjakan

- `app/js/anilist.js`: `createAniList(deps)` dengan `fetch`/`sleep`/`now`/`isOnline` yang bisa diganti untuk tes; `search` dan `getById`; `mapMedia` sesuai pemetaan desain 05; timeout 10 detik; 1× coba ulang untuk error jaringan; `NETWORK_OFFLINE`, `RATE_LIMITED` (+ `retryAfterSec`), `ANIME_NOT_FOUND`, `UPSTREAM_ERROR`; abort dari pemanggil diteruskan sebagai `AbortError`; memo hasil 5 menit untuk `getById`.
- `app/js/views/search.js`: debounce 400 ms, minimal 2 huruf, `AbortController`, cache sesi 5 menit, "Muat lagi" (`hasNextPage`), hitung mundur 429, state & posisi scroll bertahan saat kembali, lencana "Sudah dicatat ×N".
- `app/js/views/cover.js`: cover lazy, fallback warna cover + inisial (K8).
- `entries.countsByAnime()`.
- Pratinjau anime terpilih di `#/catatan/baru/<id>` (diganti editor di Langkah 04).
- Tes: `tests/anilist.test.mjs` (10) — total 31 lulus. Diuji dengan AniList asli di browser.

## Commit

- `2353b96` — Langkah 03: klien AniList dan halaman Cari

## Perubahan keputusan dari desain

- **Waktu tunggu 429 memakai `X-RateLimit-Reset`.** Desain 05 menyebut header `Retry-After`; ternyata AniList tidak mengekspos `Retry-After` lewat CORS (`Access-Control-Expose-Headers` hanya memuat `X-RateLimit-*`), sehingga browser tidak bisa membacanya. Urutan: `Retry-After` bila terbaca → `X-RateLimit-Reset` → 60 detik.
- **Hasil AniList yang rusak dilewati**, bukan menggagalkan seluruh pencarian (konsisten dengan prinsip impor di desain 05 C).
- **`getById` memakai memo hasil pencarian 5 menit**, sehingga membuka editor dari hasil cari tidak butuh request tambahan (menghemat rate limit, desain 06 B4).

Catatan revisi ditambahkan ke `docs/design/05-api-design.md`.
