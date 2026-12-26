// Sends reviews and lists to the user's blog repository (F17, Langkah 15 and 16; desain 08). Data only:
// the blog app turns it into pages. One action = one commit made through the Git Data API on top of the
// latest tree, so files of the blog app come along untouched. Only cinescope/*.json is ever written.
// The token goes only to api.github.com, in the Authorization header. fetch is injectable for tests.
import { AppError, ErrorCode } from './errors.js';
import { getBlog, setBlog, getGithubToken, setGithubToken, getBlogPosts, setBlogPosts, getBlogLists, setBlogLists } from './prefs.js';
import {
  parseRepo, siteUrl, parseSite, parseData, serializeData, identityOf, postFromEntry, postKey, listKey, withRecord, withoutRecord,
  REVIEWS, LISTS, SITE_FILE,
} from './logic/blog.js';

export const API = 'https://api.github.com';
const TIMEOUT_MS = 30_000;
const TRIES = 3;

const unusable = msg => new AppError(ErrorCode.BLOG_REPO_UNUSABLE, msg);
function fromBase64(b64) {
  const bytes = Uint8Array.from(atob(String(b64).replace(/\s/g, '')), c => c.charCodeAt(0));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { throw unusable('Data di repo blog rusak. Blog tidak diubah.'); }
}

