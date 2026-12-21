// Rankings ala Podiums (F12, Langkah 11). Pure: no DOM, no IndexedDB.
// A ranking is an ordered list of animeId: position 0 = juara 1.
import { AppError, ErrorCode } from '../errors.js';

export const KINDS = Object.freeze({ podium: 3, top: 10 });
export const KIND_LABEL = Object.freeze({ podium: 'Podium 3', top: 'Top 10' });
export const RANKING_TITLE_MAX = 60;
export const DEFAULT_TITLE = Object.freeze({ podium: 'Podium favorit', top: 'Top 10 favorit' });

const isAnimeId = v => Number.isInteger(v) && v > 0 && v < 1e9;

/**
 * Validate and copy the editable fields of a ranking (only known fields, new objects).
 * Items: unique positive integers, at most KINDS[kind]; extra items are an error, not cut silently.
 * @returns {{ title: string, kind: 'podium'|'top', items: number[] }}
 * @throws {AppError} VALIDATION_FAILED with details.fields
 */
export function validateRanking(input) {
  const fields = {};
  const kind = input?.kind;
  if (!Object.hasOwn(KINDS, kind)) fields.kind = 'podium atau top';
  const title = typeof input?.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (!title) fields.title = 'wajib diisi';
  else if (title.length > RANKING_TITLE_MAX) fields.title = `maks ${RANKING_TITLE_MAX} karakter`;
  const items = input?.items ?? [];
  if (!Array.isArray(items) || !items.every(isAnimeId)) fields.items = 'daftar anime tidak valid';
  else if (new Set(items).size !== items.length) fields.items = 'anime ganda';
  else if (!fields.kind && items.length > KINDS[kind]) fields.items = `maks ${KINDS[kind]} anime`;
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

/** Changing kind keeps the first N items when the new kind has fewer slots. */
export function changeKind(ranking, kind) {
  return { ...ranking, kind, items: ranking.items.slice(0, KINDS[kind]) };
}

/** animeIds that leave the ranking set when `before` becomes `after` (for snapshot clean-up, R7). */
export function removedIds(before, after) {
  const keep = new Set(after);
  return before.filter(id => !keep.has(id));
}

/**
 * Candidates for a ranking: every anime in the collection with its latest rating, best first.
 * @param {Array<{animeId:number, rating:number|null, watchedOn:string, createdAt:number}>} entries
 */
export function candidates(entries) {
  const best = new Map();
  for (const e of entries) {
    const prev = best.get(e.animeId);
    if (!prev || e.watchedOn > prev.watchedOn || (e.watchedOn === prev.watchedOn && e.createdAt > prev.createdAt)) best.set(e.animeId, e);
  }
  return [...best.values()]
    .map(e => ({ animeId: e.animeId, rating: e.rating, watchedOn: e.watchedOn }))
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.watchedOn > a.watchedOn ? 1 : b.watchedOn < a.watchedOn ? -1 : 0));
}

/** File name for the ranking card. */
export function rankingFileName(title) {
  const slug = String(title ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'peringkat';
  return `cinescope-peringkat-${slug}.png`;
}
