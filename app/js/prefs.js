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
