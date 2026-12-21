// Schema v4 → v5 record conversion (Langkah 12). Pure, so the IndexedDB migration (store.js) and the
// import of older backup files (logic/backup.js) share one tested implementation.
import { anilistId, fromAniList } from './titles.js';

/**
 * v4 anime snapshot → v5 title snapshot. Stored snapshots were validated when written; one that no longer
 * passes (e.g. a cover URL rule changed) keeps its id with only what still validates, so its entries stay
 * linked and the upgrade never fails on it. Throws only when the record has no usable AniList id.
 */
export function animeToTitle(anime, now = 0) {
  try {
    return fromAniList(anime, now);
  } catch (err) {
    const id = anime?.id;
    if (!Number.isInteger(id) || id <= 0) throw err;
    const romaji = typeof anime?.title?.romaji === 'string' ? anime.title.romaji : '';
    return fromAniList({ id, title: { romaji: romaji.trim() || `Anime #${id}` }, fetchedAt: anime?.fetchedAt }, now);
  }
}

/** v4 entry (animeId: number) → v5 entry (titleId: string). Other fields are kept as they are. */
export function entryToV5(e) {
  const { animeId, ...rest } = e;
  return { ...rest, titleId: Number.isInteger(animeId) ? anilistId(animeId) : animeId };
}

/** v4 list (items: animeId[]) → v5 list (items: titleId[]). */
export function rankingToV5(r) {
  return { ...r, items: Array.isArray(r.items) ? r.items.map(id => (Number.isInteger(id) ? anilistId(id) : id)) : r.items };
}
