# Uji manual Langkah 14 - pemain dan kru (PowerShell 5.1+)
# Menjalankan tes dan cek, lalu menyalakan server lokal di http://127.0.0.1:5173 dan membuka Diary.
# Tidak mengubah apa pun di luar folder proyek. Token TMDB kamu tidak disentuh skrip ini: isi sendiri di app.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk tests/credits.test.mjs) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek versi (dibanding log Langkah 13) ==" -ForegroundColor Cyan
node scripts/check-version.mjs 8426907
$results['Cek versi'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 4. Bagian Pemain & kru terpasang ==" -ForegroundColor Cyan
$detail = Get-Content -LiteralPath (Join-Path $Project 'app\js\views\detail.js') -Raw
$ok = ([regex]::Matches($detail, 'creditsSection\(')).Count -eq 2
Write-Host ($(if ($ok) { 'Halaman catatan dan halaman judul memanggil creditsSection' } else { 'creditsSection belum terpasang di kedua halaman' }))
$results['Pemain & kru'] = if ($ok) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Membuka http://127.0.0.1:$Port/#/diary . Ctrl+C untuk berhenti." -ForegroundColor Yellow
Write-Host "Data di alamat ini terpisah dari data aslimu di GitHub Pages." -ForegroundColor Yellow
$busy = $false
try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $Port); $busy = $c.Connected; $c.Close() } catch { $busy = $false }
Start-Process "http://127.0.0.1:$Port/#/diary"
if ($busy) {
  Write-Host "Server lokal sudah berjalan di port $Port; memakai yang itu." -ForegroundColor Yellow
} else {
  node scripts/dev-server.mjs $Port
}
