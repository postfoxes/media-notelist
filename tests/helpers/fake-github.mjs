import assert from 'node:assert/strict';

/** A tiny in-memory GitHub: enough of the Git Data API for one repository. */
export function fakeGithub({ files = { 'README.md': 'x' }, empty = false, info = {}, deny } = {}) {
  const blobs = new Map(), trees = new Map(), commits = new Map(), log = [];
  let n = 0, head = null;
  const id = () => `sha${++n}`;
  const blob = b => { const s = id(); blobs.set(s, b); return s; };
  const tree = m => { const s = id(); trees.set(s, m); return s; };
  const commit = (t, parents) => { const s = id(); commits.set(s, { tree: t, parents }); return s; };
  if (!empty) head = commit(tree(new Map(Object.entries(files).map(([k, v]) => [k, blob(Buffer.from(v))]))), []);
  const api = {
    log, beforePatch: null,
    get files() { return Object.fromEntries([...trees.get(commits.get(head).tree)].map(([k, s]) => [k, blobs.get(s).toString('utf8')])); },
    touch() { head = commit(commits.get(head).tree, [head]); },
    count() { let c = 0; for (let x = head; x; x = commits.get(x).parents[0]) c++; return c; },
    fetch: async (url, { method, body, headers, cache }) => {
      const path = url.replace('https://api.github.com/repos/Uji/blog', '');
      const b = body ? JSON.parse(body) : null;
      log.push(`${method} ${path}`);
      assert.match(headers.Authorization, /^Bearer /); assert.equal(cache, 'no-store');
      const res = (status, data) => ({ ok: status < 300, status, json: async () => data, headers: new Map() });
      const d = deny?.(method, path); if (d) return res(d, { message: 'no' });
      if (path === '') return res(200, { private: false, default_branch: 'main', has_pages: true, ...info });
      if (path === '/git/ref/heads/main') return head ? res(200, { object: { sha: head } }) : res(409, {});
      let m;
      if ((m = /^\/git\/commits\/(\w+)$/.exec(path))) return res(200, { tree: { sha: commits.get(m[1]).tree } });
      if ((m = /^\/git\/trees\/(\w+)$/.exec(path))) return res(200, { tree: [...new Map([...trees.get(m[1])].map(([k, s]) => [k.split('/')[0], { path: k.split('/')[0], sha: s }])).values()] });
      if ((m = /^\/git\/blobs\/(\w+)$/.exec(path))) return res(200, { content: blobs.get(m[1]).toString('base64').replace(/.{60}/g, '$&\n') });
      if (path === '/git/blobs') return head ? res(201, { sha: blob(Buffer.from(b.content, b.encoding === 'base64' ? 'base64' : 'utf8')) }) : res(409, {});
      if (path === '/contents/README.md') { head = commit(tree(new Map([['README.md', blob(Buffer.from(b.content, 'base64'))]])), []); return res(201, {}); }
      if (path === '/git/trees') {
        const t = new Map(trees.get(b.base_tree));
        for (const f of b.tree) { if (f.sha === null) { assert.ok(t.delete(f.path), f.path); } else t.set(f.path, f.sha || blob(Buffer.from(f.content))); }
        return res(201, { sha: tree(t) });
      }
      if (path === '/git/commits') return res(201, { sha: commit(b.tree, b.parents) });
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
