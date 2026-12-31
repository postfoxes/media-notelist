import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup, buildBackup, planMerge, needsBackupReminder, backupFileName, localIso, BACKUP_FORMAT, REMIND_AFTER_MS } from '../app/js/logic/backup.js';
import { AppError } from '../app/js/errors.js';
import { animeToTitle, entryToV5 } from '../app/js/logic/migrate.js';

const TODAY = '2026-12-21';
const anime = (id, extra = {}) => ({ id, title: { romaji: `Anime ${id}`, english: null, native: null }, year: 2023, season: 'FALL', format: 'TV', episodes: 12, genres: ['Drama'], cover: { medium: null, large: null, color: '#112233' }, fetchedAt: 1000, ...extra });
const entry = (id, animeId, extra = {}) => ({ id, animeId, rating: 80, status: 'completed', watchedOn: '2026-12-01', liked: false, rewatch: false, review: 'Bagus.', spoiler: false, createdAt: 5000, updatedAt: 5000, ...extra });
const longReview = (entryId, extra = {}) => ({ entryId, mode: 'sections', hook: 'Pembuka', pullQuote: '', theme: 'dark', format: '3:4', sections: [{ id: 's1', title: 'Cerita', body: 'Isi.', rating: 90, spoiler: false }], slides: [], createdAt: 6000, updatedAt: 6000, ...extra });
const file = (data, extra = {}) => JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 3, appVersion: '0.7.0', exportedAt: '2026-12-21T09:00:00+07:00', data, ...extra });
const parse = (text, v = 5) => parseBackup(text, { schemaVersion: v, today: TODAY });
// What a v1–v4 record becomes after import (same conversion as the v5 migration).
const T = a => animeToTitle(a);
const E = e => entryToV5(e);
const title = (n, extra = {}) => T(anime(n, extra));
const codeOf = fn => { try { fn(); } catch (e) { assert.ok(e instanceof AppError); return e.code; } assert.fail('expected AppError'); };

test('round trip: built backup parses back to the same records', () => {
  const data = { titles: [title(1), title(2)], entries: [E(entry('a-1', 1, { watchMode: null })), E(entry('a-2', 2, { watchMode: null, rating: null, review: '', status: 'watching' }))], longReviews: [longReview('a-1')], rankings: [] };
  const p = parse(JSON.stringify(buildBackup(data, { schemaVersion: 5, appVersion: '2.0.0', now: new Date(2026, 11, 21, 9) })));
  assert.deepEqual(p.titles, data.titles);
  assert.deepEqual(p.entries, data.entries);
  assert.deepEqual(p.longReviews, data.longReviews);
  assert.deepEqual(p.skipped, []);
  assert.equal(p.schemaVersion, 5);
});

test('a version 3 file imports into the title model', () => {
  const p = parse(file({ anime: [anime(1)], entries: [entry('a-1', 1)], longReviews: [longReview('a-1')] }));
  assert.equal(p.titles[0].id, 'anilist:1');
  assert.equal(p.titles[0].kind, 'anime');
  assert.equal(p.titles[0].title.main, 'Anime 1');
  assert.equal(p.entries[0].titleId, 'anilist:1');
  assert.equal(p.entries[0].animeId, undefined);
  assert.equal(p.longReviews.length, 1);
});

test('version 5 titles are validated: key must match source, covers from known hosts only', () => {
  const film = { id: 'tmdb-movie:550', kind: 'film', title: { main: 'Fight Club' }, cover: { medium: 'https://image.tmdb.org/t/p/w342/a.jpg', large: 'https://evil.example/x.jpg' }, fetchedAt: 1 };
  const p = parse(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 5, data: {
    titles: [film, { ...film, id: 'tmdb-movie:1', kind: 'anime' }, { ...film, id: 'imdb:1' }],
    entries: [{ ...E(entry('f1', 1)), titleId: 'tmdb-movie:550' }, { ...E(entry('f2', 1)), titleId: 'tmdb-movie:1' }],
  } }));
  assert.deepEqual(p.titles.map(t => [t.id, t.kind, t.cover.medium, t.cover.large]), [['tmdb-movie:550', 'film', film.cover.medium, null]]);
  assert.deepEqual(p.entries.map(e => e.id), ['f1']);
  assert.deepEqual(p.skipped.map(s => s.kind), ['titles', 'titles', 'entries']);
});

test('rejects files that are not Cinescope backups, and newer versions', () => {
  assert.equal(codeOf(() => parse('not json')), 'IMPORT_INVALID_FILE');
  assert.equal(codeOf(() => parse(JSON.stringify({ format: 'other', schemaVersion: 1, data: {} }))), 'IMPORT_INVALID_FILE');
  assert.equal(codeOf(() => parse(file({ anime: {} }))), 'IMPORT_INVALID_FILE');
  assert.equal(codeOf(() => parse(file({}, { schemaVersion: 6 }))), 'IMPORT_UNSUPPORTED_VERSION');
  assert.equal(codeOf(() => parse(file({}, { schemaVersion: '3' }))), 'IMPORT_INVALID_FILE');
  assert.equal(codeOf(() => parse('[]')), 'IMPORT_INVALID_FILE');
});

