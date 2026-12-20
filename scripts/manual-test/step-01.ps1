# Uji manual Langkah 01 - Fondasi proyek (PowerShell 5.1+)
# Menjalankan tes otomatis + cek keamanan, lalu menyalakan server lokal untuk dicek di browser.
# Tidak mengubah apa pun di luar folder proyek.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Node.js tersedia ==" -ForegroundColor Cyan
node --version
if ($LASTEXITCODE -ne 0) { Write-Host 'GAGAL: Node.js tidak ditemukan' -ForegroundColor Red; exit 1 }
$results['Node.js'] = 'LULUS'

Write-Host "`n== 2. Tes otomatis (node --test) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek keamanan (innerHTML/eval) ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 4. Server lokal ==" -ForegroundColor Cyan
Write-Host "Buka http://127.0.0.1:$Port/ di Chrome/Edge. Tekan Ctrl+C di sini untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/"
node scripts/dev-server.mjs $Port
