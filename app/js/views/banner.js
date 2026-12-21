// In-app alerts above the diary (desain 07 "Alert"): backup reminder (K2) and storage almost full.
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import * as entries from '../entries.js';
import { getMeta } from '../backup.js';
import { needsBackupReminder } from '../logic/backup.js';

const SNOOZE_KEY = 'cs.backupSnoozeUntil';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

const snoozed = () => { try { return Number(localStorage.getItem(SNOOZE_KEY) || 0) > Date.now(); } catch { return false; } };

export function reminderBanner() {
  const box = h('div', { class: 'banners', role: 'status' });
  (async () => {
    const out = [];
    const est = await navigator.storage?.estimate?.().catch(() => null);
    if (est?.quota && est.usage / est.quota > 0.8) {
      out.push(h('div', { class: 'banner' },
        h('p', null, 'Penyimpanan perangkat hampir penuh. Ekspor backup sekarang, lalu kosongkan ruang.'),
        h('a', { class: 'link-btn', href: href('settings') }, 'Ke Pengaturan')));
    }
    if (!snoozed()) {
      const [lastBackupAt, page] = await Promise.all([getMeta('lastBackupAt'), entries.listDiary({ limit: 100_000 })]);
      if (needsBackupReminder({ lastBackupAt, entries: page.items })) {
        const later = h('button', { class: 'link-btn', type: 'button' }, 'Nanti');
        const el = h('div', { class: 'banner' },
          h('p', null, lastBackupAt ? 'Sudah lebih dari 30 hari sejak backup terakhir, dan ada catatan baru.' : 'Kamu belum pernah membuat backup. Catatan hanya tersimpan di perangkat ini.'),
          h('a', { class: 'link-btn', href: href('settings') }, 'Backup sekarang'), later);
        later.addEventListener('click', () => { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS)); } catch { /* ignore */ } el.remove(); });
        out.push(el);
      }
    }
    mount(box, out);
  })().catch(() => {});
  return box;
}
