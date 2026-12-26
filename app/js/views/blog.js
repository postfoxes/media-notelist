// Blog (F17, Langkah 15): the publish block on an entry page and the Blog section in Pengaturan.
import { h, icon, mount } from '../dom.js';
import { href } from '../router.js';
import * as blog from '../blog.js';
import { parseRepo, isGithubToken, siteUrl, BLOG_TITLE_MAX } from '../logic/blog.js';
import { getBlog, setBlog, getGithubToken, setGithubToken, getAuthor } from '../prefs.js';
import { logError } from '../errorlog.js';
import { confirmDialog, toast, formatDate } from './ui.js';
import { todayLocal } from '../logic/rules.js';

const ext = (url, ...label) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, ...label);
const day = iso => formatDate(todayLocal(new Date(iso)));
const WAIT = 'Halamannya tampil di blog dalam 1–2 menit.';

async function shareLink(url, title) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Tautan disalin.'); } catch { toast(url); }
}

const confirmUnpublish = title => confirmDialog({
  title: 'Tarik dari blog?', danger: true, confirmLabel: 'Tarik',
  text: `"${title}" dihapus dari halaman blog. Isinya masih bisa ditemukan di riwayat repo GitHub atau salinan mesin pencari. Catatanmu di app tidak berubah.`,
});

/** Block under the entry's buttons; null when the entry has no review to publish. */
export function blogSection(entry) {
  if (!entry.review && !blog.stateOf(entry)) return null;
  const body = h('div', { class: 'blog-body' });
  const msg = h('p', { class: 'set-note', role: 'status' });
  const run = async (label, fn, done) => {
    for (const b of body.querySelectorAll('button')) b.disabled = true;
    msg.className = 'set-note'; msg.textContent = label;
    try { await fn(); msg.textContent = done; } catch (err) {
      logError(err, { where: 'blog.publish' });
      msg.className = 'msg msg-error'; msg.textContent = err.message;
    }
    render();
  };
  const send = () => run('Menerbitkan…', () => blog.publish(entry), WAIT);
  function render() {
    if (!blog.isSet()) {
      return mount(body, h('p', { class: 'set-note' }, 'Terbitkan review ini supaya bisa dibaca orang lain. ', h('a', { href: href('settings') }, 'Siapkan blog di Pengaturan')));
    }
    const s = blog.stateOf(entry);
    if (!s) {
      return mount(body, h('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => {
        const name = getAuthor();
        if (await confirmDialog({
          title: 'Terbitkan review ini?', confirmLabel: 'Terbitkan',
          text: `Semua orang bisa membaca judul, rating, tanggal, dan review ini${name ? `, dengan nama ${name}` : ''}.${entry.spoiler ? ' Isi review tertutup sampai pembaca membukanya.' : ''}`,
        })) send();
      } }, icon('upload'), 'Terbitkan'));
    }
    return mount(body,
      h('p', { class: 'blog-state' }, `Terbit sejak ${day(s.publishedAt)}.`, s.changed ? ' Catatan ini sudah berubah sejak diterbitkan.' : ''),
      h('div', { class: 'actions' },
        s.changed && entry.review ? h('button', { class: 'btn', type: 'button', onclick: send }, icon('upload'), 'Perbarui di blog') : null,
        h('button', { class: s.changed ? 'link-btn' : 'btn btn-ghost', type: 'button', onclick: () => shareLink(s.url, entry.work.title.main) }, icon('share'), 'Bagikan tautan'),
        h('a', { class: 'link-btn', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, 'Buka', icon('external')),
        h('button', { class: 'link-btn link-danger', type: 'button', onclick: async () => {
          if (await confirmUnpublish(entry.work.title.main)) run('Menarik…', () => blog.unpublish(entry.id), 'Ditarik. Halamannya hilang dari blog dalam 1–2 menit.');
        } }, 'Tarik')));
  }
  render();
  return h('section', { class: 'blog', 'aria-label': 'Blog' }, h('h2', { class: 'set-title' }, 'Blog'), body, msg);
}

