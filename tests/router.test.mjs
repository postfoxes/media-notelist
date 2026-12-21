import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, href } from '../app/js/router.js';

const ID = '3f2c9a10-1b2c-4d5e-8f90-123456789abc';

test('default and diary routes', () => {
  for (const h of ['', '#', '#/', '#/diary', '#/diary/']) {
    assert.deepEqual(parseRoute(h), { name: 'diary', params: {}, redirected: false }, h);
  }
});

test('static routes', () => {
  assert.equal(parseRoute('#/cari').name, 'search');
  assert.equal(parseRoute('#/pengaturan').name, 'settings');
});

test('routes with params', () => {
  assert.deepEqual(parseRoute('#/catatan/baru/anilist:154587'), { name: 'entryNew', params: { titleId: 'anilist:154587' }, redirected: false });
  assert.deepEqual(parseRoute('#/catatan/baru/tmdb-tv:1399:2'), { name: 'entryNew', params: { titleId: 'tmdb-tv:1399:2' }, redirected: false });
  assert.deepEqual(parseRoute('#/catatan/baru/154587'), { name: 'entryNew', params: { titleId: 'anilist:154587' }, redirected: false });   // link from 1.x
  assert.deepEqual(parseRoute(`#/catatan/${ID}`), { name: 'entryDetail', params: { entryId: ID }, redirected: false });
  assert.deepEqual(parseRoute(`#/catatan/${ID}/ubah`), { name: 'entryEdit', params: { entryId: ID }, redirected: false });
  assert.deepEqual(parseRoute('#/judul/anilist:21'), { name: 'title', params: { titleId: 'anilist:21' }, redirected: false });
  assert.deepEqual(parseRoute('#/anime/21'), { name: 'title', params: { titleId: 'anilist:21' }, redirected: false });   // link from 1.x
  assert.deepEqual(parseRoute(`#/story/${ID}`), { name: 'story', params: { entryId: ID }, redirected: false });
  assert.deepEqual(parseRoute(`#/catatan/${ID}/ulasan`), { name: 'longReview', params: { entryId: ID }, redirected: false });
  assert.deepEqual(parseRoute(`#/catatan/${ID}/ulasan/slide`), { name: 'slides', params: { entryId: ID }, redirected: false });
});

test('unknown or malformed routes redirect to diary', () => {
  for (const h of ['#/xyz', '#/anime/abc', '#/catatan/baru/x', '#/catatan/<script>', '#/story/', '#/anime/1234567890', '#/judul/imdb:1', '#/judul/anilist:0', '#/judul/tmdb-tv:1']) {
    const r = parseRoute(h);
    assert.equal(r.name, 'diary', h);
    assert.equal(r.redirected, true, h);
  }
});

test('href is the inverse of parseRoute', () => {
  const cases = [
    ['diary', {}], ['search', {}], ['settings', {}],
    ['entryNew', { titleId: 'anilist:5' }], ['entryNew', { titleId: 'manual:00000000-0000-4000-8000-000000000000' }], ['entryDetail', { entryId: ID }], ['entryEdit', { entryId: ID }],
    ['title', { titleId: 'tmdb-movie:550' }], ['show', { showId: 95396 }], ['manualNew', { kind: 'series' }],
    ['titleEdit', { titleId: 'manual:00000000-0000-4000-8000-000000000000' }], ['story', { entryId: ID }],
    ['longReview', { entryId: ID }], ['slides', { entryId: ID }],
  ];
  for (const [name, params] of cases) {
    const r = parseRoute(href(name, params));
    assert.equal(r.name, name);
    assert.deepEqual(r.params, params);
  }
  assert.throws(() => href('nope'));
});

test('manual and season routes reject what they do not own', () => {
  for (const h of ['#/judul/baru/game', '#/judul/anilist:1/ubah', '#/series/0', '#/series/abc', '#/judul/manual:xyz/ubah']) {
    assert.equal(parseRoute(h).redirected, true, h);
  }
  assert.equal(parseRoute('#/judul/baru/film').name, 'manualNew');
});
