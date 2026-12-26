Status: MENUNGGU KONFIRMASI

# Langkah 15 — Blog publik

> Sejak 2.7.0, halaman blog dibuat oleh app blog dan Cinescope hanya mengirim data: lihat [Langkah 16](step-16-blog-kirim-data.md). Bagian di bawah menjelaskan versi 2.6.0.

Permintaan user (2026-12-26): review pendek (bukan ulasan panjang) bisa dibaca orang lain di tempat seperti blog. User memilih blog publik yang terisi langsung dari app, dibanding berbagi sebagai teks.

## Cara kerja

- Blog berada di **repo GitHub publik terpisah** milik user dan tampil lewat GitHub Pages (`https://<user>.github.io/<repo>/`). Repo app tidak dipakai, supaya token blog tidak bisa mengubah app.
- App membuat halaman HTML jadi dan menulisnya lewat Git Data API. Satu kali terbit, ubah, atau tarik = **satu commit**, jadi pembaca tidak pernah melihat blog setengah jadi. Bila branch berubah di tengah jalan, blog dibaca ulang dan dicoba lagi (maks 3 kali).
- `reviews.json` di repo adalah sumber data blog. App hanya menyimpan ringkasan (`cs.blogPosts`) dan membangunnya ulang dari repo saat menghubungkan blog di perangkat lain.

| File di repo blog | Isi |
|---|---|
| `reviews.json` | Data semua review yang terbit |
| `index.html` | Daftar review, terbaru dulu |
| `r/<judul>-<id>/index.html` | Satu halaman per review; alamatnya tetap walau catatan diubah |
| `style.css`, `archivo.woff2`, `.nojekyll` | Tampilan |

## Yang menjadi publik

Judul, info judul, sampul (dimuat dari AniList/TMDB), rating, suka, tonton ulang, cara menonton, status, tanggal tonton, review, tanda spoiler, tanggal terbit, id catatan, dan Nama di kartu. Ulasan panjang dan catatan lain tidak pernah dikirim.

- Review bertanda spoiler tertutup (`<details>`) di halamannya, dan tidak tampil di daftar maupun pratinjau tautan. Teksnya tetap ada di sumber halaman dan di `reviews.json`.
- Menghapus catatan di app tidak menarik reviewnya dari blog; dialog hapus menyebutkannya, dan Pengaturan → Blog tetap bisa menariknya.

## Keamanan

- Hanya fine-grained token, dengan akses satu repo dan izin Contents: Read and write. Tersimpan di perangkat, tidak ikut backup, disamarkan di log error, hanya dikirim ke `api.github.com`.
- App menolak repo privat, repo yang berisi file lain, dan `reviews.json` yang tidak bisa dibaca utuh, sebelum menulis apa pun.
- Halaman blog tanpa JavaScript, CSP `default-src 'none'`, semua teks di-escape. Ini penting karena `<user>.github.io` adalah origin yang sama dengan app.

## Di luar cakupan

Komentar pembaca, RSS, domain sendiri, dan ulasan panjang di blog.

## Pengujian

- Tes Node (`tests/blog.test.mjs`) dengan GitHub tiruan di memori: terbit, ubah, tarik, repo kosong, branch bergeser, repo dan token yang ditolak, escape HTML, spoiler.
- Chromium headless dengan GitHub tiruan: menyiapkan blog, menerbitkan, memperbarui, menarik, dan membuka halaman blog di lebar 360 dan 1.000 px, tema terang dan gelap.
- Belum diuji dengan GitHub sungguhan: butuh repo dan token milik user. Skrip uji: `scripts/manual-test/step-15.ps1`.
- Rilis **2.6.0**.
