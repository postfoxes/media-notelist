// Where a title's data comes from (Langkah 13): one loader for the entry editor, whatever the source.
import { anilist } from './anilist.js';
import { tmdb } from './tmdb.js';
import * as entries from './entries.js';
import { parseTitleId } from './logic/titles.js';
import { AppError, ErrorCode } from './errors.js';

/**
 * Fresh snapshot of a title from its source, falling back to the stored copy when the source cannot be
 * reached (offline, no TMDB token). Manual titles come from the collection or the manual form.
 * @param {string} titleId
 * @param {{ fresh?: boolean, signal?: AbortSignal }} [opts]
 */
export async function loadTitle(titleId, opts = {}) {
  const key = parseTitleId(titleId);
  if (!key) throw new AppError(ErrorCode.TITLE_NOT_FOUND, undefined, { titleId });
  try {
    if (key.source === 'anilist') return await anilist.getById(key.sourceId, opts);
    if (key.source === 'tmdb' && key.kind === 'film') return await tmdb.getMovie(key.sourceId, opts);
    if (key.source === 'tmdb') return await tmdb.getSeason(key.sourceId, key.seasonNumber, opts);
  } catch (err) {
    const stored = await entries.getTitle(titleId);
    if (stored) return stored;
    throw err;
  }
  const stored = await entries.getTitle(titleId);
  if (!stored) throw new AppError(ErrorCode.TITLE_NOT_FOUND, 'Judul manual ini belum tersimpan. Isi lagi dari Cari.', { titleId });
  return stored;
}

/** Can this title be refreshed from its source (R8)? */
export const refreshable = w => w?.source === 'anilist' || w?.source === 'tmdb';
