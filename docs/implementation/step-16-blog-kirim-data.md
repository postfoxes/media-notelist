Status: MENUNGGU KONFIRMASI

# Langkah 16 — Cinescope hanya mengirim data blog

Permintaan user (2026-12-26): blog punya app sendiri (repo `postfoxes/blog-app`) yang membuat semua halaman dan mengelola tulisan. Cinescope mengirim data review dan List, dan tidak lagi membuat halaman. Langkah ini menggantikan pembuat halaman dari [Langkah 15](step-15-blog.md).

Acuan: kontrak data di repo app blog, `docs/kontrak-data-cinescope.md` (versi dokumen 2).

## Cara kerja

| Berkas di repo blog | Ditulis | Isi |
|---|---|---|
| `cinescope/reviews.json` | Cinescope | Review yang terbit (`cinescope-blog` versi 2, dengan `titleId` dan `kind`) |
| `cinescope/lists.json` | Cinescope | List yang terbit (`cinescope-lists` versi 1) |
| `blog/site.json` | app blog | Dibaca Cinescope: `format`, `title`, `author`, `hidden` |
| lainnya | app blog atau pemilik | Tidak dibaca dan tidak diubah |

- Repo tanpa `blog/site.json` berformat `blog-site` ditolak sebelum ada penulisan, begitu juga repo kosong, repo privat, dan data yang tidak bisa dibaca utuh atau versinya lebih baru.
- Satu tindakan = satu commit di atas `base_tree` terakhir, dengan `force: false`. Bila branch berubah di tengah jalan, semuanya dibaca ulang dan perubahan diterapkan lagi, paling banyak 3 kali.
- Data diperiksa dengan aturan yang sama seperti app blog sebelum dikirim. Kolom yang tidak dikenal dipertahankan.
- Pesan commit umum ("Perbarui review", "Tarik List"). `author` dan `committer` memakai alamat noreply dari `GET /user`; bila alamat itu tidak bisa dibuat, tidak ada commit.
- `hidden` tampil sebagai "Disembunyikan di blog". Status dibaca ulang di belakang saat layar blog dibuka (paling sering sekali per menit), atau lewat **Muat ulang status**. Cinescope tidak pernah mengubah `hidden`.

## Rating di List

- **Sertakan rating** mati secara bawaan. Bila mati, kolom `rating` tidak ada di data yang dikirim.
- Bila hidup, blog dibaca ulang lalu app menyebutkan berapa rating yang berasal dari catatan yang reviewnya tidak diterbitkan. Review yang disembunyikan di app blog dihitung sebagai tidak diterbitkan. Dialog ini juga muncul setiap kali List dengan rating diperbarui.
- Rating yang dipakai adalah rating catatan terbaru untuk judul itu, sama seperti di layar List.
- Mematikannya lagi menghapus rating dari data terbaru; app menyebutkan bahwa yang pernah dikirim tetap ada di riwayat repo.
- Pilihan ini tidak disimpan di List. Sebelum terbit selalu mulai dari mati, setelah terbit mengikuti keadaan di blog. Jadi skema database dan format backup tidak berubah.

## Memperbarui dari 2.6.0

- Catatan, List, ulasan panjang, dan token tidak disentuh. Skema database tetap.
- Pengaturan blog 2.6.0 ditandai "perlu dihubungkan ulang", karena repo lama tidak bisa dipakai versi ini. Token yang tersimpan dipakai lagi bila isian token dikosongkan.
- Review yang sudah terbit dengan 2.6.0 tetap publik di repo lama. App menyebutkannya; menghapusnya dilakukan di GitHub.

## Penyimpanan di perangkat

`cs.blog` (kini dengan `v: 2`), `cs.blogPosts`, `cs.blogLists` (baru), `cs.githubToken`. Semuanya di luar file backup. Kunci `bk.*` dan database `blogkelola` milik app blog tidak pernah disentuh.

## Pengujian

- `tests/blog.test.mjs` dengan GitHub tiruan membuktikan syarat di akhir kontrak: berkas di luar `cinescope/` tetap sama; `rating` tidak ada bila pilihan mati; repo yang belum disiapkan ditolak sebelum penulisan; commit memakai noreply dan pesan tanpa judul; perubahan app blog di tengah jalan tidak hilang. Juga: peralihan dari 2.6.0, `hidden`, dan contoh data app blog yang dibaca lalu ditulis ulang tanpa perubahan.
- Hasil Cinescope DITERIMA oleh `scripts/check-data.mjs` milik app blog, dengan dan tanpa rating.
- Browser di lebar 360 px dengan GitHub tiruan: hubungkan ulang dari 2.6.0, repo ditolak, terbit, perbarui, dan tarik review serta List, dialog rating, "Disembunyikan di blog", tema gelap.
- Belum diuji dengan GitHub sungguhan. Penyambungan ke repo `blog` adalah langkah 12 app blog, setelah versi ini tayang.
- Skrip uji: `scripts/manual-test/step-16.ps1`.
- Rilis **2.7.0**.
