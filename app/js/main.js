// App entry: builds the shell and renders the view for the current route.
import { h, mount, icon } from './dom.js';
import { startRouter, href } from './router.js';
import { views } from './views/placeholders.js';
import { APP_VERSION } from '../version.js';
import { installGlobalHandlers, logError } from './errorlog.js';
import * as entries from './entries.js';
import { ensurePersistOnce } from './backup.js';
import { startPwa, onPwaChange, applyUpdate } from './pwa.js';
import { pendingUpgrade, exportBeforeUpgrade } from './upgrade.js';
import { openDB } from './store.js';
import { canShareFiles, shareFile, download } from './share.js';

installGlobalHandlers();

const TABS = [
  { name: 'diary', label: 'Diary', icon: 'diary', match: ['diary', 'entryDetail', 'entryEdit', 'title', 'titleEdit', 'story', 'longReview', 'slides'] },
  { name: 'rankings', label: 'List', icon: 'list', match: ['rankings', 'ranking', 'rankingStory'] },
  { name: 'search', label: 'Cari', icon: 'search', match: ['search', 'entryNew', 'show', 'manualNew'] },
  { name: 'stats', label: 'Statistik', icon: 'stats', match: ['stats'] },
  { name: 'settings', label: 'Pengaturan', icon: 'settings', match: ['settings'] },
];

const titleEl = h('h1', { class: 'bar-title' });
const mark = h('a', { class: 'bar-mark', href: href('diary'), title: 'Cinescope', 'aria-label': 'CS Cinescope, ke Diary' }, 'C', h('span', null, 'S'));
const backBtn = h('button', { class: 'bar-back', type: 'button', 'aria-label': 'Kembali', onclick: () => history.length > 1 ? history.back() : (location.hash = href('diary')) }, icon('back'));
const main = h('main', { id: 'view', tabindex: '-1' });
const offlineTag = h('span', { class: 'bar-offline', hidden: true, role: 'status' }, 'Offline');
const updateBar = h('div', { class: 'update-bar', hidden: true, role: 'status' },
  h('p', null, 'Versi baru tersedia.'),
  h('button', { class: 'btn btn-small', type: 'button', onclick: () => applyUpdate() }, 'Muat ulang'));
const tabLinks = TABS.map(t => h('a', { href: href(t.name), class: 'tab', title: t.label, 'aria-label': t.label, dataset: { tab: t.name } }, icon(t.icon)));
const tabsNav = h('nav', { class: 'tabs', 'aria-label': 'Navigasi utama' }, tabLinks);

document.body.replaceChildren(
  h('header', { class: 'bar' }, backBtn, mark, titleEl, offlineTag),
  updateBar,
  main,
  tabsNav,
);
document.documentElement.dataset.version = APP_VERSION;

function startApp() {
tabsNav.hidden = false;
startRouter(route => {
  const view = (views[route.name] || views.diary)(route.params);
  titleEl.textContent = view.title;
  document.title = `${view.title} · CS`;
  backBtn.hidden = !view.back;
  mark.hidden = Boolean(view.back);
  const active = TABS.find(t => t.match.includes(route.name));
  for (const a of tabLinks) a.toggleAttribute('aria-current', a.dataset.tab === active?.name);
  mount(main, view.body);
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
});

// Ask for persistent storage once the first entry exists (desain 07 K1).
let persistTimer = null;
const askPersist = () => { clearTimeout(persistTimer); persistTimer = setTimeout(() => ensurePersistOnce().catch(() => {}), 1500); };
entries.onChange(askPersist);
askPersist();
}

/**
 * Desain 07 K3: before a migration that rewrites stored data, offer a backup of the data as it is.
 * Nothing opens the database at the new version until the user continues.
 */
function upgradeScreen({ entries: n }) {
  return new Promise(resolve => {
    titleEl.textContent = 'Pembaruan data';
    document.title = 'Pembaruan data · CS';
    backBtn.hidden = true;
    tabsNav.hidden = true;   // nothing to open until the data is upgraded
    const status = h('p', { class: 'msg', role: 'status' });
    const saveBtn = h('button', { class: 'btn btn-wide', type: 'button' }, icon('download'), 'Unduh backup dulu');
    const goBtn = h('button', { class: 'btn btn-ghost btn-wide', type: 'button' }, 'Lanjutkan');
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      status.textContent = 'Menyiapkan file…';
      try {
        const file = await exportBeforeUpgrade();
        if (canShareFiles(file)) await shareFile(file, { title: file.name }).catch(() => download(file));
        else download(file);
        status.textContent = `Tersimpan: ${file.name}. Sekarang ketuk Lanjutkan.`;
        goBtn.className = 'btn btn-wide';
      } catch (err) {
        logError(err, { where: 'upgrade.export' });
        status.textContent = `Gagal membuat backup: ${err.message}`;
      } finally { saveBtn.disabled = false; }
    });
    goBtn.addEventListener('click', async () => {
      goBtn.disabled = saveBtn.disabled = true;
      status.textContent = 'Mengubah data… Jangan tutup aplikasi.';
      // Run the migration here so the message stays up while it works (a few seconds for thousands of entries).
      try { await openDB(); } catch (err) { logError(err, { where: 'upgrade.migrate' }); }
      resolve();
    });
    mount(main, h('section', { class: 'upgrade' },
      h('h2', null, 'Cinescope sekarang bisa mencatat film dan TV series'),
      h('p', null, `Supaya itu bisa, cara ${n.toLocaleString('id-ID')} catatanmu disimpan perlu diubah sekali. Isinya tidak berubah.`),
      h('p', null, 'Sebaiknya unduh backup dulu. Kalau ada yang salah, file itu bisa diimpor lagi di Pengaturan.'),
      h('div', { class: 'editor-actions' }, saveBtn, goBtn),
      status));
    main.focus({ preventScroll: true });
  });
}

pendingUpgrade()
  .then(p => (p ? upgradeScreen(p) : null))
  .catch(err => logError(err, { where: 'upgrade.check' }))
  .finally(startApp);

// Offline label in the bar and "Versi baru tersedia" (desain 07 K10: never reloads by itself).
onPwaChange(s => { offlineTag.hidden = s.online; updateBar.hidden = !s.waiting; });
startPwa().catch(err => logError(err, { where: 'pwa.start' }));
