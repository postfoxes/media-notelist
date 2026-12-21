# Uji manual Langkah 09 - Deploy & rilis 1.0.0 (PowerShell 5.1+)
# Pemeriksaan yang sama dengan workflow GitHub Actions (tes, keamanan, versi), membuat 5.000
# catatan uji di local-data\ (tidak di-commit), lalu menyalakan server lokal untuk uji performa.
# Tidak mengubah apa pun di luar folder proyek.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. Cek versi (dibanding commit Langkah 08) ==" -ForegroundColor Cyan
node scripts/check-version.mjs b5a9461
$results['Cek versi'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 4. Data uji 5.000 catatan ==" -ForegroundColor Cyan
node scripts/gen-test-data.mjs 5000 local-data/uji-5000.json
$ignored = git check-ignore local-data/uji-5000.json
$results['Data uji'] = if ($LASTEXITCODE -eq 0 -and $ignored) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-14} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 5. Server lokal ==" -ForegroundColor Cyan
Write-Host "File uji: $Project\local-data\uji-5000.json (impor lewat Pengaturan di profil/browser uji, bukan data aslimu)." -ForegroundColor Yellow
Write-Host "Membuka http://127.0.0.1:$Port/#/pengaturan . Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/#/pengaturan"
node scripts/dev-server.mjs $Port
