// Langkah 16: writes what Cinescope would send into a folder shaped like the blog repository, using the app's own
// code and the fake GitHub of the tests. The blog app's scripts/check-data.mjs can then judge it. No network.
// Usage: node scripts/manual-test/step-16-data.mjs <folder> <path to a blog/site.json>
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createBlogClient } from '../../app/js/blog.js';
import { postFromEntry, listFromRanking } from '../../app/js/logic/blog.js';
import { normalizeTitle } from '../../app/js/logic/titles.js';
import { fakeGithub } from '../../tests/helpers/fake-github.mjs';

const [out, sitePath] = process.argv.slice(2);
if (!out || !sitePath) { console.error('Pemakaian: node scripts/manual-test/step-16-data.mjs <folder> <site.json>'); process.exit(1); }

const title = (id, main, extra = {}) => normalizeTitle({ id, title: { main }, year: 2023, episodes: 12, ...extra });
const works = [
  title('anilist:154587', 'Sousou no Frieren', { title: { main: 'Sousou no Frieren', english: 'Frieren: Beyond Journey’s End' }, format: 'TV', cover: { large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587-qQTzQnEJJ3oB.jpg' } }),
  title('tmdb-movie:10494', 'Perfect Blue', { cover: { large: 'https://image.tmdb.org/t/p/w780/contoh.jpg' } }),
  title('tmdb-tv:95396:2', 'Severance'),
  title('manual:5b0f0e3a-0c57-4a53-8f0e-2f6f7f1f9c11', '夜の映画', { kind: 'film', episodes: null }),
];
const entry = (i, extra) => ({
  id: `0000000${i}-1111-4111-8111-111111111111`, titleId: works[i].id, work: works[i], rating: 80 + i, liked: i === 0, rewatch: false,
  watchMode: i === 2 ? 'binge' : null, status: 'completed', watchedOn: '2026-12-20', review: `Review ${i} & <b>"kutip"</b>.\n\nParagraf dua 🎬.`, spoiler: i === 1, ...extra,
});
const titleById = new Map(works.map(w => [w.id, w]));
const ratingById = new Map([[works[0].id, 92], [works[1].id, 85]]);
const list = (id, kind, name, ratings) => listFromRanking({ id, kind, title: name, items: works.map(w => w.id) }, titleById, ratingById, ratings);

const gh = fakeGithub({ files: { 'blog/site.json': await readFile(sitePath, 'utf8') } });
const client = createBlogClient({ fetch: gh.fetch, isOnline: () => true });
const to = ['github_pat_tiruan', { owner: 'Uji', name: 'blog' }];
for (let i = 0; i < works.length; i++) await client.publishReview(...to, postFromEntry(entry(i, i === 3 ? { rating: null } : {})));
await client.publishReview(...to, postFromEntry(entry(0, { review: 'Diperbarui.' })));
await client.publishList(...to, list('a0000000-2222-4222-8222-222222222222', 'ranked', 'Tanpa rating', false));
await client.publishList(...to, list('b0000000-2222-4222-8222-222222222222', 'plain', '★', true));
for (const [path, text] of Object.entries(gh.files)) {
  await mkdir(dirname(join(out, path)), { recursive: true });
  await writeFile(join(out, path), text);
}
console.log(`Ditulis ke ${out}: ${Object.keys(gh.files).join(', ')}`);
