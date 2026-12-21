import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAniList, mapMedia, retryAfterSeconds, ENDPOINT } from '../app/js/anilist.js';

const MEDIA = {
  id: 154587,
  title: { romaji: 'Sousou no Frieren', english: 'Frieren: Beyond Journey’s End', native: '葬送のフリーレン' },
  seasonYear: 2023, season: 'FALL', format: 'TV', episodes: 28, genres: ['Adventure', 'Drama', 'Fantasy'],
  coverImage: {
    medium: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587.jpg',
    large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587.jpg',
    extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-xl.jpg',
    color: '#bbf1a1',
  },
};
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const page = (media, pageInfo = {}) => json({ data: { Page: { pageInfo: { total: 5000, currentPage: 1, lastPage: 2500, hasNextPage: true, ...pageInfo }, media } } });

function client(responses, extra = {}) {
  const calls = [];
  const queue = [...responses];
  const api = createAniList({
    fetch: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return typeof next === 'function' ? next(init) : next;
    },
    sleep: async () => {},
    now: () => 1_000_000,
    ...extra,
  });
  return { api, calls };
}

test('mapMedia follows the documented mapping', () => {
  const a = mapMedia(MEDIA, 42);
  assert.deepEqual(a, {
    id: 'anilist:154587', kind: 'anime', source: 'anilist', sourceId: 154587, seasonNumber: null,
    title: { main: MEDIA.title.romaji, english: MEDIA.title.english, native: MEDIA.title.native },
    year: 2023, season: 'FALL', format: 'TV', episodes: 28, genres: ['Adventure', 'Drama', 'Fantasy'],
    cover: { medium: MEDIA.coverImage.medium, large: MEDIA.coverImage.extraLarge, color: '#bbf1a1' },
    fetchedAt: 42,
  });
  const noXl = mapMedia({ ...MEDIA, coverImage: { ...MEDIA.coverImage, extraLarge: null } }, 1);
  assert.equal(noXl.cover.large, MEDIA.coverImage.large);
});

test('search sends the GraphQL request and maps the page', async () => {
  const { api, calls } = client([page([MEDIA, { id: 1, title: {} }])]);
  const r = await api.search('  frieren ', { page: 1, limit: 20 });
  assert.equal(calls[0].url, ENDPOINT);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.deepEqual(calls[0].body.variables, { q: 'frieren', page: 1, perPage: 20 });
  assert.match(calls[0].body.query, /isAdult: false/);
  assert.equal(r.items.length, 1, 'malformed result skipped');
  assert.equal(r.items[0].title.main, 'Sousou no Frieren');
  assert.equal(r.hasNextPage, true);
});

test('search rejects queries shorter than 2 characters without a request', async () => {
  const { api, calls } = client([]);
  await assert.rejects(api.search(' a '), { code: 'VALIDATION_FAILED' });
  assert.equal(calls.length, 0);
});

test('getById reuses a recent search result, else fetches', async () => {
  const { api, calls } = client([page([MEDIA]), json({ data: { Media: { ...MEDIA, id: 2 } } })]);
  await api.search('frieren');
  assert.equal((await api.getById(154587)).id, 'anilist:154587');
  assert.equal(calls.length, 1);
  assert.equal((await api.getById(2)).id, 'anilist:2');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body.variables, { id: 2 });
});

test('offline is detected before any request', async () => {
  const { api, calls } = client([], { isOnline: () => false });
  await assert.rejects(api.search('frieren'), { code: 'NETWORK_OFFLINE' });
  assert.equal(calls.length, 0);
});

test('network error is retried once, then reported as NETWORK_OFFLINE', async () => {
  const ok = client([new TypeError('Failed to fetch'), page([MEDIA])]);
  assert.equal((await ok.api.search('frieren')).items.length, 1);
  assert.equal(ok.calls.length, 2);
  const bad = client([new TypeError('x'), new TypeError('y')]);
  await assert.rejects(bad.api.search('frieren'), { code: 'NETWORK_OFFLINE' });
  assert.equal(bad.calls.length, 2);
});

test('429 is not retried and carries retryAfterSec', async () => {
  const { api, calls } = client([json({ errors: [{ message: 'Too Many Requests.' }] }, 429, { 'X-RateLimit-Reset': String(1_000_000 / 1000 + 42) })]);
  await assert.rejects(api.search('frieren'), err => err.code === 'RATE_LIMITED' && err.details.retryAfterSec === 42);
  assert.equal(calls.length, 1);
});

test('retryAfterSeconds prefers Retry-After, then reset, then 60', () => {
  assert.equal(retryAfterSeconds(new Headers({ 'Retry-After': '30' })), 30);
  assert.equal(retryAfterSeconds(new Headers({ 'X-RateLimit-Reset': '110' }), 100_000), 10);
  assert.equal(retryAfterSeconds(new Headers()), 60);
});

test('404 / null Media → ANIME_NOT_FOUND; 5xx and GraphQL errors → UPSTREAM_ERROR', async () => {
  await assert.rejects(client([json({ data: { Media: null }, errors: [{ message: 'Not Found.' }] }, 404)]).api.getById(9), { code: 'ANIME_NOT_FOUND' });
  await assert.rejects(client([json({ data: { Media: null } })]).api.getById(9), { code: 'ANIME_NOT_FOUND' });
  await assert.rejects(client([json({}, 500)]).api.search('xx'), { code: 'UPSTREAM_ERROR' });
  await assert.rejects(client([json({ data: null, errors: [{ message: 'bad' }] })]).api.search('xx'), err => err.code === 'UPSTREAM_ERROR' && err.details.errors[0] === 'bad');
  await assert.rejects(client([new Response('not json', { status: 200 })]).api.search('xx'), { code: 'UPSTREAM_ERROR' });
});

test('caller abort propagates as AbortError and is not retried', async () => {
  const ctrl = new AbortController();
  const { api, calls } = client([init => new Promise((_, rej) => {
    init.signal.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError')));
    queueMicrotask(() => ctrl.abort());
  })]);
  await assert.rejects(api.search('frieren', { signal: ctrl.signal }), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});
