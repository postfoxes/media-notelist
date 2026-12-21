import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromAniListCredits, fromTmdbCredits, crewGroups, isStale, isEmpty, anilistJob, tmdbJob, tidyCrew, STALE_MS, CAST_MAX, CREW_MAX } from '../app/js/logic/credits.js';
import { createTmdb } from '../app/js/tmdb.js';
import { createAniList, CREDITS_QUERY } from '../app/js/anilist.js';

const AL = 'https://s4.anilist.co/file/anilistcdn';
const MEDIA = {
  characters: { edges: [
    { role: 'MAIN', node: { name: { full: 'Frieren' }, image: { medium: `${AL}/character/medium/b176754.png` } }, voiceActors: [{ name: { full: 'Atsumi Tanezaki' }, image: { medium: `${AL}/staff/medium/n1.png` } }] },
    { role: 'SUPPORTING', node: { name: { full: 'Himmel' }, image: { medium: 'https://evil.example/x.png' } }, voiceActors: [] },
    { role: 'MAIN', node: { name: { full: '   ' } } },
  ] },
  staff: { edges: [
    { role: 'Original Creator', node: { name: { full: 'Kanehito Yamada' } } },
    { role: 'Director', node: { name: { full: 'Keiichirou Saitou' } } },
    { role: 'Series Composition', node: { name: { full: 'Tomohiro Suzuki' } } },
    { role: 'Script (eps 1-3)', node: { name: { full: 'Tomohiro Suzuki' } } },
    { role: 'Script (eps 4-6)', node: { name: { full: 'Tomohiro Suzuki' } } },
    { role: 'Music', node: { name: { full: 'Evan Call' } } },
    { role: 'Episode Director', node: { name: { full: 'Somebody' } } },
    { role: 'Key Animation', node: { name: { full: 'Many People' } } },
  ] },
  studios: { nodes: [{ name: 'Madhouse' }, { name: 'Madhouse' }] },
};

test('AniList: characters with voice actor, foreign images dropped, roles mapped, crew merged per job', () => {
  const r = fromAniListCredits(MEDIA, 'anilist:154587', 7);
  assert.equal(r.titleId, 'anilist:154587');
  assert.equal(r.source, 'anilist');
  assert.equal(r.fetchedAt, 7);
  assert.equal(r.cast.length, 2, 'blank name skipped');
  assert.deepEqual(r.cast[0], { name: 'Frieren', role: 'Utama', photo: `${AL}/character/medium/b176754.png`, voice: { name: 'Atsumi Tanezaki', photo: `${AL}/staff/medium/n1.png` } });
  assert.equal(r.cast[1].photo, null);
  assert.equal(r.cast[1].voice, null);
  assert.deepEqual(r.studios, ['Madhouse']);
  assert.deepEqual(crewGroups(r.crew), [
    { job: 'Karya asli', names: ['Kanehito Yamada'] },
    { job: 'Sutradara', names: ['Keiichirou Saitou'] },
    { job: 'Komposisi seri', names: ['Tomohiro Suzuki'] },
    { job: 'Naskah', names: ['Tomohiro Suzuki'] },
    { job: 'Musik', names: ['Evan Call'] },
  ]);
  assert.equal(anilistJob('Episode Director'), null);
  assert.equal(anilistJob('Character Design (original)'), 'Desain karakter');
});

