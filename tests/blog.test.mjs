import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseRepo, siteUrl, isGithubToken, identityOf, postFromEntry, postKey, listFromRanking, listKey, privateRatings, slugFor,
  parseSite, parseData, serializeData, withRecord, withoutRecord, REVIEWS, LISTS,
} from '../app/js/logic/blog.js';
import { candidates } from '../app/js/logic/ranking.js';
import { createBlogClient } from '../app/js/blog.js';
import { fakeGithub, BLOG_FILES } from './helpers/fake-github.mjs';
import { redact } from '../app/js/errorlog.js';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
beforeEach(() => store.clear());

const NOW = '2026-12-26T01:00:00.000Z';
const TOKEN = `github_pat_${'a'.repeat(40)}`;
const REPO = { owner: 'Uji', name: 'blog' };
const work = (extra = {}) => ({ id: 'tmdb-tv:5:2', kind: 'series', seasonNumber: 2, year: 2025, episodes: 10, source: 'tmdb', genres: [],
  title: { main: 'Severance', english: null, native: null }, cover: { medium: null, large: 'https://image.tmdb.org/t/p/w780/a.jpg', color: null }, ...extra });
const film = work({ id: 'tmdb-movie:7', kind: 'film', seasonNumber: null, episodes: null, title: { main: 'RAHASIA Film', english: 'Secret', native: null } });
const manual = work({ id: 'manual:5b0f0e3a-0c57-4a53-8f0e-2f6f7f1f9c11', kind: 'film', seasonNumber: null, source: 'manual', cover: {}, title: { main: '夜', english: null, native: null } });
const entry = (id = 'abcdef12-0000-4000-8000-000000000001', extra = {}) => ({ id, titleId: 'tmdb-tv:5:2', rating: 85, liked: true, rewatch: false, watchMode: 'binge', status: 'completed',
  watchedOn: '2026-12-20', review: 'Bagus.\nSekali.\n\nParagraf dua.', spoiler: false, createdAt: 1, updatedAt: 2, work: work(), ...extra });
const ranking = (extra = {}) => ({ id: 'a1b2c3d4-0000-4000-8000-000000000001', title: 'Terbaik', kind: 'ranked', items: [film.id, 'tmdb-tv:5:2', manual.id], createdAt: 1, updatedAt: 2, ...extra });
const titles = new Map([work(), film, manual].map(w => [w.id, w]));
const ratings = new Map([[film.id, 91], ['tmdb-tv:5:2', 85]]);
const list = (show, extra) => listFromRanking(ranking(extra), titles, ratings, show);
const posts = gh => JSON.parse(gh.files[REVIEWS.path]).posts;
const lists = gh => JSON.parse(gh.files[LISTS.path]).lists;
const clientFor = (gh, at = NOW) => createBlogClient({ fetch: gh.fetch, isOnline: () => true, now: () => at });
const codeOf = async p => { try { await p; } catch (e) { return e.code; } return null; };
const codeOfSync = fn => { try { fn(); } catch (e) { return e.code; } return null; };
const outside = gh => Object.fromEntries(Object.entries(gh.files).filter(([k]) => k !== REVIEWS.path && k !== LISTS.path));
const wrote = gh => gh.log.some(x => !x.startsWith('GET'));

test('repository, token and identity', () => {
  assert.deepEqual(parseRepo(' https://github.com/a-b/c.d/ '), { owner: 'a-b', name: 'c.d' });
  assert.deepEqual(parseRepo('a/b.git'), { owner: 'a', name: 'b' });
  for (const s of ['', 'a', 'a/b/c', 'a/..', 'https://evil.com/a/b', 'a/b?x']) assert.equal(parseRepo(s), null, s);
  assert.equal(siteUrl(REPO), 'https://uji.github.io/blog/');
  assert.equal(siteUrl({ owner: 'Uji', name: 'uji.github.io' }), 'https://uji.github.io/');
  assert.ok(isGithubToken(TOKEN));
  assert.ok(!isGithubToken(`ghp_${'a'.repeat(36)}`));   // classic tokens reach every repository
  assert.equal(redact(`x ${TOKEN} y`), 'x [token] y');
  assert.deepEqual(identityOf({ id: 42, login: 'Uji', email: 'asli@example.com' }), { name: 'Uji', email: '42+Uji@users.noreply.github.com' });
  for (const u of [null, {}, { id: '42', login: 'Uji' }, { id: 42 }, { id: 42, login: 'a b' }]) assert.equal(identityOf(u), null);
});

