# Uji manual Langkah 16 - Cinescope hanya mengirim data blog (PowerShell 5.1+)
# Menjalankan tes dan cek, memeriksa hasil Cinescope dengan pemeriksa app blog, lalu menyalakan app dengan
# GitHub TIRUAN di http://127.0.0.1:5174. Tidak ada token asli dan tidak ada yang dikirim ke GitHub.

$ErrorActionPreference = 'Stop'
# Folder proyek. Bila skrip ini disalin ke jendela PowerShell, alamat kedua yang dipakai
# (setelah branch digabung, ganti dengan D:\media-notelist).
$Project = if ($PSScriptRoot) { Split-Path (Split-Path $PSScriptRoot) } else { 'D:\media-notelist\.claude\worktrees\blog-kirim-data-3efc1f' }
$BlogApp = 'D:\blog'             # app blog, hanya dibaca
$Port = 5174                     # port server dengan GitHub tiruan

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk tests/blog.test.mjs) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek versi (dibanding rilis 2.6.0) ==" -ForegroundColor Cyan
node scripts/check-version.mjs fddc35f
$results['Cek versi'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 4. Pemeriksa app blog menerima data Cinescope ==" -ForegroundColor Cyan
if (Test-Path -LiteralPath "$BlogApp\scripts\check-data.mjs") {
  $out = Join-Path $env:TEMP ("cinescope-blog-" + [guid]::NewGuid().ToString('N'))
  node scripts/manual-test/step-16-data.mjs $out "$BlogApp\contoh\blog\site.json"
  $made = $LASTEXITCODE
  node "$BlogApp\scripts\check-data.mjs" $out
  $results['Pemeriksa blog'] = if ($made -eq 0 -and $LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }
  if (Test-Path -LiteralPath $out) { Remove-Item -LiteralPath $out -Recurse -Force }
} else {
  Write-Host "$BlogApp tidak ditemukan, langkah ini dilewati." -ForegroundColor Yellow
  $results['Pemeriksa blog'] = 'DILEWATI'
}

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = switch ($_.Value) { 'LULUS' { 'Green' } 'DILEWATI' { 'Yellow' } default { 'Red' } }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}

if ($results.Values -contains 'GAGAL') {
  Write-Host "`nAda yang gagal, jadi server tidak dinyalakan." -ForegroundColor Red
} else {
  Write-Host "`n== 5. App dengan GitHub tiruan ==" -ForegroundColor Cyan
  Write-Host "Di Pengaturan > Blog isi repo   : Uji/blog" -ForegroundColor Yellow
  Write-Host ("dan token tiruan ini            : github_pat_" + ('a' * 40)) -ForegroundColor Yellow
  Write-Host "Isi repo tiruan bisa dilihat di : http://127.0.0.1:$Port/repo" -ForegroundColor Yellow
  Write-Host "Data di alamat ini terpisah dari data aslimu. Ctrl+C untuk berhenti." -ForegroundColor Yellow
  Start-Process "http://127.0.0.1:$Port/#/pengaturan"
  node scripts/manual-test/step-16-server.mjs $Port
}
