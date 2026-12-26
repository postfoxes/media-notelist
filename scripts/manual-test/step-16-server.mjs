// Langkah 16: the app on 127.0.0.1 with a fake GitHub behind it, to try the blog screens without a real token or
// repository. Everything lives in memory. /repo shows what the fake repository holds.
// Usage: node scripts/manual-test/step-16-server.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeGithub } from '../../tests/helpers/fake-github.mjs';

const ROOT = fileURLToPath(new URL('../../app', import.meta.url));
const PORT = Number(process.argv[2] || 5174);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8' };
// Loaded before the app: requests for api.github.com go to this server instead.
const REROUTE = `const real = window.fetch.bind(window);
window.fetch = (url, o) => (String(url).startsWith('https://api.github.com') ? real('/tiruan' + String(url).slice(22), o) : real(url, o));`;
const gh = fakeGithub();

createServer(async (req, res) => {
  const send = (status, type, body) => res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/tiruan.js') return send(200, TYPES['.js'], REROUTE);
    if (path === '/repo') return send(200, 'text/plain; charset=utf-8', `${gh.count()} commit, terakhir: ${gh.last.message || 'awal'}\n\n${Object.entries(gh.files).map(([k, v]) => `== ${k} ==\n${v}`).join('\n\n')}`);
    if (path.startsWith('/tiruan/')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const r = await gh.fetch(`https://api.github.com${path.slice('/tiruan'.length)}`, { method: req.method, body: body || undefined, headers: { Authorization: req.headers.authorization }, cache: 'no-store' });
      return send(r.status, 'application/json', JSON.stringify(await r.json()));
    }
    const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
    if (!file.startsWith(ROOT + sep)) return send(403, 'text/plain', 'Forbidden');
    let body = await readFile(file);
    if (file === join(ROOT, 'index.html')) body = String(body).replace('<script ', '<script src="/tiruan.js"></script><script ');
    return send(200, TYPES[extname(file)] || 'application/octet-stream', body);
  } catch (err) {
    return send(err.code === 'ENOENT' ? 404 : 500, 'application/json', JSON.stringify({ message: 'tiruan' }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Cinescope dengan GitHub tiruan: http://127.0.0.1:${PORT}/  (isi repo tiruan: /repo)`));
