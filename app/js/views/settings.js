// #/pengaturan: backup (export/import with preview), storage health, error log (Langkah 07).
import { h, icon, mount } from '../dom.js';
import * as backup from '../backup.js';
import { canShareFiles, shareFile, download } from '../share.js';
import { listErrors, clearErrors, errorsAsText, logError, LOG_MAX } from '../errorlog.js';
import { confirmDialog, toast } from './ui.js';
import { getAuthor, setAuthor, AUTHOR_MAX, getTmdbToken, setTmdbToken } from '../prefs.js';
import { tmdb, isTokenShape } from '../tmdb.js';
import { blogSettings } from './blog.js';
import * as credits from '../credits.js';
import { APP_VERSION } from '../../version.js';
import { pwaState, onPwaChange, promptInstall, checkForUpdate, applyUpdate, isIos } from '../pwa.js';

const dateTime = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const KIND = { titles: 'judul', entries: 'catatan', longReviews: 'ulasan panjang', rankings: 'list' };

function bytes(n) {
  if (n == null) return '–';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${number.format(n)} ${units[i]}`;
}
const when = ms => (ms ? dateTime.format(new Date(ms)) : 'Belum pernah');
const plural = (n, word) => `${n} ${word}`;

function section(title, ...children) {
  return h('section', { class: 'set' }, h('h2', { class: 'set-title' }, title), ...children);
}

function row(label, value, extra) {
  return h('div', { class: 'set-row' }, h('dt', null, label), h('dd', null, value, extra));
}

export function settingsView() {
  const body = h('div', { class: 'settings' });

  // ---------- Backup ----------
  const lastBackup = h('p', { class: 'set-note' });
  const exportMsg = h('p', { class: 'msg', role: 'status' });
  const exportBtn = h('button', { class: 'btn btn-wide', type: 'button', disabled: true }, icon('share'), 'Ekspor backup');
  const saveBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button', hidden: true }, icon('download'), 'Unduh file');
  let file = null;

  async function prepare() {
    try {
      file = await backup.exportAll();
      const share = canShareFiles(file);
      mount(exportBtn, icon(share ? 'share' : 'download'), share ? 'Ekspor backup' : 'Unduh backup');
      saveBtn.hidden = !share;
      exportBtn.disabled = false;
    } catch (err) {
      logError(err, { where: 'backup.export' });
      exportMsg.className = 'msg msg-error';
      exportMsg.textContent = err.message;
    }
  }
  const done = async () => {
    await backup.markBackedUp();
    exportMsg.className = 'msg';
    exportMsg.textContent = `Tersimpan: ${file.name}. Simpan file ini di Drive, Files, atau kirim ke diri sendiri.`;
    refreshHealth();
    prepare();
  };
  exportBtn.addEventListener('click', () => {
    if (!file) return;
    // share() must run inside the click without an await before it (Safari).
    if (canShareFiles(file)) {
      shareFile(file, { title: 'Backup Cinescope' }).then(done).catch(err => {
        if (err.code === 'SHARE_CANCELLED') return;
        download(file); done();
      });
    } else {
      download(file); done();
    }
  });
  saveBtn.addEventListener('click', () => { if (file) { download(file); done(); } });

  // ---------- Import ----------
  const input = h('input', { type: 'file', id: 'set-import', accept: '.json,application/json', class: 'visually-hidden' });
  const pick = h('label', { for: 'set-import', class: 'btn btn-ghost btn-wide' }, icon('upload'), 'Pilih file backup');
  const preview = h('div', { class: 'set-preview', hidden: true, 'aria-live': 'polite' });
  const importMsg = h('p', { class: 'msg', role: 'status' });

  function skippedList(skipped) {
    if (!skipped.length) return null;
    return h('details', { class: 'set-skipped' },
      h('summary', null, `${skipped.length} data dilewati`),
      h('ul', null, skipped.slice(0, 50).map(s => h('li', null, `${KIND[s.kind]}${s.id != null ? ` ${String(s.id).slice(0, 40)}` : ''}: ${s.reason}`))),
      skipped.length > 50 ? h('p', null, `…dan ${skipped.length - 50} lainnya`) : null);
  }

  async function runImport(chosen, mode) {
    preview.querySelectorAll('button').forEach(b => { b.disabled = true; });
    importMsg.className = 'msg';
    importMsg.textContent = 'Mengimpor…';
    try {
      const r = await backup.importAll(chosen, { mode });
      importMsg.textContent = mode === 'replace'
        ? `Selesai. ${plural(r.replaced, 'catatan lama')} diganti dengan ${plural(r.added, 'catatan')} dari file${r.longReviews ? `, ${plural(r.longReviews, 'ulasan panjang')}` : ''}${r.rankings ? `, ${plural(r.rankings, 'list')}` : ''}.`
        : `Selesai. ${plural(r.added, 'catatan baru')} ditambahkan${r.longReviews ? `, ${plural(r.longReviews, 'ulasan panjang')}` : ''}${r.rankings ? `, ${plural(r.rankings, 'list')}` : ''}${r.skipped ? `, ${r.skipped} dilewati` : ''}.`;
      preview.hidden = true;
      input.value = '';
      refreshHealth();
      prepare();
    } catch (err) {
      if (!String(err.code).startsWith('IMPORT_')) logError(err, { where: 'backup.import' });   // a wrong file is not an app error
      importMsg.className = 'msg msg-error';
      importMsg.textContent = err.message;
      preview.querySelectorAll('button').forEach(b => { b.disabled = false; });
    }
  }

  input.addEventListener('change', async () => {
    const chosen = input.files?.[0];
    preview.hidden = true;
    importMsg.className = 'msg';
    importMsg.textContent = '';
    if (!chosen) return;
    importMsg.textContent = 'Memeriksa file…';
    try {
      const info = await backup.inspect(chosen);
      importMsg.textContent = '';
      const c = info.counts;
      const merge = h('button', { class: 'btn btn-wide', type: 'button' }, 'Gabungkan');
      const replace = h('button', { class: 'link-btn link-danger', type: 'button' }, 'Ganti semua data dengan isi file');
      merge.addEventListener('click', () => runImport(chosen, 'merge'));
      replace.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Ganti semua data?',
          text: `${plural(info.stored, 'catatan')} di perangkat ini dihapus dan diganti ${plural(c.entries, 'catatan')} dari file. Ini tidak bisa diurungkan. Ekspor backup dulu kalau ragu.`,
          confirmLabel: 'Ganti semua', danger: true,
        });
        if (ok) runImport(chosen, 'replace');
      });
      mount(preview,
        h('p', { class: 'set-file' }, h('strong', null, chosen.name),
          h('span', null, [info.exportedAt && `dibuat ${dateTime.format(new Date(info.exportedAt))}`, info.appVersion && `versi ${info.appVersion}`].filter(Boolean).join(' · '))),
        h('dl', { class: 'set-list' },
          row('Catatan', String(c.entries), h('small', null, ` · ${info.newEntries} baru`)),
          row('Judul', String(c.titles)),
          row('Ulasan panjang', String(c.longReviews)),
          row('List', String(c.rankings))),
        skippedList(info.skipped),
        h('p', { class: 'set-note' }, info.newEntries
          ? 'Gabungkan menambah catatan yang belum ada. Catatan yang sudah ada tidak diubah.'
          : 'Semua catatan di file sudah ada di perangkat ini.'),
        h('div', { class: 'editor-actions' }, merge, replace));
      merge.disabled = !info.newEntries && !c.longReviews && !c.rankings;
      preview.hidden = false;
    } catch (err) {
      if (!String(err.code).startsWith('IMPORT_')) logError(err, { where: 'backup.inspect' });   // a wrong file is not an app error
      importMsg.className = 'msg msg-error';
      importMsg.textContent = err.message;
    }
  });

  // ---------- Health ----------
  const healthList = h('dl', { class: 'set-list' });
  async function refreshHealth() {
    try {
      const x = await backup.health();
      lastBackup.textContent = `Backup terakhir: ${when(x.lastBackupAt)}`;
      const persistBtn = x.persisted === false
        ? h('button', { class: 'link-btn', type: 'button', onclick: async () => {
          const ok = await backup.requestPersist();
          toast(ok ? 'Penyimpanan sekarang permanen.' : 'Browser menolak. Pasang app ke layar utama, lalu coba lagi.');
          refreshHealth();
        } }, 'Minta izin')
        : null;
      const used = x.quota ? ` dari ${bytes(x.quota)} (${number.format((x.usage / x.quota) * 100)}%)` : '';
      mount(healthList,
        row('Versi app', `${x.appVersion} · skema v${x.schemaVersion}`),
        row('Catatan', String(x.entries)),
        row('Judul', String(x.titles)),
        row('Ulasan panjang', String(x.longReviews)),
        row('List', String(x.rankings)),
        row('Data pemain & kru', `${x.credits} judul`, x.credits ? [' · ', h('button', { class: 'link-btn', type: 'button', onclick: async () => {
          if (!await confirmDialog({ title: 'Hapus data pemain & kru?', text: 'Catatan tidak ikut terhapus. Data diambil lagi saat halaman catatan dibuka dan online.', confirmLabel: 'Hapus' })) return;
          await credits.clearAll();
          toast('Data pemain & kru dihapus.');
          refreshHealth();
        } }, 'Hapus')] : null),
        row('Penyimpanan', `${bytes(x.usage)}${used}`),
        row('Penyimpanan permanen', x.persisted == null ? 'Tidak diketahui' : x.persisted ? 'Ya' : 'Tidak', persistBtn ? [' · ', persistBtn] : null),
        row('Backup terakhir', when(x.lastBackupAt)));
    } catch (err) {
      logError(err, { where: 'settings.health' });
      mount(healthList, h('p', { class: 'msg msg-error' }, err.message));
    }
  }

  // ---------- Error log ----------
  const errBox = h('div');
  function renderErrors() {
    const list = listErrors();
    if (!list.length) { mount(errBox, h('p', { class: 'set-note' }, 'Tidak ada error tercatat.')); return; }
    const copy = h('button', { class: 'btn btn-ghost btn-small', type: 'button' }, icon('copy'), 'Salin');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(errorsAsText(list)); toast('Laporan error disalin.'); }
      catch { toast('Tidak bisa menyalin. Pilih teksnya lalu salin manual.'); }
    });
    const clear = h('button', { class: 'link-btn', type: 'button' }, 'Hapus log');
    clear.addEventListener('click', () => { clearErrors(); renderErrors(); });
    mount(errBox,
      h('p', { class: 'set-note' }, `${list.length} error terakhir (maks ${LOG_MAX}). Tidak berisi isi review atau judul.`),
      h('ol', { class: 'set-errors' }, list.slice(0, 10).map(e => h('li', null,
        h('code', null, e.code), ` ${dateTime.format(new Date(e.at))} · ${e.route}`, h('br'), h('span', null, e.message)))),
      h('div', { class: 'set-actions' }, copy, clear));
  }

  // ---------- Name on cards ----------
  const author = h('input', { id: 'set-author', class: 'input', maxlength: AUTHOR_MAX, value: getAuthor(), placeholder: 'Kosongkan bila tidak ingin ada nama', autocomplete: 'name' });
  const authorMsg = h('p', { class: 'set-note', role: 'status' });
  let authorTimer = null;
  author.addEventListener('input', () => {
    clearTimeout(authorTimer);
    authorTimer = setTimeout(() => { setAuthor(author.value); authorMsg.textContent = author.value.trim() ? 'Tersimpan.' : 'Tersimpan. Kartu dan slide tanpa nama.'; }, 400);
  });

  // ---------- Films & series (TMDB token, Langkah 13; desain 08) ----------
  const tmdbBox = h('div', { class: 'set-tmdb' });
  function renderTmdb(msg = '') {
    const has = Boolean(getTmdbToken());
    const field = h('input', { id: 'set-tmdb', class: 'input', type: 'password', autocomplete: 'off', spellcheck: 'false', maxlength: 1000,
      placeholder: has ? 'Tempel token baru untuk mengganti' : 'Tempel API Read Access Token' });
    const status = h('p', { class: 'set-note', role: 'status' }, msg);
    const busy = on => { for (const b of tmdbBox.querySelectorAll('button')) b.disabled = on; };
    const save = h('button', { class: 'btn btn-small', type: 'button', onclick: async () => {
      const t = field.value.trim();
      if (!isTokenShape(t)) { status.textContent = 'Ini bukan token TMDB. Salin "API Read Access Token" (teks panjang yang diawali eyJ).'; return; }
      busy(true); status.textContent = 'Menguji token…';
      try {
        await tmdb.test(t);
        setTmdbToken(t); tmdb.clearMemo();
        renderTmdb('Token tersimpan dan berfungsi. Cari film dan series sudah bisa dipakai.');
      } catch (err) {
        logError(err, { where: 'tmdb.test' });
        status.textContent = err.message; busy(false);
      }
    } }, 'Simpan');
    const test = has ? h('button', { class: 'link-btn', type: 'button', onclick: async () => {
      busy(true); status.textContent = 'Menguji koneksi…';
      try { await tmdb.test(getTmdbToken()); status.textContent = 'Terhubung ke TMDB.'; } catch (err) { status.textContent = err.message; }
      busy(false);
    } }, 'Uji koneksi') : null;
    const remove = has ? h('button', { class: 'link-btn link-danger', type: 'button', onclick: async () => {
      if (!await confirmDialog({ title: 'Hapus token TMDB?', text: 'Cari film dan series berhenti sampai token diisi lagi. Catatan yang ada tidak berubah.', confirmLabel: 'Hapus', danger: true })) return;
      setTmdbToken(''); tmdb.clearMemo(); renderTmdb('Token dihapus dari perangkat ini.');
    } }, 'Hapus token') : null;
    mount(tmdbBox,
      h('p', { class: 'set-lead' }, 'Cari film dan series memakai TMDB. Buat akun gratis di themoviedb.org, buka Settings → API, lalu salin "API Read Access Token" ke sini.'),
      h('div', { class: 'field' }, h('label', { for: 'set-tmdb', class: 'field-label' }, has ? 'Token TMDB · tersimpan' : 'Token TMDB'), field),
      h('div', { class: 'set-actions' }, save, test, remove),
      status,
      h('p', { class: 'set-note' }, 'Token hanya disimpan di perangkat ini: tidak ikut file backup, tidak masuk laporan error, dan hanya dikirim ke api.themoviedb.org. Tanpa token, film dan series tetap bisa diisi manual.'),
      h('p', { class: 'set-note' }, h('a', { href: 'https://www.themoviedb.org', target: '_blank', rel: 'noopener noreferrer' }, 'TMDB'),
        '. This product uses the TMDB API but is not endorsed or certified by TMDB.'));
  }
  renderTmdb();

  // ---------- App (install, offline, updates) ----------
  const appBox = h('div', { class: 'set-app' });
  const updateMsg = h('p', { class: 'set-note', role: 'status' });
  let checking = false;
  const updateBtn = h('button', { class: 'btn btn-wide', type: 'button', onclick: async () => {
    if (pwaState().waiting) { updateBtn.disabled = true; updateMsg.textContent = 'Memperbarui…'; applyUpdate(); return; }
    if (!pwaState().online) { updateMsg.textContent = 'Butuh internet untuk cek versi terbaru.'; return; }
    checking = true;
    updateMsg.textContent = 'Mengecek versi terbaru…';
    renderApp();
    try {
      const found = await checkForUpdate({ onDownload: () => { updateMsg.textContent = 'Mengunduh versi baru…'; } });
      updateMsg.textContent = found ? 'Versi baru siap dipasang. Catatanmu tidak berubah.' : `Sudah versi terbaru. Dicek ${dateTime.format(new Date())}.`;
    } catch (err) {
      if (pwaState().online) logError(err, { where: 'pwa.check' });
      updateMsg.textContent = pwaState().online ? 'Gagal mengecek versi terbaru. Coba lagi sebentar lagi.' : 'Butuh internet untuk cek versi terbaru.';
    }
    checking = false;
    renderApp();
  } });
  function renderApp(s = pwaState()) {
    if (!appBox.isConnected && appBox.childNodes.length) { offPwa(); return; }
    const install = s.standalone
      ? h('p', { class: 'set-note' }, 'Terpasang di perangkat ini.')
      : s.canInstall
        ? h('button', { class: 'btn btn-wide', type: 'button', onclick: async () => { const r = await promptInstall(); if (r === 'accepted') toast('Cinescope dipasang.'); } }, icon('download'), 'Pasang di perangkat')
        : h('p', { class: 'set-note' }, isIos()
          ? 'Pasang lewat Safari: ketuk Bagikan, lalu Tambahkan ke Layar Utama. App yang terpasang juga tidak terkena penghapusan data otomatis Safari.'
          : 'Pasang lewat menu browser (Instal aplikasi / Tambahkan ke layar utama) bila tersedia.');
    updateBtn.disabled = checking || !(s.waiting || s.registration);
    mount(updateBtn, icon(s.waiting ? 'download' : 'rewatch'),
      s.waiting ? `Perbarui ke ${s.newVersion || 'versi baru'}` : checking ? 'Mengecek…' : 'Cek versi terbaru');
    mount(appBox,
      install,
      h('dl', { class: 'set-list' },
        row('Versi terpasang', APP_VERSION),
        s.waiting ? row('Versi baru', s.newVersion || 'Tersedia') : null,
        row('Bisa dibuka offline', s.enabled ? (s.registration?.active || navigator.serviceWorker?.controller ? 'Ya' : 'Menyiapkan…') : 'Tidak (server lokal)'),
        row('Koneksi', s.online ? 'Online' : 'Offline')),
      s.enabled ? h('div', { class: 'set-update' }, updateBtn, updateMsg) : null);
  }
  const offPwa = onPwaChange(renderApp);

  mount(body,
    section('Aplikasi', appBox),
    section('Film & series (TMDB)', tmdbBox),
    section('Kartu & slide',
      h('div', { class: 'field' }, h('label', { for: 'set-author', class: 'field-label' }, 'Nama di kartu'), author),
      h('p', { class: 'set-note' }, 'Tampil di kartu Story, slide pembuka dan penutup ulasan panjang, serta blog.'),
      authorMsg),
    section('Blog', blogSettings()),
    section('Backup',
      h('p', { class: 'set-lead' }, 'Semua catatan hanya ada di perangkat ini. Simpan file backup di tempat lain supaya tidak hilang saat data browser terhapus.'),
      lastBackup,
      h('div', { class: 'editor-actions' }, exportBtn, saveBtn),
      exportMsg),
    section('Pulihkan dari backup',
      input, pick, importMsg, preview),
    section('Kesehatan', healthList),
    section('Laporan error', errBox));

  renderApp();
  prepare();
  refreshHealth();
  renderErrors();
  return { title: 'Pengaturan', body };
}
