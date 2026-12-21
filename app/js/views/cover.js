// Cover image with a colour + initials fallback when the URL is missing or fails (K8).
import { h } from '../dom.js';

export function initials(title) {
  const words = String(title || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

/**
 * @param {object} anime AnimeSnapshot
 * @param {{ size?: 'medium'|'large', className?: string }} [opts]
 */
export function cover(anime, { size = 'medium', className = 'cover' } = {}) {
  const url = anime?.cover?.[size] || anime?.cover?.medium || null;
  const box = h('div', { class: className, 'aria-hidden': 'true' });
  if (anime?.cover?.color) box.style.backgroundColor = anime.cover.color;
  const fallback = () => box.replaceChildren(h('span', { class: 'cover-initials' }, initials(anime?.title?.romaji)));
  if (!url) { fallback(); return box; }
  const img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', crossorigin: 'anonymous', width: 100, height: 142 });
  // A copy cached earlier without CORS headers fails a crossorigin load: retry once as a plain image.
  img.addEventListener('error', () => {
    if (!img.hasAttribute('crossorigin')) return fallback();
    img.removeAttribute('crossorigin');
    img.src = url;
  });
  box.append(img);
  return box;
}
