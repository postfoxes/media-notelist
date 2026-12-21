import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats, ratingBucket, TOP_GENRES } from '../app/js/logic/stats.js';

const anime = new Map([
  ['anilist:1', { genres: ['Drama', 'Sports'] }],
  ['anilist:2', { genres: ['Comedy'] }],
  ['anilist:3', { genres: ['Drama', 'Drama'] }],
]);
const e = (n, watchedOn, rating, extra = {}) => ({ titleId: `anilist:${n}`, watchedOn, rating, status: 'completed', liked: false, rewatch: false, ...extra });
const ENTRIES = [
  e(1, '2025-03-01', 85, { liked: true }),
  e(1, '2026-01-10', 90, { rewatch: true }),
  e(2, '2026-01-20', 61),
  e(3, '2026-07-05', null, { status: 'dropped' }),
  e(2, '2024-12-31', 100),
];

test('ratingBucket maps tenths to 1-10', () => {
  assert.deepEqual([10, 19, 20, 61, 99, 100].map(ratingBucket), [1, 1, 2, 6, 9, 10]);
});

test('totals, histogram and status over all years', () => {
  const s = computeStats(ENTRIES, anime);
  assert.equal(s.total, 5);
  assert.equal(s.titles, 3);
  assert.equal(s.rated, 4);
  assert.equal(s.average, 84); // (85+90+61+100)/4 = 84
  assert.equal(s.liked, 1);
  assert.equal(s.rewatch, 1);
  assert.deepEqual(s.status, { completed: 4, watching: 0, dropped: 1 });
  assert.deepEqual(s.ratingHistogram.map(b => b.count), [0, 0, 0, 0, 0, 1, 0, 1, 1, 1]);
});

test('perPeriod is per year, newest first, with averages', () => {
  const s = computeStats(ENTRIES, anime);
  assert.deepEqual(s.perPeriod, [
    { key: 2026, count: 3, average: 76 }, // (90+61)/2 = 75.5 -> 76; unrated ignored
    { key: 2025, count: 1, average: 85 },
    { key: 2024, count: 1, average: 100 },
  ]);
});

test('year filter gives 12 months', () => {
  const s = computeStats(ENTRIES, anime, { year: 2026 });
  assert.equal(s.total, 3);
  assert.equal(s.perPeriod.length, 12);
  assert.deepEqual(s.perPeriod[0], { key: 1, count: 2, average: 76 });
  assert.equal(s.perPeriod[6].count, 1);
  assert.equal(s.perPeriod[6].average, null);
  assert.equal(s.perPeriod[11].count, 0);
});

test('genres count each entry once per genre, by count then average', () => {
  const s = computeStats(ENTRIES, anime);
  assert.deepEqual(s.topGenres.map(g => [g.genre, g.count]), [['Drama', 3], ['Sports', 2], ['Comedy', 2]]);
  assert.equal(s.topGenres[0].average, 88); // (85+90)/2 = 87.5 -> 88
});

test('genres capped and missing titles ignored', () => {
  const many = new Map([['anilist:9', { genres: Array.from({ length: 12 }, (_, i) => `G${i}`) }]]);
  const s = computeStats([e(9, '2026-01-01', 70), e(404, '2026-01-02', 50)], many);
  assert.equal(s.topGenres.length, TOP_GENRES);
  assert.equal(s.titles, 2);
});

test('empty collection', () => {
  const s = computeStats([], anime);
  assert.equal(s.total, 0);
  assert.equal(s.average, null);
  assert.deepEqual(s.perPeriod, []);
  assert.deepEqual(s.topGenres, []);
  assert.equal(s.ratingHistogram.length, 10);
});