test('TMDB: cast in credit order with character, creators first, writers merged, photos only from TMDB paths', () => {
  const body = {
    cast: [
      { name: 'Adam Scott', character: 'Mark Scout', order: 1, profile_path: '/adam.jpg' },
      { name: 'Britt Lower', character: 'Helly R.', order: 0, profile_path: 'https://evil.example/b.jpg' },
      { name: '', character: 'x', order: 2 },
    ],
    crew: [
      { name: 'Ben Stiller', job: 'Director' }, { name: 'Ben Stiller', job: 'Director' },
      { name: 'Dan Erickson', job: 'Writer' }, { name: 'Dan Erickson', job: 'Screenplay' },
      { name: 'Theodore Shapiro', job: 'Original Music Composer' },
      { name: 'Grip Person', job: 'Grip' },
    ],
  };
  const r = fromTmdbCredits(body, 'tmdb-tv:95396:2', { createdBy: ['Dan Erickson'] }, 9);
  assert.deepEqual(r.cast.map(c => [c.name, c.role]), [['Britt Lower', 'Helly R.'], ['Adam Scott', 'Mark Scout']]);
  assert.equal(r.cast[0].photo, null);
  assert.equal(r.cast[1].photo, 'https://image.tmdb.org/t/p/w185/adam.jpg');
  assert.deepEqual(crewGroups(r.crew), [
    { job: 'Pembuat', names: ['Dan Erickson'] },
    { job: 'Sutradara', names: ['Ben Stiller'] },
    { job: 'Penulis', names: ['Dan Erickson'] },
    { job: 'Musik', names: ['Theodore Shapiro'] },
  ]);
  assert.equal(tmdbJob('Grip'), null);
});

test('limits: 50 cast, 40 crew, 6 names per job, 120-char names', () => {
  const cast = Array.from({ length: 80 }, (_, i) => ({ name: `Actor ${i}`, character: 'x'.repeat(300), order: i }));
  const crew = Array.from({ length: 30 }, (_, i) => ({ name: `Producer ${i}`, job: 'Producer' }));
  const r = fromTmdbCredits({ cast, crew }, 'tmdb-movie:1');
  assert.equal(r.cast.length, CAST_MAX);
  assert.equal(r.cast[0].role.length, 120);
  assert.equal(r.crew.length, 6);
  const many = ['Pembuat', 'Karya asli', 'Sutradara', 'Komposisi seri', 'Naskah', 'Penulis', 'Desain karakter', 'Musik']
    .flatMap(job => Array.from({ length: 6 }, (_, i) => ({ job, name: `${job} ${i}` })));
  assert.equal(tidyCrew(many).length, CREW_MAX);
});

test('30-day rule and empty records', () => {
  assert.equal(isStale({ fetchedAt: 0 }, STALE_MS - 1), false);
  assert.equal(isStale({ fetchedAt: 0 }, STALE_MS), true);
  assert.equal(isStale({}, 1), true);
  assert.equal(isEmpty({ cast: [], crew: [], studios: [] }), true);
  assert.equal(isEmpty({ cast: [], crew: [], studios: ['Madhouse'] }), false);
});

const ok = body => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body });

test('clients: TMDB season credits use the show for creators; AniList sends the credits query', async () => {
  const calls = [];
  const queue = [ok({ id: 5, name: 'Show', created_by: [{ name: 'Maker' }], seasons: [] }), ok({ cast: [{ name: 'A', character: 'B', order: 0 }], crew: [] })];
  const tm = createTmdb({ fetch: async url => { calls.push(url); return queue.shift(); }, sleep: async () => {}, now: () => 3, isOnline: () => true, getToken: () => 'x'.repeat(30) });
  const r = await tm.getSeasonCredits(5, 2);
  assert.deepEqual(calls.map(u => new URL(u).pathname), ['/3/tv/5', '/3/tv/5/season/2/credits']);
  assert.equal(r.titleId, 'tmdb-tv:5:2');
  assert.deepEqual(crewGroups(r.crew), [{ job: 'Pembuat', names: ['Maker'] }]);

  let sent = null;
  const al = createAniList({ fetch: async (url, init) => { sent = JSON.parse(init.body); return ok({ data: { Media: MEDIA } }); }, sleep: async () => {}, now: () => 4, isOnline: () => true });
  const a = await al.getCredits(154587);
  assert.equal(sent.query, CREDITS_QUERY);
  assert.deepEqual(sent.variables, { id: 154587 });
  assert.equal(a.titleId, 'anilist:154587');
  assert.equal(a.cast.length, 2);
});
