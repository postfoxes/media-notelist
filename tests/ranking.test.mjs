import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRanking, moveItem, changeKind, removedIds, candidates, rankingFileName, KINDS, RANKING_TITLE_MAX } from '../app/js/logic/ranking.js';
import { AppError } from '../app/js/errors.js';

const fieldsOf = fn => {
  try { fn(); } catch (e) { assert.ok(e instanceof AppError); assert.equal(e.code, 'VALIDATION_FAILED'); return e.details.fields; }
  assert.fail('expected VALIDATION_FAILED');
};

test('validateRanking copies known fields and trims the title', () => {
  const r = validateRanking({ title: '  Top   10 2026 ', kind: 'top', items: [3, 1, 2], __proto__: { evil: 1 }, extra: 'x' });
  assert.deepEqual(r, { title: 'Top 10 2026', kind: 'top', items: [3, 1, 2] });
  assert.equal(Object.getPrototypeOf(r), Object.prototype);
});

test('validateRanking rejects bad kind, title, items and too many items', () => {
  assert.deepEqual(Object.keys(fieldsOf(() => validateRanking({ title: '', kind: 'x', items: [] }))).sort(), ['kind', 'title']);
  assert.ok(fieldsOf(() => validateRanking({ title: 'a'.repeat(RANKING_TITLE_MAX + 1), kind: 'top' })).title);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'top', items: [1, 1] })).items);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'top', items: [1, '2'] })).items);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'top', items: [0] })).items);
  assert.ok(fieldsOf(() => validateRanking({ title: 'A', kind: 'podium', items: [1, 2, 3, 4] })).items);
  assert.deepEqual(validateRanking({ title: 'A', kind: 'podium', items: [1, 2, 3] }).items, [1, 2, 3]);
});

test('moveItem moves and clamps', () => {
  assert.deepEqual(moveItem([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
  assert.deepEqual(moveItem([1, 2, 3, 4], 3, 0), [4, 1, 2, 3]);
  assert.deepEqual(moveItem([1, 2, 3], 1, 99), [1, 3, 2]);
  assert.deepEqual(moveItem([1, 2, 3], 5, 0), [1, 2, 3]);
});

test('changeKind keeps the first slots; removedIds lists what left', () => {
  const r = { title: 'A', kind: 'top', items: [5, 4, 3, 2, 1] };
  assert.deepEqual(changeKind(r, 'podium').items, [5, 4, 3]);
  assert.deepEqual(changeKind({ ...r, kind: 'podium', items: [1] }, 'top').items, [1]);
  assert.deepEqual(removedIds([5, 4, 3, 2, 1], [5, 4, 3]), [2, 1]);
  assert.equal(KINDS.podium, 3);
  assert.equal(KINDS.top, 10);
});

test('candidates: one per anime, latest watch wins, best rating first', () => {
  const list = candidates([
    { animeId: 1, rating: 60, watchedOn: '2025-01-01', createdAt: 1 },
    { animeId: 1, rating: 90, watchedOn: '2026-01-01', createdAt: 2 },   // rewatch, newer: counts
    { animeId: 2, rating: 95, watchedOn: '2024-01-01', createdAt: 3 },
    { animeId: 3, rating: null, watchedOn: '2026-06-01', createdAt: 4 },
    { animeId: 4, rating: 90, watchedOn: '2026-03-01', createdAt: 5 },
  ]);
  assert.deepEqual(list.map(c => [c.animeId, c.rating]), [[2, 95], [4, 90], [1, 90], [3, null]]);
});

test('rankingFileName', () => {
  assert.equal(rankingFileName('Top 10 Sepanjang Masa!'), 'cinescope-peringkat-top-10-sepanjang-masa.png');
  assert.equal(rankingFileName('★★'), 'cinescope-peringkat-peringkat.png');
});