test('invalid records are skipped and reported, the rest is kept', () => {
  const p = parse(file({
    anime: [anime(1), { id: 'x', title: {} }],
    entries: [
      entry('ok-1', 1),
      entry('bad-rating', 1, { rating: 101 }),
      entry('future', 1, { watchedOn: '2999-01-01' }),
      entry('no-anime', 99),
      entry('ok-1', 1),                       // duplicate id
      { id: '<script>', animeId: 1 },
      'string',
    ],
    longReviews: [longReview('ok-1'), longReview('missing'), longReview('ok-1')],
  }));
  assert.deepEqual(p.entries.map(e => e.id), ['ok-1']);
  assert.deepEqual(p.longReviews.map(r => r.entryId), ['ok-1']);
  const reasons = p.skipped.map(s => `${s.kind}:${s.id ?? '-'}`);
  assert.deepEqual(reasons, ['titles:x', 'entries:bad-rating', 'entries:future', 'entries:no-anime', 'entries:ok-1', 'entries:-', 'entries:-', 'longReviews:missing', 'longReviews:ok-1']);
});

test('only known fields are copied; __proto__ keys do not pollute prototypes', () => {
  const text = '{"format":"cinescope-backup","schemaVersion":3,"data":{"__proto__":{"polluted":1},"anime":[{"id":1,"title":{"romaji":"A"},"__proto__":{"evil":true},"extra":"x"}],"entries":[{"id":"e1","animeId":1,"rating":70,"status":"completed","watchedOn":"2026-12-01","review":"<img src=x onerror=alert(1)>","constructor":{"prototype":{"bad":1}},"__proto__":{"isAdmin":true}}]}}';
  const p = parse(text);
  assert.equal({}.polluted, undefined);
  assert.equal({}.isAdmin, undefined);
  assert.equal({}.bad, undefined);
  assert.deepEqual(Object.keys(p.entries[0]).sort(), ['createdAt', 'id', 'liked', 'rating', 'review', 'rewatch', 'spoiler', 'status', 'titleId', 'updatedAt', 'watchMode', 'watchedOn']);
  assert.equal(Object.getPrototypeOf(p.entries[0]), Object.prototype);
  assert.equal(p.titles[0].extra, undefined);
  assert.equal(p.entries[0].review, '<img src=x onerror=alert(1)>');   // kept as text; rendered with textContent only (S1)
});

test('long strings are cut to limits; titles to 500', () => {
  const p = parse(file({ anime: [anime(1, { title: { romaji: 'x'.repeat(2000) } })], entries: [entry('e1', 1, { review: 'y'.repeat(20000) })] }));
  assert.equal(p.titles[0].title.main.length, 500);
  assert.equal(p.entries[0].review.length, 10000);
});

test('version 1 files are migrated: ratings 1–10 become tenths', () => {
  const p = parse(file({ anime: [anime(1)], entries: [entry('e1', 1, { rating: 7 }), entry('e2', 1, { rating: null })] }, { schemaVersion: 1 }));
  assert.deepEqual(p.entries.map(e => e.rating), [70, null]);
  const v3 = parse(file({ anime: [anime(1)], entries: [entry('e1', 1, { rating: 7 })] }));   // file says v3
  assert.equal(v3.entries.length, 0);   // in v3 a rating of 7 means 0,7: out of range
});

test('titles without a valid entry are dropped; duplicates keep the newest', () => {
  const p = parse(file({ anime: [anime(1), anime(1, { fetchedAt: 9000, title: { romaji: 'Baru' } }), anime(2)], entries: [entry('e1', 1)] }));
  assert.deepEqual(p.titles.map(a => [a.id, a.title.main]), [['anilist:1', 'Baru']]);
});

test('planMerge skips stored entries, keeps newer titles, adds missing long reviews', () => {
  const parsed = parse(file({ anime: [anime(1, { fetchedAt: 9000 }), anime(2), anime(3)], entries: [entry('old', 1), entry('new', 2), entry('new2', 3)], longReviews: [longReview('old'), longReview('new')] }));
  const plan = planMerge({ entryIds: new Set(['old']), titleById: new Map([['anilist:1', title(1)], ['anilist:3', title(3, { fetchedAt: 99999 })]]), longReviewIds: new Set() }, parsed);
  assert.deepEqual(plan.entries.map(e => e.id), ['new', 'new2']);
  assert.deepEqual(plan.titles.map(a => a.id), ['anilist:1', 'anilist:2']);   // 1 is newer in the file; 3 is newer in the DB
  assert.deepEqual(plan.longReviews.map(r => r.entryId), ['old', 'new']);
  assert.equal(plan.skippedExisting, 1);
  const again = planMerge({ entryIds: new Set(['old', 'new', 'new2']), titleById: new Map(), longReviewIds: new Set(['old', 'new']) }, parsed);
  assert.equal(again.entries.length + again.longReviews.length, 0);
});

