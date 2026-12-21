// TMDB client for films and TV series (Langkah 13; desain 05 D, 07 K7, 08).
// The user's own API Read Access Token is sent in the Authorization header, never in the URL, and only to
// api.themoviedb.org. fetch/sleep/getToken are injectable so the logic runs in Node tests without network.
import { AppError, ErrorCode } from './errors.js';
import { normalizeTitle } from './logic/titles.js';
import { getTmdbToken } from './prefs.js';
import { fromTmdbCredits } from './logic/credits.js';

export const API = 'https://api.themoviedb.org/3';
export const IMG = 'https://image.tmdb.org/t/p/';
export const TIMEOUT_MS = 10_000;
export const RETRY_DELAY_MS = 1_000;
const MEMO_TTL_MS = 5 * 60 * 1000;
// English keeps genre names in the same language as AniList's, so Statistik counts them together.
const LANG = 'en-US';

const str = (v, max = 500) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const posInt = v => (Number.isInteger(v) && v > 0 && v < 1e9 ? v : null);
const yearOf = d => (typeof d === 'string' && /^\d{4}-/.test(d) ? Number(d.slice(0, 4)) : null);
/** Poster path from TMDB ("/abc.jpg") → full URL, or null for anything else. */
export const posterUrl = (path, size) => (typeof path === 'string' && /^\/[A-Za-z0-9._-]{1,200}$/.test(path) ? `${IMG}${size}${path}` : null);
const posters = path => ({ medium: posterUrl(path, 'w342'), large: posterUrl(path, 'w780'), color: null });
const names = list => (Array.isArray(list) ? list.map(g => g?.name) : []);
const native = (main, original) => (original && original !== main ? original : null);

/** /movie/{id} or a /search/movie result → film title (`tmdb-movie:<id>`). Search results have no genre names. */
export function mapMovie(m, now = Date.now()) {
  const main = str(m?.title);
  return normalizeTitle({
    id: posInt(m?.id) ? `tmdb-movie:${m.id}` : null,
    kind: 'film',
    title: { main, english: null, native: native(main, str(m?.original_title)) },
    year: yearOf(m?.release_date),
    genres: names(m?.genres),
    cover: posters(m?.poster_path),
    fetchedAt: now,
  }, now);
}

/** /search/tv result or /tv/{id} → show summary (not stored: a show is chosen season by season). */
export function mapShow(s) {
  const id = posInt(s?.id);
  const name = str(s?.name);
  if (!id || !name) throw new AppError(ErrorCode.UPSTREAM_ERROR, 'Data series dari TMDB tidak lengkap.');
  const seasons = Array.isArray(s.seasons) ? s.seasons
    .filter(x => Number.isInteger(x?.season_number) && x.season_number >= 0 && x.season_number < 1000)
    .map(x => ({
      seasonNumber: x.season_number,
      name: str(x.name, 120),
      year: yearOf(x.air_date),
      episodes: Number.isInteger(x.episode_count) && x.episode_count >= 0 ? x.episode_count : null,
      cover: posters(x.poster_path),
    }))
    .sort((a, b) => (a.seasonNumber === 0) - (b.seasonNumber === 0) || a.seasonNumber - b.seasonNumber) : [];
  return {
    showId: id,
    name,
    native: native(name, str(s.original_name)),
    year: yearOf(s.first_air_date),
    genres: names(s.genres).map(g => str(g, 40)).filter(Boolean),
    cover: posters(s.poster_path),
    seasons,
    createdBy: names(s.created_by).map(n => str(n, 120)).filter(Boolean).slice(0, 10),   // search results have none
  };
}

/** One season of a show → series title (`tmdb-tv:<id>:<season>`). */
export function seasonTitle(show, seasonNumber, now = Date.now()) {
  const s = show.seasons.find(x => x.seasonNumber === seasonNumber);
  if (!s) throw new AppError(ErrorCode.TITLE_NOT_FOUND, 'Musim ini tidak ada di TMDB.', { seasonNumber });
  return normalizeTitle({
    id: `tmdb-tv:${show.showId}:${seasonNumber}`,
    kind: 'series',
    title: { main: show.name, english: null, native: show.native },
    year: s.year ?? show.year,
    episodes: s.episodes,
    genres: show.genres,
    cover: s.cover.medium ? s.cover : show.cover,
    fetchedAt: now,
  }, now);
}

const isAbort = e => e?.name === 'AbortError';
const TOKEN_RE = /^[A-Za-z0-9._-]{20,1000}$/;
export const isTokenShape = t => typeof t === 'string' && TOKEN_RE.test(t.trim());

/**
 * @param {{ fetch?: typeof fetch, sleep?: (ms: number) => Promise<void>, now?: () => number,
 *   isOnline?: () => boolean, getToken?: () => string }} [deps]
 */
