// #/catatan/<id>/ulasan/slide: carousel preview, image size, theme, Bagikan / Unduh semua (Langkah 06).
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import * as longReviews from '../longreviews.js';
import { ErrorCode } from '../errors.js';
import { plan, renderAll } from '../slides.js';
import { THEMES } from '../storycard.js';
import { canShareFiles, shareFile, downloadAll } from '../share.js';
import { validateLongReview, SLIDES_MAX, isShareable, FORMATS, SLIDE_W, formatOf } from '../logic/longreview.js';
import { toast } from './ui.js';
import { displayTitle } from '../logic/titles.js';

const THEME_LABEL = { cover: 'Warna cover', dark: 'Gelap', light: 'Terang' };
const FORMAT_LABEL = { '9:16': '9:16 (vertikal)', '3:4': '3:4 (1080×1440)' };

export function slidesView({ entryId }) {
  const body = h('div', { class: 'slides' }, h('p', { class: 'msg' }, 'Memuat…'));

  Promise.all([entries.get(entryId), longReviews.get(entryId)]).then(async ([entry, stored]) => {
    if (!stored) {
      mount(body, h('section', { class: 'empty' },
        h('h2', null, 'Belum ada ulasan panjang'),
        h('a', { class: 'btn', href: href('longReview', { entryId }) }, 'Mulai menulis')));
      return;
    }
    const review = validateLongReview(stored);
    let theme = review.theme;
    let files = null;    // prepared ahead so Bagikan can call share() synchronously in the click
    let urls = [];
    let busy = 0;

    const strip = h('div', { class: 'slides-strip', tabindex: '0', 'aria-label': 'Pratinjau slide, geser ke samping' });
    const status = h('p', { class: 'msg', role: 'status' });
    const shareBtn = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('share'), 'Bagikan');
    const dlBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', disabled: true }, 'Unduh semua');
    const themes = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Tema slide' },
      THEMES.map(t => h('label', null,
        h('input', { type: 'radio', name: 'slide-theme', value: t, id: `st-${t}`, checked: t === theme }),
        h('span', null, THEME_LABEL[t]))));

    const formats = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Ukuran gambar' },
      Object.keys(FORMATS).map(f => h('label', null,
        h('input', { type: 'radio', name: 'slide-format', value: f, id: `sf-${f.replace(':', 'x')}`, checked: f === review.format }),
        h('span', null, FORMAT_LABEL[f]))));

    const release = () => { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; };

    async function draw() {
      const my = ++busy;
      files = null; shareBtn.disabled = dlBtn.disabled = true;
      const { height } = formatOf(review.format);
      const slides = await plan(review);
      if (my !== busy) return;
      release();
      const imgs = slides.map(s => h('img', { class: review.format === '3:4' ? 'slide-img is-3x4' : 'slide-img', width: SLIDE_W, height, alt: `Slide ${s.index} dari ${s.total}` }));
      mount(strip, imgs.map((img, i) => h('figure', { class: 'slide' }, img, h('figcaption', null, `${i + 1}/${slides.length}`))));
      const full = slides.filter(s => s.overflow).map(s => s.index);
      const blocked = !isShareable(slides);
      const blockMsg = slides.length > SLIDES_MAX
        ? `Terlalu panjang: ${slides.length} slide, maks ${SLIDES_MAX}. Pangkas ulasannya dulu.`
        : `Teks slide ${full.join(', ')} kepenuhan. Pangkas atau pindahkan sebagian ke slide baru.`;
      status.className = blocked ? 'msg msg-warn' : 'msg';
      if (blocked) status.textContent = blockMsg;
      try {
        if (!blocked) status.textContent = `Membuat slide 1/${slides.length}…`;
        const out = await renderAll(slides, entry, review, {
          theme,
          isCancelled: () => my !== busy,
          onSlide: (f, i, total) => {
            if (my !== busy) return;
            const u = URL.createObjectURL(f); urls.push(u); imgs[i].src = u;
            if (i + 1 < total && !blocked) status.textContent = `Membuat slide ${i + 2}/${total}…`;
          },
        });
        if (!out || my !== busy) return;
        files = out;
        const canShare = !blocked && canShareFiles(out);
        shareBtn.hidden = !canShare;
        dlBtn.className = canShare ? 'btn btn-ghost btn-wide' : 'btn btn-wide';
        shareBtn.disabled = blocked; dlBtn.disabled = blocked;
        if (!blocked) status.textContent = canShare ? `${out.length} slide siap.` : `${out.length} slide. ${review.format === '3:4' ? 'Unduh, lalu unggah dari galeri.' : 'Unduh, lalu unggah dari galeri di TikTok (mode foto).'}`;
      } catch (err) {
        if (my === busy) status.textContent = `Gagal membuat slide: ${err.message}`;
      }
    }

    const saveAndDraw = () => { longReviews.save(entryId, { ...stored, ...review }).catch(() => {}); draw(); };
    themes.addEventListener('change', ev => { theme = ev.target.value; review.theme = theme; saveAndDraw(); });
    formats.addEventListener('change', ev => { review.format = ev.target.value; saveAndDraw(); });

    shareBtn.addEventListener('click', () => {
      if (!files) return;
      shareFile(files, { title: displayTitle(entry.work) })   // no await before this call (user gesture)
        .then(() => toast('Dibagikan.'))
        .catch(err => {
          if (err.code === ErrorCode.SHARE_CANCELLED) return;
          downloadAll(files);
          toast(err.message);
        });
    });
    dlBtn.addEventListener('click', () => { if (files) { downloadAll(files); toast(`${files.length} slide diunduh.`); } });

    mount(body,
      strip,
      h('div', { class: 'story-side' },
        h('fieldset', { class: 'field' }, h('legend', null, 'Ukuran gambar'), formats),
        h('fieldset', { class: 'field' }, h('legend', null, 'Tema'), themes),
        status,
        h('div', { class: 'editor-actions' }, shareBtn, dlBtn),
        h('a', { class: 'link-btn', href: href('longReview', { entryId }) }, icon('edit'), 'Ubah ulasan')));
    draw();

    new MutationObserver((_, obs) => {
      if (!body.isConnected) { release(); busy++; obs.disconnect(); }
    }).observe(document.body, { childList: true, subtree: true });
  }).catch(err => mount(body, h('section', { class: 'empty' }, h('h2', null, 'Catatan tidak ada'), h('p', null, err.message), h('a', { class: 'btn', href: href('diary') }, 'Ke Diary'))));

  return { title: 'Slide ulasan', back: true, body };
}
