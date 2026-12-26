import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRepo, siteUrl, isGithubToken, postFromEntry, postKey, slugFor, parseSite, foreignFiles, withPost, withoutPost, planFiles,
  postPage, indexPage, DATA_FILE, FONT_FILE,
} from '../app/js/logic/blog.js';
import { createBlogClient } from '../app/js/blog.js';
import { fakeGithub } from './helpers/fake-github.mjs';
import { redact } from '../app/js/errorlog.js';

const EVIL = '<script>alert(1)</script>"\'&';
const work = (extra = {}) => ({ id: 'tmdb-tv:5:2', kind: 'series', seasonNumber: 2, year: 2025, episodes: 10, source: 'tmdb', genres: [],
  title: { main: 'Severance', english: null, native: null }, cover: { medium: null, large: 'https://image.tmdb.org/t/p/w780/a.jpg', color: null }, ...extra });
const entry = (id = 'abcdef12-0000-4000-8000-000000000001', extra = {}) => ({ id, rating: 85, liked: true, rewatch: false, watchMode: 'binge', status: 'completed',
  watchedOn: '2026-12-20', review: 'Bagus.\nSekali.\n\nParagraf dua.', spoiler: false, createdAt: 1, updatedAt: 2, work: work(), ...extra });
const META = { title: 'Blogku', author: 'Uji' };
const REPO = { owner: 'Uji', name: 'blog' };
const BASE = 'https://uji.github.io/blog/';

test('repository and token input', () => {
  assert.deepEqual(parseRepo(' https://github.com/a-b/c.d/ '), { owner: 'a-b', name: 'c.d' });
  assert.deepEqual(parseRepo('a/b.git'), { owner: 'a', name: 'b' });
  for (const s of ['', 'a', 'a/b/c', 'a/..', 'https://evil.com/a/b', 'a/b?x']) assert.equal(parseRepo(s), null, s);
  assert.equal(siteUrl(REPO), BASE);
  assert.equal(siteUrl({ owner: 'Uji', name: 'uji.github.io' }), 'https://uji.github.io/');
  assert.ok(isGithubToken(`github_pat_${'a'.repeat(40)}`));
  assert.ok(!isGithubToken(`ghp_${'a'.repeat(36)}`));   // classic tokens reach every repository
  assert.equal(redact(`x github_pat_${'a'.repeat(40)} y`), 'x [token] y');
});

test('only the public fields of an entry leave the diary', () => {
  assert.deepEqual(Object.keys(postFromEntry(entry())).sort(), ['cover', 'id', 'liked', 'link', 'meta', 'rating', 'review', 'rewatch', 'spoiler', 'status', 'sub', 'title', 'watchMode', 'watchedOn']);
  const a = postFromEntry(entry());
  assert.equal(postKey(a), postKey(postFromEntry(entry(undefined, { updatedAt: 99 }))));
  assert.notEqual(postKey(a), postKey(postFromEntry(entry(undefined, { review: 'Lain' }))));
  assert.equal(slugFor(a), 'severance-musim-2-abcdef12');
});

test('pages escape every value, carry no script, and hide spoilers', () => {
  const w = work({ title: { main: EVIL, english: `x${EVIL}`, native: null } });
  const site = withPost({ ...META, title: EVIL, author: EVIL, posts: [] }, postFromEntry(entry(undefined, { review: EVIL, work: w })), '2026-12-26T00:00:00Z');
  for (const html of [indexPage(site, BASE), postPage(site.posts[0], site, BASE)]) {
    assert.doesNotMatch(html, /<script/i);
    assert.match(html, /default-src 'none'/);
    assert.match(html, /&lt;script&gt;/);
  }
  const s = withPost({ ...META, posts: [] }, postFromEntry(entry(undefined, { review: 'RAHASIA', spoiler: true })), '2026-12-26T00:00:00Z');
  assert.doesNotMatch(indexPage(s, BASE), /RAHASIA/);
  const html = postPage(s.posts[0], s, BASE);
  assert.equal(html.split('RAHASIA').length, 2);   // once, inside <details>; not in the link preview
  assert.match(html, /<details[^>]*>[\s\S]*RAHASIA[\s\S]*<\/details>/);
  const plain = withPost({ ...META, posts: [] }, postFromEntry(entry()), '2026-12-26T00:00:00Z');
  assert.match(postPage(plain.posts[0], plain, BASE), /<p>Bagus\.<br>Sekali\.<\/p>\n<p>Paragraf dua\.<\/p>/);
});

