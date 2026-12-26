// Lists (F12, Langkah 11): the lists page and the list editor. A list is ranked (podium 1-2-3) or plain.
// Order changes by dragging the grip (pointer events, works with touch) or with the ↑ ↓ buttons.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as rankings from '../rankings.js';
import * as entries from '../entries.js';
import { KINDS, KIND_LABEL, LIST_TITLE_MAX, LIST_MAX, moveItem } from '../logic/ranking.js';
import { cover } from './cover.js';
import { score, toast, confirmDialog } from './ui.js';
import { listBlogSection } from './blog.js';
import { listState } from '../blog.js';
import { logError } from '../errorlog.js';
import { displayTitle, isTitleId, KIND_LABEL as TITLE_KIND_LABEL, TITLE_KINDS } from '../logic/titles.js';

const titleOf = a => (a ? displayTitle(a) : 'Judul');

// ---------- list ----------

export function rankingsView() {
  const out = h('div', { class: 'rk-list' }, h('p', { class: 'msg' }, 'Memuat…'));
  const newBtn = kind => h('button', { class: kind === 'ranked' ? 'btn' : 'btn btn-ghost', type: 'button', onclick: async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      const r = await rankings.create({ kind });
      location.hash = href('ranking', { rankingId: r.id });
    } catch (err) { logError(err, { where: 'rankings.create' }); toast(err.message); ev.currentTarget.disabled = false; }
  } }, icon('plus'), kind === 'ranked' ? 'Buat list berperingkat' : 'Buat list biasa');
  const body = h('div', { class: 'rankings' },
    h('div', { class: 'rk-new' }, newBtn('ranked'), newBtn('plain')),
    out);

  async function render() {
    const [list, can] = await Promise.all([rankings.list(), entries.rankCandidates()]);
    if (!list.length) {
      mount(out, h('section', { class: 'empty' },
        h('h2', null, 'Belum ada list'),
        h('p', null, can.length
          ? 'Kumpulkan judul dari koleksimu jadi list, dengan peringkat juara atau tanpa, lalu bagikan ke Story.'
          : 'List disusun dari judul di koleksimu. Catat sesuatu dulu.'),
        can.length ? null : h('a', { class: 'btn', href: href('search') }, icon('search'), 'Cari anime')));
      return;
    }
    const animeOf = await Promise.all(list.map(r => Promise.all(r.items.slice(0, 5).map(id => entries.getTitle(id)))));
    mount(out, h('ul', { class: 'rk-cards' }, list.map((r, i) =>
      h('li', null, h('a', { class: 'rk-card', href: href('ranking', { rankingId: r.id }) },
        h('span', { class: 'rk-strip', 'aria-hidden': 'true' },
          animeOf[i].length ? animeOf[i].map(a => cover(a, { className: 'cover cover-sm' })) : h('span', { class: 'rk-strip-empty' }, 'Kosong')),
        h('span', { class: 'rk-card-main' },
          h('strong', null, r.title),
          h('span', { class: 'rk-card-meta' }, `${KIND_LABEL[r.kind]} · ${r.items.length} judul`)))))));
  }
  render().catch(err => { logError(err, { where: 'rankings.list' }); mount(out, h('p', { class: 'msg msg-error' }, err.message)); });
  const off = rankings.onChange(() => { if (body.isConnected) render(); else off(); });
  return { title: 'List', body };
}

// ---------- picker ----------

