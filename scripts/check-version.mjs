// Release check (desain 10, tahap 4): when files under app/ changed since the last deployed
// commit, APP_VERSION in app/version.js must have changed too (otherwise installed apps keep the
// old service worker cache, K10). Usage: node scripts/check-version.mjs <base-commit>
// With no base, or a base git does not know (first push, force push), the check passes.
import { execFileSync } from 'node:child_process';

const base = process.argv[2];
const head = process.argv[3] || 'HEAD';   // optional, for testing the check on old commits
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const known = sha => { try { git('cat-file', '-e', `${sha}^{commit}`); return true; } catch { return false; } };

if (!base || /^0+$/.test(base) || !known(base)) {
  console.log(`LULUS: tidak ada commit pembanding (${base || 'kosong'}), cek versi dilewati`);
  process.exit(0);
}
const changed = git('diff', '--name-only', base, head, '--', 'app/').split('\n').filter(Boolean);
if (!changed.length) { console.log('LULUS: tidak ada file app/ yang berubah'); process.exit(0); }
const version = ref => (git('show', `${ref}:app/version.js`).match(/APP_VERSION = '([^']+)'/) || [])[1];
const before = version(base);
const after = version(head);
if (before === after) {
  console.error(`GAGAL: ${changed.length} file app/ berubah sejak ${base.slice(0, 7)} tetapi APP_VERSION tetap ${after}. Naikkan versi di app/version.js lalu jalankan node scripts/gen-sw-manifest.mjs.`);
  process.exit(1);
}
console.log(`LULUS: APP_VERSION ${before} -> ${after} (${changed.length} file app/ berubah)`);
