// Statistik: totals, rating distribution, per year (or per month of one year), top genres, status (F13).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { formatRating } from '../logic/rules.js';
import { STATUS_LABEL } from './ui.js';
import { diaryForYear } from './diary.js';
import { KIND_LABEL, TITLE_KINDS } from '../logic/titles.js';

const MONTHS = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(new Date(2026, i, 1)));
const nf = new Intl.NumberFormat('id-ID');
const state = { year: '', kind: '' };

const pct = (n, max) => (max ? `${Math.max(n ? 2 : 0, (n / max) * 100)}%` : '0%');
const avgText = a => (a == null ? '' : `rata-rata ${formatRating(a)}`);

function figure(value, label) {
  return h('div', { class: 'st-fig' }, h('b', null, value), h('span', null, label));
}

/** Vertical columns 1–10. The fullest bucket is lit (lamp colour). */
function histogram(buckets, rated) {
  const max = Math.max(...buckets.map(b => b.count));
  return h('ol', { class: 'st-hist', 'aria-label': `Distribusi rating, ${rated} catatan berating` },
    buckets.map(b => h('li', { class: ['st-col', b.count && b.count === max && 'is-top'], 'aria-label': `Rating ${b.bucket}${b.bucket < 10 ? ` sampai ${b.bucket},9` : ''}: ${b.count} catatan` },
      h('span', { class: 'st-col-n', 'aria-hidden': 'true' }, b.count ? nf.format(b.count) : ''),
      h('span', { class: 'st-col-bar', 'aria-hidden': 'true', style: { '--h': pct(b.count, max) } }),
      h('span', { class: 'st-col-label', 'aria-hidden': 'true' }, String(b.bucket)))));
}

/** Horizontal bars: label, bar, count + average. `link` makes the label open something. */
function bars(rows, { label, link } = {}) {
  const max = Math.max(1, ...rows.map(r => r.count));
  return h('ol', { class: 'st-bars' }, rows.map(r => {
    const name = label(r);
    const body = [
      h('span', { class: 'st-bar-name' }, name),
      h('span', { class: 'st-bar-track', 'aria-hidden': 'true' }, h('span', { class: 'st-bar-fill', style: { '--w': pct(r.count, max) } })),
      h('span', { class: 'st-bar-n' }, nf.format(r.count), r.average != null ? h('small', null, formatRating(r.average)) : null),
    ];
    const aria = `${name}: ${r.count} catatan${r.average != null ? `, ${avgText(r.average)}` : ''}`;
    return h('li', { class: ['st-bar', !r.count && 'is-empty'] },
      link && r.count ? h('a', { class: 'st-bar-row', href: href('diary'), 'aria-label': `${aria}. Buka di Diary`, onclick: () => link(r) }, body)
        : h('div', { class: 'st-bar-row', 'aria-label': aria, role: 'group' }, body));
  }));
}

function section(title, note, ...content) {
  return h('section', { class: 'st-sec' },
    h('h2', { class: 'set-title st-title' }, title, note ? h('span', null, note) : null), content);
}

export function statsView() {
  const year = h('select', { id: 'st-year', class: 'input st-year', 'aria-label': 'Tahun tonton' }, h('option', { value: '' }, 'Semua tahun'));
  const out = h('div', { class: 'st-body', 'aria-live': 'polite' });
  const kind = h('select', { id: 'st-kind', class: 'input st-year', 'aria-label': 'Jenis', hidden: true }, h('option', { value: '' }, 'Semua jenis'));
  const body = h('div', { class: 'stats' }, h('div', { class: 'st-head' }, kind, year), out);

  async function render() {
    const y = state.year ? Number(state.year) : null;
    const s = await entries.stats({ year: y, kind: state.kind || null });
    const kindsHere = TITLE_KINDS.filter(k => s.byKind[k]);
    if (!y && !state.kind && !s.total) {
      year.hidden = true;
      mount(out, h('section', { class: 'empty' },
        h('h2', null, 'Belum ada yang dihitung'),
        h('p', null, 'Statistik muncul setelah ada catatan pertama.'),
        h('a', { class: 'btn', href: href('search') }, icon('search'), 'Cari judul')));
      return;
    }
    year.hidden = false;
    const periodTitle = y ? `Per bulan ${y}` : 'Per tahun';
    mount(out,
      h('div', { class: 'st-figs' },
        figure(nf.format(s.total), 'catatan'),
        figure(nf.format(s.titles), 'judul'),
        figure(s.average == null ? '–' : formatRating(s.average), 'rata-rata rating'),
        figure(nf.format(s.liked), 'disukai')),
      !state.kind && kindsHere.length > 1 ? section('Per jenis', 'catatan',
        bars(kindsHere.map(k => ({ key: k, count: s.byKind[k], average: null })), { label: r => KIND_LABEL[r.key] })) : null,
      section('Distribusi rating', s.rated ? `${nf.format(s.rated)} berating` : null,
        s.rated ? histogram(s.ratingHistogram, s.rated) : h('p', { class: 'set-note' }, 'Belum ada catatan berating.')),
      section(periodTitle, 'catatan · rata-rata',
        bars(s.perPeriod, y
          ? { label: r => MONTHS[r.key - 1] }
          : { label: r => String(r.key), link: r => diaryForYear(r.key, state.kind) })),
      section('Genre teratas', 'catatan · rata-rata',
        s.topGenres.length ? bars(s.topGenres, { label: r => r.genre }) : h('p', { class: 'set-note' }, 'Data genre belum ada.')),
      section('Status', null,
        h('dl', { class: 'set-list' }, Object.entries(STATUS_LABEL).map(([k, l]) =>
          h('div', { class: 'set-row' }, h('dt', null, l), h('dd', null, nf.format(s.status[k])))),
          h('div', { class: 'set-row' }, h('dt', null, 'Tonton ulang'), h('dd', null, nf.format(s.rewatch))))));
  }

  entries.watchedYears().then(ys => {
    year.append(...ys.map(v => h('option', { value: String(v) }, String(v))));
    if (state.year && !ys.includes(Number(state.year))) state.year = '';
    year.value = state.year;
    render();
  });
  entries.watchedKinds().then(ks => {
    kind.append(...ks.map(k => h('option', { value: k }, KIND_LABEL[k])));
    if (state.kind && !ks.includes(state.kind)) state.kind = '';
    kind.value = state.kind;
    kind.hidden = ks.length < 2;
  });
  year.addEventListener('change', () => { state.year = year.value; render(); });
  kind.addEventListener('change', () => { state.kind = kind.value; render(); });
  const off = entries.onChange(() => { if (body.isConnected) render(); else off(); });

  return { title: 'Statistik', body };
}