test('only the public fields of an entry leave the diary', () => {
  const a = postFromEntry(entry());
  assert.deepEqual(Object.keys(a).sort(), ['cover', 'id', 'kind', 'liked', 'link', 'meta', 'rating', 'review', 'rewatch', 'spoiler', 'status', 'sub', 'title', 'titleId', 'watchMode', 'watchedOn']);
  assert.equal(a.titleId, 'tmdb-tv:5:2');
  assert.equal(a.kind, 'series');
  assert.equal(postKey(a), postKey(postFromEntry(entry(undefined, { updatedAt: 99 }))));
  assert.notEqual(postKey(a), postKey(postFromEntry(entry(undefined, { review: 'Lain' }))));
  assert.equal(slugFor(REVIEWS, a), 'severance-musim-2-abcdef12');
  assert.equal(slugFor(REVIEWS, a, new Set(['severance-musim-2-abcdef12'])), 'severance-musim-2-abcdef12000040008000000000000001');
  assert.equal(slugFor(LISTS, { id: 'a1b2c3d4', title: '★' }), 'list-a1b2c3d4');
});

test('a list without ratings has no rating anywhere; with ratings every item has one', () => {
  const off = list(false);
  assert.equal(off.showRatings, false);
  assert.doesNotMatch(JSON.stringify(off), /"rating"|91|85/);
  assert.deepEqual(list(undefined), off);          // off unless it is exactly true
  assert.deepEqual(list('ya'), off);
  assert.deepEqual(list(true).items.map(x => x.rating), [91, 85, null]);
  assert.deepEqual(off.items.map(x => x.titleId), ranking().items);
  assert.notEqual(listKey(off), listKey(list(true)));
  assert.notEqual(listKey(off), listKey(list(false, { items: [...ranking().items].reverse() })));
  assert.equal(codeOfSync(() => listFromRanking(ranking({ items: ['anilist:9'] }), titles, ratings)), 'TITLE_NOT_FOUND');
});

test('ratings from entries whose review is not published are counted', () => {
  const src = new Map(candidates([
    { id: 'e-old', titleId: film.id, rating: 50, watchedOn: '2025-01-01', createdAt: 1 },
    { id: 'e-new', titleId: film.id, rating: 91, watchedOn: '2026-01-01', createdAt: 2 },
    { id: 'e-tv', titleId: 'tmdb-tv:5:2', rating: 85, watchedOn: '2026-01-01', createdAt: 3 },
    { id: 'e-man', titleId: manual.id, rating: null, watchedOn: '2026-01-01', createdAt: 4 },
  ]).map(c => [c.titleId, c]));
  const n = published => privateRatings([...ranking().items, 'anilist:1'], src, id => published.includes(id));
  assert.equal(n([]), 2);               // no rating: nothing to give away
  assert.equal(n(['e-tv']), 1);
  assert.equal(n(['e-tv', 'e-old']), 1);   // the rating shown is that of the newer entry
  assert.equal(n(['e-tv', 'e-new']), 0);
});

