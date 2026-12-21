// Diary: entries grouped by month, newest first, 100 per page, filters (F5, F11; desain 06 B1, B3).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { cover } from './cover.js';
import { score, heart, formatMonth, STATUS_LABEL } from './ui.js';
import { reminderBanner } from './banner.js';
import { FORMAT_LABEL } from '../logic/rules.js';
import { displayTitle, KIND_LABEL } from '../logic/titles.js';

const PAGE = 100;
const FIRST_ROWS = 12;
let renderSeq = 0;
const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
const RATING_MIN = [['', 'Semua rating'], ['90', '9,0 ke atas'], ['80', '8,0 ke atas'], ['70', '7,0 ke atas'], ['60', '6,0 ke atas'], ['50', '5,0 ke atas'], ['none', 'Tanpa rating']];

// Filter + scroll survive navigating to an entry and back.
const state = { filter: { q: '', kind: '', status: '', format: '', rating: '', year: '', liked: false }, pages: 1, scrollY: 0 };
// Anime formats only make sense when anime is in the result (Langkah 13).
const formatApplies = f => !f.kind || f.kind === 'anime';

function toQuery(f) {
  const out = {};
  if (f.q.trim()) out.q = f.q.trim();
  if (f.kind) out.kind = f.kind;
  if (f.status) out.status = f.status;
  if (f.format && formatApplies(f)) out.format = f.format;
  if (f.year) out.year = Number(f.year);
  if (f.liked) out.liked = true;
  if (f.rating === 'none') out.unrated = true;
  else if (f.rating) out.ratingMin = Number(f.rating);
  return out;
}
const isFiltered = f => Boolean(f.q.trim() || f.kind || f.status || (f.format && formatApplies(f)) || f.rating || f.year || f.liked);

