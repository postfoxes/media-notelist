// Fails (exit 1) if app code uses APIs that parse HTML or evaluate strings (docs/design/08-security.md S1).
// Usage: node scripts/check-security.mjs
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../app/', import.meta.url));
const FORBIDDEN = [
  /\.innerHTML\b/, /\.outerHTML\b/, /insertAdjacentHTML/, /document\.write/,
  /\beval\s*\(/, /new\s+Function\s*\(/, /setTimeout\s*\(\s*['"`]/, /setInterval\s*\(\s*['"`]/,
];

async function* files(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.(m?js|html)$/.test(e.name)) yield p;
  }
}

export async function findViolations(root = ROOT) {
  const out = [];
  for await (const f of files(root)) {
    const lines = (await readFile(f, 'utf8')).split('\n');
    lines.forEach((line, i) => {
      // Allow mentions inside comments that document the rule itself.
      const code = line.replace(/\/\/.*$/, '');
      for (const re of FORBIDDEN) if (re.test(code)) out.push(`${relative(root, f)}:${i + 1}: ${line.trim()}`);
    });
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const v = await findViolations();
  if (v.length) {
    console.error('GAGAL: pola terlarang ditemukan:\n' + v.join('\n'));
    process.exit(1);
  }
  console.log('LULUS: tidak ada innerHTML/eval/dll. di app/');
}
