# Uji manual Langkah 06 - Ulasan Panjang (carousel TikTok) (PowerShell 5.1+)
# Menjalankan tes otomatis + cek keamanan, lalu menyalakan server lokal di halaman Diary
# untuk menguji ulasan panjang dan slide TikTok (butuh internet untuk cover).
# Tidak mengubah apa pun di luar folder proyek. Data uji hanya tersimpan di browser untuk alamat 127.0.0.1:5173.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (router, keamanan, aturan data, AniList, kartu, ulasan panjang) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 3. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/#/diary . Ikuti langkah cek di chat. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/#/diary"
node scripts/dev-server.mjs $Port
