# Uji manual Langkah 08 - PWA & offline (PowerShell 5.1+)
# Menjalankan tes otomatis + cek keamanan + cek daftar file service worker, lalu menyalakan
# server lokal dengan service worker AKTIF (?sw=1) untuk uji offline dan pasang app.
# Tidak mengubah apa pun di luar folder proyek. Data uji hanya tersimpan di browser untuk alamat 127.0.0.1:5173.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk daftar file service worker) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. File service worker ==" -ForegroundColor Cyan
$sw = Test-Path -LiteralPath (Join-Path $Project 'app\sw.js')
$manifest = Get-Content -LiteralPath (Join-Path $Project 'app\sw-manifest.js') -Raw
$version = (Get-Content -LiteralPath (Join-Path $Project 'app\version.js') -Raw) -replace "(?s).*APP_VERSION = '([^']+)'.*", '$1'
Write-Host "sw.js ada: $sw; versi app: $version"
$results['File SW'] = if ($sw -and $manifest.Contains("CS_VERSION = '$version'")) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 4. Server lokal (service worker aktif) ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/?sw=1#/diary . Ikuti langkah cek di chat. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Write-Host "Untuk uji 'server mati': tekan Ctrl+C di sini, lalu muat ulang tab app." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/?sw=1#/diary"
node scripts/dev-server.mjs $Port
