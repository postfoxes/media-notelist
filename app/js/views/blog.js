// Blog (F17, Langkah 15 and 16): the publish block on an entry page and in the list editor, and the Blog section in
// Pengaturan. Cinescope sends data; the pages are made by the blog app a little later.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as blog from '../blog.js';
import { parseRepo, isGithubToken, listFromRanking, privateRatings, listKey } from '../logic/blog.js';
import { getBlog, getGithubToken, getBlogPosts } from '../prefs.js';
import { logError } from '../errorlog.js';
import { confirmDialog, toast, formatDate } from './ui.js';
import { todayLocal } from '../logic/rules.js';

const ext = (url, ...label) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, ...label);
const day = iso => formatDate(todayLocal(new Date(iso)));
const SENT = 'Terkirim. Halaman tampil sebentar lagi.';
const SENT_HIDDEN = 'Terkirim, tetapi masih disembunyikan di blog. Tampilkan lagi lewat app blog.';
const TAKEN_DOWN = 'Ditarik. Halamannya hilang dari blog sebentar lagi.';
const HIDDEN = 'Disembunyikan di blog';

async function shareLink(url, title) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Tautan disalin.'); } catch { toast(url); }
}

const confirmUnpublish = (title, own = 'Catatanmu') => confirmDialog({
  title: 'Tarik dari blog?', danger: true, confirmLabel: 'Tarik',
  text: `"${title}" dihapus dari halaman blog. Repo blog dan riwayatnya publik, jadi isi lama masih bisa ditemukan di sana atau di salinan mesin pencari. ${own} di app tidak berubah.`,
});

/** Read the blog again in the background when what we know is old; `then` runs only while `el` is on screen. */
function refreshFor(el, then) {
  if (!blog.isStale()) return;
  blog.refresh().then(() => { if (el.isConnected) then(); }, () => { /* offline or refused: keep what is known; an action reports it */ });
}

/**
 * The block for one thing that can be published.
 * @param {object} o
 * @param {string} o.intro  shown while the blog is not set up
 * @param {() => string} o.name
 * @param {() => object|null} o.state  { url, publishedAt, changed, hidden } or null
 * @param {() => string|null} o.missing  why it cannot be sent now
 * @param {() => Node|null} [o.options]
 * @param {(first: boolean, say: (text: string) => void) => Promise<object|null>} o.prepare  asks the user; the data to send, or null
 * @param {(data: object) => Promise<void>} o.publish
 * @param {() => Promise<void>} o.unpublish
 * @param {string} o.own  whose copy in the app stays, for the take-down dialog
 */
function publishBlock({ intro, name, state, missing, options, prepare, publish, unpublish, own }) {
  const body = h('div', { class: 'blog-body' });
  const msg = h('p', { class: 'set-note', role: 'status' });
  let busy = false;
  const say = text => { msg.className = 'set-note'; msg.textContent = text; };
  async function run(where, fn) {
    busy = true;
    for (const b of body.querySelectorAll('button, input')) b.disabled = true;
    say('');
    try { await fn(); } catch (err) {
      logError(err, { where });
      msg.className = 'msg msg-error'; msg.textContent = err.message;
    }
    busy = false;
    render();
  }
  const send = first => run('blog.publish', async () => {
    const data = await prepare(first, say);
    say('');
    if (!data) return;
    say('Mengirim…');
    await publish(data);
    say(state()?.hidden ? SENT_HIDDEN : SENT);
  });
  const takeDown = async () => {
    if (await confirmUnpublish(name(), own)) run('blog.unpublish', async () => { say('Menarik…'); await unpublish(); say(TAKEN_DOWN); });
  };

  function render() {
    if (busy) return;
    if (!blog.isSet()) {
      mount(body, h('p', { class: 'set-note' }, intro, ' ', h('a', { href: href('settings') }, blog.oldConnection() ? 'Hubungkan ulang blog di Pengaturan' : 'Siapkan blog di Pengaturan')));
      return;
    }
    const s = state();
    const why = missing();
    if (!s) {
      mount(body, why ? h('p', { class: 'set-note' }, why) : [options?.(),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => send(true) }, icon('upload'), 'Terbitkan')]);
      return;
    }
    mount(body,
      h('p', { class: 'blog-state' }, s.hidden
        ? [h('strong', null, HIDDEN), '. Halamannya tidak tampil, tetapi datanya masih ada di repo publik sampai kamu menariknya. Tampilkan lagi lewat app blog.']
        : `Terbit sejak ${day(s.publishedAt)}.`,
      s.changed ? ' Perlu diperbarui: isinya sudah berubah sejak dikirim.' : ''),
      why && h('p', { class: 'set-note' }, why),
      options?.(),
      h('div', { class: 'actions' },
        s.changed && !why ? h('button', { class: 'btn', type: 'button', onclick: () => send(false) }, icon('upload'), 'Perbarui di blog') : null,
        s.hidden ? null : h('button', { class: s.changed ? 'link-btn' : 'btn btn-ghost', type: 'button', onclick: () => shareLink(s.url, name()) }, icon('share'), 'Bagikan tautan'),
        s.hidden ? null : h('a', { class: 'link-btn', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, 'Buka di blog', icon('external')),
        h('button', { class: 'link-btn link-danger', type: 'button', onclick: takeDown }, 'Tarik')));
  }
  render();
  const el = h('section', { class: 'blog', 'aria-label': 'Blog' }, h('h2', { class: 'set-title' }, 'Blog'), body, msg);
  refreshFor(el, render);
  return { el, update() { if (!busy) { say(''); render(); } } };
}

