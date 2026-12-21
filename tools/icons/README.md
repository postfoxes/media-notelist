# Ikon app

Ikon berupa huruf **CS** dengan warna logo di header: Archivo tebal 900, "C" putih kebiruan, "S" kuning lampu, di latar gelap. Huruf diubah jadi path oleh `build_icons.py` (butuh `fontTools` dan `brotli`), jadi SVG tidak bergantung pada font.

- `app/icons/icon.svg` — favicon dan sumber ikon biasa (`icon-192.png`, `icon-512.png`, sudut membulat, latar transparan di sudut); dibuat oleh `build_icons.py`.
- `tools/icons/icon-maskable.svg` — dibuat oleh `build_icons.py`; sumber `app/icons/icon-maskable-512.png`: latar penuh tanpa sudut, gambar di dalam lingkaran aman 80% (dicek oleh skrip) supaya tidak terpotong saat Android membentuk ikon (bulat, kotak membulat, tetes).

PNG dirender dari SVG dengan browser headless (Edge/Chrome) pada ukuran persis, tanpa latar transparan untuk versi maskable. Manifest hanya mencantumkan PNG: Chrome Android tidak memakai SVG untuk ikon layar utama, dan bila tidak menemukan ikon yang cocok ia membuat ikon huruf dari `short_name`.

Revisi 2026-12-21 (2.2.1): atas permintaan user, huruf CS di ikon dibuat lebih kecil dan memakai lebar normal Archivo (100%, bukan 125% seperti di header), karena di layar HP huruf terlihat terlalu melebar ke kiri dan kanan. Lebar kata kini 204 dari 512 px (ikon biasa) dan 176 dari 512 px (maskable).
