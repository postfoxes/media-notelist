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