/** Block under the entry's buttons; null when the entry has no review to publish. */
export function blogSection(entry) {
  if (!entry.review && !blog.stateOf(entry)) return null;
  return publishBlock({
    intro: 'Terbitkan review ini supaya bisa dibaca orang lain.',
    name: () => entry.work.title.main,
    state: () => blog.stateOf(entry),
    missing: () => (entry.review ? null : 'Review di catatan ini sudah dihapus. Tarik bila tidak ingin lagi tampil di blog.'),
    prepare: async first => {
      if (!first) return entry;
      const name = getBlog()?.author;
      return await confirmDialog({
        title: 'Terbitkan review ini?', confirmLabel: 'Terbitkan',
        text: `Semua orang bisa membaca judul, rating, tanggal, dan review ini${name ? `, dengan nama ${name}` : ''}.${entry.spoiler ? ' Isi review tertutup sampai pembaca membukanya.' : ''}`,
      }) ? entry : null;
    },
    publish: blog.publish,
    unpublish: () => blog.unpublish(entry.id),
    own: 'Catatanmu',
  }).el;
}

/**
 * Block in the list editor. Ratings stay out unless the user switches them on for this list.
 * @param {() => { list: object, titleById: Map, sourceById: Map }} current  what the editor shows now
 * @param {() => void} flush  takes over a name that is still being typed
 */
export function listBlogSection(current, flush) {
  const id = current().list.id;
  let chosen = null;   // the switch as the user left it; null = as it is on the blog, off when not published
  const showRatings = () => chosen ?? blog.listState(id)?.showRatings ?? false;
  const build = () => {
    const { list, titleById, sourceById } = current();
    return listFromRanking(list, titleById, new Map([...sourceById].map(([k, c]) => [k, c.rating])), showRatings());
  };

  async function prepare(first, say) {
    flush();
    if (!showRatings()) {
      if (!first) return build();
      return await confirmDialog({
        title: 'Terbitkan List ini?', confirmLabel: 'Terbitkan',
        text: 'Semua orang bisa melihat nama List, urutan, dan judul di dalamnya. Rating tidak ikut dikirim.',
      }) ? build() : null;
    }
    say('Memeriksa review yang terbit…');
    await blog.refresh();   // the count below must be right, also when another device changed the blog
    const data = build();
    const rated = data.items.filter(x => x.rating != null).length;
    const n = privateRatings(data.items.map(x => x.titleId), current().sourceById, blog.isPublic);
    const about = !rated ? 'Belum ada judul di List ini yang punya rating.'
      : n ? `${n} dari ${rated} rating berasal dari catatan yang reviewnya tidak diterbitkan. Angka itu ikut bisa dibaca semua orang.`
        : `Semua ${rated} rating berasal dari catatan yang reviewnya sudah terbit.`;
    return await confirmDialog({
      title: first ? 'Terbitkan List dengan rating?' : 'Perbarui List dengan rating?', confirmLabel: first ? 'Terbitkan' : 'Perbarui',
      text: `${about} Nama List, urutan, dan judulnya juga terlihat.`,
    }) ? data : null;
  }

  const block = publishBlock({
    intro: 'Terbitkan List ini supaya bisa dilihat orang lain.',
    name: () => current().list.title,
    state: () => {
      const s = blog.listState(id);
      if (!s) return null;
      const { list, titleById } = current();
      const complete = list.items.length && list.items.every(x => titleById.get(x));
      return { ...s, changed: !complete || s.key !== listKey(build()) };
    },
    missing: () => (current().list.items.length ? null : blog.listState(id) ? 'List ini sekarang kosong. Tambahkan judul untuk memperbarui, atau tarik dari blog.' : 'Tambahkan judul dulu untuk menerbitkan List ini.'),
    options: () => {
      const sent = blog.listState(id)?.showRatings;
      return h('div', null,
        h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: showRatings(), onchange: ev => { chosen = ev.target.checked; block.update(); block.el.querySelector('.check input')?.focus(); } }),
          h('span', null, 'Sertakan rating')),
        h('p', { class: 'set-note' }, showRatings() ? 'Rating terbaru tiap judul ikut dikirim dan bisa dibaca semua orang.'
          : sent ? 'Rating dihapus dari data blog saat diperbarui. Yang pernah dikirim masih bisa ditemukan di riwayat repo publik.'
            : 'Rating tidak ikut dikirim.'));
    },
    prepare,
    publish: async data => { await blog.publishList(data); chosen = null; },
    unpublish: async () => { await blog.unpublishList(id); chosen = null; },
    own: 'List dan catatanmu',
  });
  return block;
}

