// Synthetic backup file for performance tests (desain 06: 5.000 catatan tetap lancar).
// Usage: node scripts/gen-test-data.mjs [jumlah] [file]
// Default: 5000 catatan -> local-data/uji-5000.json (folder local-data/ di-.gitignore, S6).
// Data is fake (no AniList calls, covers are colour + initials); import it in Pengaturan.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const count = Number(process.argv[2] || 5000);
const file = process.argv[3] || `local-data/uji-${count}.json`;

let seed = 42;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const pick = a => a[Math.floor(rand() * a.length)];
const WORDS = ['Kaze', 'Hoshi', 'Sora', 'Yume', 'Hikari', 'Kage', 'Tsuki', 'Umi', 'Mori', 'Hana', 'Ryuu', 'Kokoro', 'Akai', 'Shiro', 'Kuro', 'Tabi'];
const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Mystery', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports'];
const SENT = ['Pelan tapi menghangatkan hati.', 'Animasinya juara.', 'Ceritanya agak lambat di tengah.', 'Akhirnya bikin merinding.', 'Karakter utamanya berkembang dengan baik.', 'Musiknya menempel di kepala.'];

const animeCount = Math.max(1, Math.round(count * 0.8));
const anime = Array.from({ length: animeCount }, (_, i) => ({
  id: 900000 + i,
  title: { romaji: `${pick(WORDS)} no ${pick(WORDS)} ${i + 1}`, english: rand() < 0.5 ? `The ${pick(WORDS)} ${i + 1}` : null, native: null },
  year: 1990 + Math.floor(rand() * 37), season: pick(['WINTER', 'SPRING', 'SUMMER', 'FALL']), format: pick(['TV', 'MOVIE', 'ONA', 'OVA']),
  episodes: 1 + Math.floor(rand() * 50), genres: [pick(GENRES), pick(GENRES)],
  cover: { medium: null, large: null, color: `#${Math.floor(rand() * 0xffffff).toString(16).padStart(6, '0')}` },
  fetchedAt: 1797000000000,
}));
const start = Date.UTC(2016, 0, 1);
const span = Date.UTC(2026, 11, 20) - start;
const entries = Array.from({ length: count }, (_, i) => {
  const day = new Date(start + Math.floor(rand() * span)).toISOString().slice(0, 10);
  const review = rand() < 0.6 ? Array.from({ length: 1 + Math.floor(rand() * 4) }, () => pick(SENT)).join(' ') : '';
  const t = 1797000000000 + i * 1000;
  return {
    id: `uji-${String(i).padStart(6, '0')}`, animeId: 900000 + (i % animeCount),
    rating: rand() < 0.1 ? null : 10 + Math.floor(rand() * 91), status: pick(['completed', 'completed', 'completed', 'watching', 'dropped']),
    watchedOn: day, liked: rand() < 0.3, rewatch: i >= animeCount, review, spoiler: review !== '' && rand() < 0.1,
    createdAt: t, updatedAt: t,
  };
});
const backup = { format: 'cinescope-backup', schemaVersion: 3, appVersion: 'uji', exportedAt: '2026-12-21T00:00:00+07:00', data: { anime, entries, longReviews: [], rankings: [] } };
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(backup));
console.log(`${count} catatan, ${animeCount} anime -> ${file} (${(JSON.stringify(backup).length / 1024 / 1024).toFixed(2)} MB)`);
