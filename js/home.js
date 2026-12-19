// ManaVault - Home
import { state, onChange, cardPrice } from './store.js';
import { $, esc, icon, eur, debounce } from './ui.js';
import { matchesQuery, cardRow, openCardDetail } from './collection.js';

export function renderHome(view) {
  const name = state.settings.name.trim() || 'Planeswalker';
  view.innerHTML = `
    <section class="home">
      <div class="home-center">
        <img class="home-logo" src="img/logo.svg" alt="">
        <h1 class="welcome">${state.settings.gender === 'f' ? 'Bentornata' : 'Bentornato'}, <span>${esc(name)}</span></h1>
        <div class="search big">${icon('search')}<input type="search" placeholder="Cerca nella tua collezione" autocomplete="off" enterkeyhint="search"></div>
        <p class="home-meta muted small"></p>
      </div>
      <div class="cards list home-results"></div>
    </section>`;
  const input = $('input', view);
  const results = $('.home-results', view);
  const draw = () => {
    const col = state.cards.filter(c => c.list === 'collection');
    const tot = col.reduce((s, c) => s + c.qty, 0);
    const val = col.reduce((s, c) => s + (cardPrice(c) || 0) * c.qty, 0);
    $('.home-meta', view).textContent = tot ? `${tot} carte in collezione · ${eur(val)}` : 'Premi + per scansionare la tua prima carta';
    const q = input.value.trim();
    view.querySelector('.home').classList.toggle('searching', !!q);
    if (!q) { results.innerHTML = ''; return; }
    const found = state.cards.filter(c => matchesQuery(c, q)).sort((a, b) => b.added - a.added);
    results.innerHTML = found.slice(0, 30).map(cardRow).join('') ||
      `<div class="empty small">Nessuna carta trovata per "${esc(q)}"</div>`;
    if (found.length > 30) results.insertAdjacentHTML('beforeend', `<a class="btn ghost more" href="#/collection">Vedi tutte le ${found.length} in Collezione</a>`);
  };
  input.addEventListener('input', debounce(draw, 100));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { sessionStorage.setItem('mv-col-q', input.value.trim()); location.hash = '#/collection'; } });
  results.addEventListener('click', e => { const c = e.target.closest('[data-card]'); if (c) openCardDetail(c.dataset.card); });
  draw();
  const off = onChange(draw);
  window.addEventListener('manavault:changed', draw);
  return () => { off(); window.removeEventListener('manavault:changed', draw); };
}
