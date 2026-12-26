// Public blog on the user's own GitHub Pages repository (F17, Langkah 15; desain 08).
// One publish = one commit made through the Git Data API, so readers never see a half-written site.
// The token goes only to api.github.com, in the Authorization header. fetch is injectable for tests.
import { AppError, ErrorCode } from './errors.js';
import { getBlog, getGithubToken, getBlogPosts, setBlogPosts, getAuthor } from './prefs.js';
import {
  parseRepo, siteUrl, parseSite, foreignFiles, postFromEntry, postKey, withPost, withoutPost, planFiles, DATA_FILE, FONT_FILE,
} from './logic/blog.js';

export const API = 'https://api.github.com';
const TIMEOUT_MS = 30_000;
const TRIES = 3;

const toBase64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromBase64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\s/g, '')), c => c.charCodeAt(0)));

export function createBlogClient({
  fetch: doFetch = (...a) => globalThis.fetch(...a),
  isOnline = () => navigator.onLine !== false,
  loadFont = async () => new Uint8Array(await (await globalThis.fetch('./fonts/archivo-latin-var.woff2')).arrayBuffer()),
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
    if (res.status === 404) throw new AppError(ErrorCode.BLOG_REPO_UNUSABLE, 'Repo tidak ditemukan, atau token tidak punya akses ke repo itu.');
    throw new AppError(ErrorCode.UPSTREAM_ERROR, 'GitHub sedang bermasalah. Coba lagi nanti.', { status: res.status });
  }

  /** Current state of the repository: branch head and the blog in it (site is null when there is none yet). */
  async function read(token, repo) {
    const r = `/repos/${repo.owner}/${repo.name}`;
    const info = (await call(token, 'GET', r)).data;
    if (info.private) throw new AppError(ErrorCode.BLOG_REPO_UNUSABLE, 'Repo blog harus publik supaya bisa dibaca orang lain.');
    if (info.archived) throw new AppError(ErrorCode.BLOG_REPO_UNUSABLE, 'Repo ini diarsipkan, jadi tidak bisa ditulis.');
    const branch = info.default_branch || 'main';
    const ref = await call(token, 'GET', `${r}/git/ref/heads/${encodeURIComponent(branch)}`, null, [404, 409]);
    if (ref.status !== 200) return { r, branch, head: null, tree: null, names: [], site: null, hasPages: Boolean(info.has_pages) };
    const head = ref.data.object.sha;
    const tree = (await call(token, 'GET', `${r}/git/commits/${head}`)).data.tree.sha;
    const list = (await call(token, 'GET', `${r}/git/trees/${tree}`)).data.tree;
    const names = list.map(x => x.path);
    const foreign = foreignFiles(names);
    if (foreign.length) throw new AppError(ErrorCode.BLOG_REPO_UNUSABLE, `Repo ini sudah berisi hal lain (${foreign.slice(0, 3).join(', ')}). Pakai repo baru khusus blog.`);
    const file = list.find(x => x.path === DATA_FILE);
    const site = file ? parseSite(fromBase64((await call(token, 'GET', `${r}/git/blobs/${file.sha}`)).data.content)) : null;
    return { r, branch, head, tree, names, site, hasPages: Boolean(info.has_pages) };
  }

  /** Read the blog, change it with `edit`, and write the result as one commit. Starts over when the branch moved meanwhile. */
  async function commit(token, repo, meta, message, edit) {
    for (let i = 1; ; i++) {
      let s = await read(token, repo);
      if (!s.head) {   // an empty repository has no branch to build on
        await call(token, 'PUT', `${s.r}/contents/README.md`, { message: 'Mulai blog', content: toBase64(new TextEncoder().encode('# Blog review\n\nDiisi otomatis oleh Cinescope.\n')) });
        s = await read(token, repo);
        if (!s.head) throw new AppError(ErrorCode.UPSTREAM_ERROR, 'Repo blog belum siap. Coba lagi sebentar lagi.');
      }
      const next = { ...edit(s.site || { posts: [] }), ...meta };
      const { write, remove } = planFiles(s.site, next, siteUrl(repo));
      const files = [
        ...write.map(f => ({ path: f.path, mode: '100644', type: 'blob', content: f.content })),
        ...remove.map(path => ({ path, mode: '100644', type: 'blob', sha: null })),
      ];
      if (!s.names.includes(FONT_FILE)) {
        const blob = (await call(token, 'POST', `${s.r}/git/blobs`, { content: toBase64(await loadFont()), encoding: 'base64' })).data;
        files.push({ path: FONT_FILE, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const tree = (await call(token, 'POST', `${s.r}/git/trees`, { base_tree: s.tree, tree: files })).data.sha;
      const made = (await call(token, 'POST', `${s.r}/git/commits`, { message, tree, parents: [s.head] })).data.sha;
      const moved = await call(token, 'PATCH', `${s.r}/git/refs/heads/${encodeURIComponent(s.branch)}`, { sha: made, force: false }, [409, 422]);
      if (moved.status === 200) return next;
      if (i >= TRIES) throw new AppError(ErrorCode.UPSTREAM_ERROR, 'Blog sedang diubah dari tempat lain. Coba lagi.');
    }
  }

  return {
    /**
     * Check token and repository before they are saved. Writing one unused blob is the only way to learn
     * whether the token may write; it is not part of any commit.
     */
    async test(token, repo) {
      const s = await read(token, repo);
      await call(token, 'POST', `${s.r}/git/blobs`, { content: 'cinescope', encoding: 'utf-8' }, [409]);   // 409: empty repository
      return { posts: s.site?.posts || [], title: s.site?.title || '', hasPages: s.hasPages };
    },
    publish: (token, repo, meta, post) => commit(token, repo, meta, `Terbitkan: ${post.title}`.slice(0, 120), site => withPost(site, post, now())),
    unpublish: (token, repo, meta, id) => commit(token, repo, meta, 'Tarik satu review', site => withoutPost(site, id)),
  };
}

const client = createBlogClient();

// What is on the blog, remembered on this device so pages can show it without asking GitHub.
export function remember(posts) {
  setBlogPosts(Object.fromEntries(posts.map(p => [p.id, { slug: p.slug, title: p.title, publishedAt: p.publishedAt, key: postKey(p) }])));
}

function config() {
  const blog = getBlog();
  const repo = parseRepo(blog?.repo);
  const token = getGithubToken();
  if (!repo || !token) throw new AppError(ErrorCode.BLOG_NOT_SET);
  return { repo, token, meta: { title: blog.title, author: getAuthor() } };
}

export const isSet = () => Boolean(parseRepo(getBlog()?.repo) && getGithubToken());
export const blogUrl = () => { const r = parseRepo(getBlog()?.repo); return r ? siteUrl(r) : null; };
export const test = (token, repo) => client.test(token, repo);

/** Blog state of an entry: null when not published, else its address and whether the diary has newer text. */
export function stateOf(entry) {
  const p = getBlogPosts()[entry.id];
  const base = blogUrl();
  if (!p || !base) return null;
  return { url: `${base}r/${p.slug}/`, publishedAt: p.publishedAt, changed: p.key !== postKey(postFromEntry(entry)) };
}

/** Everything on the blog, newest first, including reviews whose entry was deleted. */
export const published = () => Object.entries(getBlogPosts())
  .map(([id, p]) => ({ id, ...p, url: `${blogUrl()}r/${p.slug}/` }))
  .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));

export async function publish(entry) {
  const post = postFromEntry(entry);
  if (!post.review) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Tulis review dulu sebelum menerbitkan.');
  const { token, repo, meta } = config();
  remember((await client.publish(token, repo, meta, post)).posts);
}

export async function unpublish(id) {
  const { token, repo, meta } = config();
  remember((await client.unpublish(token, repo, meta, id)).posts);
}
