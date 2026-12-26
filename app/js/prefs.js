// Small UI preferences in localStorage (desain 04: read synchronously, not part of the backup).
const AUTHOR_KEY = 'cs.author';
export const AUTHOR_MAX = 40;
export const DEFAULT_AUTHOR = 'Miftah Ilman';

/** Name printed on the Story card and the long review slides. Empty string = no name. */
export function getAuthor() {
  try {
    const v = localStorage.getItem(AUTHOR_KEY);
    return (v == null ? DEFAULT_AUTHOR : v).trim().slice(0, AUTHOR_MAX);
  } catch { return DEFAULT_AUTHOR; }
}

export function setAuthor(name) {
  try { localStorage.setItem(AUTHOR_KEY, String(name ?? '').trim().slice(0, AUTHOR_MAX)); } catch { /* private mode */ }
}

// TMDB API Read Access Token (Langkah 13; desain 08). Stays on this device: not in backups, not in the error
// log, and sent only to api.themoviedb.org by tmdb.js.
const TMDB_KEY = 'cs.tmdbToken';

export function getTmdbToken() {
  try { return localStorage.getItem(TMDB_KEY) || ''; } catch { return ''; }
}

export function setTmdbToken(token) {
  try {
    const t = String(token ?? '').trim();
    if (t) localStorage.setItem(TMDB_KEY, t); else localStorage.removeItem(TMDB_KEY);
  } catch { /* private mode */ }
}

export const hasTmdbToken = () => Boolean(getTmdbToken());

// Public blog (F17, Langkah 15 and 16; desain 08). All on this device only and not in backups. The token is sent
// only to api.github.com by blog.js. The blog app shares this origin: its keys (bk.*) are never touched here.
const GITHUB_KEY = 'cs.githubToken';
const BLOG_KEY = 'cs.blog';            // { v, repo: "owner/name", title, author, hasPages }; no `v` before 2.7.0
const BLOG_POSTS_KEY = 'cs.blogPosts'; // entry id → { slug, title, publishedAt, hidden?, key }; rebuilt from the blog itself
const BLOG_LISTS_KEY = 'cs.blogLists'; // list id → the same plus showRatings

const readJson = key => { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
const writeItem = (key, v) => { try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* private mode */ } };

export function getGithubToken() { try { return localStorage.getItem(GITHUB_KEY) || ''; } catch { return ''; } }
export const setGithubToken = token => writeItem(GITHUB_KEY, String(token ?? '').trim());
export const getBlog = () => readJson(BLOG_KEY);
export const setBlog = v => writeItem(BLOG_KEY, v && JSON.stringify(v));
export const getBlogPosts = () => readJson(BLOG_POSTS_KEY) || {};
export const setBlogPosts = v => writeItem(BLOG_POSTS_KEY, v && JSON.stringify(v));
export const getBlogLists = () => readJson(BLOG_LISTS_KEY) || {};
export const setBlogLists = v => writeItem(BLOG_LISTS_KEY, v && JSON.stringify(v));
