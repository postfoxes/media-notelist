// Share a file through the OS share sheet (Web Share Level 2), or download it (F9; desain 05 B `share`).
import { AppError, ErrorCode } from './errors.js';

/** True when this browser can share this file (or array of files, Langkah 06) (Chrome Android, Safari iOS ≥ 15, some desktops). */
export function canShareFiles(file) {
  const files = Array.isArray(file) ? file : [file];
  try { return Boolean(navigator.canShare && navigator.share && navigator.canShare({ files })); }
  catch { return false; }
}

/**
 * Must be called directly inside a click handler (no await before it), or Safari refuses.
 * @returns {Promise<'shared'>}
 */
export async function shareFile(file, { title } = {}) {
  const files = Array.isArray(file) ? file : [file];
  if (!canShareFiles(files)) throw new AppError(ErrorCode.SHARE_UNSUPPORTED, 'Browser ini tidak bisa membagikan gambar. Gambar diunduh sebagai gantinya.');
  try {
    await navigator.share({ files, title });
    return 'shared';
  } catch (err) {
    if (err?.name === 'AbortError') throw new AppError(ErrorCode.SHARE_CANCELLED, 'Batal dibagikan.');
    throw new AppError(ErrorCode.SHARE_UNSUPPORTED, 'Gagal membuka menu bagikan. Gambar diunduh sebagai gantinya.', { name: err?.name });
  }
}

/** Save the file through a temporary object URL. @returns {'downloaded'} */
export function download(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}

/** Download several files one after another (browsers may ask once to allow multiple downloads). */
export async function downloadAll(files) {
  for (const f of files) {
    download(f);
    await new Promise(r => setTimeout(r, 250));
  }
  return 'downloaded';
}
