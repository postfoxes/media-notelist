# Uji manual Langkah 10 - Statistik (PowerShell 5.1+)
# Menjalankan tes dan cek, menyiapkan 5.000 catatan uji di local-data\ (tidak di-commit),
# lalu menyalakan server lokal dan membuka halaman Statistik. Tidak mengubah apa pun di luar folder proyek.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk tests/stats.test.mjs) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek versi (dibanding log Langkah 09) ==" -ForegroundColor Cyan
node scripts/check-version.mjs 3bb6d1b
$results['Cek versi'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 4. Data uji 5.000 catatan ==" -ForegroundColor Cyan
node scripts/gen-test-data.mjs 5000 local-data/uji-5000.json
$results['Data uji'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "Data 5.000 catatan: $Project\local-data\uji-5000.json - impor hanya di profil/browser uji, bukan data aslimu." -ForegroundColor Yellow
Write-Host "Membuka http://127.0.0.1:$Port/#/statistik . Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/#/statistik"
node scripts/dev-server.mjs $Port
