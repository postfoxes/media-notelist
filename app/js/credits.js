// Cast and crew for the entry and title pages (Langkah 14). Fetched when a page opens, never while logging,
// kept in the `credits` store for 30 days, left out of backups (they can be fetched again).
import { anilist } from './anilist.js';
import { tmdb } from './tmdb.js';
import { tx, req } from './store.js';
import { hasTmdbToken } from './prefs.js';
import { parseTitleId } from './logic/titles.js';
import { isStale } from './logic/credits.js';
import { AppError, ErrorCode } from './errors.js';

const online = () => globalThis.navigator?.onLine !== false;
const inFlight = new Map();   // titleId → Promise: one request per title, even if two views ask

/** Stored record, or null. */
export async function getStored(titleId) {
  return (await tx(['credits'], 'readonly', s => req(s.credits.get(titleId)))) || null;
}

/** Fetch from the title's source. Manual titles have no credits. */
export function fetchFromSource(titleId, { signal } = {}) {
  const key = parseTitleId(titleId);
  if (!key || key.source === 'manual') return Promise.resolve(null);
  if (key.source === 'anilist') return anilist.getCredits(key.sourceId, { signal });
  if (key.kind === 'film') return tmdb.getMovieCredits(key.sourceId, { signal });
  return tmdb.getSeasonCredits(key.sourceId, key.seasonNumber, { signal });
}

/** Save only while the title is still in the collection, so credits never outlive their title (R7). */
async function save(rec) {
  return tx(['titles', 'credits'], 'readwrite', async s => {
    if (!await req(s.titles.get(rec.titleId))) return false;
    await req(s.credits.put(rec));
    return true;
  });
}

async function refresh(titleId) {
  if (!inFlight.has(titleId)) {
    const p = (async () => {
      const rec = await fetchFromSource(titleId);
      if (rec) await save(rec);
      return rec;
    })().finally(() => inFlight.delete(titleId));
    inFlight.set(titleId, p);
  }
  return inFlight.get(titleId);
}

/**
 * What the credits section should show.
 * @param {string} titleId
 * @param {{ onUpdate?: (rec: object) => void }} [opts] called after a background refresh of stale data
 * @returns {Promise<{ state: 'none'|'ok'|'offline'|'noToken'|'error', data?: object, error?: Error }>}
 */
export async function load(titleId, { onUpdate } = {}) {
  const key = parseTitleId(titleId);
  if (!key || key.source === 'manual') return { state: 'none' };
  const stored = await getStored(titleId).catch(() => null);
  const canFetch = online() && (key.source !== 'tmdb' || hasTmdbToken());
  if (stored) {
    if (isStale(stored) && canFetch) {
      refresh(titleId).then(rec => { if (rec) onUpdate?.(rec); }).catch(() => { /* keep showing the stored copy */ });
    }
    return { state: 'ok', data: stored };
  }
  if (key.source === 'tmdb' && !hasTmdbToken()) return { state: 'noToken' };
  if (!online()) return { state: 'offline' };
  try {
    return { state: 'ok', data: await refresh(titleId) };
  } catch (error) {
    if (error instanceof AppError && error.code === ErrorCode.NETWORK_OFFLINE) return { state: 'offline' };
    if (error instanceof AppError && error.code === ErrorCode.TMDB_NO_TOKEN) return { state: 'noToken' };
    // The source no longer knows the title: nothing to show, not an error to retry.
    if (error instanceof AppError && (error.code === ErrorCode.TITLE_NOT_FOUND || error.code === ErrorCode.ANIME_NOT_FOUND)) return { state: 'ok', data: null };
    return { state: 'error', error };
  }
}

/** Number of stored records (Pengaturan → Kesehatan). */
export const count = () => tx(['credits'], 'readonly', s => req(s.credits.count()));

/** Empty the store (Pengaturan → Hapus data pemain & kru). */
export const clearAll = () => tx(['credits'], 'readwrite', s => req(s.credits.clear()));