test('the example data of the blog app is read and written back unchanged', () => {
  for (const [type, file] of [[REVIEWS, 'reviews'], [LISTS, 'lists']]) {
    const json = readFileSync(new URL(`./fixtures/blog/${file}.json`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(serializeData(type, parseData(type, json)), json);
  }
});

test('a data file that cannot be read fully stops the action', () => {
  const good = withRecord(REVIEWS, parseData(REVIEWS, null), postFromEntry(entry()), NOW);
  const post = good.posts[0];
  const bad = x => codeOfSync(() => parseData(REVIEWS, typeof x === 'string' ? x : JSON.stringify(x)));
  assert.equal(bad(good), null);
  for (const x of ['x', '{}', 'null', { ...good, version: 1 }, { ...good, version: 3 }, { ...good, posts: {} }, { ...good, posts: [post, post] },
    { ...good, posts: [{ ...post, slug: '../x' }] }, { ...good, posts: [{ ...post, kind: 'film' }] }, { ...good, posts: [{ ...post, rating: undefined }] },
    { ...good, posts: [{ ...post, publishedAt: '2026-12-26' }] }]) assert.equal(bad(x), 'BLOG_REPO_UNUSABLE', JSON.stringify(x));
  const l = withRecord(LISTS, parseData(LISTS, null), list(false), NOW);
  l.lists[0].items[0].rating = 91;
  assert.equal(codeOfSync(() => serializeData(LISTS, l)), 'VALIDATION_FAILED');   // a leak is stopped before it is sent
  for (const s of [null, 'x', '{}', '{"format":"lain"}']) assert.equal(codeOfSync(() => parseSite(s)), 'BLOG_REPO_UNUSABLE');
});

test('changes keep the address, the first date and unknown fields, but never an old rating', () => {
  let d = withRecord(REVIEWS, { ...parseData(REVIEWS, null), nanti: 1 }, postFromEntry(entry('id-1')), '2026-12-01T00:00:00Z');
  d.posts[0].baru = 'x';
  d = withRecord(REVIEWS, d, postFromEntry(entry('id-1', { review: 'Baru', work: work({ title: { main: 'Ganti', english: null, native: null } }) })), NOW);
  assert.equal(d.nanti, 1);
  assert.deepEqual([d.posts[0].slug, d.posts[0].publishedAt, d.posts[0].updatedAt, d.posts[0].baru, d.posts[0].review], ['severance-musim-2-id1', '2026-12-01T00:00:00Z', NOW, 'x', 'Baru']);
  assert.deepEqual(withoutRecord(REVIEWS, d, 'id-1').posts, []);
  let l = withRecord(LISTS, parseData(LISTS, null), list(true), NOW);
  l.lists[0].items[0].catatan = 'y';
  l = withRecord(LISTS, l, list(false), NOW);
  assert.equal(l.lists[0].items[0].catatan, 'y');
  assert.doesNotMatch(JSON.stringify(l), /"rating"/);
});

test('publish, update and take down: one commit each, nothing outside cinescope/ changes', async () => {
  const gh = fakeGithub();
  const before = outside(gh);
  const c = clientFor(gh);
  await c.publishReview(TOKEN, REPO, postFromEntry(entry('id-1', { review: 'Émoji 🎬' })));
  assert.deepEqual(JSON.parse(gh.files[REVIEWS.path]).version, 2);
  assert.equal(posts(gh)[0].review, 'Émoji 🎬');
  assert.ok(!(LISTS.path in gh.files));
  await c.publishReview(TOKEN, REPO, postFromEntry(entry('id-2')));
  await c.publishReview(TOKEN, REPO, postFromEntry(entry('id-1', { review: 'Diubah' })));
  await c.publishList(TOKEN, REPO, list(false));
  assert.deepEqual(posts(gh).map(p => p.review).sort(), ['Bagus.\nSekali.\n\nParagraf dua.', 'Diubah']);
  assert.doesNotMatch(gh.files[LISTS.path], /"rating"/);
  await c.publishList(TOKEN, REPO, list(true));
  assert.equal(lists(gh)[0].items[0].rating, 91);
  await c.publishList(TOKEN, REPO, list(false));
  assert.doesNotMatch(gh.files[LISTS.path], /"rating"/);
  assert.equal(gh.count(), 7);
  await c.unpublishReview(TOKEN, REPO, 'id-1');
  await c.unpublishList(TOKEN, REPO, list(false).id);
  assert.deepEqual([posts(gh).length, lists(gh).length, gh.count()], [1, 0, 9]);
  await c.unpublishReview(TOKEN, REPO, 'id-1');   // already gone, e.g. taken down on another device
  assert.equal(gh.count(), 9);
  assert.deepEqual(outside(gh), before);
  for (const s of gh.sent.filter(x => x.path === '/git/trees')) {
    assert.ok(s.body.base_tree);
    assert.equal(s.body.tree.length, 1);
    assert.ok([REVIEWS.path, LISTS.path].includes(s.body.tree[0].path));
  }
});

test('commits use the noreply address and never name a title', async () => {
  const gh = fakeGithub();
  const c = clientFor(gh);
  const steps = [
    () => c.publishReview(TOKEN, REPO, postFromEntry(entry('id-1', { work: film }))),
    () => c.publishReview(TOKEN, REPO, postFromEntry(entry('id-1', { work: film, review: 'RAHASIA' }))),
    () => c.publishList(TOKEN, REPO, list(true, { title: 'RAHASIA' })),
    () => c.unpublishList(TOKEN, REPO, list(true).id),
    () => c.unpublishReview(TOKEN, REPO, 'id-1'),
  ];
  const messages = [];
  for (const step of steps) {
    await step();
    const { message, author, committer } = gh.last;
    messages.push(message);
    for (const who of [author, committer]) assert.deepEqual(who, { name: 'Uji', email: '42+Uji@users.noreply.github.com' });
  }
  assert.deepEqual(messages, ['Perbarui review', 'Perbarui review', 'Perbarui List', 'Tarik List', 'Tarik review']);
  assert.doesNotMatch(JSON.stringify(gh.sent), /asli@example\.com/);

  const odd = fakeGithub({ user: { login: 'Uji' } });   // no id: no noreply address, so no commit
  assert.equal(await codeOf(clientFor(odd).publishReview(TOKEN, REPO, postFromEntry(entry()))), 'UPSTREAM_ERROR');
  assert.ok(!wrote(odd));
});

test('changes of the blog app and of another device during an action are kept', async () => {
  const gh = fakeGithub();
  const other = withRecord(REVIEWS, parseData(REVIEWS, null), postFromEntry(entry('id-lain')), NOW);
  let once = true;
  gh.beforePatch = () => {
    if (!once) return;
    once = false;
    gh.push({ 'blog/posts/dua.json': '{"tulisan":2}', 'blog/posts/satu.json': null, 'blog/site.json': BLOG_FILES['blog/site.json'].replace('Blogku', 'Judul baru'), [REVIEWS.path]: serializeData(REVIEWS, other) });
  };
  const s = await clientFor(gh).publishReview(TOKEN, REPO, postFromEntry(entry('id-1')));
  assert.equal(gh.files['blog/posts/dua.json'], '{"tulisan":2}');
  assert.ok(!('blog/posts/satu.json' in gh.files));
  assert.match(gh.files['blog/site.json'], /Judul baru/);
  assert.equal(s.site.title, 'Judul baru');
  assert.deepEqual(posts(gh).map(p => p.id).sort(), ['id-1', 'id-lain']);

  let tries = 0;
  gh.beforePatch = () => { tries++; gh.push(); };
  const before = gh.files;
  assert.equal(await codeOf(clientFor(gh).publishReview(TOKEN, REPO, postFromEntry(entry('id-3')))), 'UPSTREAM_ERROR');
  assert.equal(tries, 3);
  assert.deepEqual(gh.files, before);
});

test('a repository the blog app did not prepare is refused before anything is written', async () => {
  const cases = {
    'kosong': fakeGithub({ empty: true }),
    'README saja': fakeGithub({ files: { 'README.md': 'x' } }),
    'blog 2.6.0': fakeGithub({ files: { 'reviews.json': '{"format":"cinescope-blog","version":1,"posts":[]}', 'index.html': 'x' } }),
    'site.json lain': fakeGithub({ files: { ...BLOG_FILES, 'blog/site.json': '{"format":"lain"}' } }),
    'site.json rusak': fakeGithub({ files: { ...BLOG_FILES, 'blog/site.json': '{' } }),
    'data lebih baru': fakeGithub({ files: { ...BLOG_FILES, [REVIEWS.path]: '{"format":"cinescope-blog","version":3,"posts":[]}' } }),
    'data rusak': fakeGithub({ files: { ...BLOG_FILES, [LISTS.path]: 'x' } }),
    'bukan folder': fakeGithub({ files: { 'blog/site.json': BLOG_FILES['blog/site.json'], cinescope: 'x' } }),
    'privat': fakeGithub({ info: { private: true } }),
  };
  for (const [name, gh] of Object.entries(cases)) {
    const c = clientFor(gh);
    for (const act of [() => c.test(TOKEN, REPO), () => c.publishReview(TOKEN, REPO, postFromEntry(entry())), () => c.publishList(TOKEN, REPO, list(false)), () => c.unpublishReview(TOKEN, REPO, 'x')]) {
      assert.equal(await codeOf(act()), 'BLOG_REPO_UNUSABLE', name);
    }
    assert.ok(!wrote(gh), name);
  }
  await assert.rejects(clientFor(cases['README saja']).test(TOKEN, REPO), { message: 'Repo ini belum disiapkan oleh app blog.' });
  assert.equal(await codeOf(clientFor(fakeGithub({ deny: () => 401 })).test(TOKEN, REPO)), 'BLOG_TOKEN_INVALID');
  assert.equal(await codeOf(clientFor(fakeGithub({ deny: m => m === 'POST' && 403 })).test(TOKEN, REPO)), 'BLOG_TOKEN_INVALID');
});

// ---------- the module as the app uses it, with settings on the device ----------

/** The app's own module (fresh copy) talking to `gh`. */
let copy = 0;
async function appWith(gh) {
  globalThis.fetch = gh.fetch;
  return import(`../app/js/blog.js?copy=${++copy}`);
}

test('settings of 2.6.0: token and old state stay, the user connects again', async () => {
  store.set('cs.githubToken', TOKEN);
  store.set('cs.blog', JSON.stringify({ repo: 'Uji/blog', title: 'Lama', hasPages: true }));
  store.set('cs.blogPosts', JSON.stringify({ 'id-1': { slug: 'a-id1', title: 'A', publishedAt: NOW, key: 'x' } }));
  store.set('cs.author', 'Uji');
  store.set('bk.token', 'milik app blog');
  const before = new Map(store);
  const gh = fakeGithub();
  const blog = await appWith(gh);
  assert.equal(blog.isSet(), false);
  assert.equal(blog.oldConnection().repo, 'Uji/blog');
  assert.equal(blog.stateOf(entry('id-1')), null);
  assert.equal(await codeOf(blog.publish(entry('id-1'))), 'BLOG_NOT_SET');
  assert.equal(gh.log.length, 0);
  assert.deepEqual(store, before);

  assert.deepEqual(await blog.connect(TOKEN, REPO), { reviews: 0, lists: 0 });
  assert.equal(blog.isSet(), true);
  assert.equal(blog.oldConnection(), null);
  assert.equal(JSON.parse(store.get('cs.blog')).title, 'Blogku');
  assert.equal(store.get('cs.githubToken'), TOKEN);
  assert.equal(gh.count(), 1);   // connecting makes no commit
  blog.disconnect();
  assert.deepEqual([...store.keys()].sort(), ['bk.token', 'cs.author']);
  assert.equal(store.get('bk.token'), 'milik app blog');
});

test('state on the device: changed, hidden in the blog app, taken down', async () => {
  const gh = fakeGithub();
  const blog = await appWith(gh);
  await blog.connect(TOKEN, REPO);
  const e = entry('id-1');
  await blog.publish(e);
  assert.deepEqual((({ url, changed, hidden }) => ({ url, changed, hidden }))(blog.stateOf(e)), { url: 'https://uji.github.io/blog/r/severance-musim-2-id1/', changed: false, hidden: false });
  assert.equal(blog.stateOf({ ...e, rating: 60 }).changed, true);
  assert.equal(blog.isPublic('id-1'), true);
  await blog.publishList(list(true));
  assert.equal(blog.listState(ranking().id).url, 'https://uji.github.io/blog/l/terbaik-a1b2c3d4/');
  assert.equal(blog.listState(ranking().id).showRatings, true);
  assert.equal(blog.listState(ranking().id).key, listKey(list(true)));

  const hiding = JSON.stringify({ ...JSON.parse(BLOG_FILES['blog/site.json']), hidden: [{ type: 'review', id: 'id-1' }, { type: 'list', id: 'id-1' }] });
  gh.push({ 'blog/site.json': hiding });
  await blog.refresh();
  assert.equal(blog.stateOf(e).hidden, true);
  assert.equal(blog.isPublic('id-1'), false);
  assert.equal(blog.listState(ranking().id).hidden, false);   // same id, other type
  await blog.publish({ ...e, review: 'Lagi' });
  assert.equal(blog.stateOf(e).hidden, true);
  assert.equal(gh.files['blog/site.json'], hiding);
  await blog.unpublish('id-1');
  await blog.unpublishList(ranking().id);
  assert.equal(blog.stateOf(e), null);
  assert.deepEqual([blog.publishedReviews(), blog.publishedLists()], [[], []]);
  assert.equal(await codeOf(blog.publish(entry('id-1', { review: '' }))), 'VALIDATION_FAILED');
  assert.equal(await codeOf(blog.publishList(list(false, { items: [] }))), 'VALIDATION_FAILED');
  assert.doesNotMatch(JSON.stringify([...store].filter(([k]) => k !== 'cs.githubToken')), /github_pat_/);
});

test('actions started together run one after another', async () => {
  const gh = fakeGithub();
  const blog = await appWith(gh);
  await blog.connect(TOKEN, REPO);
  await Promise.all([blog.publish(entry('id-1')), blog.publish(entry('id-2')), blog.refresh(), blog.unpublish('id-1')]);
  assert.deepEqual(blog.publishedReviews().map(p => p.id), ['id-2']);
  assert.equal(gh.log.filter(x => x.startsWith('PATCH')).length, 3);
});
