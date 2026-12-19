// ManaVault - componenti di interfaccia comuni
import { symbolUrl } from './scryfall.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const eur = (v) => v == null ? '—' : v.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });

// ---------- Icone (SVG inline) ----------
const P = {
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  collection: '<rect x="3" y="4" width="13" height="17" rx="2"/><path d="M8 2h11a2 2 0 0 1 2 2v15"/>',
  deck: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M3 6v13M21 6v13"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  sort: '<path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  drag: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  flash: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  impexp: '<path d="M7 4v13M3 13l4 4 4-4M17 20V7M13 11l4-4 4 4"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  zone: '<path d="M4 6h16M4 12h10M4 18h6"/>',
  hand: '<rect x="3" y="6" width="8" height="12" rx="1.5" transform="rotate(-12 7 12)"/><rect x="13" y="6" width="8" height="12" rx="1.5" transform="rotate(12 17 12)"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'
};
export const icon = (name, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// ---------- Simboli di mana ----------
export function mana(cost, cls = '') {
  if (!cost) return '';
  return `<span class="mana ${cls}">` + cost.split(' // ').map(part =>
    (part.match(/\{[^}]+\}/g) || []).map(s => {
      const sym = s.slice(1, -1);
      return `<img src="${symbolUrl(sym)}" alt="{${esc(sym)}}" loading="lazy">`;
    }).join('')
  ).join('<i class="sep">//</i>') + '</span>';
}
export function colorPips(colors) {
  if (!colors || !colors.length) return mana('{C}');
  return mana(colors.map(c => `{${c}}`).join(''));
}
export const RARITY = { common: 'Comune', uncommon: 'Non comune', rare: 'Rara', mythic: 'Mitica', special: 'Speciale', bonus: 'Bonus' };

// ---------- Toast ----------
export function toast(msg, type = '') {
  const root = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2200);
  setTimeout(() => el.remove(), 2600);
}

// ---------- Modali / fogli dal basso ----------
const stack = [];
export function modal({ title = '', body = '', cls = '', onClose, actions } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `
    <div class="modal ${cls}" role="dialog" aria-modal="true">
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Chiudi">${icon('close')}</button>
      </header>
      <div class="modal-body"></div>
      ${actions ? '<footer class="modal-foot"></footer>' : ''}
    </div>`;
  const bodyEl = $('.modal-body', wrap);
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
  const api = {
    el: wrap, body: bodyEl,
    foot: $('.modal-foot', wrap),
    close() {
      if (!wrap.isConnected) return;
      wrap.classList.add('closing');
      setTimeout(() => wrap.remove(), 180);
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      onClose && onClose();
    },
    setTitle(t) { $('.modal-head h2', wrap).textContent = t; }
  };
  if (actions) {
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.cls || '');
      b.innerHTML = a.html || esc(a.label);
      b.onclick = () => a.onClick(api);
      api.foot.appendChild(b);
    });
  }
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) api.close(); });
  $('#modals').appendChild(wrap);
  stack.push(api);
  return api;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });
export const closeAllModals = () => [...stack].forEach(m => m.close());

export function confirmDialog(text, okLabel = 'Conferma', danger = false) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title: 'Conferma', body: `<p>${esc(text)}</p>`, cls: 'small',
      onClose: () => { if (!done) res(false); },
      actions: [
        { label: 'Annulla', cls: 'ghost', onClick: (m) => m.close() },
        { label: okLabel, cls: danger ? 'danger' : 'primary', onClick: (m) => { done = true; res(true); m.close(); } }
      ]
    });
  });
}

export function numberDialog(text, max, initial = max) {
  return new Promise(res => {
    let done = false;
    const body = document.createElement('div');
    body.innerHTML = `<p>${esc(text)}</p><div class="stepper big"><button data-d="-1">${icon('minus')}</button><output>${initial}</output><button data-d="1">${icon('plus')}</button></div>`;
    let v = initial;
    body.addEventListener('click', e => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      v = Math.min(max, Math.max(1, v + +b.dataset.d));
      $('output', body).textContent = v;
    });
    modal({
      title: 'Quantità', body, cls: 'small', onClose: () => { if (!done) res(0); },
      actions: [
        { label: 'Annulla', cls: 'ghost', onClick: m => m.close() },
        { label: 'Sposta', cls: 'primary', onClick: m => { done = true; res(v); m.close(); } }
      ]
    });
  });
}

// Scelta singola in un foglio (es. ordinamento)
export function choiceSheet(title, options, current) {
  return new Promise(res => {
    let done = false;
    const body = document.createElement('div');
    body.className = 'choice-list';
    body.innerHTML = options.map(([v, l]) =>
      `<button class="choice ${v === current ? 'on' : ''}" data-v="${esc(v)}">${esc(l)}${v === current ? icon('check') : ''}</button>`).join('');
    const m = modal({ title, body, cls: 'sheet', onClose: () => { if (!done) res(null); } });
    body.addEventListener('click', e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      done = true; res(b.dataset.v); m.close();
    });
  });
}

