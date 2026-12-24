// Small shared pieces: state, formatting, icons, dialogs, toasts, sound.
export const S = { game: null, tab: 'market', sub: {}, open: null, side: 'buy', qty: 1, city: null, scene: null, busy: false, screen: 'title' };
export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plain = (s) => esc(String(s ?? '').replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').replace(/ {2,}/g, ' ').trim());
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const short = (n) => { const a = Math.abs(n), s = n < 0 ? '-$' : '$'; return a >= 1e6 ? `${s}${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M` : a >= 1e4 ? `${s}${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K` : s + Math.round(a).toLocaleString('en-US'); };
export const plural = (n, w) => `${n} ${n === 1 ? w : w === 'person' ? 'people' : w + 's'}`;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const P = {
  market: 'M4 19V5m0 14h16M8 15l3.5-4 3 2.5L20 7', city: 'M3 21h18M5 21V8l6-3v16m0-11 8 3v8M8 11v0M8 15v0m7 1v0', cartel: 'M4 19V9l4 3 4-7 4 7 4-3v10z', trade: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', travel: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  money: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 10v4m12-4v4', you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 9c.6-4 3.700-6 7.500-6s6.900 2 7.500 6', phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 15h2', gear: 'M4 7h10m4 0h2M4 17h2m4 0h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  heart: 'M12 20S4 14.500 4 9a4.200 4.200 0 0 1 8-2 4.200 4.200 0 0 1 8 2c0 5.500-8 11-8 11Z', heat: 'M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.500 2C11 9 10.500 6 12 3Z', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.500 10 17l9-10', next: 'M5 5l8 7-8 7zM17 5v14', back: 'M15 5l-7 7 7 7',
  dealer: 'M5 8h14l-1.200 12H6.200zM9 8V6.500a3 3 0 0 1 6 0V8', enforcer: 'M12 3l7 3v5.500c0 4.500-3 7.700-7 9.500-4-1.800-7-5-7-9.500V6z', chemist: 'M10 3h4m-3.200 0v6L5.500 18.500A1.700 1.700 0 0 0 7 21h10a1.700 1.700 0 0 0 1.500-2.500L13.200 9V3M8 15h8', grower: 'M12 21v-9m0 0c0-4 2.500-6.500 7-7 0 4.500-2.500 7-7 7Zm0 3c0-3-2-5-6-5.500 0 3.500 2 5.500 6 5.500Z', hauler: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', boss: 'M4 18V8l4.500 3.500L12 5l3.500 6.500L20 8v10z',
  shoot: 'M12 4v4m0 8v4M4 12h4m8 0h4M12 13.200a1.200 1.200 0 1 0 0-2.400 1.200 1.200 0 0 0 0 2.400Z', heavy: 'M12 2.500l2.600 6 6.400-1-4.200 4.800 3.200 5.700-6-1.800-2 5.800-2-5.800-6 1.800 3.200-5.700L3 7.500l6.400 1z', cover: 'M4 20v-7h16v7M7 13V8h10v5', stunned: 'M5 12h2m5 0h0m5 0h2', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-13v2m0 14v2M3 12h2m14 0h2M5.600 5.600 7 7m10 10 1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400', moon: 'M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500Z', police: 'M12 3l7 3v5.500c0 4.500-3 7.700-7 9.500-4-1.800-7-5-7-9.500V6zM12 8l1.100 2.400 2.600.3-1.900 1.800.5 2.600L12 13.800l-2.300 1.300.5-2.600-1.900-1.800 2.600-.3z', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7'
};
export const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.you}"/></svg>`;

export const btn = (label, action, data = {}, { cls = '', off = '', title = '' } = {}) =>
  `<button class="btn ${cls}" data-a="${action}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}${off ? ' disabled' : ''}${off || title ? ` title="${esc(off || title)}"` : ''}>${label}</button>`;
export const bar = (v, max, cls = '') => `<span class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%"></i></span>`;
export const spark = (h, w = 64, ht = 20) => {
  if (!h || h.length < 2) return '';
  const lo = Math.min(...h), hi = Math.max(...h), r = hi - lo || 1, pt = h.map((v, i) => `${((i / (h.length - 1)) * (w - 4) + 2).toFixed(1)},${(ht - 3 - ((v - lo) / r) * (ht - 6)).toFixed(1)}`), [x, y] = pt[pt.length - 1].split(',');
  return `<svg class="spark" width="${w}" height="${ht}" aria-hidden="true"><polyline points="${pt.join(' ')}"/><circle cx="${x}" cy="${y}" r="2"/></svg>`;
};

export function sfx(name) { const A = window.Audio; if (S.game && S.game.settings.sfxOn === false) return; try { if (A && A['sfx' + name]) A['sfx' + name](); } catch (_) { /* no audio device */ } }

export function toast(text, kind = '') {
  if (!text) return;
  const t = document.createElement('div'); t.className = `toast ${kind}`; t.innerHTML = plain(text);
  $('#toasts').append(t); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, 2600 + Math.min(3000, text.length * 28));
}

let closeTop = null;
/** Show a dialog; resolves with the value of the button pressed. */
export function ask({ title, face = '', body = '', buttons = [{ label: 'Continue', value: true }], cls = '', dismiss, wire }) {
  return new Promise((resolve) => {
    const m = $('#modal'), before = document.activeElement;
    m.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt" tabindex="-1">${face}${title}</h2><div class="sheet-body">${body}</div><div class="sheet-foot">${buttons.map((b, i) => `<button class="btn ${b.cls || (i === 0 && buttons.length < 3 ? 'primary' : '')}" data-v="${i}" ${b.off ? 'disabled' : ''}><span>${b.label}</span>${b.note ? `<small>${b.note}</small>` : ''}</button>`).join('')}</div></div>`;
    m.className = 'on';
    const done = (v) => { m.className = ''; m.innerHTML = ''; m.onclick = null; closeTop = null; if (before && before.isConnected) before.focus({ preventScroll: true }); resolve(v); };
    m.onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { sfx('Click'); done(buttons[+b.dataset.v].value); } else if (e.target === m && dismiss !== undefined) done(dismiss); };
    closeTop = dismiss !== undefined ? () => done(dismiss) : null;
    if (wire) wire(m, done);
    $('#mt').focus({ preventScroll: true });
  });
}
export const modalOpen = () => $('#modal').className === 'on';
export const closeModal = () => closeTop && closeTop();
addEventListener('keydown', (e) => { // keep focus inside an open dialog
  if (!modalOpen()) return;
  if (e.key === 'Escape') { closeModal(); return; }
  const f = $$('#modal button:not([disabled]), #modal input, #modal select'); if (!f.length) return;
  if (/^[1-9]$/.test(e.key) && !e.target.matches('input')) { const b = $$('#modal .sheet-foot button:not([disabled])')[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
  if (e.key === 'Tab') { const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
});