export function createBlogClient({
  fetch: doFetch = (...a) => globalThis.fetch(...a),
  isOnline = () => navigator.onLine !== false,
  now = () => new Date().toISOString(),
} = {}) {
  /** One API call. `ok` lists statuses besides 2xx that the caller handles itself. */
  async function call(token, method, path, body, ok = []) {
    if (!isOnline()) throw new AppError(ErrorCode.NETWORK_OFFLINE);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res, data = null;
    try {
      res = await doFetch(API + path, {
        method,
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',            // GitHub lets browsers reuse answers for 60 s; a stale branch would conflict
        referrerPolicy: 'no-referrer', credentials: 'omit', signal: ctrl.signal,
      });
      data = await res.json().catch(() => null);
    } catch {
      throw new AppError(ErrorCode.NETWORK_OFFLINE, 'GitHub tidak bisa dihubungi. Coba lagi.');
    } finally { clearTimeout(timer); }
    if (res.ok || ok.includes(res.status)) return { status: res.status, data };
    const limited = res.status === 429 || (res.status === 403 && (res.headers?.get?.('x-ratelimit-remaining') === '0' || /rate limit/i.test(data?.message || '')));
    if (limited) throw new AppError(ErrorCode.RATE_LIMITED, 'GitHub membatasi permintaan. Coba lagi beberapa menit lagi.');
    if (res.status === 401) throw new AppError(ErrorCode.BLOG_TOKEN_INVALID);
    if (res.status === 403) throw new AppError(ErrorCode.BLOG_TOKEN_INVALID, 'Token tidak boleh menulis ke repo ini. Beri izin Contents: Read and write.');
    if (res.status === 404) throw unusable('Repo tidak ditemukan, atau token tidak punya akses ke repo itu.');
    throw new AppError(ErrorCode.UPSTREAM_ERROR, 'GitHub sedang bermasalah. Coba lagi nanti.', { status: res.status });
  }

  /** Current state of the repository. Refuses one that the blog app did not prepare. */
  async function read(token, repo) {
    const r = `/repos/${repo.owner}/${repo.name}`;
    const info = (await call(token, 'GET', r)).data;
    if (info.private) throw unusable('Repo blog harus publik supaya bisa dibaca orang lain.');
    if (info.archived) throw unusable('Repo ini diarsipkan, jadi tidak bisa ditulis.');
    const branch = info.default_branch || 'main';
    const ref = await call(token, 'GET', `${r}/git/ref/heads/${encodeURIComponent(branch)}`, null, [404, 409]);
    if (ref.status !== 200) throw unusable('Repo ini belum disiapkan oleh app blog.');   // empty repository
    const head = ref.data.object.sha;
    const tree = (await call(token, 'GET', `${r}/git/commits/${head}`)).data.tree.sha;

    const folder = async sha => {
      const t = (await call(token, 'GET', `${r}/git/trees/${sha}`)).data;
      if (t.truncated) throw unusable('Isi repo blog terlalu banyak untuk dibaca. Blog tidak diubah.');
      return new Map(t.tree.map(x => [x.path, x]));
    };
    const root = await folder(tree);
    /** Text of "folder/name", or null when it is not there. */
    const file = async path => {
      const [dir, name] = path.split('/');
      const d = root.get(dir);
      if (d && d.type !== 'tree') throw unusable(`"${dir}" di repo blog bukan folder. Blog tidak diubah.`);
      const f = d && (await folder(d.sha)).get(name);
      if (!f) return null;
      if (f.type !== 'blob') throw unusable(`"${path}" di repo blog bukan file. Blog tidak diubah.`);
      return fromBase64((await call(token, 'GET', `${r}/git/blobs/${f.sha}`)).data.content);
    };
    const site = parseSite(await file(SITE_FILE));
    const reviews = parseData(REVIEWS, await file(REVIEWS.path));
    const lists = parseData(LISTS, await file(LISTS.path));
    return { r, branch, head, tree, site, reviews, lists, hasPages: Boolean(info.has_pages) };
  }

  /**
   * Read the blog, change one file with `edit`, and write it as one commit. Starts over from reading when
   * the branch moved meanwhile. `edit(data)` returns the new data, or null when there is nothing to do.
   */
  async function commit(token, repo, type, message, edit) {
    const slot = type === REVIEWS ? 'reviews' : 'lists';
    let who = null;
    for (let i = 1; ; i++) {
      const s = await read(token, repo);
      const next = edit(s[slot]);
      if (!next) return s;
      const content = serializeData(type, next);
      if (!who) {
        who = identityOf((await call(token, 'GET', '/user')).data);
        if (!who) throw new AppError(ErrorCode.UPSTREAM_ERROR, 'Akun GitHub tidak bisa dikenali. Blog tidak diubah.');
      }
      const tree = (await call(token, 'POST', `${s.r}/git/trees`, { base_tree: s.tree, tree: [{ path: type.path, mode: '100644', type: 'blob', content }] })).data.sha;
      const made = (await call(token, 'POST', `${s.r}/git/commits`, { message, tree, parents: [s.head], author: who, committer: who })).data.sha;
      const moved = await call(token, 'PATCH', `${s.r}/git/refs/heads/${encodeURIComponent(s.branch)}`, { sha: made, force: false }, [409, 422]);
      if (moved.status === 200) return { ...s, [slot]: next };
      if (i >= TRIES) throw new AppError(ErrorCode.UPSTREAM_ERROR, 'Blog sedang diubah dari tempat lain. Coba lagi.');
    }
  }

  // Messages are general on purpose: the history is public and stays after something is taken down.
  const put = (type, message) => (token, repo, record) => commit(token, repo, type, message, data => withRecord(type, data, record, now()));
  const drop = (type, message) => (token, repo, id) => commit(token, repo, type, message,
    data => (data[type.key].some(x => x.id === id) ? withoutRecord(type, data, id) : null));

  return {
    read,
    /**
     * Check token and repository before they are saved. Writing one unused blob is the only way to learn
     * whether the token may write; it is not part of any commit.
     */
    async test(token, repo) {
      const s = await read(token, repo);
      await call(token, 'POST', `${s.r}/git/blobs`, { content: '', encoding: 'utf-8' });
      return s;
    },
    publishReview: put(REVIEWS, 'Perbarui review'),
    unpublishReview: drop(REVIEWS, 'Tarik review'),
    publishList: put(LISTS, 'Perbarui List'),
    unpublishList: drop(LISTS, 'Tarik List'),
  };
}

const client = createBlogClient();

// ---------- the blog of this device ----------

// `v` marks a connection to a repository of the blog app. Settings saved by 2.6.0 have none: that version made
// the pages itself, in a repository this version refuses, so the user connects again (the token is kept).
const CONNECTION = 2;
const connection = () => { const b = getBlog(); return b?.v === CONNECTION && parseRepo(b.repo) ? b : null; };

