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
