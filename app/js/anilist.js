// AniList GraphQL client (docs/design/05-api-design.md, section D; 07 retry rules K7).
// fetch/sleep are injectable so the logic runs in Node tests without network.
import { AppError, ErrorCode } from './errors.js';
import { fromAniList } from './logic/titles.js';
import { fromAniListCredits } from './logic/credits.js';

export const ENDPOINT = 'https://graphql.anilist.co';
export const TIMEOUT_MS = 10_000;
export const RETRY_DELAY_MS = 1_000;
const MEMO_TTL_MS = 5 * 60 * 1000;

const MEDIA_FIELDS = `id title { romaji english native } seasonYear season format episodes genres
      coverImage { medium large extraLarge color }`;

export const SEARCH_QUERY = `query Search($q: String, $page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { total currentPage lastPage hasNextPage }
    media(search: $q, type: ANIME, sort: SEARCH_MATCH, isAdult: false) {
      ${MEDIA_FIELDS}
    }
  }
}`;

export const BY_ID_QUERY = `query ById($id: Int) {
  Media(id: $id, type: ANIME) {
    ${MEDIA_FIELDS}
  }
}`;

// Characters (main first) with their Japanese voice actor, the staff list and main studios (Langkah 14).
export const CREDITS_QUERY = `query Credits($id: Int) {
  Media(id: $id, type: ANIME) {
    characters(perPage: 25, sort: [ROLE, RELEVANCE, ID]) {
      edges { role node { name { full } image { medium } } voiceActors(language: JAPANESE, sort: [RELEVANCE, ID]) { name { full } image { medium } } }
    }
    staff(perPage: 50, sort: [RELEVANCE, ID]) { edges { role node { name { full } } } }
    studios(isMain: true) { nodes { name } }
  }
}`;

/** Map one AniList Media object to a title snapshot (`anilist:<id>`, Langkah 12). */
export function mapMedia(m, now = Date.now()) {
  const c = m?.coverImage || {};
  return fromAniList({
    id: m?.id,
    title: m?.title,
    year: m?.seasonYear,
    season: m?.season,
    format: m?.format,
    episodes: m?.episodes,
    genres: m?.genres,
    cover: { medium: c.medium, large: c.extraLarge || c.large, color: c.color },
    fetchedAt: now,
  }, now);
}

/** Seconds to wait after a 429. AniList exposes X-RateLimit-Reset (epoch s); Retry-After may be hidden by CORS. */
export function retryAfterSeconds(headers, now = Date.now()) {
  const ra = Number(headers?.get?.('Retry-After'));
  if (Number.isFinite(ra) && ra > 0) return Math.ceil(ra);
  const reset = Number(headers?.get?.('X-RateLimit-Reset'));
  if (Number.isFinite(reset) && reset > 0) return Math.max(1, Math.ceil(reset - now / 1000));
  return 60;
}

const isAbort = e => e?.name === 'AbortError';

/**
 * @param {{ fetch?: typeof fetch, sleep?: (ms: number) => Promise<void>, now?: () => number, isOnline?: () => boolean }} [deps]
 */
export function createAniList(deps = {}) {
  const doFetch = deps.fetch || ((...a) => globalThis.fetch(...a));
  const sleep = deps.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  const now = deps.now || Date.now;
  const isOnline = deps.isOnline || (() => globalThis.navigator?.onLine !== false);
  const memo = new Map(); // id → { at, snap }: anime seen in results, reused by getById

  async function once(query, variables, signal) {
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) ctrl.abort();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, TIMEOUT_MS);
    try {
      return await doFetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: ctrl.signal,
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
      });
    } catch (e) {
      if (isAbort(e) && !timedOut) throw e; // caller cancelled: let it propagate untouched
      throw new AppError(ErrorCode.NETWORK_OFFLINE, timedOut ? 'AniList tidak merespons. Coba lagi.' : undefined, { cause: String(e?.message || e), timedOut });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  async function graphql(query, variables, signal) {
    if (!isOnline()) throw new AppError(ErrorCode.NETWORK_OFFLINE);
    let res;
    try {
      res = await once(query, variables, signal);
    } catch (e) {
      if (!(e instanceof AppError) || e.code !== ErrorCode.NETWORK_OFFLINE) throw e;
      await sleep(RETRY_DELAY_MS); // one automatic retry for transient network errors only (K7)
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      res = await once(query, variables, signal);
    }
    if (res.status === 429) {
      throw new AppError(ErrorCode.RATE_LIMITED, undefined, { retryAfterSec: retryAfterSeconds(res.headers, now()) });
    }
    let body = null;
    try { body = await res.json(); } catch { /* handled below */ }
    if (res.status === 404) throw new AppError(ErrorCode.ANIME_NOT_FOUND, undefined, { status: 404 });
    if (!res.ok || !body || body.errors?.length || !body.data) {
      throw new AppError(ErrorCode.UPSTREAM_ERROR, undefined, { status: res.status, errors: body?.errors?.map(e => e.message) });
    }
    return body.data;
  }

  return {
    /**
     * Search anime by title.
     * @returns {Promise<{ items: object[], page: number, limit: number, total: number, totalPages: number, hasNextPage: boolean }>}
     */
    async search(query, { page = 1, limit = 20, signal } = {}) {
      const q = String(query || '').trim();
      if (q.length < 2) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Ketik minimal 2 huruf.', { fields: { query: 'minimal 2 huruf' } });
      const data = await graphql(SEARCH_QUERY, { q, page, perPage: limit }, signal);
      const p = data.Page;
      if (!p || !Array.isArray(p.media)) throw new AppError(ErrorCode.UPSTREAM_ERROR, undefined, { reason: 'Page kosong' });
      const t = now();
      const items = [];
      for (const m of p.media) {
        try {
          const snap = mapMedia(m, t);
          memo.set(snap.sourceId, { at: t, snap });
          items.push(snap);
        } catch { /* skip malformed result rather than failing the whole search */ }
      }
      return {
        items,
        page: p.pageInfo?.currentPage ?? page,
        limit,
        total: p.pageInfo?.total ?? items.length, // AniList total is approximate (docs/design/05)
        totalPages: p.pageInfo?.lastPage ?? page,
        hasNextPage: Boolean(p.pageInfo?.hasNextPage),
      };
    },

    /** Cast and crew of one anime → credits record for `anilist:<id>`. */
    async getCredits(id, { signal } = {}) {
      const data = await graphql(CREDITS_QUERY, { id }, signal);
      if (!data.Media) throw new AppError(ErrorCode.ANIME_NOT_FOUND, undefined, { id });
      return fromAniListCredits(data.Media, `anilist:${id}`, now());
    },

    /** One anime by AniList id; uses results seen in the last 5 minutes when available. */
    async getById(id, { signal, fresh = false } = {}) {
      const hit = memo.get(id);
      if (!fresh && hit && now() - hit.at < MEMO_TTL_MS) return hit.snap;
      const data = await graphql(BY_ID_QUERY, { id }, signal);
      if (!data.Media) throw new AppError(ErrorCode.ANIME_NOT_FOUND, undefined, { id });
      const snap = mapMedia(data.Media, now());
      memo.set(snap.sourceId, { at: now(), snap });
      return snap;
    },
  };
}

/** Shared client for the app. */
export const anilist = createAniList();
