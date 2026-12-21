// Pure rules for entries and anime snapshots: no DOM, no IndexedDB, so they run in Node tests.
// Source: docs/design/04-database-design.md (fields, R1–R8) and 05-api-design.md (validation).
import { AppError, ErrorCode } from '../errors.js';

export const STATUSES = Object.freeze(['completed', 'watching', 'dropped']);
export const REVIEW_MAX = 10_000;
export const TITLE_MAX = 500;
export const SNAPSHOT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // R8

/** Local calendar date as YYYY-MM-DD (never UTC). */
export function todayLocal(now = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** True when s is a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/**
 * Rating is stored as integer tenths, 10–100, so 6,1 is stored as 61 (no float rounding errors).
 * The user sees a 1,0–10,0 score with one decimal (Podiums-style).
 */
export const RATING_MIN = 10;
export const RATING_MAX = 100;
export const ratingToScore = r => (r == null ? null : r / 10);
/** 61 → "6,1"; null → "–". */
export const formatRating = r => (r == null ? '–' : (r / 10).toFixed(1).replace('.', ','));

/**
 * Validate and normalize the user-editable part of an entry.
 * @param {Record<string, any>} input
 * @param {{ today?: string, partial?: boolean }} [opts] partial: only validate keys present (for update)
 * @returns {Record<string, any>} normalized fields
 * @throws {AppError} VALIDATION_FAILED with details.fields = { field: reason }
 */
export function validateEntryInput(input, { today = todayLocal(), partial = false } = {}) {
  const src = input || {};
  const has = k => !partial || Object.prototype.hasOwnProperty.call(src, k);
  const out = {};
  const fields = {};

  if (has('animeId')) {
    if (Number.isInteger(src.animeId) && src.animeId > 0) out.animeId = src.animeId;
    else fields.animeId = 'harus ID AniList (bilangan bulat positif)';
  }
  if (has('rating')) {
    if (src.rating == null) out.rating = null;
    else if (Number.isInteger(src.rating) && src.rating >= RATING_MIN && src.rating <= RATING_MAX) out.rating = src.rating;
    else fields.rating = 'harus kosong atau 1,0–10,0';
  }
  if (has('status')) {
    if (STATUSES.includes(src.status)) out.status = src.status;
    else fields.status = `harus salah satu dari ${STATUSES.join(', ')}`;
  }
  if (has('watchedOn')) {
    if (!isIsoDate(src.watchedOn)) fields.watchedOn = 'harus tanggal YYYY-MM-DD';
    else if (src.watchedOn > today) fields.watchedOn = 'tidak boleh di masa depan';
    else out.watchedOn = src.watchedOn;
  }
  for (const k of ['liked', 'rewatch', 'spoiler']) {
    if (!has(k)) continue;
    if (src[k] == null && k !== 'rewatch') out[k] = false;
    else if (src[k] == null) { /* rewatch decided by caller (R2) */ }
    else if (typeof src[k] === 'boolean') out[k] = src[k];
    else fields[k] = 'harus true/false';
  }
  if (has('review')) {
    const review = src.review == null ? '' : src.review;
    if (typeof review !== 'string') fields.review = 'harus teks';
    else if (review.length > REVIEW_MAX) fields.review = `maksimal ${REVIEW_MAX} karakter`;
    else out.review = review.trim();
  }

  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, undefined, { fields });
  // Spoiler only makes sense with a review.
  if ('review' in out && out.review === '') out.spoiler = false;
  return out;
}

const str = (v, max = TITLE_MAX) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const int = v => (Number.isInteger(v) ? v : null);
const httpsUrl = v => (typeof v === 'string' && /^https:\/\/s4\.anilist\.co\//.test(v) ? v : null);
const hexColor = v => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null);

/**
 * Build a clean AnimeSnapshot by copying only known fields (also guards against prototype pollution, S3).
 * @throws {AppError} VALIDATION_FAILED if id or romaji title is missing
 */
