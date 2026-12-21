// PWA glue (Langkah 08): service worker registration, "Versi baru tersedia" flow, install prompt,
// online/offline state. The worker itself is app/sw.js.
const listeners = new Set();
let updateRequested = false;   // reload only for an update the user asked for, not the first install
const state = { registration: null, waiting: null, installEvent: null, online: navigator.onLine !== false, enabled: false };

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
  const check = () => {
    // A waiting worker while a controller exists = a new version (the very first install is not "new").
    state.waiting = reg.waiting && navigator.serviceWorker.controller ? reg.waiting : null;
    emit();
  };
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') check(); });
  });
  check();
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
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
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

/** Ask the server for a newer sw.js now. Resolves true when a new version is waiting. */
export async function checkForUpdate() {
  if (!state.registration) return false;
  await state.registration.update();
  await new Promise(r => setTimeout(r, 1500));
  track(state.registration);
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
