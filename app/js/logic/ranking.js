// Lists (F12, Langkah 11): an ordered list of titles (anime, films, TV series seasons), with or without ranks. Pure: no DOM, no IndexedDB.
// Kind 'ranked': position 0 = juara 1, shown on a podium. Kind 'plain': order is display order only.
// Stored in IndexedDB store `rankings` (name kept from the first version of this step).
import { AppError, ErrorCode } from '../errors.js';
import { isTitleId } from './titles.js';

export const KINDS = Object.freeze(['ranked', 'plain']);
export const KIND_LABEL = Object.freeze({ ranked: 'Berperingkat', plain: 'Tanpa peringkat' });
export const LIST_TITLE_MAX = 60;
export const RANKING_TITLE_MAX = LIST_TITLE_MAX;
/** Guard against corrupt data, not a product limit. */
export const LIST_MAX = 1000;
export const DEFAULT_TITLE = Object.freeze({ ranked: 'Favoritku', plain: 'List baru' });

// Kinds from 1.2.0 (fixed Podium 3 / Top 10) are ranked lists.
const LEGACY_KIND = Object.freeze({ podium: 'ranked', top: 'ranked' });
export const normalizeKind = k => (typeof k === 'string' && Object.hasOwn(LEGACY_KIND, k) ? LEGACY_KIND[k] : k);


/**
 * Validate and copy the editable fields of a list (only known fields, new objects).
 * Items: unique title ids ("anilist:1", "tmdb-movie:2", …), at most LIST_MAX.
 * @returns {{ title: string, kind: 'ranked'|'plain', items: number[] }}
 * @throws {AppError} VALIDATION_FAILED with details.fields
 */
export function validateRanking(input) {
  const fields = {};
  const kind = normalizeKind(input?.kind);
  if (!KINDS.includes(kind)) fields.kind = 'ranked atau plain';
  const title = typeof input?.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (!title) fields.title = 'wajib diisi';
  else if (title.length > LIST_TITLE_MAX) fields.title = `maks ${LIST_TITLE_MAX} karakter`;
  const items = input?.items ?? [];
  if (!Array.isArray(items) || !items.every(isTitleId)) fields.items = 'daftar judul tidak valid';
  else if (new Set(items).size !== items.length) fields.items = 'judul ganda';
  else if (items.length > LIST_MAX) fields.items = `maks ${LIST_MAX} judul`;
  if (Object.keys(fields).length) throw new AppError(ErrorCode.VALIDATION_FAILED, undefined, { fields });
  return { title, kind, items: [...items] };
}

/** Move the item at `from` to `to` (both clamped). Returns a new array. */
export function moveItem(items, from, to) {
  const out = [...items];
  if (from < 0 || from >= out.length) return out;
  const t = Math.max(0, Math.min(out.length - 1, to));
  const [x] = out.splice(from, 1);
  out.splice(t, 0, x);
  return out;
}

/** titleIds that leave the ranking set when `before` becomes `after` (for snapshot clean-up, R7). */
export function removedIds(before, after) {
  const keep = new Set(after);
  return before.filter(id => !keep.has(id));
}

/**
 * Candidates for a list: every title in the collection with its latest rating, best first.
 * @param {Array<{id:string, titleId:string, rating:number|null, watchedOn:string, createdAt:number}>} entries
 */
export function candidates(entries) {
  const best = new Map();
  for (const e of entries) {
    const prev = best.get(e.titleId);
    if (!prev || e.watchedOn > prev.watchedOn || (e.watchedOn === prev.watchedOn && e.createdAt > prev.createdAt)) best.set(e.titleId, e);
  }
  return [...best.values()]
    .map(e => ({ titleId: e.titleId, entryId: e.id, rating: e.rating, watchedOn: e.watchedOn }))
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.watchedOn > a.watchedOn ? 1 : b.watchedOn < a.watchedOn ? -1 : 0));
}

/** File name for the list card. */
export function rankingFileName(title) {
  const slug = String(title ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'list';
  return `cinescope-list-${slug}.png`;
}
