// Share a file through the OS share sheet (Web Share Level 2), or download it (F9; desain 05 B `share`).
import { AppError, ErrorCode } from './errors.js';

/** True when this browser can share files (Chrome Android, Safari iOS ≥ 15, some desktops). */
export function canShareFiles(file) {
  try { return Boolean(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); }
  catch { return false; }
}

/**
 * Must be called directly inside a click handler (no await before it), or Safari refuses.
 * @returns {Promise<'shared'>}
 */
export async function shareFile(file, { title } = {}) {
  if (!canShareFiles(file)) throw new AppError(ErrorCode.SHARE_UNSUPPORTED, 'Browser ini tidak bisa membagikan gambar. Gambar diunduh sebagai gantinya.');
  try {
    await navigator.share({ files: [file], title });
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