test('backup reminder after 30 days with changes', () => {
  const now = 100 * 86_400_000;
  const es = [{ createdAt: now - 40 * 86_400_000, updatedAt: now - 40 * 86_400_000 }];
  assert.equal(needsBackupReminder({ lastBackupAt: null, entries: [], now }), false);
  assert.equal(needsBackupReminder({ lastBackupAt: null, entries: es, now }), true);
  assert.equal(needsBackupReminder({ lastBackupAt: null, entries: [{ createdAt: now - 1000, updatedAt: now }], now }), false);
  assert.equal(needsBackupReminder({ lastBackupAt: now - 10 * 86_400_000, entries: es, now }), false);
  assert.equal(needsBackupReminder({ lastBackupAt: now - REMIND_AFTER_MS - 1, entries: es, now }), false);   // nothing changed since
  assert.equal(needsBackupReminder({ lastBackupAt: now - REMIND_AFTER_MS - 1, entries: [...es, { createdAt: now - 5, updatedAt: now - 5 }], now }), true);
});

test('file name and local ISO time', () => {
  assert.equal(backupFileName(new Date(2026, 0, 5)), 'cinescope-2026-01-05.json');
  assert.match(localIso(new Date(2026, 11, 21, 9, 5, 7)), /^2026-12-21T09:05:07[+-]\d\d:\d\d$/);
});

const ranking = (id, items, extra = {}) => ({ id, title: 'Top', kind: 'ranked', items, createdAt: 7000, updatedAt: 7000, ...extra });

test('rankings round trip and keep their anime even without entries (R7)', () => {
  const data = { titles: [title(1), title(2), title(3)], entries: [E(entry('a-1', 1))], longReviews: [], rankings: [ranking('r-1', ['anilist:2', 'anilist:1'])] };
  const p = parse(JSON.stringify(buildBackup(data, { schemaVersion: 5, appVersion: '2.0.0' })));
  assert.deepEqual(p.rankings, data.rankings);
  assert.deepEqual(p.titles.map(a => a.id), ['anilist:1', 'anilist:2']);   // 3 is used by nothing
});

test('invalid rankings are skipped; positions without anime are dropped', () => {
  const p = parse(file({
    anime: [anime(1), anime(2)], entries: [entry('a-1', 1)],
    rankings: [
      ranking('ok', [2, 99, 1]),
      ranking('bad kind', [1], { kind: 'x' }),
      ranking('no-title', [1], { title: '  ' }),
      ranking('ok', [1]),
      { id: 'proto', title: 'P', kind: 'podium', items: [1], __proto__: { polluted: true } },
      'nope',
    ],
  }, { schemaVersion: 4 }));
  assert.deepEqual(p.rankings.map(r => [r.id, r.items]), [['ok', ['anilist:2', 'anilist:1']], ['proto', ['anilist:1']]]);
  assert.equal({}.polluted, undefined);
  assert.deepEqual(p.skipped.filter(s => s.kind === 'rankings').map(s => s.reason), ['id tidak valid', 'title', 'id ganda di file', 'bukan objek']);
});

test('a 1.2.0 podium or top list imports as a ranked list with all its anime', () => {
  const p = parse(file({ anime: [anime(1), anime(2), anime(3), anime(4)], entries: [entry('a-1', 1)], rankings: [ranking('pod', [4, 3, 2, 1], { kind: 'podium' }), ranking('top', [1, 2], { kind: 'top' })] }, { schemaVersion: 4 }));
  assert.deepEqual(p.rankings.map(r => [r.kind, r.items]), [['ranked', ['anilist:4', 'anilist:3', 'anilist:2', 'anilist:1']], ['ranked', ['anilist:1', 'anilist:2']]]);
});

test('planMerge adds rankings that are not stored, with their anime', () => {
  const parsed = { titles: [title(1), title(2)], entries: [], longReviews: [], rankings: [ranking('new', ['anilist:2']), ranking('old', ['anilist:1'])] };
  const plan = planMerge({ entryIds: new Set(), titleById: new Map(), longReviewIds: new Set(), rankingIds: new Set(['old']) }, parsed);
  assert.deepEqual(plan.rankings.map(r => r.id), ['new']);
  assert.deepEqual(plan.titles.map(a => a.id), ['anilist:2']);
});

test('watchMode survives a backup for series, and is dropped for other kinds or unknown values', () => {
  const titles = [{ id: 'tmdb-tv:5:1', kind: 'series', title: { main: 'S' } }, { id: 'tmdb-movie:5', kind: 'film', title: { main: 'F' } }];
  const v5 = (id, titleId, extra) => ({ id, titleId, status: 'completed', watchedOn: '2026-12-01', review: '', ...extra });
  const p = parse(file({ titles, entries: [
    v5('a', 'tmdb-tv:5:1', { watchMode: 'binge' }), v5('b', 'tmdb-tv:5:1', { watchMode: 'live' }),
    v5('c', 'tmdb-tv:5:1', {}), v5('d', 'tmdb-tv:5:1', { watchMode: 'x' }), v5('e', 'tmdb-movie:5', { watchMode: 'binge' }),
  ] }, { schemaVersion: 5 }));
  assert.deepEqual(p.entries.map(e => e.watchMode), ['binge', 'live', null, null, null]);
  assert.deepEqual(p.skipped, []);
});