/** Dialog listing collection titles not yet in the list. Resolves with a titleId or null. */
function pickAnime(exclude) {
  return new Promise(resolve => {
    const q = h('input', { class: 'input search-input', type: 'search', placeholder: 'Cari di koleksi', 'aria-label': 'Cari judul di koleksi', autocomplete: 'off' });
    const list = h('ul', { class: 'rk-pick-list' });
    const kind = h('select', { class: 'input rk-pick-kind', 'aria-label': 'Jenis', hidden: true }, h('option', { value: '' }, 'Semua jenis'));
    const dlg = h('dialog', { class: 'dialog rk-pick', 'aria-label': 'Pilih judul' },
      h('div', { class: 'rk-pick-head' }, h('h2', null, 'Pilih judul'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Tutup', onclick: () => dlg.close() }, icon('close'))),
      h('div', { class: 'rk-pick-filters' }, q, kind), list);
    let all = [];
    const draw = () => {
      const term = q.value.trim().toLowerCase();
      const rows = all.filter(c => !exclude.has(c.titleId) && (!kind.value || c.work.kind === kind.value) && (!term || [displayTitle(c.work), c.work.title.english, c.work.title.native].filter(Boolean).join(' ').toLowerCase().includes(term)));
      mount(list, rows.length ? rows.slice(0, 200).map(c => h('li', null,
        h('button', { class: 'rk-pick-row', type: 'button', onclick: () => { dlg.returnValue = c.titleId; dlg.close(); } },
          cover(c.work, { className: 'cover cover-sm' }),
          h('span', { class: 'rk-pick-title' }, titleOf(c.work), c.work.year ? h('small', null, String(c.work.year)) : null),
          score(c.rating))))
        : h('li', { class: 'msg' }, all.length ? 'Tidak ada yang cocok.' : 'Semua judul di koleksi sudah masuk.'));
    };
    q.addEventListener('input', draw);
    kind.addEventListener('change', draw);
    dlg.addEventListener('close', () => { const v = dlg.returnValue; resolve(isTitleId(v) ? v : null); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
    entries.rankCandidates().then(c => {
      all = c;
      const present = TITLE_KINDS.filter(k => c.some(x => x.work.kind === k));
      kind.append(...present.map(k => h('option', { value: k }, TITLE_KIND_LABEL[k])));
      kind.hidden = present.length < 2;
      draw();
    });
  });
}

// ---------- editor ----------

export function rankingView({ rankingId }) {
  const body = h('div', { class: 'ranking' }, h('p', { class: 'msg' }, 'Memuat…'));
  let rec = null;
  let animeById = new Map();
  let sourceById = new Map();   // titleId → its latest entry: { rating, entryId }
  let blogBlock = null;
  let saving = Promise.resolve();

  const titleIn = h('input', { id: 'rk-title', class: 'input rk-title-input', maxlength: LIST_TITLE_MAX, 'aria-label': 'Judul list', autocomplete: 'off' });
  const kinds = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Jenis list' },
    KINDS.map(k => h('label', null,
      h('input', { type: 'radio', name: 'rk-kind', value: k }), h('span', null, KIND_LABEL[k]))));
  const podium = h('div', { class: 'rk-podium', 'aria-hidden': 'true' });
  const slots = h('ol', { class: 'rk-slots', 'aria-label': 'Urutan' });
  const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const storyBtn = h('a', { class: 'btn btn-wide' }, icon('share'), 'Kartu Story');
  const delBtn = h('button', { class: 'link-btn rk-delete', type: 'button' }, icon('trash'), 'Hapus list');

  /** Save a change; the UI updates first, writes are chained so they land in order. */
  function commit(patch, announce) {
    Object.assign(rec, patch);
    draw();
    if (announce) live.textContent = announce;
    const snapshot = { ...patch };
    saving = saving.then(() => rankings.save(rankingId, snapshot)).catch(err => {
      logError(err, { where: 'rankings.save' });
      toast(`Gagal menyimpan: ${err.message}`);
    });
    return saving;
  }

  function podiumBlock(pos) {
    const id = rec.items[pos - 1];
    const a = id != null ? animeById.get(id) : null;
    return h('div', { class: `rk-step rk-step-${pos}` },
      a ? cover(a, { size: 'large', className: 'cover rk-pod-cover' }) : h('div', { class: 'cover rk-pod-cover rk-pod-empty' }),
      h('span', { class: 'rk-pod-title' }, a ? titleOf(a) : '—'),
      h('span', { class: 'rk-block' }, h('b', null, String(pos))));
  }

  function slotRow(id, i) {
    const a = animeById.get(id);
    const n = rec.items.length;
    const btn = (label, ic, onclick, disabled) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, disabled, onclick }, icon(ic));
    const ranked = rec.kind === 'ranked';
    const li = h('li', { class: ['rk-slot', ranked && i < 3 && `rk-top rk-top-${i + 1}`], dataset: { id } },
      h('button', { class: 'rk-grip', type: 'button', 'aria-label': `Seret untuk memindah ${titleOf(a)}`, tabindex: '-1' }, icon('grip')),
      h('b', { class: 'rk-pos' }, ranked ? String(i + 1) : ''),
      cover(a, { className: 'cover cover-sm' }),
      h('span', { class: 'rk-slot-main' },
        h('a', { class: 'rk-slot-title', href: href('title', { titleId: id }) }, titleOf(a)),
        sourceById.has(id) ? score(sourceById.get(id).rating) : h('span', { class: 'rk-slot-note' }, 'Tidak ada di koleksi')),
      h('span', { class: 'rk-slot-actions' },
        btn(`Naikkan ${titleOf(a)}`, 'up', () => move(i, i - 1), i === 0),
        btn(`Turunkan ${titleOf(a)}`, 'down', () => move(i, i + 1), i === n - 1),
        btn(`Keluarkan ${titleOf(a)}`, 'close', () => {
          commit({ items: rec.items.filter(x => x !== id) }, `${titleOf(a)} dikeluarkan.`);
        })));
    li.querySelector('.rk-grip').addEventListener('pointerdown', ev => startDrag(ev, li));
    return li;
  }

  const where = i => (rec.kind === 'ranked' ? `posisi ${i + 1}` : `urutan ${i + 1}`);

  function move(from, to) {
    if (to < 0 || to >= rec.items.length || from === to) return;
    const a = animeById.get(rec.items[from]);
    commit({ items: moveItem(rec.items, from, to) }, `${titleOf(a)} sekarang di ${where(to)}.`);
    requestAnimationFrame(() => slots.children[to]?.querySelector(to < from ? '[aria-label^="Naikkan"]' : '[aria-label^="Turunkan"]')?.focus());
  }

  // Drag: the row follows the pointer; it is moved in the DOM when it passes a neighbour's middle.
  function startDrag(ev, li) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const grip = ev.currentTarget;
    grip.setPointerCapture(ev.pointerId);
    li.classList.add('is-dragging');
    let lastY = ev.clientY;
    let offset = 0;
    const onMove = e => {
      offset += e.clientY - lastY;
      lastY = e.clientY;
      const prev = li.previousElementSibling;
      const next = li.nextElementSibling?.dataset.id ? li.nextElementSibling : null;   // never past the Tambah row
      const r = li.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      if (prev && mid < prev.getBoundingClientRect().top + prev.offsetHeight / 2) {
        const before = li.getBoundingClientRect().top; slots.insertBefore(li, prev); offset -= li.getBoundingClientRect().top - before;
      } else if (next && mid > next.getBoundingClientRect().top + next.offsetHeight / 2) {
        const before = li.getBoundingClientRect().top; slots.insertBefore(next, li); offset -= li.getBoundingClientRect().top - before;
      }
      li.style.transform = `translateY(${offset}px)`;
      if (e.clientY < 80) scrollBy(0, -12); else if (e.clientY > innerHeight - 120) scrollBy(0, 12);
    };
    const onUp = () => {
      grip.removeEventListener('pointermove', onMove);
      grip.removeEventListener('pointerup', onUp);
      grip.removeEventListener('pointercancel', onUp);
      li.classList.remove('is-dragging');
      li.style.transform = '';
      const order = [...slots.querySelectorAll('.rk-slot[data-id]')].map(x => x.dataset.id);
      const from = rec.items.indexOf(li.dataset.id);
      const to = order.indexOf(li.dataset.id);
      if (from !== to) commit({ items: order }, `${titleOf(animeById.get(li.dataset.id))} sekarang di ${where(to)}.`);
      else draw();
    };
    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', onUp);
    grip.addEventListener('pointercancel', onUp);
  }

  async function add() {
    const id = await pickAnime(new Set(rec.items));
    if (id == null) return;
    if (!animeById.has(id)) animeById.set(id, await entries.getTitle(id));
    await commit({ items: [...rec.items, id] }, `${titleOf(animeById.get(id))} masuk di ${where(rec.items.length)}.`);
  }

  function draw() {
    const ranked = rec.kind === 'ranked';
    for (const input of kinds.querySelectorAll('input')) input.checked = input.value === rec.kind;
    podium.hidden = !ranked;
    if (ranked) mount(podium, podiumBlock(2), podiumBlock(1), podiumBlock(3));
    slots.classList.toggle('rk-plain', !ranked);
    const rows = rec.items.map(slotRow);
    if (rec.items.length < LIST_MAX) {
      rows.push(h('li', { class: 'rk-slot rk-slot-add' },
        h('b', { class: 'rk-pos' }, ranked ? String(rec.items.length + 1) : ''),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: add }, icon('plus'), 'Tambah judul'),
        h('span', { class: 'rk-slot-note' }, `${rec.items.length} judul`)));
    }
    mount(slots, rows);
    storyBtn.toggleAttribute('aria-disabled', !rec.items.length);
    storyBtn.href = rec.items.length ? href('rankingStory', { rankingId }) : '#';
    storyBtn.onclick = rec.items.length ? null : (e) => { e.preventDefault(); toast('Tambahkan judul dulu.'); };
    blogBlock?.update();
  }

  let titleTimer = null;
  titleIn.addEventListener('input', () => {
    clearTimeout(titleTimer);
    titleTimer = setTimeout(saveTitle, 400);
  });
  function saveTitle() {
    clearTimeout(titleTimer);
    const t = titleIn.value.replace(/\s+/g, ' ').trim();
    if (t && t !== rec.title) commit({ title: t });
  }
  titleIn.addEventListener('blur', () => { if (!titleIn.value.trim()) titleIn.value = rec.title; });

  // Switching kind never removes anime: a ranked list keeps its order as ranks.
  kinds.addEventListener('change', ev => {
    const kind = ev.target.value;
    if (kind !== rec.kind) commit({ kind }, kind === 'ranked' ? 'List sekarang berperingkat.' : 'List sekarang tanpa peringkat.');
  });

  delBtn.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Hapus list ini?', text: `"${rec.title}" akan dihapus. Catatan dan judul di koleksi tidak ikut terhapus.${listState(rankingId) ? ' Data List ini ada di blog dan tetap publik. Tarik dulu dari blog bila tidak ingin begitu.' : ''}`, confirmLabel: 'Hapus', danger: true }))) return;
    try {
      await saving;
      const { undo } = await rankings.remove(rankingId);
      location.hash = href('rankings');
      toast('List dihapus.', { actionLabel: 'Urungkan', onAction: async () => { const r = await undo(); location.hash = href('ranking', { rankingId: r.id }); } });
    } catch (err) { logError(err, { where: 'rankings.remove' }); toast(err.message); }
  });

  Promise.all([rankings.get(rankingId), entries.rankCandidates()]).then(async ([r, can]) => {
    rec = { ...r, items: [...r.items] };
    sourceById = new Map(can.map(c => [c.titleId, c]));
    animeById = new Map(await Promise.all(rec.items.map(async id => [id, await entries.getTitle(id)])));
    titleIn.value = rec.title;
    blogBlock = listBlogSection(() => ({ list: rec, titleById: animeById, sourceById }), saveTitle);
    mount(body,
      h('div', { class: 'rk-head' },
        h('label', { class: 'field-label', for: 'rk-title' }, 'Judul'), titleIn,
        kinds),
      podium,
      h('section', { class: 'rk-order' },
        h('h2', { class: 'set-title' }, 'Urutan'),
        h('p', { class: 'set-note' }, 'Seret ⠿ atau pakai ↑ ↓ untuk mengubah urutan. Jumlah judul bebas. Tersimpan otomatis.'),
        slots, live),
      h('div', { class: 'editor-actions' }, storyBtn, delBtn),
      blogBlock.el);
    draw();
  }).catch(err => mount(body, h('section', { class: 'empty' },
    h('h2', null, 'List tidak ditemukan'), h('p', null, err.message),
    h('a', { class: 'btn', href: href('rankings') }, 'Ke List'))));

  return { title: 'List', back: true, body };
}