/** Settings left by 2.6.0, or null. */
export const oldConnection = () => { const b = getBlog(); return b && !connection() ? b : null; };
export const isSet = () => Boolean(connection() && getGithubToken());
export const blogUrl = () => { const b = connection(); return b ? siteUrl(parseRepo(b.repo)) : null; };

// What is on the blog, remembered on this device so pages can show it without asking GitHub.
function remember(repo, s) {
  const table = (records, hidden, extra) => Object.fromEntries(records.map(x => [x.id, { slug: x.slug, title: x.title, publishedAt: x.publishedAt, ...(hidden.has(x.id) ? { hidden: true } : {}), ...extra(x) }]));
  setBlog({ v: CONNECTION, repo: `${repo.owner}/${repo.name}`, title: s.site.title, author: s.site.author, hasPages: s.hasPages });
  setBlogPosts(table(s.reviews.posts, s.site.hidden.reviews, p => ({ key: postKey(p) })));
  setBlogLists(table(s.lists.lists, s.site.hidden.lists, l => ({ key: listKey(l), showRatings: l.showRatings })));
}

// One at a time, so an older answer never replaces what a newer one remembered.
let queue = Promise.resolve();
let readAt = 0;
function run(action) {
  const job = queue.then(async () => {
    const b = connection();
    const token = getGithubToken();
    if (!b || !token) throw new AppError(ErrorCode.BLOG_NOT_SET);
    const repo = parseRepo(b.repo);
    const s = await action(token, repo);
    if (connection()?.repo === b.repo) { remember(repo, s); readAt = Date.now(); }   // not when disconnected meanwhile
  });
  queue = job.catch(() => {});
  return job;
}

/** Check and save the connection. An empty token means the one already stored. */
export async function connect(token, repo) {
  const s = await client.test(token, repo);
  setGithubToken(token);
  remember(repo, s);
  readAt = Date.now();
  return { reviews: s.reviews.posts.length, lists: s.lists.lists.length };
}

export function disconnect() { setGithubToken(''); setBlog(null); setBlogPosts(null); setBlogLists(null); }

/** Read the blog again: it may have changed from another device, or been hidden in the blog app. */
export const refresh = () => run(client.read);
const FRESH_MS = 60_000;
export const isStale = () => isSet() && Date.now() - readAt > FRESH_MS;

function state(map, id, dir) {
  const p = map[id];
  const base = blogUrl();
  return p && base ? { ...p, id, hidden: Boolean(p.hidden), url: `${base}${dir}/${p.slug}/` } : null;
}
const all = (map, dir) => Object.keys(map).map(id => state(map, id, dir)).filter(Boolean).sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));

/** Blog state of an entry: null when not published, else its address and whether the diary has newer text. */
export function stateOf(entry) {
  const s = state(getBlogPosts(), entry.id, 'r');
  return s && { ...s, changed: s.key !== postKey(postFromEntry(entry)) };
}
export const listState = id => state(getBlogLists(), id, 'l');

/** Can readers see the review of this entry? */
export const isPublic = entryId => { const s = state(getBlogPosts(), entryId, 'r'); return Boolean(s) && !s.hidden; };

/** Everything on the blog, newest first, including records that were deleted in the app. */
export const publishedReviews = () => all(getBlogPosts(), 'r');
export const publishedLists = () => all(getBlogLists(), 'l');

export async function publish(entry) {
  const post = postFromEntry(entry);
  if (!post.review) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Tulis review dulu sebelum menerbitkan.');
  await run((token, repo) => client.publishReview(token, repo, post));
}
export const unpublish = id => run((token, repo) => client.unpublishReview(token, repo, id));

/** @param {object} list from listFromRanking() */
export async function publishList(list) {
  if (!list.items.length) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Tambahkan judul dulu.');
  await run((token, repo) => client.publishList(token, repo, list));
}
export const unpublishList = id => run((token, repo) => client.unpublishList(token, repo, id));
