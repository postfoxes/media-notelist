import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateEntryInput, shouldReplaceTitle, compareDiary, filterEntries,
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
  const v = validateEntryInput({ titleId: 'anilist:1', rating: 61, status: 'completed', watchedOn: TODAY, liked: true, review: '  bagus  ', spoiler: true }, { today: TODAY });
  assert.deepEqual(v, { titleId: 'anilist:1', rating: 61, status: 'completed', watchMode: null, watchedOn: TODAY, liked: true, review: 'bagus', spoiler: true });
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
  const f = fieldsOf(() => validateEntryInput({ titleId: 'anilist:0', status: 'selesai', watchedOn: '2026-12-21', review: 'x'.repeat(REVIEW_MAX + 1), liked: 'ya' }, { today: TODAY }));
  assert.deepEqual(Object.keys(f).sort(), ['liked', 'review', 'status', 'titleId', 'watchedOn']);
});

test('spoiler is forced off when review is empty', () => {
  assert.equal(validateEntryInput({ review: '   ', spoiler: true }, { partial: true }).spoiler, false);
});

test('partial validation only touches given keys; rewatch null left to caller (R2)', () => {
  assert.deepEqual(validateEntryInput({ liked: true }, { partial: true }), { liked: true });
  assert.equal('rewatch' in validateEntryInput({ rewatch: null }, { partial: true }), false);
});

test('watchMode: binge, live or empty', () => {
  const v = watchMode => validateEntryInput({ watchMode }, { partial: true });
  assert.deepEqual([v('binge'), v('live'), v(null)].map(x => x.watchMode), ['binge', 'live', null]);
  assert.deepEqual(Object.keys(fieldsOf(() => v('mingguan'))), ['watchMode']);
});

test('shouldReplaceTitle: new, newer, or stale (R8)', () => {
  const now = 10 * SNAPSHOT_MAX_AGE_MS;
  assert.ok(shouldReplaceTitle(null, { fetchedAt: 1 }, now));
  assert.ok(shouldReplaceTitle({ fetchedAt: 5 }, { fetchedAt: 6 }, now));
  assert.equal(shouldReplaceTitle({ fetchedAt: now - 1000 }, { fetchedAt: now - 2000 }, now), false);
  assert.ok(shouldReplaceTitle({ fetchedAt: 1 }, { fetchedAt: 1 }, now));
});

const E = (id, watchedOn, createdAt, extra = {}) => ({ id, titleId: 'anilist:1', watchedOn, createdAt, rating: null, status: 'completed', liked: false, ...extra });

test('compareDiary sorts by date then creation, newest first', () => {
  const list = [E('a', '2026-01-01', 1), E('b', '2026-02-01', 1), E('c', '2026-02-01', 5)].sort(compareDiary);
  assert.deepEqual(list.map(e => e.id), ['c', 'b', 'a']);
});

test('filterEntries by title, status, rating, year, liked, format', () => {
  const anime = new Map([['anilist:1', { kind: 'anime', format: 'TV', title: { main: 'Sousou no Frieren', english: 'Frieren', native: null } }], ['anilist:2', { kind: 'anime', format: 'MOVIE', title: { main: 'Death Note' } }], ['tmdb-movie:550', { kind: 'film', format: null, title: { main: 'Fight Club' } }]]);
  const list = [
    E('a', '2025-05-01', 1, { rating: 94, liked: true }),
    E('b', '2026-05-01', 1, { titleId: 'anilist:2', rating: 41, status: 'dropped' }),
    E('d', '2026-07-01', 1, { titleId: 'tmdb-movie:550', rating: 88 }),
    E('c', '2026-06-01', 1, { rating: null }),
  ];
  const ids = f => filterEntries(list, anime, f).map(e => e.id);
  assert.deepEqual(ids({ q: 'frier' }), ['a', 'c']);
  assert.deepEqual(ids({ status: 'dropped' }), ['b']);
  assert.deepEqual(ids({ ratingMin: 80 }), ['a', 'd']);
  assert.deepEqual(ids({ ratingMax: 50 }), ['b']);
  assert.deepEqual(ids({ year: 2026 }), ['b', 'd', 'c']);
  assert.deepEqual(ids({ liked: true }), ['a']);
  assert.deepEqual(ids({ unrated: true }), ['c']);
  assert.deepEqual(ids({ format: 'MOVIE' }), ['b']);
  assert.deepEqual(ids({ format: 'TV', year: 2026 }), ['c']);
  assert.deepEqual(ids({ format: 'OVA' }), []);
  assert.deepEqual(ids({}), ['a', 'b', 'd', 'c']);
  assert.deepEqual(ids({ kind: 'film' }), ['d']);
  assert.deepEqual(ids({ kind: 'anime', status: 'dropped' }), ['b']);
  assert.deepEqual(ids({ q: 'fight' }), ['d']);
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
