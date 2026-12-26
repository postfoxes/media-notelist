// PWA glue (Langkah 08): service worker registration, "Versi baru tersedia" flow, install prompt,
// online/offline state. The worker itself is app/sw.js.
const listeners = new Set();
let updateRequested = false;   // reload only for an update the user asked for, not the first install
const state = { registration: null, waiting: null, newVersion: null, installEvent: null, online: navigator.onLine !== false, enabled: false };

export const pwaState = () => ({ ...state, standalone: isStandalone(), canInstall: Boolean(state.installEvent) });
export function onPwaChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = () => { for (const fn of listeners) { try { fn(pwaState()); } catch { /* ignore */ } } };

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const DEV_FLAG = 'cs.sw';

/**
 * On the local dev server the worker is off by default (it would serve stale files while editing).
 * ?sw=1 turns it on for testing, ?sw=0 turns it off and removes it.
 */
function wanted() {
  const q = new URLSearchParams(location.search).get('sw');
  try {
    if (q === '1') localStorage.setItem(DEV_FLAG, '1');
    if (q === '0') localStorage.removeItem(DEV_FLAG);
    return !LOCAL.test(location.hostname) || localStorage.getItem(DEV_FLAG) === '1';
  } catch { return !LOCAL.test(location.hostname); }
}

async function removeWorker() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map(r => r.unregister()));
  for (const k of await caches.keys()) if (k.startsWith('cinescope-')) await caches.delete(k);
}

function track(reg) {
  state.registration = reg;
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') refreshWaiting(); });
  });
  refreshWaiting();
}

/** A waiting worker next to an active one = a new version (the very first install is not "new"). */
function refreshWaiting() {
  const reg = state.registration;
  const next = reg.waiting && reg.active ? reg.waiting : null;
  if (next !== state.waiting) {
    state.waiting = next;
    state.newVersion = null;
    next?.postMessage('VERSION');   // answered by the 'message' listener in startPwa
  }
  emit();
}

export async function startPwa() {
  addEventListener('online', () => { state.online = true; emit(); });
  addEventListener('offline', () => { state.online = false; emit(); });
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); state.installEvent = ev; emit(); });
  addEventListener('appinstalled', () => { state.installEvent = null; emit(); });
  if (!('serviceWorker' in navigator)) return;
  if (!wanted()) { await removeWorker().catch(() => {}); return; }
  state.enabled = true;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !updateRequested) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.addEventListener('message', ev => {
    if (ev.data?.type !== 'VERSION' || !state.waiting || ev.source !== state.waiting) return;
    state.newVersion = String(ev.data.version).slice(0, 20);
    emit();
  });
  navigator.serviceWorker.startMessages?.();
  // updateViaCache: only sw-manifest.js changes between releases, and the browser may otherwise
  // read it from the HTTP cache (10 minutes on GitHub Pages) and miss a new version.
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
  track(reg);
  // Check for a new version when the app comes back to the foreground (at most hourly).
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - last > 60 * 60 * 1000) { last = Date.now(); reg.update().catch(() => {}); }
  });
  emit();
}

/** User tapped "Muat ulang": activate the waiting version; controllerchange reloads the page. */
export function applyUpdate() {
  updateRequested = true;
  if (state.waiting) state.waiting.postMessage('SKIP_WAITING');
  else location.reload();
}

const INSTALL_TIMEOUT_MS = 90_000;

/** Resolves when the worker finished installing; rejects when it failed (e.g. connection lost) or takes too long. */
function installed(w) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Unduhan versi baru terlalu lama.')), INSTALL_TIMEOUT_MS);
    const look = () => {
      if (w.state === 'installing') return;
      clearTimeout(timer);
      if (w.state === 'redundant') reject(new Error('Unduhan versi baru gagal.')); else resolve();
    };
    w.addEventListener('statechange', look);
    look();
  });
}

/**
 * Ask the server for a newer version now and wait until it is downloaded.
 * @param {{ onDownload?: () => void }} [opts] called when a new version was found and is being downloaded
 * @returns {Promise<boolean>} true when a new version is ready for applyUpdate()
 * @throws when the check or the download fails, so a failure is never reported as "up to date"
 */
export async function checkForUpdate({ onDownload } = {}) {
  const reg = state.registration;
  if (!reg) throw new Error('Service worker belum siap.');
  await reg.update();
  if (reg.installing && reg.active) { onDownload?.(); await installed(reg.installing); }
  refreshWaiting();
  return Boolean(state.waiting);
}

/** Show the browser's install dialog (Chromium). Resolves 'accepted' | 'dismissed' | 'unavailable'. */
export async function promptInstall() {
  const ev = state.installEvent;
  if (!ev) return 'unavailable';
  ev.prompt();
  const { outcome } = await ev.userChoice;
  state.installEvent = null;
  emit();
  return outcome;
}
