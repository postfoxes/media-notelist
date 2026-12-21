// App entry: builds the shell and renders the view for the current route.
import { h, mount, icon } from './dom.js';
import { startRouter, href } from './router.js';
import { views } from './views/placeholders.js';
import { APP_VERSION } from '../version.js';

const TABS = [
  { name: 'diary', label: 'Diary', icon: 'diary', match: ['diary', 'entryDetail', 'entryEdit', 'anime', 'story'] },
  { name: 'search', label: 'Cari', icon: 'search', match: ['search', 'entryNew'] },
  { name: 'settings', label: 'Pengaturan', icon: 'settings', match: ['settings'] },
];

const titleEl = h('h1', { class: 'bar-title' });
const mark = h('a', { class: 'bar-mark', href: href('diary'), title: 'Cinescope', 'aria-label': 'Cinescope, ke Diary' }, 'C', h('span', null, 'S'));
const backBtn = h('button', { class: 'bar-back', type: 'button', 'aria-label': 'Kembali', onclick: () => history.length > 1 ? history.back() : (location.hash = href('diary')) }, icon('back'));
const main = h('main', { id: 'view', tabindex: '-1' });
const tabLinks = TABS.map(t => h('a', { href: href(t.name), class: 'tab', dataset: { tab: t.name } }, icon(t.icon), h('span', null, t.label)));
const navLinks = TABS.map(t => h('a', { href: href(t.name), dataset: { tab: t.name } }, t.label));

document.body.replaceChildren(
  h('header', { class: 'bar' }, backBtn, mark, titleEl, h('nav', { class: 'bar-nav', 'aria-label': 'Navigasi utama' }, navLinks)),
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
  for (const a of [...tabLinks, ...navLinks]) a.toggleAttribute('aria-current', a.dataset.tab === active?.name);
  mount(main, view.body);
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
});
