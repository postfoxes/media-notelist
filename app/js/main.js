// App entry: builds the shell and renders the view for the current route.
import { h, mount, icon } from './dom.js';
import { startRouter, href } from './router.js';
import { views } from './views/placeholders.js';
import { APP_VERSION } from '../version.js';
import { installGlobalHandlers, logError } from './errorlog.js';
import * as entries from './entries.js';
import { ensurePersistOnce } from './backup.js';
import { startPwa, onPwaChange, applyUpdate } from './pwa.js';

installGlobalHandlers();

const TABS = [
  { name: 'diary', label: 'Diary', icon: 'diary', match: ['diary', 'entryDetail', 'entryEdit', 'anime', 'story', 'longReview', 'slides'] },
  { name: 'rankings', label: 'List', icon: 'list', match: ['rankings', 'ranking', 'rankingStory'] },
  { name: 'search', label: 'Cari', icon: 'search', match: ['search', 'entryNew'] },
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

document.body.replaceChildren(
  h('header', { class: 'bar' }, backBtn, mark, titleEl, offlineTag),
  updateBar,
  main,
  h('nav', { class: 'tabs', 'aria-label': 'Navigasi utama' }, tabLinks),
);
document.documentElement.dataset.version = APP_VERSION;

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

// Offline label in the bar and "Versi baru tersedia" (desain 07 K10: never reloads by itself).
onPwaChange(s => { offlineTag.hidden = s.online; updateBar.hidden = !s.waiting; });
startPwa().catch(err => logError(err, { where: 'pwa.start' }));
