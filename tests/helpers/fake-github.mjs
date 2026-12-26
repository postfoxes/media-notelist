import assert from 'node:assert/strict';

/** What the blog app puts in a repository it prepared, plus things Cinescope does not know. */
export const BLOG_FILES = {
  'README.md': 'x',
  '.github/workflows/pages.yml': 'on: push',
  'blog/site.json': JSON.stringify({ format: 'blog-site', version: 1, title: 'Blogku', author: 'Uji', intro: '', theme: 'kuning', hidden: [], pinned: [] }),
  'blog/posts/satu.json': '{"tulisan":1}',
  'blog/media/a/b.webp': 'gambar',
  'cinescope/lain.txt': 'tidak dikenal',
};

/** A tiny in-memory GitHub: enough of the Git Data API for one repository. Folders are trees of their own, as on GitHub. */
export function fakeGithub({ files = BLOG_FILES, empty = false, info = {}, deny, user = { id: 42, login: 'Uji', email: 'asli@example.com' } } = {}) {
  const blobs = new Map(), trees = new Map(), commits = new Map(), log = [], sent = [];
  let n = 0, head = null;
  const id = () => `sha${++n}`;
  const blob = b => { const s = id(); blobs.set(s, b); return s; };
  const tree = m => { const s = id(); trees.set(s, m); return s; };   // m: full path → blob
  const commit = (t, parents, extra) => { const s = id(); commits.set(s, { tree: t, parents, ...extra }); return s; };
  const entries = m => {
    const dirs = new Map(), out = [];
    for (const [path, sha] of m) {
      const i = path.indexOf('/');
      if (i < 0) out.push({ path, type: 'blob', mode: '100644', sha });
      else { const d = path.slice(0, i); if (!dirs.has(d)) dirs.set(d, new Map()); dirs.get(d).set(path.slice(i + 1), sha); }
    }
    for (const [path, sub] of dirs) out.push({ path, type: 'tree', mode: '040000', sha: tree(sub) });
    return out;
  };
  if (!empty) head = commit(tree(new Map(Object.entries(files).map(([k, v]) => [k, blob(Buffer.from(v))]))), []);
  const api = {
    log, sent, beforePatch: null,
    get files() { return Object.fromEntries([...trees.get(commits.get(head).tree)].map(([k, s]) => [k, blobs.get(s).toString('utf8')])); },
    get last() { return commits.get(head); },
    /** A commit from somewhere else; content null deletes. */
    push(changes = {}) {
      const t = new Map(trees.get(commits.get(head).tree));
      for (const [k, v] of Object.entries(changes)) { if (v === null) t.delete(k); else t.set(k, blob(Buffer.from(v))); }
      head = commit(tree(t), [head]);
    },
    count() { let c = 0; for (let x = head; x; x = commits.get(x).parents[0]) c++; return c; },
    fetch: async (url, { method, body, headers, cache }) => {
      const path = url.replace('https://api.github.com/repos/Uji/blog', '').replace('https://api.github.com', '');
      const b = body ? JSON.parse(body) : null;
      log.push(`${method} ${path}`);
      if (b) sent.push({ path, body: b });
      assert.match(headers.Authorization, /^Bearer /); assert.equal(cache, 'no-store');
      assert.doesNotMatch(url + (body || ''), /github_pat_/);
      const res = (status, data) => ({ ok: status < 300, status, json: async () => data, headers: new Map() });
      const d = deny?.(method, path); if (d) return res(d, { message: 'no' });
      if (path === '/user') return res(200, user);
      if (path === '') return res(200, { private: false, default_branch: 'main', has_pages: true, ...info });
      if (path === '/git/ref/heads/main') return head ? res(200, { object: { sha: head } }) : res(409, {});
      let m;
      if ((m = /^\/git\/commits\/(\w+)$/.exec(path))) return res(200, { tree: { sha: commits.get(m[1]).tree } });
      if ((m = /^\/git\/trees\/(\w+)$/.exec(path))) return res(200, { tree: entries(trees.get(m[1])), truncated: false });
      if ((m = /^\/git\/blobs\/(\w+)$/.exec(path))) return res(200, { content: blobs.get(m[1]).toString('base64').replace(/.{60}/g, '$&\n') });
      if (path === '/git/blobs') return head ? res(201, { sha: blob(Buffer.from(b.content, b.encoding === 'base64' ? 'base64' : 'utf8')) }) : res(409, {});
      if (path === '/git/trees') {
        // As on GitHub: without base_tree the new tree holds only what was sent.
        const t = new Map(b.base_tree ? trees.get(b.base_tree) : []);
        for (const f of b.tree) { if (f.sha === null) { assert.ok(t.delete(f.path), f.path); } else t.set(f.path, f.sha || blob(Buffer.from(f.content))); }
        return res(201, { sha: tree(t) });
      }
      if (path === '/git/commits') {
        const own = { name: user.login, email: user.email };   // GitHub falls back to the account's address
        return res(201, { sha: commit(b.tree, b.parents, { message: b.message, author: b.author || own, committer: b.committer || b.author || own }) });
      }
      if (path === '/git/refs/heads/main') {
        api.beforePatch?.(); assert.equal(b.force, false);
        if (commits.get(b.sha).parents[0] !== head) return res(422, {});
        head = b.sha; return res(200, {});
      }
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
  return api;
}
