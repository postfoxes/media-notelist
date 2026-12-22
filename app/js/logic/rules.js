// Pure rules for entries and title snapshots: no DOM, no IndexedDB, so they run in Node tests.
// Source: docs/design/04-database-design.md (fields, R1–R8) and 05-api-design.md (validation).
import { AppError, ErrorCode } from '../errors.js';
import { isTitleId } from './titles.js';

export const STATUSES = Object.freeze(['completed', 'watching', 'dropped']);
/** How a TV series season was watched: many episodes at a time, or live as it aired. null = not filled in. */
export const WATCH_MODES = Object.freeze(['binge', 'live']);
/** Only series entries carry a watch mode; entries saved before 2.3.0 have none. */
export const watchModeFor = (work, mode) => (work?.kind === 'series' && WATCH_MODES.includes(mode) ? mode : null);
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

  if (has('titleId')) {
    if (isTitleId(src.titleId)) out.titleId = src.titleId;
    else fields.titleId = 'kunci judul tidak valid';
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
  if (has('watchMode')) {
    if (src.watchMode == null) out.watchMode = null;
    else if (WATCH_MODES.includes(src.watchMode)) out.watchMode = src.watchMode;
    else fields.watchMode = `harus kosong atau salah satu dari ${WATCH_MODES.join(', ')}`;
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

/** Should the stored snapshot be replaced by the incoming one? (newer data, or stored one is stale — R8) */
export function shouldReplaceTitle(stored, incoming, now = Date.now()) {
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
 * @param {Map<string, object>} titleById
 * @param {{ q?: string, status?: string, ratingMin?: number, ratingMax?: number, unrated?: boolean, year?: number, liked?: boolean, format?: string, kind?: string }} [filter]
 */
// Lower-cased searchable title per title snapshot (snapshots are replaced, never mutated).
const haystacks = new WeakMap();
function haystack(work) {
  if (!work) return '';
  let s = haystacks.get(work);
  if (s == null) {
    const t = work.title || {};
    s = [t.main, t.english, t.native].filter(Boolean).join(' ').toLowerCase();
    haystacks.set(work, s);
  }
  return s;
}

export function filterEntries(entries, titleById, filter = {}) {
  const q = (filter.q || '').trim().toLowerCase();
  return entries.filter(e => {
    if (filter.status && e.status !== filter.status) return false;
    if (filter.liked && !e.liked) return false;
    if (filter.kind && titleById.get(e.titleId)?.kind !== filter.kind) return false;
    if (filter.format && titleById.get(e.titleId)?.format !== filter.format) return false;
    if (filter.unrated && e.rating != null) return false;
    if (filter.year && !e.watchedOn.startsWith(String(filter.year))) return false;
    if (filter.ratingMin != null && (e.rating == null || e.rating < filter.ratingMin)) return false;
    if (filter.ratingMax != null && (e.rating == null || e.rating > filter.ratingMax)) return false;
    if (q) {
      if (!haystack(titleById.get(e.titleId)).includes(q)) return false;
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
