// Local error log (desain 07 "Monitoring"): the last 50 errors in localStorage, shown in
// Pengaturan → Laporan error with a Salin button. Holds only code, technical message, time,
// route and app version: never review text or titles (S8).
import { APP_VERSION } from '../version.js';

const KEY = 'cs.errors';
export const LOG_MAX = 50;
const MSG_MAX = 200;

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

/** Route name only (e.g. "#/catatan/:id"), so ids and search text stay out of the log. */
export function routeShape(hash = location.hash) {
  return String(hash || '#/').split('?')[0]
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id')
    .replace(/\/\d+/g, '/:id')
    .replace(/:(?:\d+|[0-9a-f-]{36})/gi, ':id')
    .slice(0, 60);
}

/** Never keep a token in the log, whatever an error message carries (S8; TMDB token, Langkah 13). */
export const redact = s => s.replace(/Bearer\s+\S+/gi, 'Bearer [token]').replace(/github_pat_\w+/g, '[token]').replace(/eyJ[\w-]{8,}\.[\w-]+\.[\w-]+/g, '[token]');

export function logError(err, { where } = {}) {
  try {
    const item = {
      at: new Date().toISOString(),
      code: typeof err?.code === 'string' ? err.code.slice(0, 40) : (err?.name || 'Error').slice(0, 40),
      message: redact(String(err?.message ?? err)).slice(0, MSG_MAX),
      route: routeShape(),
      where: where ? String(where).slice(0, 40) : undefined,
      version: APP_VERSION,
    };
    const list = read();
    list.push(item);
    localStorage.setItem(KEY, JSON.stringify(list.slice(-LOG_MAX)));
  } catch { /* logging must never throw */ }
}

export const listErrors = () => read().reverse();
export function clearErrors() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

/** Plain text for the Salin button. */
export function errorsAsText(list = listErrors()) {
  return [`Cinescope ${APP_VERSION} · ${navigator.userAgent}`, ...list.map(e =>
    `${e.at} ${e.code} ${e.route}${e.where ? ` (${e.where})` : ''} v${e.version}: ${e.message}`)].join('\n');
}

/** Catch what nothing else caught. */
export function installGlobalHandlers() {
  addEventListener('error', ev => logError(ev.error || { name: 'Error', message: ev.message }, { where: 'window.onerror' }));
  addEventListener('unhandledrejection', ev => logError(ev.reason, { where: 'promise' }));
}
