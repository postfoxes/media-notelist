// Shared error type and codes (docs/design/05-api-design.md, "Kode error").

export const ErrorCode = Object.freeze({
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  ENTRY_NOT_FOUND: 'ENTRY_NOT_FOUND',
  ANIME_NOT_FOUND: 'ANIME_NOT_FOUND',
  TITLE_NOT_FOUND: 'TITLE_NOT_FOUND',
  RANKING_NOT_FOUND: 'RANKING_NOT_FOUND',
  TMDB_NO_TOKEN: 'TMDB_NO_TOKEN',
  TMDB_TOKEN_INVALID: 'TMDB_TOKEN_INVALID',
  BLOG_NOT_SET: 'BLOG_NOT_SET',
  BLOG_TOKEN_INVALID: 'BLOG_TOKEN_INVALID',
  BLOG_REPO_UNUSABLE: 'BLOG_REPO_UNUSABLE',
  NETWORK_OFFLINE: 'NETWORK_OFFLINE',
  RATE_LIMITED: 'RATE_LIMITED',
  UPSTREAM_ERROR: 'UPSTREAM_ERROR',
  STORAGE_FAILED: 'STORAGE_FAILED',
  IMPORT_UNSUPPORTED_VERSION: 'IMPORT_UNSUPPORTED_VERSION',
  IMPORT_INVALID_FILE: 'IMPORT_INVALID_FILE',
  SHARE_UNSUPPORTED: 'SHARE_UNSUPPORTED',
  SHARE_CANCELLED: 'SHARE_CANCELLED',
});

// Indonesian messages shown to the user.
const MESSAGES = {
  VALIDATION_FAILED: 'Isian belum valid.',
  ENTRY_NOT_FOUND: 'Catatan tidak ditemukan. Mungkin sudah dihapus.',
  ANIME_NOT_FOUND: 'Anime tidak ditemukan.',
  TITLE_NOT_FOUND: 'Judul tidak ditemukan. Mungkin sudah dihapus.',
  RANKING_NOT_FOUND: 'List tidak ditemukan. Mungkin sudah dihapus.',
  TMDB_NO_TOKEN: 'Cari film dan series butuh token TMDB. Isi di Pengaturan.',
  TMDB_TOKEN_INVALID: 'Token TMDB ditolak. Periksa lagi di Pengaturan.',
  BLOG_NOT_SET: 'Blog belum disiapkan. Isi di Pengaturan.',
  BLOG_TOKEN_INVALID: 'Token GitHub ditolak atau sudah kedaluwarsa. Ganti di Pengaturan.',
  BLOG_REPO_UNUSABLE: 'Repo ini tidak bisa dipakai untuk blog.',
  NETWORK_OFFLINE: 'Tidak ada koneksi internet.',
  RATE_LIMITED: 'Terlalu banyak pencarian. Tunggu sebentar lalu coba lagi.',
  UPSTREAM_ERROR: 'AniList sedang bermasalah. Coba lagi nanti.',
  STORAGE_FAILED: 'Penyimpanan tidak tersedia. Keluar dari mode privat atau kosongkan ruang penyimpanan.',
  IMPORT_UNSUPPORTED_VERSION: 'File backup berasal dari versi app yang lebih baru. Perbarui app dulu.',
  IMPORT_INVALID_FILE: 'Ini bukan file backup Cinescope, atau file rusak.',
  SHARE_UNSUPPORTED: 'Browser ini tidak bisa membagikan gambar. Gambar akan diunduh.',
  SHARE_CANCELLED: 'Berbagi dibatalkan.',
};

export class AppError extends Error {
  /**
   * @param {keyof typeof ErrorCode} code
   * @param {string} [message] defaults to the Indonesian message for the code
   * @param {Record<string, any>} [details]
   */
  constructor(code, message, details = {}) {
    super(message || MESSAGES[code] || code);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }

  /** Shape used when an error is shown or logged: { error: { code, message, details } } */
  toJSON() {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}

/** Wrap any thrown value into an AppError (unknown errors become STORAGE_FAILED only when asked). */
export function toAppError(err, fallbackCode = ErrorCode.UPSTREAM_ERROR) {
  if (err instanceof AppError) return err;
  return new AppError(fallbackCode, undefined, { cause: String(err?.message || err) });
}
