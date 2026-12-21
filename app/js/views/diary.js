// Diary: entries grouped by month, newest first, 100 per page, filters (F5, F11; desain 06 B1, B3).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';
import { stars, formatMonth, STATUS_LABEL } from './ui.js';

const PAGE = 100;
const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
const RATING_MIN = [['', 'Semua rating'], ['9', '≥ 4,5★'], ['8', '≥ 4★'], ['6', '≥ 3★'], ['4', '≥ 2★'], ['none', 'Tanpa rating']];

// Filter + scroll survive navigating to an entry and back.
const state = { filter: { q: '', status: '', rating: '', year: '', liked: false }, pages: 1, scrollY: 0 };

function toQuery(f) {
  const out = {};
  if (f.q.trim()) out.q = f.q.trim();
  if (f.status) out.status = f.status;
  if (f.year) out.year = Number(f.year);
  if (f.liked) out.liked = true;
  if (f.rating === 'none') out.unrated = true;
  else if (f.rating) out.ratingMin = Number(f.rating);
  return out;
}
const isFiltered = f => Boolean(f.q.trim() || f.status || f.rating || f.year || f.liked);

function row(e) {
  const [y, m, d] = e.watchedOn.split('-').map(Number);
  const a = e.anime;
  return h('li', null,
    h('a', { class: 'diary-row', href: href('entryDetail', { entryId: e.id }) },
      h('span', { class: 'day' }, h('b', null, String(d)), h('small', null, weekday.format(new Date(y, m - 1, d)))),
      cover(a, { className: 'cover cover-sm' }),
      h('span', { class: 'diary-main' },
        h('strong', { class: 'diary-title' }, a?.title.romaji || `Anime #${e.animeId}`),
        h('span', { class: 'diary-meta' },
          stars(e.rating),
          e.liked ? h('span', { class: 'flag-like', title: 'Disukai' }, icon('heart')) : null,
          e.rewatch ? h('span', { title: 'Tonton ulang' }, icon('rewatch')) : null,
          e.review ? h('span', { title: 'Ada review' }, icon('review')) : null,
          e.status !== 'completed' ? h('span', { class: 'status-tag' }, STATUS_LABEL[e.status]) : null))));
}

function groupByMonth(items) {
  const groups = [];
  for (const e of items) {
    const ym = e.watchedOn.slice(0, 7);
    if (groups.at(-1)?.ym !== ym) groups.push({ ym, items: [] });
    groups.at(-1).items.push(e);
  }
  return groups;
}

export function diaryView() {
  const f = state.filter;
  const q = h('input', { id: 'd-q', class: 'input', type: 'search', placeholder: 'Cari di diary', 'aria-label': 'Cari judul di diary', value: f.q, autocomplete: 'off' });
  const status = h('select', { id: 'd-status', class: 'input', 'aria-label': 'Status' },
    h('option', { value: '' }, 'Semua status'), Object.entries(STATUS_LABEL).map(([v, l]) => h('option', { value: v }, l)));
  const rating = h('select', { id: 'd-rating', class: 'input', 'aria-label': 'Rating' }, RATING_MIN.map(([v, l]) => h('option', { value: v }, l)));
  const year = h('select', { id: 'd-year', class: 'input', 'aria-label': 'Tahun tonton' }, h('option', { value: '' }, 'Semua tahun'));
  const liked = h('button', { id: 'd-liked', type: 'button', class: 'chip-toggle', 'aria-pressed': String(f.liked) }, icon('heart'), 'Disukai');
  const reset = h('button', { type: 'button', class: 'btn btn-ghost btn-small', hidden: true }, 'Hapus filter');
  status.value = f.status; rating.value = f.rating;

  const summary = h('p', { class: 'diary-summary', role: 'status' });
  const list = h('div', { class: 'diary' });
  const more = h('button', { class: 'btn btn-ghost more', type: 'button', hidden: true }, 'Muat lagi');
  const sentinel = h('div', { class: 'sentinel', 'aria-hidden': 'true' });

  async function render() {
    reset.hidden = !isFiltered(f);
    const res = await entries.listDiary({ page: 1, limit: PAGE * state.pages, filter: toQuery(f) });
    const items = res.items;
    const total = (await entries.counts()).entries;
    if (!total) {
      mount(list, h('section', { class: 'empty' },
        h('h2', null, 'Belum ada catatan'),
        h('p', null, 'Anime yang kamu tonton akan muncul di sini, dikelompokkan per bulan.'),
        h('a', { class: 'btn', href: href('search') }, 'Cari anime pertama')));
      summary.textContent = ''; more.hidden = true;
      return;
    }
    if (!items.length) {
      mount(list, h('section', { class: 'empty' }, h('h2', null, 'Tidak ada yang cocok'), h('p', null, 'Coba ubah atau hapus filter.')));
    } else {
      mount(list, groupByMonth(items).map(g => h('section', { class: 'month' },
        h('h2', { class: 'month-title' }, formatMonth(g.ym), h('span', null, `${g.items.length}`)),
        h('ul', { class: 'diary-list' }, g.items.map(row)))));
    }
    summary.textContent = isFiltered(f) ? `${res.total} dari ${total} catatan` : `${total} catatan`;
    more.hidden = items.length >= res.total;
  }

  let t = null;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.q = q.value; state.pages = 1; render(); }, 150); });
  for (const [el, key] of [[status, 'status'], [rating, 'rating'], [year, 'year']]) {
    el.addEventListener('change', () => { f[key] = el.value; state.pages = 1; render(); });
  }
  liked.addEventListener('click', () => { f.liked = !f.liked; liked.setAttribute('aria-pressed', String(f.liked)); state.pages = 1; render(); });
  reset.addEventListener('click', () => {
    Object.assign(f, { q: '', status: '', rating: '', year: '', liked: false });
    q.value = ''; status.value = ''; rating.value = ''; year.value = ''; liked.setAttribute('aria-pressed', 'false');
    state.pages = 1; render();
  });
  const loadMore = () => { state.pages += 1; render(); };
  more.addEventListener('click', loadMore);
  list.addEventListener('click', () => { state.scrollY = scrollY; });

  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !more.hidden) loadMore(); }, { rootMargin: '600px' });
  io.observe(sentinel);

  const root = h('div', null,
    h('div', { class: 'filters' },
      q,
      h('div', { class: 'filter-row' }, status, rating, year, liked, reset)),
    summary, list, more, sentinel);

  entries.watchedYears().then(ys => {
    year.append(...ys.map(y => h('option', { value: String(y) }, String(y))));
    year.value = f.year;
  });
  const off = entries.onChange(render);
  render().then(() => { if (state.scrollY) requestAnimationFrame(() => scrollTo(0, state.scrollY)); });
  new MutationObserver((_, obs) => { if (!root.isConnected) { io.disconnect(); off(); clearTimeout(t); obs.disconnect(); } })
    .observe(document.body, { childList: true, subtree: true });
  return { title: 'Diary', body: root };
}
