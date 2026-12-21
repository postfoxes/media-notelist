import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTitleId, isTitleId, normalizeTitle, fromAniList, displayTitle, sourceLink, TITLE_ID_PATTERN } from '../app/js/logic/titles.js';
import { animeToTitle, entryToV5, rankingToV5 } from '../app/js/logic/migrate.js';
import { AppError } from '../app/js/errors.js';

const UUID = '0b6c3e1a-1f2d-4c5b-9a8e-7d6c5b4a3f21';
const fieldsOf = fn => {
  try { fn(); } catch (e) { assert.ok(e instanceof AppError); assert.equal(e.code, 'VALIDATION_FAILED'); return e.details.fields; }
  assert.fail('expected VALIDATION_FAILED');
};

test('parseTitleId reads every key format and rejects the rest', () => {
  assert.deepEqual(parseTitleId('anilist:21'), { source: 'anilist', kind: 'anime', sourceId: 21, seasonNumber: null });
  assert.deepEqual(parseTitleId('tmdb-movie:550'), { source: 'tmdb', kind: 'film', sourceId: 550, seasonNumber: null });
  assert.deepEqual(parseTitleId('tmdb-tv:1399:0'), { source: 'tmdb', kind: 'series', sourceId: 1399, seasonNumber: 0 });
  assert.deepEqual(parseTitleId(`manual:${UUID}`), { source: 'manual', kind: null, sourceId: null, seasonNumber: null });
  for (const bad of ['anilist:0', 'anilist:01', 'anilist:1234567890', 'tmdb-tv:1', 'tmdb-movie:1:2', 'imdb:1', 'manual:xyz', 21, null, '__proto__', 'anilist:1 ']) {
    assert.equal(isTitleId(bad), false, String(bad));
  }
  assert.ok(new RegExp(`^(?:${TITLE_ID_PATTERN})$`).test('tmdb-tv:1399:12'));
});

test('normalizeTitle copies known fields only and checks the key, kind and cover host (S3)', () => {
  const raw = JSON.parse('{"__proto__":{"polluted":1},"id":"anilist:5","kind":"anime","title":{"main":"  Test  ","english":"<b>x</b>","extra":1},"cover":{"medium":"javascript:alert(1)","large":"https://s4.anilist.co/a.jpg","color":"red"},"genres":["A",3,""],"season":"WINTER","year":1500,"evil":true}');
  const a = normalizeTitle(raw, 1000);
  assert.equal({}.polluted, undefined);
  assert.equal(a.title.main, 'Test');
  assert.equal(a.title.english, '<b>x</b>');   // kept as text, rendered with textContent
  assert.equal(a.cover.medium, null);
  assert.equal(a.cover.large, 'https://s4.anilist.co/a.jpg');
  assert.equal(a.cover.color, null);
  assert.deepEqual(a.genres, ['A']);
  assert.equal(a.year, null);
  assert.equal(a.source, 'anilist');
  assert.equal(a.sourceId, 5);
  assert.equal(a.fetchedAt, 1000);
  assert.equal('evil' in a, false);
  // A film cover must come from TMDB's image host, not AniList's.
  const f = normalizeTitle({ id: 'tmdb-movie:550', kind: 'film', title: { main: 'Fight Club' }, cover: { medium: 'https://s4.anilist.co/a.jpg', large: 'https://image.tmdb.org/t/p/w780/b.jpg' } });
  assert.deepEqual([f.cover.medium, f.cover.large], [null, 'https://image.tmdb.org/t/p/w780/b.jpg']);
  const s = normalizeTitle({ id: 'tmdb-tv:1399:2', kind: 'series', title: { main: 'Game of Thrones' } });
  assert.equal(s.seasonNumber, 2);
  assert.ok('title' in fieldsOf(() => normalizeTitle({ id: 'anilist:1', kind: 'anime', title: {} })));
  assert.ok('id' in fieldsOf(() => normalizeTitle({ id: 'anilist:-1', kind: 'anime', title: { main: 'x' } })));
  assert.ok('kind' in fieldsOf(() => normalizeTitle({ id: 'tmdb-movie:1', kind: 'anime', title: { main: 'x' } })));
  assert.ok('kind' in fieldsOf(() => normalizeTitle({ id: `manual:${UUID}`, kind: 'game', title: { main: 'x' } })));
  assert.equal(normalizeTitle({ id: `manual:${UUID}`, kind: 'film', title: { main: 'Film rumahan' } }).kind, 'film');
});

test('fromAniList maps romaji to main', () => {
  const a = fromAniList({ id: 21, title: { romaji: 'One Piece', english: 'One Piece', native: 'ワンピース' }, year: 1999, format: 'TV', genres: ['Action'] }, 7);
  assert.equal(a.id, 'anilist:21');
  assert.equal(a.kind, 'anime');
  assert.deepEqual(a.title, { main: 'One Piece', english: 'One Piece', native: 'ワンピース' });
  assert.equal(a.fetchedAt, 7);
});

test('displayTitle adds the season for series; sourceLink per source', () => {
  assert.equal(displayTitle({ kind: 'anime', title: { main: 'Frieren' } }), 'Frieren');
  assert.equal(displayTitle({ kind: 'series', seasonNumber: 2, title: { main: 'Severance' } }), 'Severance · Musim 2');
  assert.equal(displayTitle({ kind: 'series', seasonNumber: 0, title: { main: 'Severance' } }), 'Severance · Spesial');
  assert.equal(sourceLink({ id: 'anilist:21' }).url, 'https://anilist.co/anime/21');
  assert.equal(sourceLink({ id: 'tmdb-movie:550' }).url, 'https://www.themoviedb.org/movie/550');
  assert.equal(sourceLink({ id: 'tmdb-tv:1399:2' }).url, 'https://www.themoviedb.org/tv/1399/season/2');
  assert.equal(sourceLink({ id: `manual:${UUID}` }), null);
});

test('v4 to v5: anime, entries and lists get string keys; bad snapshots keep their link', () => {
  const t = animeToTitle({ id: 7, title: { romaji: 'Mushishi', english: null, native: null }, year: 2005, format: 'TV', episodes: 26, genres: ['Mystery'], cover: { medium: 'https://s4.anilist.co/m.jpg', large: null, color: '#223344' }, fetchedAt: 99 });
  assert.equal(t.id, 'anilist:7');
  assert.equal(t.title.main, 'Mushishi');
  assert.equal(t.cover.medium, 'https://s4.anilist.co/m.jpg');
  assert.equal(t.fetchedAt, 99);
  const broken = animeToTitle({ id: 8, title: { romaji: '' }, year: 'x' });
  assert.equal(broken.id, 'anilist:8');
  assert.equal(broken.title.main, 'Anime #8');
  assert.throws(() => animeToTitle({ id: 'x', title: {} }));
  const e = entryToV5({ id: 'e1', animeId: 7, rating: 80, review: 'ok' });
  assert.deepEqual(e, { id: 'e1', titleId: 'anilist:7', rating: 80, review: 'ok' });
  assert.deepEqual(rankingToV5({ id: 'r', items: [7, 8] }).items, ['anilist:7', 'anilist:8']);
});
