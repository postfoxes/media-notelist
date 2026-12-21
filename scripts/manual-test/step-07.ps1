# Uji manual Langkah 07 - Backup & pengaturan (PowerShell 5.1+)
# Menjalankan tes otomatis + cek keamanan, memeriksa file uji di scripts\manual-test\fixtures,
# lalu menyalakan server lokal di halaman Pengaturan untuk uji ekspor -> hapus data -> impor.
# Tidak mengubah apa pun di luar folder proyek. File backup yang kamu unduh masuk ke folder Unduhan.

$ErrorActionPreference = 'Stop'
$Project = 'D:\media-notelist'   # folder proyek
$Port = 5173                     # port server lokal

Set-Location -LiteralPath $Project
$results = [ordered]@{}

Write-Host "`n== 1. Tes otomatis (termasuk validasi file backup) ==" -ForegroundColor Cyan
npm test
$results['Tes otomatis'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 2. Cek keamanan ==" -ForegroundColor Cyan
node scripts/check-security.mjs
$results['Cek keamanan'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== 3. File uji impor ==" -ForegroundColor Cyan
$check = @'
import { parseBackup } from './app/js/logic/backup.js';
import fs from 'node:fs';
const dir = 'scripts/manual-test/fixtures/';
const read = f => fs.readFileSync(dir + f, 'utf8');
const ok = parseBackup(read('step-07-contoh-backup.json'), { schemaVersion: 3 });
const evil = parseBackup(read('step-07-file-jahat.json'), { schemaVersion: 3 });
let codes = [];
for (const f of ['step-07-versi-baru.json', 'step-07-bukan-backup.json']) {
  try { parseBackup(read(f), { schemaVersion: 3 }); codes.push('DITERIMA'); } catch (e) { codes.push(e.code); }
}
console.log(`contoh: ${ok.entries.length} catatan, ${ok.longReviews.length} ulasan panjang`);
console.log(`jahat: ${evil.entries.length} catatan lolos, ${evil.skipped.length} dilewati, prototype tercemar: ${({}).polluted === true}`);
console.log(`ditolak: ${codes.join(', ')}`);
const pass = ok.entries.length === 2 && evil.entries.length === 1 && evil.skipped.length === 4 && ({}).polluted !== true
  && codes[0] === 'IMPORT_UNSUPPORTED_VERSION' && codes[1] === 'IMPORT_INVALID_FILE';
process.exit(pass ? 0 : 1);
'@
$check | node --input-type=module -
$results['File uji impor'] = if ($LASTEXITCODE -eq 0) { 'LULUS' } else { 'GAGAL' }

Write-Host "`n== Ringkasan ==" -ForegroundColor Cyan
$results.GetEnumerator() | ForEach-Object {
  $color = if ($_.Value -eq 'LULUS') { 'Green' } else { 'Red' }
  Write-Host ("{0,-16} {1}" -f $_.Key, $_.Value) -ForegroundColor $color
}
if ($results.Values -contains 'GAGAL') { exit 1 }

Write-Host "`n== 4. Server lokal ==" -ForegroundColor Cyan
Write-Host "File uji untuk impor: $Project\scripts\manual-test\fixtures" -ForegroundColor Yellow
Write-Host "Membuka http://127.0.0.1:$Port/#/pengaturan . Ikuti langkah cek di chat. Ctrl+C untuk berhenti." -ForegroundColor Yellow
Start-Process "http://127.0.0.1:$Port/#/pengaturan"
node scripts/dev-server.mjs $Port
