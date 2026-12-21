import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateEntryInput, normalizeAnime, shouldReplaceAnime, compareDiary, filterEntries,
  paginate, averageRating, isIsoDate, todayLocal, ratingToScore, formatRating, REVIEW_MAX, SNAPSHOT_MAX_AGE_MS,
} from '../app/js/logic/rules.js';
import { AppError } from '../app/js/errors.js';

const TODAY = '2026-12-20';
const fieldsOf = fn => {
  try { fn(); } catch (e) { assert.ok(e instanceof AppError); assert.equal(e.code, 'VALIDATION_FAILED'); return e.details.fields; }
  assert.fail('expected VALIDATION_FAILED');
};

test('todayLocal uses local calendar date', () => {
  assert.equal(todayLocal(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('isIsoDate accepts real dates only', () => {
  assert.ok(isIsoDate('2024-02-29'));
  for (const s of ['2023-02-29', '2026-13-01', '2026-1-01', '20261201', '', null, 20261201]) assert.equal(isIsoDate(s), false, String(s));
});

test('valid entry input is normalized', () => {
  const v = validateEntryInput({ animeId: 1, rating: 61, status: 'completed', watchedOn: TODAY, liked: true, review: '  bagus  ', spoiler: true }, { today: TODAY });
  assert.deepEqual(v, { animeId: 1, rating: 61, status: 'completed', watchedOn: TODAY, liked: true, review: 'bagus', spoiler: true });
  assert.equal(ratingToScore(v.rating), 6.1);
  assert.equal(formatRating(v.rating), '6,1');
  assert.equal(formatRating(100), '10,0');
  assert.equal(formatRating(null), '–');
});

test('rating is optional (R1) and must be integer tenths 10–100 (1,0–10,0)', () => {
  assert.equal(validateEntryInput({ rating: null }, { partial: true }).rating, null);
  for (const r of [10, 61, 100]) assert.equal(validateEntryInput({ rating: r }, { partial: true }).rating, r);
  for (const r of [0, 9, 101, 6.1, 61.5, '61']) assert.ok('rating' in fieldsOf(() => validateEntryInput({ rating: r }, { partial: true })), String(r));
});

test('status, date, review limits', () => {
  const f = fieldsOf(() => validateEntryInput({ animeId: 0, status: 'selesai', watchedOn: '2026-12-21', review: 'x'.repeat(REVIEW_MAX + 1), liked: 'ya' }, { today: TODAY }));
  assert.deepEqual(Object.keys(f).sort(), ['animeId', 'liked', 'review', 'status', 'watchedOn']);
});

test('spoiler is forced off when review is empty', () => {
  assert.equal(validateEntryInput({ review: '   ', spoiler: true }, { partial: true }).spoiler, false);
});

test('partial validation only touches given keys; rewatch null left to caller (R2)', () => {
  assert.deepEqual(validateEntryInput({ liked: true }, { partial: true }), { liked: true });
  assert.equal('rewatch' in validateEntryInput({ rewatch: null }, { partial: true }), false);
});

test('normalizeAnime copies known fields only and rejects bad data (S3)', () => {
  const raw = JSON.parse('{"__proto__":{"polluted":1},"id":5,"title":{"romaji":"  Test  ","english":"<b>x</b>","extra":1},"cover":{"medium":"javascript:alert(1)","large":"https://s4.anilist.co/a.jpg","color":"red"},"genres":["A",3,""],"season":"WINTER","evil":true}');
  const a = normalizeAnime(raw, 1000);
  assert.equal({}.polluted, undefined);
  assert.equal(a.title.romaji, 'Test');
  assert.equal(a.title.english, '<b>x</b>'); // kept as text, rendered with textContent
  assert.equal(a.cover.medium, null);
  assert.equal(a.cover.large, 'https://s4.anilist.co/a.jpg');
  assert.equal(a.cover.color, null);
  assert.deepEqual(a.genres, ['A']);
  assert.equal(a.fetchedAt, 1000);
  assert.equal('evil' in a, false);
  assert.ok('title' in fieldsOf(() => normalizeAnime({ id: 1, title: {} })));
  assert.ok('id' in fieldsOf(() => normalizeAnime({ id: -1, title: { romaji: 'x' } })));
});

test('shouldReplaceAnime: new, newer, or stale (R8)', () => {
  const now = 10 * SNAPSHOT_MAX_AGE_MS;
  assert.ok(shouldReplaceAnime(null, { fetchedAt: 1 }, now));
  assert.ok(shouldReplaceAnime({ fetchedAt: 5 }, { fetchedAt: 6 }, now));
  assert.equal(shouldReplaceAnime({ fetchedAt: now - 1000 }, { fetchedAt: now - 2000 }, now), false);
  assert.ok(shouldReplaceAnime({ fetchedAt: 1 }, { fetchedAt: 1 }, now));
});

const E = (id, watchedOn, createdAt, extra = {}) => ({ id, animeId: 1, watchedOn, createdAt, rating: null, status: 'completed', liked: false, ...extra });

test('compareDiary sorts by date then creation, newest first', () => {
  const list = [E('a', '2026-01-01', 1), E('b', '2026-02-01', 1), E('c', '2026-02-01', 5)].sort(compareDiary);
  assert.deepEqual(list.map(e => e.id), ['c', 'b', 'a']);
});

test('filterEntries by title, status, rating, year, liked, format', () => {
  const anime = new Map([[1, { format: 'TV', title: { romaji: 'Sousou no Frieren', english: 'Frieren', native: null } }], [2, { format: 'MOVIE', title: { romaji: 'Death Note' } }]]);
  const list = [
    E('a', '2025-05-01', 1, { rating: 94, liked: true }),
    E('b', '2026-05-01', 1, { animeId: 2, rating: 41, status: 'dropped' }),
    E('c', '2026-06-01', 1, { rating: null }),
  ];
  const ids = f => filterEntries(list, anime, f).map(e => e.id);
  assert.deepEqual(ids({ q: 'frier' }), ['a', 'c']);
  assert.deepEqual(ids({ status: 'dropped' }), ['b']);
  assert.deepEqual(ids({ ratingMin: 80 }), ['a']);
  assert.deepEqual(ids({ ratingMax: 50 }), ['b']);
  assert.deepEqual(ids({ year: 2026 }), ['b', 'c']);
  assert.deepEqual(ids({ liked: true }), ['a']);
  assert.deepEqual(ids({ unrated: true }), ['c']);
  assert.deepEqual(ids({ format: 'MOVIE' }), ['b']);
  assert.deepEqual(ids({ format: 'TV', year: 2026 }), ['c']);
  assert.deepEqual(ids({ format: 'OVA' }), []);
  assert.deepEqual(ids({}), ['a', 'b', 'c']);
});

test('paginate returns totals and clamps input', () => {
  const items = Array.from({ length: 250 }, (_, i) => i);
  assert.deepEqual({ ...paginate(items, 3, 100), items: undefined }, { items: undefined, page: 3, limit: 100, total: 250, totalPages: 3 });
  assert.equal(paginate(items, 3, 100).items.length, 50);
  assert.equal(paginate([], 1, 100).totalPages, 1);
  assert.equal(paginate(items, -5, 0).page, 1);
  assert.equal(paginate(items, 1, 9999).limit, 500);
});

test('averageRating ignores unrated entries', () => {
  assert.equal(averageRating([{ rating: 70 }, { rating: 85 }, { rating: null }]), 78);
  assert.equal(averageRating([{ rating: 61 }, { rating: 62 }]), 62);
  assert.equal(averageRating([{ rating: null }]), null);
});

test('AppError serializes to the shared error shape', () => {
  const e = new AppError('ENTRY_NOT_FOUND', undefined, { id: 'x' });
  assert.deepEqual(JSON.parse(JSON.stringify(e)), { error: { code: 'ENTRY_NOT_FOUND', message: 'Catatan tidak ditemukan. Mungkin sudah dihapus.', details: { id: 'x' } } });
});
