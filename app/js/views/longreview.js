// #/catatan/<id>/ulasan: long review editor (Langkah 06). Autosaves 800 ms after typing stops (R10).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import * as longReviews from '../longreviews.js';
import { cover } from './cover.js';
import { ratingInput, toast } from './ui.js';
import { plan } from '../slides.js';
import {
  HOOK_MAX, QUOTE_MAX_LONG, SECTION_TITLE_MAX, SECTION_BODY_MAX, SECTIONS_MAX, SLIDES_MAX, DEFAULT_TITLES,
  validateLongReview,
} from '../logic/longreview.js';

const SAVE_DELAY = 800;
let seq = 0;
const newSectionId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;

function blankReview() {
  return { hook: '', pullQuote: '', theme: 'cover', sections: DEFAULT_TITLES.map(title => ({ id: newSectionId(), title, body: '', rating: null, spoiler: false })) };
}

export function longReviewView({ entryId }) {
  const body = h('div', { class: 'lr' }, h('p', { class: 'msg' }, 'Memuat…'));

  Promise.all([entries.get(entryId), longReviews.get(entryId)]).then(([entry, stored]) => {
    const state = stored ? structuredClone(stored) : blankReview();
    let timer = null;
    let saving = Promise.resolve();
    let dirty = false;

    const status = h('p', { class: 'lr-status', role: 'status' });
    const slideInfo = h('span', { class: 'lr-count' });
    const list = h('div', { class: 'lr-sections' });
    const addBtn = h('button', { class: 'link-btn', type: 'button' }, icon('plus'), 'Tambah bagian');

    const hook = h('input', { id: 'lr-hook', class: 'input', maxlength: HOOK_MAX, placeholder: 'Satu kalimat yang bikin orang lanjut menggeser', value: state.hook });
    const quote = h('textarea', { id: 'lr-quote', class: 'input textarea', rows: 2, maxlength: QUOTE_MAX_LONG, placeholder: 'Kalimat favoritmu, jadi slide besar' });
    quote.value = state.pullQuote;

    async function save() {
      timer = null;
      if (!dirty) return;
      dirty = false;
      status.textContent = 'Menyimpan…';
      saving = saving.then(async () => {
        try {
          await longReviews.save(entryId, state);
          status.textContent = 'Tersimpan';
          status.classList.remove('msg-error');
          const slides = await plan(validateLongReview(state));
          slideInfo.textContent = `${slides.length} slide`;
          slideInfo.classList.toggle('is-over', slides.length > SLIDES_MAX);
          if (slides.length > SLIDES_MAX) slideInfo.textContent = `${slides.length} slide · maks ${SLIDES_MAX}`;
        } catch (err) {
          status.textContent = `Belum tersimpan: ${err.message}`;
          status.classList.add('msg-error');
          dirty = true;
        }
      });
      return saving;
    }
    const schedule = () => { dirty = true; status.textContent = ''; clearTimeout(timer); timer = setTimeout(save, SAVE_DELAY); };
    const flush = () => { clearTimeout(timer); return save(); };

    hook.addEventListener('input', () => { state.hook = hook.value; schedule(); });
    quote.addEventListener('input', () => { state.pullQuote = quote.value; schedule(); });

    function sectionEl(s, i) {
      const title = h('input', { class: 'input lr-title', maxlength: SECTION_TITLE_MAX, value: s.title, placeholder: 'Judul bagian', 'aria-label': `Judul bagian ${i + 1}`, list: 'lr-titles' });
      title.addEventListener('input', () => { s.title = title.value; schedule(); });
      const text = h('textarea', { class: 'input textarea lr-body', rows: 7, maxlength: SECTION_BODY_MAX, placeholder: 'Tulis di sini. Pisahkan paragraf dengan baris kosong.', 'aria-label': `Isi bagian ${s.title || i + 1}` });
      text.value = s.body;
      text.addEventListener('input', () => { s.body = text.value; schedule(); });
      const rating = ratingInput({ value: s.rating, id: `lr-r-${s.id}`, onChange: v => { s.rating = v; schedule(); } });
      const spoiler = h('input', { type: 'checkbox', checked: s.spoiler });
      spoiler.addEventListener('change', () => { s.spoiler = spoiler.checked; schedule(); });

      const move = (d) => {
        const j = i + d;
        if (j < 0 || j >= state.sections.length) return;
        [state.sections[i], state.sections[j]] = [state.sections[j], state.sections[i]];
        renderList(); schedule();
      };
      const remove = () => {
        const [gone] = state.sections.splice(i, 1);
        renderList(); schedule();
        toast('Bagian dihapus.', { actionLabel: 'Urungkan', onAction: () => { state.sections.splice(Math.min(i, state.sections.length), 0, gone); renderList(); schedule(); } });
      };
      const n = state.sections.length;
      return h('section', { class: 'lr-section', 'aria-label': s.title || `Bagian ${i + 1}` },
        h('div', { class: 'lr-section-head' },
          h('span', { class: 'lr-num' }, String(i + 1).padStart(2, '0')),
          title,
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Naikkan', disabled: i === 0, onclick: () => move(-1) }, icon('up')),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Turunkan', disabled: i === n - 1, onclick: () => move(1) }, icon('down')),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Hapus bagian', onclick: remove }, icon('trash'))),
        text,
        h('details', { class: 'lr-aspect', open: s.rating != null },
          h('summary', null, 'Rating aspek'),
          rating.el),
        h('label', { class: 'check' }, spoiler, h('span', null, 'Spoiler')));
    }

    function renderList() {
      mount(list, state.sections.map(sectionEl));
      addBtn.disabled = state.sections.length >= SECTIONS_MAX;
    }
    addBtn.addEventListener('click', () => {
      if (state.sections.length >= SECTIONS_MAX) return;
      state.sections.push({ id: newSectionId(), title: '', body: '', rating: null, spoiler: false });
      renderList(); schedule();
      list.lastElementChild?.querySelector('.lr-title')?.focus();
    });

    const toSlides = h('a', { class: 'btn btn-wide', href: href('slides', { entryId }) }, icon('slides'), 'Lihat slide');
    toSlides.addEventListener('click', async (ev) => {
      if (!dirty && !timer) return;
      ev.preventDefault();
      await flush();
      location.hash = href('slides', { entryId });
    });

    const a = entry.anime;
    mount(body,
      h('div', { class: 'lr-anime' },
        cover(a, { size: 'medium', className: 'cover cover-sm' }),
        h('div', null, h('h2', null, a.title.romaji), h('p', { class: 'muted' }, 'Ulasan panjang · carousel TikTok'))),
      h('datalist', { id: 'lr-titles' }, DEFAULT_TITLES.map(t => h('option', { value: t }))),
      h('div', { class: 'field' }, h('label', { for: 'lr-hook', class: 'field-label' }, 'Pembuka'), hook),
      list,
      addBtn,
      h('div', { class: 'field' }, h('label', { for: 'lr-quote', class: 'field-label' }, 'Kutipan'), quote),
      h('div', { class: 'lr-foot' }, status, slideInfo),
      h('div', { class: 'editor-actions' }, toSlides));
    renderList();
    if (stored) plan(validateLongReview(state)).then(s => { slideInfo.textContent = `${s.length} slide`; }).catch(() => {});

    // Save what is pending when the user leaves the view or the page.
    const onHide = () => { if (dirty) flush(); };
    window.addEventListener('pagehide', onHide);
    new MutationObserver((_, obs) => {
      if (!body.isConnected) { onHide(); window.removeEventListener('pagehide', onHide); obs.disconnect(); }
    }).observe(document.body, { childList: true, subtree: true });
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Catatan tidak ada'), h('p', null, err.message), h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));

  return { title: 'Ulasan panjang', back: true, body };
}
