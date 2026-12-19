// ManaVault - avvio, menu e navigazione fra le pagine (router basato su #hash)
import { state, onChange } from './store.js';
import { $, $$, icon, closeAllModals } from './ui.js';
import { openScanner, preloadOCR, preloadNames } from './scanner.js';
import { renderHome } from './home.js';
import { renderCollection } from './collection.js';
import { renderDecks, renderDeck } from './decks.js';
import { renderSettings } from './settings.js';

const NAV = {
  home: ['home', 'Home'], collection: ['collection', 'Collezione'], decks: ['deck', 'Deckbuilder'],
  quiz: ['quiz', 'Quiz'], settings: ['settings', 'Impostazioni']
};
$$('[data-nav]').forEach(a => { const [ic, label] = NAV[a.dataset.nav]; a.innerHTML = `<span class="nav-ic">${icon(ic)}</span>${label}`; });

const drawer = $('#drawer');
const openDrawer = () => { drawer.hidden = false; requestAnimationFrame(() => drawer.classList.add('open')); };
const closeDrawer = () => { drawer.classList.remove('open'); setTimeout(() => drawer.hidden = true, 200); };
$('#menuBtn').addEventListener('click', openDrawer);
drawer.addEventListener('click', e => { if (e.target === drawer || e.target.closest('a')) closeDrawer(); });

$('#fab').addEventListener('click', () => openScanner());

// Trascinando dal bordo sinistro verso il centro si apre il menu (e trascinando a sinistra si chiude)
(() => {
  const panel = $('.drawer', drawer);
  let sx = 0, sy = 0, mode = null, opening = false, w = 0, dx = 0;
  const busy = () => document.getElementById('scanner') || $('#modals').children.length;
  window.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || busy()) return;
    const t = e.touches[0];
    const isOpen = !drawer.hidden && drawer.classList.contains('open');
    if (!isOpen && t.clientX > 30) return;
    sx = t.clientX; sy = t.clientY; dx = 0; mode = 'wait'; opening = !isOpen;
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (!mode) return;
    if (mode === 'block') { e.preventDefault(); return; }
    const t = e.touches[0];
    const mx = t.clientX - sx, my = t.clientY - sy;
    if (mode === 'wait') {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(my) > Math.abs(mx)) { mode = null; return; }
      if (opening ? mx < 0 : mx > 0) { mode = opening ? null : 'block'; if (mode) e.preventDefault(); return; }
      mode = 'drag';
      drawer.hidden = false; drawer.classList.add('dragging', 'open');
      w = panel.getBoundingClientRect().width;
    }
    e.preventDefault();
    dx = mx;
    const pos = opening ? Math.min(0, -w + dx) : Math.min(0, dx);
    panel.style.transform = `translateX(${pos}px)`;
    drawer.style.background = `rgba(0,0,0,${0.55 * (1 + pos / w)})`;
  }, { passive: false });
  window.addEventListener('touchend', () => {
    if (mode !== 'drag') { mode = null; return; } // a menu aperto, verso destra non succede nulla
    mode = null;
    const stop = ev => { ev.preventDefault(); ev.stopPropagation(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 400);
    drawer.classList.remove('dragging');
    panel.style.transform = ''; drawer.style.background = '';
    const open = opening ? dx > w * 0.3 : dx > -w * 0.3;
    if (open) drawer.classList.add('open'); else closeDrawer();
  });
})();

let cleanup = null;
function route() {
  const hash = location.hash || '#/home';
  const [, page, arg] = hash.split('/');
  closeAllModals();
  if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
  // nuovo contenitore a ogni pagina: così i gestori di eventi della pagina precedente spariscono
  const old = $('#view');
  const view = document.createElement('main');
  view.id = 'view';
  old.replaceWith(view);
  view.className = 'page-' + (page || 'home');
  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === page || (page === 'deck' && a.dataset.nav === 'decks')));
  document.body.dataset.page = page || 'home';
  switch (page) {
    case 'collection': cleanup = renderCollection(view); break;
    case 'decks': cleanup = renderDecks(view); break;
    case 'deck': cleanup = renderDeck(view, arg); break;
    case 'settings': cleanup = renderSettings(view); break;
    default: cleanup = renderHome(view);
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
route();

// Precaricamento discreto del motore OCR e dei nomi: così la prima scansione parte subito
const idle = window.requestIdleCallback || (fn => setTimeout(fn, 1500));
idle(() => { preloadNames(); setTimeout(() => preloadOCR().catch(() => {}), 1500); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
