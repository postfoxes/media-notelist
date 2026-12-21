// Hash router (docs/design/05-api-design.md, section A). Pure parsing is separate so it can be tested in Node.
import { TITLE_ID_PATTERN, anilistId } from './logic/titles.js';

const UUID = '[0-9a-fA-F-]{8,64}';
const TITLE = `(${TITLE_ID_PATTERN})`;
// Addresses from before Langkah 12 carried the AniList number; they open the same page.
const legacyTitle = m => ({ titleId: anilistId(Number(m[1])) });
const ROUTES = [
  { name: 'diary', re: /^\/?(diary)?\/?$/ },
  { name: 'search', re: /^\/cari\/?$/ },
  { name: 'entryNew', re: new RegExp(`^/catatan/baru/${TITLE}/?$`), keys: ['titleId'] },
  { name: 'entryNew', re: /^\/catatan\/baru\/([1-9]\d{0,8})\/?$/, map: legacyTitle },
  { name: 'entryEdit', re: new RegExp(`^/catatan/(${UUID})/ubah/?$`), keys: ['entryId'] },
  { name: 'longReview', re: new RegExp(`^/catatan/(${UUID})/ulasan/?$`), keys: ['entryId'] },
  { name: 'slides', re: new RegExp(`^/catatan/(${UUID})/ulasan/slide/?$`), keys: ['entryId'] },
  { name: 'entryDetail', re: new RegExp(`^/catatan/(${UUID})/?$`), keys: ['entryId'] },
  { name: 'manualNew', re: /^\/judul\/baru\/(anime|film|series)\/?$/, keys: ['kind'] },
  { name: 'titleEdit', re: /^\/judul\/(manual:[0-9a-f-]{36})\/ubah\/?$/, keys: ['titleId'] },
  { name: 'title', re: new RegExp(`^/judul/${TITLE}/?$`), keys: ['titleId'] },
  { name: 'show', re: /^\/series\/([1-9]\d{0,8})\/?$/, keys: ['showId'], ints: ['showId'] },
  { name: 'title', re: /^\/anime\/([1-9]\d{0,8})\/?$/, map: legacyTitle },
  { name: 'story', re: new RegExp(`^/story/(${UUID})/?$`), keys: ['entryId'] },
  { name: 'stats', re: /^\/statistik\/?$/ },
  { name: 'rankings', re: /^\/(?:list|peringkat)\/?$/ },
  { name: 'rankingStory', re: new RegExp(`^/(?:list|peringkat)/(${UUID})/story/?$`), keys: ['rankingId'] },
  { name: 'ranking', re: new RegExp(`^/(?:list|peringkat)/(${UUID})/?$`), keys: ['rankingId'] },
  { name: 'settings', re: /^\/pengaturan\/?$/ },
];

/**
 * Parse a location hash into a route.
 * @param {string} hash e.g. "#/catatan/abc/ubah"
 * @returns {{ name: string, params: Record<string, string|number>, redirected: boolean }}
 */
export function parseRoute(hash) {
  const path = String(hash || '').replace(/^#/, '').split('?')[0];
  for (const r of ROUTES) {
    const m = r.re.exec(path);
    if (!m) continue;
    let params = {};
    if (r.map) params = r.map(m);
    else (r.keys || []).forEach((k, i) => {
      params[k] = (r.ints || []).includes(k) ? Number(m[i + 1]) : m[i + 1];
    });
    return { name: r.name, params, redirected: false };
  }
  return { name: 'diary', params: {}, redirected: true };
}

/** Build a hash for a route name + params (inverse of parseRoute). */
export function href(name, params = {}) {
  switch (name) {
    case 'diary': return '#/diary';
    case 'search': return '#/cari';
    case 'entryNew': return `#/catatan/baru/${params.titleId}`;
    case 'entryDetail': return `#/catatan/${params.entryId}`;
    case 'entryEdit': return `#/catatan/${params.entryId}/ubah`;
    case 'longReview': return `#/catatan/${params.entryId}/ulasan`;
    case 'slides': return `#/catatan/${params.entryId}/ulasan/slide`;
    case 'title': return `#/judul/${params.titleId}`;
    case 'titleEdit': return `#/judul/${params.titleId}/ubah`;
    case 'manualNew': return `#/judul/baru/${params.kind}`;
    case 'show': return `#/series/${params.showId}`;
    case 'story': return `#/story/${params.entryId}`;
    case 'stats': return '#/statistik';
    case 'rankings': return '#/list';
    case 'ranking': return `#/list/${params.rankingId}`;
    case 'rankingStory': return `#/list/${params.rankingId}/story`;
    case 'settings': return '#/pengaturan';
    default: throw new Error(`href(): unknown route "${name}"`);
  }
}

/**
 * Start listening to hash changes.
 * @param {(route: ReturnType<typeof parseRoute>) => void} onRoute
 */
export function startRouter(onRoute) {
  const run = () => {
    const route = parseRoute(location.hash);
    if (route.redirected) history.replaceState(null, '', href('diary'));
    onRoute(route);
  };
  addEventListener('hashchange', run);
  run();
}
