// Long reviews (Langkah 06): one per entry in store `longReviews`, kept out of the diary cache.
import { tx, req } from './store.js';
import { AppError, ErrorCode } from './errors.js';
import { validateLongReview, isEmptyLongReview } from './logic/longreview.js';

/** The long review of an entry, or null. */
export async function get(entryId) {
  return (await tx(['longReviews'], 'readonly', s => req(s.longReviews.get(entryId)))) || null;
}

/** entryIds that have a long review (for the "Lanjut menulis" label). */
export async function has(entryId) {
  return (await tx(['longReviews'], 'readonly', s => req(s.longReviews.count(entryId)))) > 0;
}

/**
 * Save (autosave, R10). An empty review is deleted instead. The entry must exist.
 * @returns {Promise<object|null>} the stored review, or null when it was emptied
 */
export async function save(entryId, input) {
  const data = validateLongReview(input);
  const empty = isEmptyLongReview(data);
  return tx(['entries', 'longReviews'], 'readwrite', async (s) => {
    if (!(await req(s.entries.get(entryId)))) throw new AppError(ErrorCode.ENTRY_NOT_FOUND, undefined, { id: entryId });
    if (empty) { await req(s.longReviews.delete(entryId)); return null; }
    const prev = await req(s.longReviews.get(entryId));
    const now = Date.now();
    const rec = { entryId, ...data, createdAt: prev?.createdAt ?? now, updatedAt: now };
    await req(s.longReviews.put(rec));
    return rec;
  });
}
