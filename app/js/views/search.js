// "Cari" view: anime from AniList, films and series from TMDB (Langkah 03, 13; desain 05 B, 06 B4, 07 K7).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import { anilist } from '../anilist.js';
import { tmdb } from '../tmdb.js';
import { hasTmdbToken } from '../prefs.js';
import { ErrorCode } from '../errors.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';
import { FORMAT_LABEL } from '../logic/rules.js';
import { KIND_LABEL, TITLE_KINDS } from '../logic/titles.js';

export const DEBOUNCE_MS = 400;
const CACHE_TTL_MS = 5 * 60 * 1000;
const PER_PAGE = 20;
const PLACEHOLDER = { anime: 'Judul anime', film: 'Judul film', series: 'Judul series' };

// Session state survives navigating to a result and back.
const cache = new Map(); // "kind|query|page" → { at, result }
const state = { kind: 'anime', query: '', pages: [], hasNextPage: false, scrollY: 0 };

const SEARCH = {
  anime: (q, page, signal) => anilist.search(q, { page, limit: PER_PAGE, signal }),
  film: (q, page, signal) => tmdb.searchMovies(q, { page, signal }),
  series: (q, page, signal) => tmdb.searchShows(q, { page, signal }),
};

async function cachedSearch(kind, q, page, signal) {
  const key = `${kind}|${q.toLowerCase()}|${page}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.result;
  const result = await SEARCH[kind](q, page, signal);
  cache.set(key, { at: Date.now(), result });
  return result;
}

const animeMeta = a => [a.year, FORMAT_LABEL[a.format] || a.format, a.episodes ? `${a.episodes} eps` : null].filter(Boolean).join(' · ');

function row(link, coverOf, main, sub, metaText, logged) {
  return h('li', null,
    h('a', { class: 'result', href: link },
      cover(coverOf),
      h('div', { class: 'result-text' },
        h('strong', { class: 'result-title' }, main),
        sub && h('span', { class: 'result-sub' }, sub),
        metaText && h('span', { class: 'result-meta' }, metaText),
        logged ? h('span', { class: 'tag' }, `Dicatat ${logged}×`) : null)));
}

function resultItem(kind, x, logged) {
  if (kind === 'series') {
    // A show: the seasons page decides which title is logged. Count every season's entries.
    let n = 0;
    for (const [id, c] of logged) if (id.startsWith(`tmdb-tv:${x.showId}:`)) n += c;
    return row(href('show', { showId: x.showId }), { title: { main: x.name }, cover: x.cover }, x.name, x.native, [x.year, 'Series'].filter(Boolean).join(' · '), n);
  }
  const sub = x.title.english && x.title.english !== x.title.main ? x.title.english : x.title.native;
  const metaText = kind === 'anime' ? animeMeta(x) : [x.year, 'Film'].filter(Boolean).join(' · ');
  return row(href('entryNew', { titleId: x.id }), x, x.title.main, sub, metaText, logged.get(x.id));
}

const credit = kind => (kind === 'anime'
  ? h('p', { class: 'credit' }, 'Data anime dari ', h('a', { href: 'https://anilist.co', target: '_blank', rel: 'noopener noreferrer' }, 'AniList'), '.')
  : h('p', { class: 'credit' }, 'Data film dan series dari ', h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener noreferrer' }, 'TMDB'),
    '. This product uses the TMDB API but is not endorsed or certified by TMDB.'));

export function searchView() {
  const input = h('input', {
    id: 'search-q', class: 'search-input', type: 'search', inputmode: 'search', autocomplete: 'off',
    enterkeyhint: 'search', maxlength: 100,
  });
  const kinds = h('div', { class: 'segmented search-kinds', role: 'radiogroup', 'aria-label': 'Jenis' },
    TITLE_KINDS.map(k => h('label', null,
      h('input', { type: 'radio', name: 'search-kind', value: k, id: `search-kind-${k}`, checked: state.kind === k }),
      h('span', null, KIND_LABEL[k]))));
  const status = h('div', { class: 'search-status', role: 'status', 'aria-live': 'polite' });
  const list = h('ul', { class: 'results' });
  const more = h('button', { class: 'btn btn-ghost more', type: 'button', hidden: true }, 'Muat lagi');
  const manual = h('p', { class: 'search-manual' });
  const creditBox = h('div', null);
  let timer = null;
  let ctrl = null;
  let countdown = null;
  let logged = new Map();

  const manualLink = label => h('a', { class: 'link-btn', href: href('manualNew', { kind: state.kind }) }, icon('plus'), label);

  function syncKind() {
    input.placeholder = PLACEHOLDER[state.kind];
    input.setAttribute('aria-label', `Cari ${PLACEHOLDER[state.kind].toLowerCase()}`);
    mount(creditBox, credit(state.kind));
    mount(manual, 'Tidak ketemu? ', manualLink('Isi manual'));
  }

  const render = () => {
    mount(list, state.pages.flat().map(x => resultItem(state.kind, x, logged)));
    more.hidden = !state.hasNextPage;
  };

  /** Films and series need the user's own TMDB token (desain 08): explain, and offer the manual form. */
  function needToken() {
    return h('div', { class: 'msg need-token' },
      h('p', null, `Cari ${state.kind === 'film' ? 'film' : 'series'} memakai TMDB dan butuh token TMDB milikmu (gratis). Token hanya disimpan di perangkat ini.`),
      h('div', { class: 'actions' },
        h('a', { class: 'btn btn-small', href: href('settings') }, 'Isi token di Pengaturan'),
        manualLink('Isi manual')));
  }

  function showError(err, retry) {
    clearInterval(countdown);
    if (err.code === ErrorCode.TMDB_NO_TOKEN) { manual.hidden = true; mount(status, needToken()); return; }
    if (err.code === ErrorCode.RATE_LIMITED) {
      let left = err.details?.retryAfterSec || 60;
      const line = h('span', null);
      const tick = () => { line.textContent = `Terlalu banyak pencarian. Coba lagi dalam ${left} dtk.`; };
      tick();
      mount(status, h('p', { class: 'msg msg-warn' }, line));
      countdown = setInterval(() => {
        left -= 1;
        if (left > 0) return tick();
        clearInterval(countdown);
        mount(status, h('p', { class: 'msg msg-warn' }, h('button', { class: 'btn btn-small', type: 'button', onclick: retry }, 'Coba lagi')));
      }, 1000);
      return;
    }
    const text = err.code === ErrorCode.NETWORK_OFFLINE ? `${err.message} Diary tetap bisa dibuka.` : err.message;
    const fix = err.code === ErrorCode.TMDB_TOKEN_INVALID
      ? h('a', { class: 'btn btn-small', href: href('settings') }, 'Buka Pengaturan')
      : h('button', { class: 'btn btn-small', type: 'button', onclick: retry }, 'Coba lagi');
    mount(status, h('p', { class: 'msg msg-error' }, text, ' ', fix));
  }

  async function run(page = 1) {
    const q = input.value.trim();
    const kind = state.kind;
    ctrl?.abort();
    clearInterval(countdown);
    manual.hidden = kind !== 'anime' && !hasTmdbToken();   // the token message already offers it
    if (manual.hidden) {
      state.query = q; state.pages = []; state.hasNextPage = false;
      render();
      mount(status, needToken());
      return;
    }
    if (q.length < 2) {
      state.query = q; state.pages = []; state.hasNextPage = false;
      render();
      mount(status, q.length ? h('p', { class: 'msg' }, 'Ketik minimal 2 huruf.') : null);
      return;
    }
    ctrl = new AbortController();
    const mine = ctrl;
    mount(status, h('p', { class: 'msg' }, page === 1 ? 'Mencari…' : 'Memuat…'));
    more.disabled = true;
    try {
      const result = await cachedSearch(kind, q, page, mine.signal);
      if (mine.signal.aborted || kind !== state.kind) return;
      state.query = q;
      state.pages = page === 1 ? [result.items] : [...state.pages.slice(0, page - 1), result.items];
      state.hasNextPage = result.hasNextPage;
      render();
      mount(status, state.pages.flat().length ? null : h('p', { class: 'msg' }, `Tidak ada hasil untuk “${q}”.`));
    } catch (err) {
      if (err?.name === 'AbortError' || mine.signal.aborted) return;
      showError(err, () => run(page));
    } finally {
      more.disabled = false;
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => run(1), DEBOUNCE_MS);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { clearTimeout(timer); run(1); input.blur(); }
  });
  kinds.addEventListener('change', e => {
    state.kind = e.target.value;
    state.pages = []; state.hasNextPage = false; state.scrollY = 0;
    syncKind();
    render();
    clearTimeout(timer);
    run(1);
  });
  more.addEventListener('click', () => run(state.pages.length + 1));
  list.addEventListener('click', () => { state.scrollY = scrollY; });

  const form = h('form', { class: 'search-form', role: 'search', onsubmit: e => e.preventDefault() }, input);
  const root = h('section', { class: 'search' }, kinds, form, status, list, more, manual, creditBox);

  // Restore previous session state (back from a result) or show the intro.
  input.value = state.query;
  syncKind();
  entries.countsByTitle().then(m => { logged = m; render(); }).catch(() => {});
  if (state.pages.length) {
    render();
    requestAnimationFrame(() => scrollTo(0, state.scrollY));
  } else {
    run(1);
  }
  requestAnimationFrame(() => { if (!state.pages.length) input.focus(); });

  // Stop timers when the view is replaced.
  new MutationObserver((_, obs) => {
    if (!root.isConnected) { clearTimeout(timer); clearInterval(countdown); ctrl?.abort(); obs.disconnect(); }
  }).observe(document.body, { childList: true, subtree: true });
  return root;
}