/** Contents of Pengaturan → Blog. */
export function blogSettings() {
  const box = h('div', { class: 'set-blog' });
  const msg = h('p', { class: 'set-note', role: 'status' });
  const say = (text, error = false) => { msg.className = error ? 'msg msg-error' : 'set-note'; msg.textContent = text; };
  const busy = on => { for (const b of box.querySelectorAll('button')) b.disabled = on; };

  function form(cfg) {
    const repo = h('input', { id: 'set-blog-repo', class: 'input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 200, placeholder: 'namamu/nama-repo', value: cfg?.repo || '' });
    const token = h('input', { id: 'set-blog-token', class: 'input', type: 'password', autocomplete: 'off', maxlength: 300, placeholder: cfg ? 'Kosongkan bila tidak diganti' : 'github_pat_…' });
    const title = h('input', { id: 'set-blog-title', class: 'input', maxlength: BLOG_TITLE_MAX, placeholder: 'Nama yang tampil di atas blog', value: cfg?.title || '' });
    const save = h('button', { class: 'btn btn-wide', type: 'button', onclick: async () => {
      const r = parseRepo(repo.value);
      const t = token.value.trim() || (cfg ? getGithubToken() : '');
      if (!r) return say('Tulis repo sebagai namamu/nama-repo.', true);
      if (!isGithubToken(t)) return say('Pakai fine-grained token, yang diawali github_pat_.', true);
      busy(true); say('Memeriksa repo dan token…');
      try {
        const found = await blog.test(t, r);
        const author = getAuthor();
        setGithubToken(t);
        setBlog({ repo: `${r.owner}/${r.name}`, title: title.value.trim() || found.title || (author ? `Review ${author}` : 'Blog review'), hasPages: found.hasPages });
        blog.remember(found.posts);
        render();
        say(found.posts.length ? `Terhubung. ${found.posts.length} review sudah terbit di blog ini.` : 'Terhubung. Buka catatan yang punya review, lalu ketuk Terbitkan.');
      } catch (err) {
        logError(err, { where: 'blog.test' });
        busy(false); say(err.message, true);
      }
      return undefined;
    } }, 'Simpan dan hubungkan');
    return [
      h('div', { class: 'field' }, h('label', { for: 'set-blog-repo', class: 'field-label' }, 'Repo blog'), repo),
      h('div', { class: 'field' }, h('label', { for: 'set-blog-token', class: 'field-label' }, cfg ? 'Token GitHub · tersimpan' : 'Token GitHub'), token),
      h('div', { class: 'field' }, h('label', { for: 'set-blog-title', class: 'field-label' }, 'Nama blog'), title),
      save,
    ];
  }

  const steps = () => h('ol', { class: 'set-steps' },
    h('li', null, ext('https://github.com/new?visibility=public', 'Buat repo baru'), ' khusus blog. Pilih Public dan centang Add README.'),
    h('li', null, 'Di repo itu buka Settings → Pages, pilih Deploy from a branch, branch main, folder / (root), lalu Save.'),
    h('li', null, ext('https://github.com/settings/personal-access-tokens/new', 'Buat fine-grained token'), '. Pilih Only select repositories dan repo blog tadi saja. Di Permissions, beri Contents: Read and write.'),
    h('li', null, 'Isi repo dan token di bawah ini.'));

  const postRow = p => h('li', null, h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, p.title),
    h('button', { class: 'link-btn link-danger', type: 'button', 'aria-label': `Tarik ${p.title} dari blog`, onclick: async () => {
      if (!await confirmUnpublish(p.title)) return;
      busy(true); say('Menarik…');
      try { await blog.unpublish(p.id); render(); say('Ditarik. Halamannya hilang dari blog dalam 1–2 menit.'); } catch (err) {
        logError(err, { where: 'blog.unpublish' });
        busy(false); say(err.message, true);
      }
    } }, 'Tarik'));

  function render() {
    const cfg = blog.isSet() ? getBlog() : null;
    const note = h('p', { class: 'set-note' }, 'Token hanya disimpan di perangkat ini: tidak ikut file backup, tidak masuk laporan error, dan hanya dikirim ke api.github.com.');
    if (!cfg) {
      return mount(box, h('p', { class: 'set-lead' }, 'Terbitkan review pilihanmu ke blog publik di GitHub Pages, gratis. Hanya review yang kamu terbitkan yang bisa dibaca orang lain.'),
        steps(), form(null), note);
    }
    const url = siteUrl(parseRepo(cfg.repo));
    const posts = blog.published();
    return mount(box,
      h('p', { class: 'set-lead' }, h('strong', null, cfg.title), h('br'), ext(url, url)),
      h('div', { class: 'set-actions' }, h('button', { class: 'btn btn-small', type: 'button', onclick: () => shareLink(url, cfg.title) }, 'Bagikan blog')),
      cfg.hasPages ? null : h('p', { class: 'msg msg-warn' }, 'GitHub Pages tampaknya belum aktif di repo ini. ', ext(`https://github.com/${cfg.repo}/settings/pages`, 'Aktifkan di sini'), ': Deploy from a branch, main, / (root).'),
      posts.length ? h('details', { class: 'set-more' }, h('summary', null, `${posts.length} review terbit`), h('ul', { class: 'blog-list' }, posts.map(postRow))) : h('p', { class: 'set-note' }, 'Belum ada review yang terbit.'),
      h('details', { class: 'set-more' }, h('summary', null, 'Ubah repo, token, atau nama blog'), h('div', { class: 'set-blog' }, form(cfg),
        h('p', { class: 'set-note' }, 'Nama blog dan Nama di kartu diperbarui di semua halaman saat kamu menerbitkan berikutnya.'),
        h('button', { class: 'link-btn link-danger', type: 'button', onclick: async () => {
          if (!await confirmDialog({ title: 'Putuskan blog dari perangkat ini?', text: 'Token dihapus dari perangkat ini. Blog tetap bisa dibaca orang lain sampai repo-nya dihapus di GitHub.', confirmLabel: 'Putuskan', danger: true })) return;
          setGithubToken(''); setBlog(null); blog.remember([]);
          render(); say('Blog diputuskan. Kamu juga bisa menghapus token itu di GitHub.');
        } }, 'Putuskan blog'))),
      note);
  }
  render();
  return h('div', { class: 'set-blog' }, box, msg);
}