function row(e) {
  const [y, m, d] = e.watchedOn.split('-').map(Number);
  const a = e.work;
  return h('li', null,
    h('a', { class: 'diary-row', href: href('entryDetail', { entryId: e.id }) },
      h('span', { class: 'day' }, h('b', null, String(d)), h('small', null, weekday.format(new Date(y, m - 1, d)))),
      cover(a, { className: 'cover cover-sm' }),
      h('span', { class: 'diary-main' },
        h('strong', { class: 'diary-title' }, a ? displayTitle(a) : `Judul ${e.titleId}`),
        a && a.kind !== 'anime' ? h('small', { class: 'diary-kind' }, KIND_LABEL[a.kind]) : null,
        h('span', { class: 'diary-meta' },
          e.rating != null ? score(e.rating) : null,
          e.liked ? heart() : null,
          e.rewatch ? h('span', { role: 'img', 'aria-label': 'Tonton ulang' }, icon('rewatch')) : null,
          e.review ? h('span', { role: 'img', 'aria-label': 'Ada review' }, icon('review')) : null,
          e.status !== 'completed' ? h('span', { class: 'tag' }, STATUS_LABEL[e.status]) : null))));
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

/** Open the diary filtered to one watch year, and kind if chosen (from Statistik). */
export function diaryForYear(year, kind = '') {
  Object.assign(state.filter, { q: '', kind: kind || '', status: '', format: '', rating: '', year: String(year), liked: false });
  state.pages = 1;
  state.scrollY = 0;
}

export function diaryView() {
  const f = state.filter;
  const q = h('input', { id: 'd-q', class: 'input search-input', type: 'search', placeholder: 'Cari judul', 'aria-label': 'Cari judul di diary', value: f.q, autocomplete: 'off' });
  const status = h('select', { id: 'd-status', class: 'input', 'aria-label': 'Status' },
    h('option', { value: '' }, 'Semua status'), Object.entries(STATUS_LABEL).map(([v, l]) => h('option', { value: v }, l)));
  const kind = h('select', { id: 'd-kind', class: 'input', 'aria-label': 'Jenis' }, h('option', { value: '' }, 'Semua jenis'));
  const format = h('select', { id: 'd-format', class: 'input', 'aria-label': 'Format anime' }, h('option', { value: '' }, 'Semua format anime'));
  const rating = h('select', { id: 'd-rating', class: 'input', 'aria-label': 'Rating' }, RATING_MIN.map(([v, l]) => h('option', { value: v }, l)));
  const year = h('select', { id: 'd-year', class: 'input', 'aria-label': 'Tahun tonton' }, h('option', { value: '' }, 'Semua tahun'));
  const liked = h('input', { id: 'd-liked', type: 'checkbox', checked: f.liked });
  const reset = h('button', { type: 'button', class: 'link-btn', hidden: true }, 'Hapus filter');
  const activeCount = () => [f.kind, f.status, formatApplies(f) && f.format, f.rating, f.year, f.liked].filter(Boolean).length;
  const toggle = h('button', { type: 'button', class: 'filter-toggle', 'aria-expanded': 'false', 'aria-controls': 'd-panel' }, icon('filter'), h('span', null, 'Filter'));
  const panel = h('div', { class: 'filter-panel', id: 'd-panel', hidden: true }, kind, status, format, rating, year,
    h('div', { class: 'filter-foot' }, h('label', { class: 'check' }, liked, h('span', null, 'Disukai')), reset));
  toggle.addEventListener('click', () => { const open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); });
  status.value = f.status; rating.value = f.rating;

  const summary = h('p', { class: 'diary-summary', role: 'status' });
  const syncToggle = () => { const n = activeCount(); toggle.lastChild.textContent = n ? `Filter · ${n}` : 'Filter'; };
  const list = h('div', { class: 'diary' });
  const more = h('button', { class: 'btn btn-ghost more', type: 'button', hidden: true }, 'Muat lagi');
  const sentinel = h('div', { class: 'sentinel', 'aria-hidden': 'true' });

  async function render() {
    format.hidden = !formatApplies(f) || format.options.length < 2;
    reset.hidden = !isFiltered(f);
    syncToggle();
    const res = await entries.listDiary({ page: 1, limit: PAGE * state.pages, filter: toQuery(f) });
    const items = res.items;
    const total = (await entries.counts()).entries;
    if (!total) {
      mount(list, h('section', { class: 'empty' },
        h('h2', null, 'Belum ada catatan'),
        h('a', { class: 'btn', href: href('search') }, icon('search'), 'Cari judul')));
      summary.textContent = ''; more.hidden = true;
      return;
    }
    if (!items.length) {
      mount(list, h('p', { class: 'msg' }, 'Tidak ada yang cocok.'));
    } else {
      // Build and show the first screenful now, the rest on the next frame: typing in the filter
      // stays responsive with 5.000 catatan (desain 06 target < 100 ms per ketikan).
      const token = ++renderSeq;
      const lists = [];
      const sections = groupByMonth(items).map(g => {
        const ul = h('ul', { class: 'diary-list' });
        lists.push([ul, g.items]);
        return h('section', { class: 'month' }, h('h2', { class: 'month-title' }, formatMonth(g.ym), h('span', null, `${g.items.length}`)), ul);
      });
      let budget = FIRST_ROWS;
      const rest = [];
      for (const [ul, its] of lists) {
        const now = its.slice(0, Math.max(0, budget));
        ul.append(...now.map(row));
        budget -= now.length;
        if (now.length < its.length) rest.push([ul, its.slice(now.length)]);
      }
      const visible = sections.filter((_, i) => lists[i][0].childElementCount > 0);
      mount(list, visible);
      if (rest.length) requestAnimationFrame(() => setTimeout(() => {
        if (token !== renderSeq) return;
        for (const [ul, its] of rest) ul.append(...its.map(row));
        list.append(...sections.filter(s => !visible.includes(s)));
      }, 0));
    }
    summary.textContent = isFiltered(f) ? `${res.total} dari ${total}` : '';
    more.hidden = items.length >= res.total;
  }

  let t = null;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.q = q.value; state.pages = 1; render(); }, 150); });
  for (const [el, key] of [[kind, 'kind'], [status, 'status'], [format, 'format'], [rating, 'rating'], [year, 'year']]) {
    el.addEventListener('change', () => { f[key] = el.value; state.pages = 1; render(); });
  }
  liked.addEventListener('change', () => { f.liked = liked.checked; state.pages = 1; render(); });
  reset.addEventListener('click', () => {
    Object.assign(f, { q: '', kind: '', status: '', format: '', rating: '', year: '', liked: false });
    q.value = ''; kind.value = ''; status.value = ''; format.value = ''; rating.value = ''; year.value = ''; liked.checked = false;
    state.pages = 1; render();
  });
  const loadMore = () => { state.pages += 1; render(); };
  more.addEventListener('click', loadMore);
  list.addEventListener('click', () => { state.scrollY = scrollY; });

  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !more.hidden) loadMore(); }, { rootMargin: '600px' });
  io.observe(sentinel);

  const root = h('div', null,
    reminderBanner(),
    h('div', { class: 'filters' }, h('div', { class: 'filter-head' }, q, toggle), panel),
    summary, list, more, sentinel);

  entries.watchedYears().then(ys => {
    year.append(...ys.map(y => h('option', { value: String(y) }, String(y))));
    year.value = f.year;
  });
  entries.watchedFormats().then(fs => {
    format.append(...fs.map(v => h('option', { value: v }, FORMAT_LABEL[v] || v)));
    format.value = f.format;
    format.hidden = !formatApplies(f) || fs.length === 0;
  });
  entries.watchedKinds().then(ks => {
    kind.append(...ks.map(k => h('option', { value: k }, KIND_LABEL[k])));
    kind.value = f.kind;
    kind.hidden = ks.length < 2 && !f.kind;   // one kind only: nothing to choose
  });
  const off = entries.onChange(render);
  render().then(() => { if (state.scrollY) requestAnimationFrame(() => scrollTo(0, state.scrollY)); });
  new MutationObserver((_, obs) => { if (!root.isConnected) { io.disconnect(); off(); clearTimeout(t); obs.disconnect(); } })
    .observe(document.body, { childList: true, subtree: true });
  return { title: 'Diary', body: root };
}
