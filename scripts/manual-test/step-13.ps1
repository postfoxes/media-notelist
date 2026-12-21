# Uji manual Langkah 13 - film dan TV series (PowerShell 5.1+)
# Menjalankan tes dan cek, lalu menyalakan server lokal di http://127.0.0.1:5173 dan membuka halaman Cari.
# Tidak mengubah apa pun di luar folder proyek. Token TMDB kamu tidak disentuh skrip ini: isi sendiri di app.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk tests/tmdb.test.mjs) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek versi (dibanding log Langkah 12) ==" -ForegroundColor Cyan
node scripts/check-version.mjs 892b12d
$results['Cek versi'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 4. CSP mengizinkan TMDB ==" -ForegroundColor Cyan
$csp = Select-String -LiteralPath (Join-Path $Project 'app\index.html') -Pattern 'Content-Security-Policy' | Select-Object -First 1
$ok = $csp -and $csp.Line -match 'https://api\.themoviedb\.org' -and $csp.Line -match 'img-src[^;]*https://image\.tmdb\.org'
Write-Host ($(if ($ok) { 'api.themoviedb.org dan image.tmdb.org ada di CSP' } else { 'CSP belum memuat TMDB' }))
$results['CSP TMDB'] = if ($ok) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/#/pengaturan . Ctrl+C untuk berhenti." -ForegroundColor Yellow
Write-Host "Data di alamat ini terpisah dari data aslimu di GitHub Pages." -ForegroundColor Yellow
$busy = $false
try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Port); $busy = $c.Connected; $c.Close() } catch { $busy = $false }
Start-Process "http://127.0.0.1:$Port/#/pengaturan"
if ($busy) {
  Write-Host "Server lokal sudah berjalan di port $Port; memakai yang itu." -ForegroundColor Yellow
} else {
  node scripts/dev-server.mjs $Port
}