export function normalizeAnime(raw, now = Date.now()) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const t = r.title && typeof r.title === 'object' ? r.title : {};
  const c = r.cover && typeof r.cover === 'object' ? r.cover : {};
  const snap = {
    id: Number.isInteger(r.id) && r.id > 0 ? r.id : null,
    title: { romaji: str(t.romaji), english: str(t.english), native: str(t.native) },
    year: int(r.year),
    season: ['WINTER', 'SPRING', 'SUMMER', 'FALL'].includes(r.season) ? r.season : null,
    format: str(r.format, 20),
    episodes: int(r.episodes),
    genres: Array.isArray(r.genres) ? r.genres.map(g => str(g, 40)).filter(Boolean).slice(0, 20) : [],
    cover: { medium: httpsUrl(c.medium), large: httpsUrl(c.large), color: hexColor(c.color) },
    fetchedAt: Number.isFinite(r.fetchedAt) ? r.fetchedAt : now,
  };
  const fields = {};
  if (!snap.id) fields.id = 'wajib ID AniList';
  if (!snap.title.romaji) fields.title = 'wajib judul romaji';
  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, 'Data anime tidak valid.', { fields });
  return snap;
}

/** Should the stored snapshot be replaced by the incoming one? (newer data, or stored one is stale — R8) */
export function shouldReplaceAnime(stored, incoming, now = Date.now()) {
  if (!stored) return true;
  if (incoming.fetchedAt > stored.fetchedAt) return true;
  return now - stored.fetchedAt > SNAPSHOT_MAX_AGE_MS && incoming.fetchedAt >= stored.fetchedAt;
}

/** Diary order: watchedOn desc, then createdAt desc (matches index byWatched read backwards). */
export function compareDiary(a, b) {
  if (a.watchedOn !== b.watchedOn) return a.watchedOn < b.watchedOn ? 1 : -1;
  return b.createdAt - a.createdAt;
}

/** AniList media formats in display order, with their Indonesian labels. */
export const FORMAT_LABEL = Object.freeze({ TV: 'Serial TV', TV_SHORT: 'TV pendek', MOVIE: 'Film', SPECIAL: 'Spesial', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Musik' });

/**
 * Filter entries for the diary.
 * @param {Array<object>} entries
 * @param {Map<number, object>} animeById
 * @param {{ q?: string, status?: string, ratingMin?: number, ratingMax?: number, unrated?: boolean, year?: number, liked?: boolean, format?: string }} [filter]
 */
// Lower-cased searchable title per anime snapshot (snapshots are replaced, never mutated).
const haystacks = new WeakMap();
function haystack(anime) {
  if (!anime) return '';
  let s = haystacks.get(anime);
  if (s == null) {
    const t = anime.title || {};
    s = [t.romaji, t.english, t.native].filter(Boolean).join(' ').toLowerCase();
    haystacks.set(anime, s);
  }
  return s;
}

export function filterEntries(entries, animeById, filter = {}) {
  const q = (filter.q || '').trim().toLowerCase();
  return entries.filter(e => {
    if (filter.status && e.status !== filter.status) return false;
    if (filter.liked && !e.liked) return false;
    if (filter.format && animeById.get(e.animeId)?.format !== filter.format) return false;
    if (filter.unrated && e.rating != null) return false;
    if (filter.year && !e.watchedOn.startsWith(String(filter.year))) return false;
    if (filter.ratingMin != null && (e.rating == null || e.rating < filter.ratingMin)) return false;
    if (filter.ratingMax != null && (e.rating == null || e.rating > filter.ratingMax)) return false;
    if (q) {
      if (!haystack(animeById.get(e.animeId)).includes(q)) return false;
    }
    return true;
  });
}

/** Offset pagination with totals (style guide in docs/design/05). */
export function paginate(items, page = 1, limit = 100) {
  const l = Math.max(1, Math.min(500, Math.floor(limit) || 100));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / l));
  const p = Math.max(1, Math.floor(page) || 1);
  return { items: items.slice((p - 1) * l, p * l), page: p, limit: l, total, totalPages };
}

/** Average rating of rated entries in tenths, rounded to a whole tenth (so it formats as 6,1), or null. */
export function averageRating(entries) {
  const rated = entries.filter(e => e.rating != null);
  if (!rated.length) return null;
  return Math.round(rated.reduce((s, e) => s + e.rating, 0) / rated.length);
}
