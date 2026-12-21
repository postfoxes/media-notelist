# Ikon app

- `app/icons/icon.svg` — favicon dan sumber ikon biasa (`icon-192.png`, `icon-512.png`, sudut membulat, latar transparan di sudut).
- `tools/icons/icon-maskable.svg` — sumber `app/icons/icon-maskable-512.png`: latar penuh tanpa sudut, gambar di dalam lingkaran aman 80% supaya tidak terpotong saat Android membentuk ikon (bulat, kotak membulat, tetes).

PNG dirender dari SVG dengan browser headless (Edge/Chrome) pada ukuran persis, tanpa latar transparan untuk versi maskable. Manifest hanya mencantumkan PNG: Chrome Android tidak memakai SVG untuk ikon layar utama, dan bila tidak menemukan ikon yang cocok ia membuat ikon huruf dari `short_name`.
