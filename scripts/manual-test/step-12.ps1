# Uji manual Langkah 12 - model judul umum dan migrasi skema v5 (PowerShell 5.1+)
# 1) Menjalankan tes dan cek. 2) Menyalakan versi LAMA 1.3.1 (diambil dari git ke folder sementara
# di %TEMP%) supaya kamu bisa mengisi data uji. 3) Mematikannya dan menyalakan versi BARU 2.0.0 di
# alamat yang sama, sehingga database lama itu benar-benar dimigrasi.
# Memakai port 5180, jadi data di http://127.0.0.1:5173 dan data aslimu di GitHub Pages tidak tersentuh.
# Satu-satunya yang ditulis di luar folder proyek: folder %TEMP%\cinescope-1.3.1 (dihapus lagi di akhir).

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5180                     # port khusus uji ini
$OldCommit = '13933a0'           # rilis 1.3.1 (skema 4)

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk tests/titles.test.mjs) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek versi (dibanding rencana Langkah 14) ==" -ForegroundColor Cyan
node scripts/check-version.mjs 9fb0b07
$results['Cek versi'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 4. Data uji 40 catatan ==" -ForegroundColor Cyan
node scripts/gen-test-data.mjs 40 local-data/uji-40.json
$results['Data uji'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 5. Salin versi lama 1.3.1 ==" -ForegroundColor Cyan
$Old = Join-Path $env:TEMP 'cinescope-1.3.1'
if (Test-Path -LiteralPath $Old) { Remove-Item -LiteralPath $Old -Recurse -Force }
New-Item -ItemType Directory -Path $Old | Out-Null
$zip = Join-Path $env:TEMP 'cinescope-1.3.1.zip'
git archive --format=zip -o $zip $OldCommit app scripts/dev-server.mjs
if ($LASTEXITCODE -ne 0) { $results['Versi lama'] = 'GAGAL' } else {
  Expand-Archive -LiteralPath $zip -DestinationPath $Old -Force
  Remove-Item -LiteralPath $zip -Force
  $results['Versi lama'] = if (Test-Path -LiteralPath (Join-Path $Old 'scripts\dev-server.mjs')) { 'LULUS' } else { 'GAGAL' }
}

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 6. Versi LAMA 1.3.1 di http://127.0.0.1:$Port ==" -ForegroundColor Cyan
$server = Start-Process -FilePath 'node' -ArgumentList @((Join-Path $Old 'scripts\dev-server.mjs'), $Port) -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 1
Start-Process "http://127.0.0.1:$Port/#/pengaturan"
Write-Host "Di browser: Pengaturan > Impor > pilih $Project\local-data\uji-40.json > Ganti semua." -ForegroundColor Yellow
Write-Host "Lalu buat satu list di tab List dan satu ulasan panjang di satu catatan." -ForegroundColor Yellow
Write-Host "Biarkan tab itu terbuka. Tekan Enter di sini kalau sudah." -ForegroundColor Yellow
[void][Console]::ReadLine()
Stop-Process -Id $server.Id -Force

Write-Host "`n== 7. Versi BARU 2.0.0 di alamat yang sama ==" -ForegroundColor Cyan
Remove-Item -LiteralPath $Old -Recurse -Force
Write-Host "Muat ulang tab tadi (F5). Harus muncul layar 'Pembaruan data'. Ctrl+C untuk berhenti." -ForegroundColor Yellow
node scripts/dev-server.mjs $Port