/** Contents of Pengaturan → Blog. */
export function blogSettings() {
  const status = h('div', { class: 'set-blog' });   // redrawn when the blog was read again
  const setup = h('div', { class: 'set-blog' });    // holds the form: only redrawn after connecting or disconnecting
  const msg = h('p', { class: 'set-note', role: 'status' });
  const root = h('div', { class: 'set-blog' }, status, setup, msg);
  let working = false;
  const say = (text, error = false) => { msg.className = error ? 'msg msg-error' : 'set-note'; msg.textContent = text; };
  const busy = on => { working = on; for (const b of root.querySelectorAll('button')) b.disabled = on; };

  /** Run an action with the buttons off; `done` gives the closing message. */
  async function run(where, label, fn, done, redraw = renderStatus) {
    busy(true); say(label);
    try {
      const r = await fn();
      redraw(); busy(false); say(done(r));
    } catch (err) {
      logError(err, { where });
      busy(false); say(err.message, true);
    }
  }

  function form(cfg) {
    const stored = Boolean(getGithubToken());
    const repo = h('input', { id: 'set-blog-repo', class: 'input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 200, placeholder: 'namamu/nama-repo', value: cfg?.repo || '' });
    const token = h('input', { id: 'set-blog-token', class: 'input', type: 'password', autocomplete: 'off', maxlength: 300, placeholder: stored ? 'Kosongkan bila tidak diganti' : 'github_pat_…' });
    const save = h('button', { class: 'btn btn-wide', type: 'button', onclick: () => {
      const r = parseRepo(repo.value);
      const t = token.value.trim() || getGithubToken();
      if (!r) return say('Tulis repo sebagai namamu/nama-repo.', true);
      if (!isGithubToken(t)) return say('Pakai fine-grained token, yang diawali github_pat_.', true);
      return run('blog.connect', 'Memeriksa repo dan token…', () => blog.connect(t, r),
        n => (n.reviews || n.lists ? `Terhubung. ${n.reviews} review dan ${n.lists} List sudah ada di blog ini.` : 'Terhubung. Buka catatan yang punya review atau sebuah List, lalu ketuk Terbitkan.'), render);
    } }, 'Simpan dan hubungkan');
    return [
      h('div', { class: 'field' }, h('label', { for: 'set-blog-repo', class: 'field-label' }, 'Repo blog'), repo),
      h('div', { class: 'field' }, h('label', { for: 'set-blog-token', class: 'field-label' }, stored ? 'Token GitHub · tersimpan' : 'Token GitHub'), token),
      save,
    ];
  }

  const steps = () => h('ol', { class: 'set-steps' },
    h('li', null, 'Siapkan repo blog lewat app blog lebih dulu. App blog membuat halamannya, Cinescope hanya mengirim data.'),
    h('li', null, ext('https://github.com/settings/personal-access-tokens/new', 'Buat fine-grained token'), ' khusus Cinescope, jangan pakai token app blog. Pilih Only select repositories dan repo blog itu saja. Di Permissions, beri Contents: Read and write.'),
    h('li', null, 'Isi repo dan token di bawah ini.'));

  const disconnect = () => h('button', { class: 'link-btn link-danger', type: 'button', onclick: async () => {
    if (!await confirmDialog({ title: 'Putuskan blog dari perangkat ini?', text: 'Token dihapus dari perangkat ini. Isi blog tetap bisa dibaca orang lain sampai kamu menariknya.', confirmLabel: 'Putuskan', danger: true })) return;
    blog.disconnect();
    render(); say('Blog diputuskan. Kamu juga bisa menghapus token itu di GitHub.');
  } }, 'Putuskan blog');

  const row = (p, own, remove) => h('li', null,
    h('span', { class: 'blog-item' }, p.hidden ? h('span', null, p.title) : ext(p.url, p.title), p.hidden ? h('span', { class: 'tag' }, HIDDEN) : null),
    h('button', { class: 'link-btn link-danger', type: 'button', 'aria-label': `Tarik ${p.title} dari blog`, onclick: async () => {
      if (await confirmUnpublish(p.title, own)) run('blog.unpublish', 'Menarik…', () => remove(p.id), () => TAKEN_DOWN);
    } }, 'Tarik'));
  const group = (items, word, own, remove) => (items.length
    ? h('details', { class: 'set-more' }, h('summary', null, `${items.length} ${word} terkirim`), h('ul', { class: 'blog-list' }, items.map(p => row(p, own, remove))))
    : h('p', { class: 'set-note' }, `Belum ada ${word} yang terbit.`));

  function renderStatus() {
    if (!blog.isSet()) {
      const old = blog.oldConnection();
      mount(status, old
        ? [h('p', { class: 'msg msg-warn' }, 'Blog perlu dihubungkan ulang. Mulai versi ini halaman blog dibuat oleh app blog, dan Cinescope hanya mengirim datanya. Catatan, List, dan token GitHub di perangkat ini tidak berubah.'),
          Object.keys(getBlogPosts()).length ? h('p', { class: 'set-note' }, `Review yang sudah terbit di ${old.repo} tetap publik di sana sampai repo itu dihapus di GitHub.`) : null]
        : h('p', { class: 'set-lead' }, 'Terbitkan review dan List pilihanmu ke blog publikmu di GitHub Pages. Hanya yang kamu terbitkan yang bisa dibaca orang lain.'));
      return;
    }
    const cfg = getBlog();
    const url = blog.blogUrl();
    const open = [...status.querySelectorAll('details')].map(d => d.open);
    mount(status,
      h('p', { class: 'set-lead' }, h('strong', null, cfg.title || cfg.repo), h('br'), ext(url, url)),
      h('div', { class: 'set-actions' },
        h('button', { class: 'btn btn-small', type: 'button', onclick: () => shareLink(url, cfg.title) }, 'Bagikan blog'),
        h('button', { class: 'link-btn', type: 'button', onclick: () => run('blog.refresh', 'Membaca blog…', blog.refresh, () => 'Status blog sudah yang terbaru.') }, 'Muat ulang status')),
      cfg.hasPages ? null : h('p', { class: 'msg msg-warn' }, 'GitHub Pages tampaknya belum aktif di repo ini. ', ext(`https://github.com/${cfg.repo}/settings/pages`, 'Aktifkan di sini'), ' dengan sumber GitHub Actions.'),
      group(blog.publishedReviews(), 'review', 'Catatanmu', blog.unpublish),
      group(blog.publishedLists(), 'List', 'List dan catatanmu', blog.unpublishList));
    status.querySelectorAll('details').forEach((d, i) => { if (open[i]) d.open = true; });
  }

  function render() {
    renderStatus();
    const note = h('p', { class: 'set-note' }, 'Token hanya disimpan di perangkat ini: tidak ikut file backup, tidak masuk laporan error, dan hanya dikirim ke api.github.com.');
    const cfg = getBlog();
    if (!blog.isSet()) { mount(setup, steps(), form(cfg), cfg ? disconnect() : null, note); return; }
    mount(setup,
      h('details', { class: 'set-more' }, h('summary', null, 'Ubah repo atau token'), h('div', { class: 'set-blog' }, form(cfg),
        h('p', { class: 'set-note' }, 'Judul blog, nama penulis, dan tampilannya diatur di app blog.'),
        disconnect())),
      note);
  }
  render();
  refreshFor(root, () => { if (!working) renderStatus(); });
  return root;
}