// ---------- Drag & drop con puntatore (funziona anche col dito) ----------
// container: elemento con figli trascinabili [data-drag-id]; handle: selettore della maniglia (opzionale)
// zones: selettore dei contenitori di destinazione (per spostare fra liste)
let dragActive = false;
document.addEventListener('touchmove', e => { if (dragActive) e.preventDefault(); }, { passive: false });
export function sortable(container, { handle, item = '[data-drag-id]', zones, onDrop, longPress = 0 }) {
  let drag = null;
  container.addEventListener('contextmenu', e => { if (drag || e.target.closest(item)) e.preventDefault(); });
  container.addEventListener('pointerdown', e => {
    const it = e.target.closest(item);
    if (!it || !container.contains(it)) return;
    if (handle && !e.target.closest(handle)) return;
    if (e.button && e.button !== 0) return;
    const start = () => {
      const r = it.getBoundingClientRect();
      const ghost = it.cloneNode(true);
      ghost.classList.add('drag-ghost');
      ghost.style.width = r.width + 'px';
      ghost.style.left = r.left + 'px';
      ghost.style.top = r.top + 'px';
      document.body.appendChild(ghost);
      it.classList.add('dragging');
      dragActive = true;
      drag = { it, ghost, dy: e.clientY - r.top, dx: e.clientX - r.left, target: null, before: null };
      navigator.vibrate && navigator.vibrate(15);
    };
    let timer = null;
    const sx = e.clientX, sy = e.clientY;
    const lp = typeof longPress === 'function' ? longPress(it, e) : longPress;
    if (lp) timer = setTimeout(start, lp); else { e.preventDefault(); start(); }
    const move = ev => {
      if (!drag) {
        if (timer && (Math.abs(ev.clientX - sx) > 8 || Math.abs(ev.clientY - sy) > 8)) { clearTimeout(timer); timer = null; cleanup(); }
        return;
      }
      ev.preventDefault();
      drag.ghost.style.top = (ev.clientY - drag.dy) + 'px';
      drag.ghost.style.left = (ev.clientX - drag.dx) + 'px';
      drag.ghost.style.display = 'none';
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      drag.ghost.style.display = '';
      $$('.drop-over').forEach(x => x.classList.remove('drop-over'));
      const zone = under && (zones ? under.closest(zones) : (container.contains(under) ? container : null));
      drag.target = zone;
      if (zone) {
        zone.classList.add('drop-over');
        const sibs = $$(item, zone).filter(x => x !== drag.it);
        drag.before = sibs.find(s => { const r = s.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }) || null;
        if (!zones) {
          if (drag.before) drag.before.parentNode.insertBefore(drag.it, drag.before);
          else { const all = $$(item, zone); const last = all[all.length - 1]; if (last && last !== drag.it) last.after(drag.it); }
        }
      }
      // scorrimento automatico vicino ai bordi
      if (ev.clientY < 70) window.scrollBy(0, -10); else if (ev.clientY > innerHeight - 70) window.scrollBy(0, 10);
    };
    const up = () => {
      clearTimeout(timer);
      if (drag) {
        drag.ghost.remove();
        drag.it.classList.remove('dragging');
        $$('.drop-over').forEach(x => x.classList.remove('drop-over'));
        // evita che il rilascio venga interpretato come un tocco
        const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 350);
        onDrop && onDrop({ id: drag.it.dataset.dragId, zone: drag.target, before: drag.before && drag.before.dataset.dragId, order: $$(item, container).map(x => x.dataset.dragId) });
      }
      drag = null;
      dragActive = false;
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
}

export function download(filename, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function pickFile(accept) {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => {
      const f = i.files[0]; if (!f) return res(null);
      const r = new FileReader(); r.onload = () => res(r.result); r.readAsText(f);
    };
    i.click();
  });
}

// Barra di ricerca con suggerimenti
export function bindSuggest(input, listEl, fetcher, onPick) {
  let seq = 0;
  const run = debounce(async () => {
    const my = ++seq;
    const v = input.value.trim();
    if (v.length < 2) { listEl.hidden = true; return; }
    let items = [];
    try { items = await fetcher(v); } catch (e) { items = []; }
    if (my !== seq) return;
    listEl.innerHTML = items.slice(0, 12).map((it, i) => `<button data-i="${i}">${it.html || esc(it.label)}</button>`).join('');
    listEl.hidden = !items.length;
    listEl._items = items;
  }, 220);
  input.addEventListener('input', run);
  input.addEventListener('focus', () => { if (listEl._items && listEl._items.length && input.value.trim().length >= 2) listEl.hidden = false; });
  listEl.addEventListener('pointerdown', e => e.preventDefault());
  listEl.addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    listEl.hidden = true;
    onPick(listEl._items[+b.dataset.i]);
  });
  input.addEventListener('blur', () => setTimeout(() => listEl.hidden = true, 150));
  return { clear() { seq++; listEl.hidden = true; listEl._items = []; } };
}