export function createTmdb(deps = {}) {
  const doFetch = deps.fetch || ((...a) => globalThis.fetch(...a));
  const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  const now = deps.now || Date.now;
  const isOnline = deps.isOnline || (() => globalThis.navigator?.onLine !== false);
  const getToken = deps.getToken || getTmdbToken;
  const memo = new Map(); // "movie:<id>" | "tv:<id>" → { at, value }

  const remembered = key => { const hit = memo.get(key); return hit && now() - hit.at < MEMO_TTL_MS ? hit.value : null; };
  const remember = (key, value) => { memo.set(key, { at: now(), value }); return value; };

  async function once(url, token, signal) {
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) ctrl.abort();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, TIMEOUT_MS);
    try {
      return await doFetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
      });
    } catch (e) {
      if (isAbort(e) && !timedOut) throw e;
      throw new AppError(ErrorCode.NETWORK_OFFLINE, timedOut ? 'TMDB tidak merespons. Coba lagi.' : undefined, { timedOut });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  /** GET API + path with query params; the same error handling and single retry as AniList (K7). */
  async function get(path, params = {}, signal) {
    const token = String(getToken() || '').trim();
    if (!token) throw new AppError(ErrorCode.TMDB_NO_TOKEN);
    if (!isOnline()) throw new AppError(ErrorCode.NETWORK_OFFLINE);
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    let res;
    try {
      res = await once(url.href, token, signal);
    } catch (e) {
      if (!(e instanceof AppError) || e.code !== ErrorCode.NETWORK_OFFLINE) throw e;
      await sleep(RETRY_DELAY_MS);
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      res = await once(url.href, token, signal);
    }
    if (res.status === 401) throw new AppError(ErrorCode.TMDB_TOKEN_INVALID);
    if (res.status === 404) throw new AppError(ErrorCode.TITLE_NOT_FOUND, 'Judul ini tidak ada di TMDB.');
    if (res.status === 429) {
      const ra = Number(res.headers?.get?.('Retry-After'));
      throw new AppError(ErrorCode.RATE_LIMITED, undefined, { retryAfterSec: Number.isFinite(ra) && ra > 0 ? Math.ceil(ra) : 10 });
    }
    let body = null;
    try { body = await res.json(); } catch { /* handled below */ }
    if (!res.ok || !body || typeof body !== 'object') {
      throw new AppError(ErrorCode.UPSTREAM_ERROR, 'TMDB sedang bermasalah. Coba lagi nanti.', { status: res.status });
    }
    return body;
  }

  function page(body, items, pageNo) {
    const totalPages = Math.max(1, Math.min(500, Number(body.total_pages) || 1));
    return { items, page: body.page ?? pageNo, limit: 20, total: Number(body.total_results) || items.length, totalPages, hasNextPage: (body.page ?? pageNo) < totalPages };
  }

  const checkQuery = q => {
    const s = String(q || '').trim();
    if (s.length < 2) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Ketik minimal 2 huruf.', { fields: { query: 'minimal 2 huruf' } });
    return s.slice(0, 100);
  };

  return {
    /** Films by title. Items are film titles without genres (filled in by getMovie). */
    async searchMovies(query, { page: p = 1, signal } = {}) {
      const body = await get('/search/movie', { query: checkQuery(query), page: p, include_adult: 'false', language: LANG }, signal);
      const t = now();
      const items = [];
      for (const m of Array.isArray(body.results) ? body.results : []) {
        try { items.push(mapMovie(m, t)); } catch { /* skip malformed result */ }
      }
      return page(body, items, p);
    },

    /** TV shows by title. Items are show summaries; seasons come from getShow. */
    async searchShows(query, { page: p = 1, signal } = {}) {
      const body = await get('/search/tv', { query: checkQuery(query), page: p, include_adult: 'false', language: LANG }, signal);
      const items = [];
      for (const s of Array.isArray(body.results) ? body.results : []) {
        try { items.push(mapShow(s)); } catch { /* skip malformed result */ }
      }
      return page(body, items, p);
    },

    /** One film with genres. */
    async getMovie(id, { signal, fresh = false } = {}) {
      const key = `movie:${id}`;
      if (!fresh && remembered(key)) return remembered(key);
      return remember(key, mapMovie(await get(`/movie/${posInt(id)}`, { language: LANG }, signal), now()));
    },

    /** One show with its seasons (specials last). */
    async getShow(id, { signal, fresh = false } = {}) {
      const key = `tv:${id}`;
      if (!fresh && remembered(key)) return remembered(key);
      return remember(key, mapShow(await get(`/tv/${posInt(id)}`, { language: LANG }, signal)));
    },

    /** One season of a show as a series title. */
    async getSeason(showId, seasonNumber, opts = {}) {
      return seasonTitle(await this.getShow(showId, opts), seasonNumber, now());
    },

    /** Cast and crew of a film → credits record for `tmdb-movie:<id>` (Langkah 14). */
    async getMovieCredits(id, { signal } = {}) {
      const body = await get(`/movie/${posInt(id)}/credits`, { language: LANG }, signal);
      return fromTmdbCredits(body, `tmdb-movie:${id}`, {}, now());
    },

    /** Cast and crew of one season, with the show's creators first → credits record for `tmdb-tv:<id>:<n>`. */
    async getSeasonCredits(showId, seasonNumber, { signal } = {}) {
      const show = await this.getShow(showId, { signal });
      const n = Number.isInteger(seasonNumber) && seasonNumber >= 0 && seasonNumber < 1000 ? seasonNumber : null;
      if (n == null) throw new AppError(ErrorCode.TITLE_NOT_FOUND, 'Musim ini tidak ada di TMDB.');
      const body = await get(`/tv/${posInt(showId)}/season/${n}/credits`, { language: LANG }, signal);
      return fromTmdbCredits(body, `tmdb-tv:${showId}:${n}`, { createdBy: show.createdBy }, now());
    },

    /** Check a token before saving it (Pengaturan → Uji koneksi). */
    async test(token, { signal } = {}) {
      const res = await once(`${API}/authentication`, String(token || '').trim(), signal);
      if (res.status === 401) throw new AppError(ErrorCode.TMDB_TOKEN_INVALID);
      if (!res.ok) throw new AppError(ErrorCode.UPSTREAM_ERROR, 'TMDB sedang bermasalah. Coba lagi nanti.', { status: res.status });
      return true;
    },

    clearMemo() { memo.clear(); },
  };
}

/** Shared client for the app. */
export const tmdb = createTmdb();
