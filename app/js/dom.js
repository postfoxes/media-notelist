// Minimal DOM builder. Never parses HTML: all text becomes text nodes (docs/design/08 S1).

const FORBIDDEN = new Set(['innerHTML', 'outerHTML', 'srcdoc']);

/**
 * Create an element.
 * @param {string} tag
 * @param {Record<string, any>|null} [attrs] class, style (object; `--name` keys set custom properties), dataset (object),
 *   on<Event> (function), boolean attributes (true/false), other attributes (string/number).
 * @param {...any} children strings, numbers, Nodes, arrays, null/false (skipped)
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (FORBIDDEN.has(key)) throw new Error(`h(): attribute "${key}" is not allowed`);
    if (value == null || value === false) continue;
    if (key === 'class') el.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : value;
    else if (key === 'style') for (const [k, v] of Object.entries(value)) k.startsWith('--') ? el.style.setProperty(k, v) : (el.style[k] = v);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  append(el, children);
  return el;
}

/** Append children (same rules as h) to a parent. */
export function append(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return parent;
}

/** Replace all children of a parent. */
export function mount(parent, ...children) {
  parent.replaceChildren();
  return append(parent, children);
}

/** Inline SVG icon from the sprite-free icon set below (paths are static, trusted strings). */
const ICONS = {
  diary: 'M5 3h11l3 3v15H5zM8 8h8M8 12h8M8 16h5',
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20',
  settings: 'M19.07 9.81L21.41 10.09 21.41 13.91 19.07 14.19 18.55 15.45 20.00 17.30 17.30 20.00 15.45 18.55 14.19 19.07 13.91 21.41 10.09 21.41 9.81 19.07 8.55 18.55 6.70 20.00 4.00 17.30 5.45 15.45 4.93 14.19 2.59 13.91 2.59 10.09 4.93 9.81 5.45 8.55 4.00 6.70 6.70 4.00 8.55 5.45 9.81 4.93 10.09 2.59 13.91 2.59 14.19 4.93 15.45 5.45 17.30 4.00 20.00 6.70 18.55 8.55zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z', // gear
  back: 'M15 5 8 12l7 7',
  star: 'M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  heart: 'M12 20s-7.5-4.6-9.2-9.3C1.6 7.4 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.4 4.4 6.7C19.5 15.4 12 20 12 20z',
  rewatch: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7',
  review: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7',
  plus: 'M12 5v14M5 12h14',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  slides: 'M7 4h10v16H7zM3 6v12M21 6v12',
  filter: 'M4 6h16M7 12h10M10 18h4',
  close: 'M6 6l12 12M18 6 6 18',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  download: 'M12 3v12M7 10l5 5 5-5M5 20h14',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  stats: 'M4 20h16M6.5 20v-6M12 20V5M17.5 20v-10',
  podium: 'M3 20h18M9 20V7h6v13M3 20v-8h6M15 20v-5h6',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
};

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name] || '');
  svg.append(path);
  return svg;
}
