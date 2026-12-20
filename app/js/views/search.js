// "Cari anime" view (docs/implementation/step-03-anilist-search.md; desain 05 B, 06 B4, 07 K7).
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import { anilist } from '../anilist.js';
import { ErrorCode } from '../errors.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';

export const DEBOUNCE_MS = 400;
const CACHE_TTL_MS = 5 * 60 * 1000;
const PER_PAGE = 20;
const FORMAT = { TV: 'TV', TV_SHORT: 'TV pendek', MOVIE: 'Film', SPECIAL: 'Spesial', OVA: 'OVA', ONA: 'ONA', MUSIC: 'Musik' };

// Session state survives navigating to a result and back.
const cache = new Map(); // "query|page" → { at, result }
const state = { query: '', pages: [], hasNextPage: false, scrollY: 0 };

async function cachedSearch(q, page, signal) {
  const key = `${q.toLowerCase()}|${page}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.result;
  const result = await anilist.search(q, { page, limit: PER_PAGE, signal });
  cache.set(key, { at: Date.now(), result });
  return result;
}

function meta(a) {
  return [a.year, FORMAT[a.format] || a.format, a.episodes ? `${a.episodes} eps` : null].filter(Boolean).join(' · ');
}

function resultItem(a, logged) {
  const sub = a.title.english && a.title.english !== a.title.romaji ? a.title.english : a.title.native;
  return h('li', null,
    h('a', { class: 'result', href: href('entryNew', { animeId: a.id }) },
      cover(a),
      h('div', { class: 'result-text' },
        h('strong', { class: 'result-title' }, a.title.romaji),
        sub && h('span', { class: 'result-sub' }, sub),
        h('span', { class: 'result-meta' }, meta(a)),
        logged ? h('span', { class: 'badge' }, `Sudah dicatat${logged > 1 ? ` ×${logged}` : ''}`) : null,
      ),
    ));
}

export function searchView() {
  const input = h('input', {
    id: 'search-q', class: 'search-input', type: 'search', inputmode: 'search', autocomplete: 'off',
    enterkeyhint: 'search', placeholder: 'Judul anime, mis. Frieren', 'aria-label': 'Cari judul anime', maxlength: 100,
  });
  const status = h('div', { class: 'search-status', role: 'status', 'aria-live': 'polite' });
  const list = h('ul', { class: 'results' });
  const more = h('button', { class: 'btn btn-ghost more', type: 'button', hidden: true }, 'Muat lagi');
  let timer = null;
  let ctrl = null;
  let countdown = null;
  let logged = new Map();

  const render = () => {
    mount(list, state.pages.flat().map(a => resultItem(a, logged.get(a.id))));
    more.hidden = !state.hasNextPage;
  };

  function showError(err, retry) {
    clearInterval(countdown);
    if (err.code === ErrorCode.RATE_LIMITED) {
      let left = err.details?.retryAfterSec || 60;
      const line = h('span', null);
      const tick = () => { line.textContent = `Terlalu banyak pencarian. Coba lagi dalam ${left} detik.`; };
      tick();
      mount(status, h('p', { class: 'msg msg-warn' }, line));
      countdown = setInterval(() => {
        left -= 1;
        if (left > 0) return tick();
        clearInterval(countdown);
        mount(status, h('p', { class: 'msg msg-warn' }, 'Silakan coba lagi. ', h('button', { class: 'btn btn-small', type: 'button', onclick: retry }, 'Coba lagi')));
      }, 1000);
      return;
    }
    const text = err.code === ErrorCode.NETWORK_OFFLINE ? `${err.message} Pencarian butuh internet; diary tetap bisa dibuka.` : err.message;
    mount(status, h('p', { class: 'msg msg-error' }, text, ' ', h('button', { class: 'btn btn-small', type: 'button', onclick: retry }, 'Coba lagi')));
  }

  async function run(page = 1) {
    const q = input.value.trim();
    ctrl?.abort();
    clearInterval(countdown);
    if (q.length < 2) {
      state.query = q; state.pages = []; state.hasNextPage = false;
      render();
      mount(status, q.length ? h('p', { class: 'msg' }, 'Ketik minimal 2 huruf.') : h('p', { class: 'msg' }, 'Cari dari database AniList. Pilih hasil untuk mencatatnya.'));
      return;
    }
    ctrl = new AbortController();
    const mine = ctrl;
    mount(status, h('p', { class: 'msg' }, page === 1 ? 'Mencari…' : 'Memuat…'));
    more.disabled = true;
    try {
      const result = await cachedSearch(q, page, mine.signal);
      if (mine.signal.aborted) return;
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
  more.addEventListener('click', () => run(state.pages.length + 1));
  list.addEventListener('click', () => { state.scrollY = scrollY; });

  const form = h('form', { class: 'search-form', role: 'search', onsubmit: e => e.preventDefault() }, input);
  const root = h('section', { class: 'search' }, form, status, list, more,
    h('p', { class: 'credit' }, 'Data anime dari ', h('a', { href: 'https://anilist.co', target: '_blank', rel: 'noopener noreferrer' }, 'AniList'), '.'));

  // Restore previous session state (back from a result) or show the intro.
  input.value = state.query;
  entries.countsByAnime().then(m => { logged = m; render(); }).catch(() => {});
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
