// Collection statistics (F13; desain 04 Q5, 05 stats()). Pure: no DOM, no IndexedDB.
import { averageRating } from './rules.js';

export const TOP_GENRES = 8;

/** Rating bucket 1–10 for a stored rating in tenths (10–100): 1,0–1,9 -> 1 … 9,0–9,9 -> 9, 10,0 -> 10. */
export const ratingBucket = r => Math.min(10, Math.floor(r / 10));

/**
 * @param {Array<{titleId:string, rating:number|null, status:string, watchedOn:string, liked:boolean, rewatch:boolean}>} entries
 * @param {Map<string, {genres?: string[]}>} titleById
 * @param {{ year?: number|null }} [opts] limit to one watch year; perPeriod is then per month
 */
export function computeStats(entries, titleById, { year = null, kind = null } = {}) {
  const inYear = year ? entries.filter(e => e.watchedOn.startsWith(`${year}-`)) : entries;
  // Entries per kind for the chosen year, before the kind filter (the kind picker shows them all).
  const byKind = { anime: 0, film: 0, series: 0 };
  for (const e of inYear) { const k = titleById.get(e.titleId)?.kind; if (k in byKind) byKind[k] += 1; }
  const list = kind ? inYear.filter(e => titleById.get(e.titleId)?.kind === kind) : inYear;
  const total = list.length;
  const rated = list.filter(e => e.rating != null);

  const ratingHistogram = Array.from({ length: 10 }, (_, i) => ({ bucket: i + 1, count: 0 }));
  for (const e of rated) ratingHistogram[ratingBucket(e.rating) - 1].count += 1;

  const periods = new Map();
  const genres = new Map();
  const status = { completed: 0, watching: 0, dropped: 0 };
  const titles = new Set();
  let liked = 0, rewatch = 0;
  for (const e of list) {
    const key = year ? Number(e.watchedOn.slice(5, 7)) : Number(e.watchedOn.slice(0, 4));
    if (!periods.has(key)) periods.set(key, []);
    periods.get(key).push(e);
    for (const g of new Set(titleById.get(e.titleId)?.genres || [])) {
      if (!genres.has(g)) genres.set(g, []);
      genres.get(g).push(e);
    }
    if (e.status in status) status[e.status] += 1;
    titles.add(e.titleId);
    if (e.liked) liked += 1;
    if (e.rewatch) rewatch += 1;
  }

  const row = (key, items) => ({ key, count: items.length, average: averageRating(items) });
  let perPeriod;
  if (year) perPeriod = Array.from({ length: 12 }, (_, i) => row(i + 1, periods.get(i + 1) || []));
  else perPeriod = [...periods].sort((a, b) => b[0] - a[0]).map(([k, items]) => row(k, items));

  const topGenres = [...genres]
    .map(([g, items]) => ({ ...row(g, items), genre: g }))
    .sort((a, b) => b.count - a.count || (b.average ?? -1) - (a.average ?? -1) || a.genre.localeCompare(b.genre))
    .slice(0, TOP_GENRES);

  return {
    year, kind, byKind, total, titles: titles.size, rated: rated.length, average: averageRating(rated), liked, rewatch, status,
    ratingHistogram, perPeriod, topGenres,
  };
}
