import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTmdb, mapMovie, mapShow, seasonTitle, posterUrl, isTokenShape, API } from '../app/js/tmdb.js';
import { metaLine, listWords } from '../app/js/logic/card.js';

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiJ0ZXN0In0.c2lnbmF0dXJl';
const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body });
const MOVIE = { id: 550, title: 'Fight Club', original_title: 'Fight Club', release_date: '1999-10-15', poster_path: '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg', genres: [{ id: 18, name: 'Drama' }] };
const SHOW = {
  id: 95396, name: 'Severance', original_name: 'Severance', first_air_date: '2022-02-17', poster_path: '/show.jpg', genres: [{ name: 'Drama' }, { name: 'Mystery' }],
  seasons: [
    { season_number: 0, name: 'Specials', air_date: '2022-01-01', episode_count: 3, poster_path: null },
    { season_number: 2, name: 'Season 2', air_date: '2025-01-17', episode_count: 10, poster_path: '/s2.jpg' },
    { season_number: 1, name: 'Season 1', air_date: '2022-02-17', episode_count: 9, poster_path: '/s1.jpg' },
  ],
};

function client(responses, extra = {}) {
  const calls = [];
  const queue = [...responses];
  const api = createTmdb({
    fetch: async (url, init) => {
      calls.push({ url, init });
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next;
    },
    sleep: async () => {},
    now: () => 5_000,
    isOnline: () => true,
    getToken: () => TOKEN,
    ...extra,
  });
  return { api, calls };
}

test('mapMovie: film key, English title, original title as native, posters only from image.tmdb.org', () => {
  const f = mapMovie({ ...MOVIE, original_title: 'Le Fabuleux Destin', title: 'Amélie' }, 9);
  assert.equal(f.id, 'tmdb-movie:550');
  assert.equal(f.kind, 'film');
  assert.deepEqual(f.title, { main: 'Amélie', english: null, native: 'Le Fabuleux Destin' });
  assert.equal(f.year, 1999);
  assert.deepEqual(f.genres, ['Drama']);
  assert.equal(f.cover.medium, `https://image.tmdb.org/t/p/w342${MOVIE.poster_path}`);
  assert.equal(f.cover.large, `https://image.tmdb.org/t/p/w780${MOVIE.poster_path}`);
  assert.equal(mapMovie({ ...MOVIE, poster_path: 'https://evil.example/x.jpg' }).cover.medium, null);
  assert.equal(posterUrl('/../x.jpg', 'w342'), null);
  assert.equal(mapMovie({ ...MOVIE, title: 'x'.repeat(2000) }).title.main.length, 500);
  assert.throws(() => mapMovie({ ...MOVIE, id: -1 }));
});

test('mapShow sorts seasons with specials last; seasonTitle builds one season', () => {
  const s = mapShow(SHOW);
  assert.deepEqual(s.seasons.map(x => x.seasonNumber), [1, 2, 0]);
  assert.equal(s.native, null);
  const t = seasonTitle(s, 2, 7);
  assert.equal(t.id, 'tmdb-tv:95396:2');
  assert.equal(t.kind, 'series');
  assert.equal(t.seasonNumber, 2);
  assert.equal(t.year, 2025);
  assert.equal(t.episodes, 10);
  assert.equal(t.cover.medium, 'https://image.tmdb.org/t/p/w342/s2.jpg');
  assert.equal(seasonTitle(s, 0).cover.medium, 'https://image.tmdb.org/t/p/w342/show.jpg');   // no season poster: show's
  assert.throws(() => seasonTitle(s, 5), { code: 'TITLE_NOT_FOUND' });
});

test('requests carry the token in the header only, with adult results off', async () => {
  const { api, calls } = client([json({ page: 1, total_pages: 3, total_results: 41, results: [MOVIE, { id: 'x' }] })]);
  const r = await api.searchMovies('fight club');
  const u = new URL(calls[0].url);
  assert.equal(u.origin + u.pathname, `${API}/search/movie`);
  assert.equal(u.searchParams.get('query'), 'fight club');
  assert.equal(u.searchParams.get('include_adult'), 'false');
  assert.equal(calls[0].url.includes(TOKEN), false, 'token never in the URL');
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(r.items.length, 1, 'malformed result skipped');
  assert.equal(r.hasNextPage, true);
  assert.equal(r.total, 41);
});

test('errors: no token, rejected token, not found, rate limit, network retry once', async () => {
  await assert.rejects(client([], { getToken: () => '' }).api.searchMovies('dune'), { code: 'TMDB_NO_TOKEN' });
  await assert.rejects(client([json({}, 401)]).api.searchShows('dune'), { code: 'TMDB_TOKEN_INVALID' });
  await assert.rejects(client([json({}, 404)]).api.getMovie(1), { code: 'TITLE_NOT_FOUND' });
  await assert.rejects(client([json({}, 429)]).api.searchMovies('dune'), { code: 'RATE_LIMITED' });
  await assert.rejects(client([json({}, 503)]).api.searchMovies('dune'), { code: 'UPSTREAM_ERROR' });
  const { api, calls } = client([new TypeError('Failed to fetch'), json({ page: 1, total_pages: 1, results: [] })]);
  assert.equal((await api.searchMovies('dune')).items.length, 0);
  assert.equal(calls.length, 2);
  await assert.rejects(client([]).api.searchMovies('a'), { code: 'VALIDATION_FAILED' });
});

test('getShow is remembered for 5 minutes; getSeason reuses it', async () => {
  const { api, calls } = client([json(SHOW)]);
  assert.equal((await api.getSeason(95396, 1)).id, 'tmdb-tv:95396:1');
  assert.equal((await api.getSeason(95396, 2)).id, 'tmdb-tv:95396:2');
  assert.equal(calls.length, 1);
});

test('token shape check', () => {
  assert.ok(isTokenShape(TOKEN));
  assert.equal(isTokenShape('short'), false);
  assert.equal(isTokenShape('has space in it but long enough'), false);
});

test('card info line and list words per kind', () => {
  assert.equal(metaLine({ kind: 'anime', year: 2023, format: 'TV', episodes: 28 }), '2023  ·  TV  ·  28 EPS');
  assert.equal(metaLine({ kind: 'film', year: 1999 }), 'FILM  ·  1999');
  assert.equal(metaLine({ kind: 'series', seasonNumber: 2, year: 2025, episodes: 10 }), 'SERIES  ·  MUSIM 2  ·  2025  ·  10 EPS');
  assert.equal(metaLine({ kind: 'series', seasonNumber: 0 }), 'SERIES  ·  SPESIAL');
  const films = [{ kind: 'film' }, { kind: 'film' }];
  assert.deepEqual([listWords(films, true).label, listWords(films, true).count(2)], ['PERINGKAT FILM', 'TOP 2']);
  assert.deepEqual([listWords(films, false).label, listWords(films, false).count(2)], ['LIST FILM', '2 FILM']);
  const mixed = [{ kind: 'film' }, { kind: 'series' }];
  assert.deepEqual([listWords(mixed, true).label, listWords(mixed, false).label, listWords(mixed, false).count(5)], ['PERINGKAT', 'LIST', '5 JUDUL']);
});

test('error log never keeps a token', async () => {
  const { redact } = await import('../app/js/errorlog.js');
  assert.equal(redact(`fetch failed: Authorization Bearer ${TOKEN}`), 'fetch failed: Authorization Bearer [token]');
  assert.equal(redact(`token ${TOKEN} ditolak`), 'token [token] ditolak');
});