test('planFiles writes only what changed, and everything when the name changes', () => {
  const one = withPost({ ...META, posts: [] }, postFromEntry(entry('id-1')), '2026-12-01T00:00:00Z');
  const two = withPost(one, postFromEntry(entry('id-2')), '2026-12-02T00:00:00Z');
  const before = parseSite(planFiles(null, one, BASE).write[0].content);
  assert.deepEqual(before.posts, one.posts);   // round trip
  assert.deepEqual(planFiles(before, two, BASE).write.map(f => f.path), [DATA_FILE, 'index.html', 'r/severance-musim-2-id2/index.html']);
  assert.equal(planFiles({ ...before, posts: two.posts }, { ...two, title: 'Baru' }, BASE).write.filter(f => f.path.startsWith('r/')).length, 2);
  assert.deepEqual(planFiles({ ...before, posts: two.posts }, withoutPost(two, 'id-1'), BASE).remove, ['r/severance-musim-2-id1/index.html']);
  const again = withPost(two, postFromEntry(entry('id-1', { review: 'Baru', work: work({ title: { main: 'Ganti', english: null, native: null } }) })), '2026-12-03T00:00:00Z');
  assert.equal(again.posts.find(p => p.id === 'id-1').slug, 'severance-musim-2-id1');   // links keep working
  assert.equal(again.posts.find(p => p.id === 'id-1').publishedAt, '2026-12-01T00:00:00Z');
});

test('a blog file that cannot be read fully stops the publish', () => {
  const code = j => { try { parseSite(j); } catch (e) { return e.code; } return null; };
  for (const j of ['x', '{}', JSON.stringify({ format: 'cinescope-blog', version: 2, posts: [] }), JSON.stringify({ format: 'cinescope-blog', version: 1, posts: [{ id: 'a', slug: '../x' }] })]) assert.equal(code(j), 'BLOG_REPO_UNUSABLE', j);
  assert.deepEqual(foreignFiles(['README.md', '.gitignore', 'CNAME']), []);
  assert.deepEqual(foreignFiles(['README.md', 'app', 'package.json']), ['app', 'package.json']);
});

const clientFor = (gh, at = '2026-12-26T01:00:00Z') => createBlogClient({ fetch: gh.fetch, isOnline: () => true, loadFont: async () => new Uint8Array([1, 2, 3]), now: () => at });
const codeOf = async p => { try { await p; } catch (e) { return e.code; } return null; };

test('publish, update and unpublish are one commit each', async () => {
  const gh = fakeGithub();
  const c = clientFor(gh);
  await c.publish('t', REPO, META, postFromEntry(entry('id-1', { review: 'Émoji 🎬' })));
  assert.deepEqual(Object.keys(gh.files).sort(), ['.nojekyll', 'README.md', FONT_FILE, 'index.html', 'r/severance-musim-2-id1/index.html', DATA_FILE, 'style.css'].sort());
  assert.match(gh.files['r/severance-musim-2-id1/index.html'], /Émoji 🎬/);
  assert.equal(gh.count(), 2);
  await c.publish('t', REPO, META, postFromEntry(entry('id-2')));
  const site = await c.publish('t', REPO, META, postFromEntry(entry('id-1', { review: 'Diubah' })));
  assert.equal(site.posts.length, 2);
  assert.match(gh.files['r/severance-musim-2-id1/index.html'], /Diubah/);
  await c.unpublish('t', REPO, META, 'id-1');
  assert.ok(!('r/severance-musim-2-id1/index.html' in gh.files));
  assert.equal(gh.count(), 5);
  assert.equal(gh.log.filter(x => x === 'POST /git/blobs').length, 1);   // the font is uploaded once
});

test('an empty repository gets a first commit; a branch that moved is read again', async () => {
  const gh = fakeGithub({ empty: true });
  await clientFor(gh).publish('t', REPO, META, postFromEntry(entry('id-1')));
  assert.ok('index.html' in gh.files);
  let once = true;
  gh.beforePatch = () => { if (once) { once = false; gh.touch(); } };
  await clientFor(gh).publish('t', REPO, META, postFromEntry(entry('id-2')));
  assert.equal(parseSite(gh.files[DATA_FILE]).posts.length, 2);
  gh.beforePatch = () => gh.touch();
  assert.equal(await codeOf(clientFor(gh).publish('t', REPO, META, postFromEntry(entry('id-3')))), 'UPSTREAM_ERROR');
});

test('unusable repositories and tokens are refused before anything is written', async () => {
  const wrote = gh => gh.log.some(x => /PUT|PATCH|trees$|commits$/.test(x) && !x.startsWith('GET'));
  const used = fakeGithub({ files: { 'package.json': '{}', 'README.md': 'x' } });
  assert.equal(await codeOf(clientFor(used).publish('t', REPO, META, postFromEntry(entry()))), 'BLOG_REPO_UNUSABLE');
  assert.equal(await codeOf(clientFor(used).test('t', REPO)), 'BLOG_REPO_UNUSABLE');
  assert.ok(!wrote(used));
  assert.equal(await codeOf(clientFor(fakeGithub({ info: { private: true } })).test('t', REPO)), 'BLOG_REPO_UNUSABLE');
  assert.equal(await codeOf(clientFor(fakeGithub({ deny: () => 401 })).test('t', REPO)), 'BLOG_TOKEN_INVALID');
  assert.equal(await codeOf(clientFor(fakeGithub({ deny: m => m === 'POST' && 403 })).test('t', REPO)), 'BLOG_TOKEN_INVALID');
  assert.equal((await clientFor(fakeGithub({ empty: true })).test('t', REPO)).posts.length, 0);
});
