// ManaVault - Collezione: lista/griglia, cartelle, ordinamento, filtri, dettaglio carta, statistiche
import { state, save, onChange, uid, updateCard, removeCard, cardPrice, CONDITIONS, LANGS } from './store.js';
import { $, $$, esc, icon, mana, eur, modal, confirmDialog, choiceSheet, sortable, toast, RARITY, debounce } from './ui.js';
import { createEditor } from './editor.js';
import { norm } from './matcher.js';

export const SORTS = [['new', 'Più recenti'], ['old', 'Meno recenti'], ['az', 'A - Z'], ['za', 'Z - A']];
const COLORS = [['W', 'Bianco'], ['U', 'Blu'], ['B', 'Nero'], ['R', 'Rosso'], ['G', 'Verde'], ['C', 'Incolore'], ['M', 'Multicolore']];
const TYPES = [['Creature', 'Creatura'], ['Instant', 'Istantaneo'], ['Sorcery', 'Stregoneria'], ['Artifact', 'Artefatto'],
  ['Enchantment', 'Incantesimo'], ['Planeswalker', 'Planeswalker'], ['Land', 'Terra'], ['Battle', 'Battaglia']];

export function matchesQuery(c, q) {
  if (!q) return true;
  const n = norm(q);
  return norm(c.name).includes(n) || norm(c.printedName).includes(n) || norm(c.type).includes(n)
    || norm(c.set).startsWith(n) || norm(c.setName).includes(n);
}

function matchesFilter(c, f) {
  if (f.colors && f.colors.length) {
    const cols = c.colors || [];
    for (const k of f.colors) {
      if (k === 'C' && cols.length) return false;
      if (k === 'M' && cols.length < 2) return false;
      if ('WUBRG'.includes(k) && !cols.includes(k)) return false;
    }
  }
  if (f.rarity && f.rarity.length && !f.rarity.includes(c.rarity)) return false;
  if (f.types && f.types.length && !f.types.every(t => (c.type || '').includes(t))) return false;
  if (f.cond && f.cond.length && !f.cond.includes(c.cond)) return false;
  if (f.lang && f.lang.length && !f.lang.includes(c.lang)) return false;
  if (f.foil === 'yes' && !c.foil) return false;
  if (f.foil === 'no' && c.foil) return false;
  if (f.set && !norm(c.set + ' ' + c.setName).includes(norm(f.set))) return false;
  if (f.cmc !== undefined && f.cmc !== '' && f.cmc !== null) {
    const v = +f.cmc;
    if (v >= 7 ? c.cmc < 7 : Math.floor(c.cmc) !== v) return false;
  }
  if (f.minPrice && (cardPrice(c) ?? 0) < +f.minPrice) return false;
  return true;
}
const filterCount = f => Object.values(f || {}).filter(v => Array.isArray(v) ? v.length : (v !== '' && v != null)).length;

export function sortCards(arr, mode) {
  const by = {
    new: (a, b) => b.added - a.added,
    old: (a, b) => a.added - b.added,
    az: (a, b) => (a.printedName || a.name).localeCompare(b.printedName || b.name, 'it'),
    za: (a, b) => (b.printedName || b.name).localeCompare(a.printedName || a.name, 'it')
  }[mode] || ((a, b) => b.added - a.added);
  return arr.sort(by);
}

export function cardRow(c) {
  const p = cardPrice(c);
  return `<button class="row card-row" data-card="${c.id}">
    <span class="row-main">
      <span class="row-title">${esc(c.printedName || c.name)}</span>
      <span class="row-sub">
        <span class="setcode">${esc(c.set)} #${esc(c.num)}</span>
        ${c.foil ? '<span class="badge foil">Foil</span>' : ''}
        <span class="badge cond c-${esc(c.cond)}">${esc(c.cond)}</span>
        ${c.lang && c.lang !== 'en' ? `<span class="badge">${esc(c.lang.toUpperCase())}</span>` : ''}
      </span>
    </span>
    <span class="row-side">
      ${mana(c.mana)}
      <span class="row-price">${eur(p)}${c.qty > 1 ? ` <b class="qty">×${c.qty}</b>` : ''}</span>
    </span>
  </button>`;
}
export function cardTile(c) {
  return `<button class="tile" data-card="${c.id}">
    <span class="tile-img ${c.foil ? 'is-foil' : ''}"><img src="${esc(c.imgSmall || c.img)}" alt="" loading="lazy">${c.qty > 1 ? `<b class="qty-badge">×${c.qty}</b>` : ''}</span>
    <span class="tile-name">${esc(c.printedName || c.name)}</span>
  </button>`;
}

// ---------- Dettaglio carta (sola lettura + quantità) ----------
export function openCardDetail(id) {
  const c = state.cards.find(x => x.id === id);
  if (!c) return;
  const body = document.createElement('div');
  const draw = () => {
    const folders = state.folders.filter(f => c.folders.includes(f.id)).map(f => esc(f.name));
    body.innerHTML = `
      <div class="detail">
        <div class="detail-img ${c.foil ? 'is-foil' : ''}"><img src="${esc(c.img || c.imgSmall)}" alt="${esc(c.name)}"></div>
        <dl class="detail-fields">
          <dt>Nome</dt><dd><b>${esc(c.printedName || c.name)}</b>${c.printedName && c.printedName !== c.name ? `<br><small>${esc(c.name)}</small>` : ''}</dd>
          <dt>Costo</dt><dd>${mana(c.mana) || '—'}</dd>
          <dt>Tipo</dt><dd>${esc(c.type)}</dd>
          <dt>Set</dt><dd>${esc(c.setName)} <span class="setcode">${esc(c.set)} #${esc(c.num)}</span></dd>
          <dt>Rarità</dt><dd><span class="rar rar-${esc(c.rarity)}">${esc(RARITY[c.rarity] || c.rarity)}</span></dd>
          <dt>Lingua</dt><dd>${esc((LANGS.find(l => l[0] === c.lang) || [, c.lang])[1])}</dd>
          <dt>Foil</dt><dd>${c.foil ? 'Sì' : 'No'}</dd>
          <dt>Condizione</dt><dd>${esc(c.cond)} · ${esc((CONDITIONS.find(x => x[0] === c.cond) || [, ''])[1])}</dd>
          <dt>Prezzo</dt><dd>${eur(cardPrice(c))}${c.qty > 1 ? ` <small>(tot. ${eur((cardPrice(c) || 0) * c.qty)})</small>` : ''}</dd>
          <dt>Dove</dt><dd>${c.list === 'wishlist' ? 'Wishlist' : 'Collezione'}${folders.length ? ' · ' + folders.join(', ') : ''}</dd>
          <dt>Quantità</dt><dd><div class="stepper"><button data-q="-1">${icon('minus')}</button><output>${c.qty}</output><button data-q="1">${icon('plus')}</button></div></dd>
        </dl>
      </div>`;
  };
  draw();
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    updateCard(c.id, { qty: Math.max(1, c.qty + +b.dataset.q) });
    draw();
  });
  modal({
    title: c.printedName || c.name, body, cls: 'wide',
    actions: [
      { html: `${icon('move')} Sposta`, cls: '', onClick: m => { m.close(); openMove(c.id); } },
      { html: `${icon('edit')} Modifica`, cls: 'primary', onClick: m => { m.close(); openEdit(c.id); } }
    ]
  });
}

function openEdit(id) {
  const c = state.cards.find(x => x.id === id);
  const body = document.createElement('div');
  const ed = createEditor(body, { ...c });
  modal({
    title: 'Modifica carta', body, cls: 'wide',
    actions: [
      { html: icon('trash'), cls: 'danger icon-only', onClick: async m => {
        if (await confirmDialog(`Eliminare "${c.printedName || c.name}"?`, 'Elimina', true)) { removeCard(id); m.close(); toast('Carta eliminata'); }
      } },
      { label: 'Annulla', cls: 'ghost', onClick: m => m.close() },
      { label: 'Salva', cls: 'primary', onClick: m => {
        const d = ed.get();
        const res = updateCard(id, { ...d, id: c.id, list: c.list, folders: c.folders, added: c.added });
        m.close();
        if (res && res.id !== id) toast(`Unita a una copia identica: ora ×${res.qty}`, 'ok'); else toast('Modifiche salvate', 'ok');
        if (res) openCardDetail(res.id);
      } }
    ]
  });
}

function openMove(id) {
  const c = state.cards.find(x => x.id === id);
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="seg full"><button data-list="collection" class="${c.list === 'collection' ? 'on' : ''}">Collezione</button><button data-list="wishlist" class="${c.list === 'wishlist' ? 'on' : ''}">Wishlist</button></div>
    <h4>Cartelle</h4>
    ${state.folders.length ? state.folders.map(f => `<label class="check"><input type="checkbox" value="${f.id}" ${c.folders.includes(f.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')
      : '<p class="muted">Nessuna cartella: creale dal pulsante cartella nella Collezione.</p>'}`;
  let list = c.list;
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-list]'); if (!b) return;
    list = b.dataset.list;
    $$('[data-list]', body).forEach(x => x.classList.toggle('on', x === b));
  });
  modal({
    title: 'Sposta', body, cls: 'sheet',
    actions: [{ label: 'Fatto', cls: 'primary', onClick: m => {
      updateCard(id, { list, folders: $$('input[type=checkbox]:checked', body).map(i => i.value) });
      m.close(); toast('Carta spostata', 'ok');
    } }]
  });
}

// ---------- Cartelle ----------
function openFolders() {
  const body = document.createElement('div');
  const draw = () => {
    body.innerHTML = `
      <form class="inline-form"><input name="n" placeholder="Nome nuova cartella" maxlength="40" required><button class="btn primary">${icon('plus')}</button></form>
      <div class="folder-list">${state.folders.map(f => `
        <div class="folder-item" data-drag-id="${f.id}">
          <span class="handle">${icon('drag')}</span>
          <span class="grow">${esc(f.name)} <small class="muted">${state.cards.filter(c => c.folders.includes(f.id)).length} carte</small></span>
          <button class="icon-btn" data-del="${f.id}" aria-label="Elimina">${icon('trash')}</button>
        </div>`).join('') || '<p class="muted">Nessuna cartella.</p>'}</div>
      ${state.folders.length > 1 ? '<p class="muted small">Tieni premuta una cartella e trascinala per cambiare l\'ordine.</p>' : ''}`;
  };
  draw();
  body.addEventListener('submit', e => {
    e.preventDefault();
    const n = e.target.n.value.trim(); if (!n) return;
    state.folders.push({ id: uid(), name: n }); save(); draw();
    $('input', body).focus();
  });
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const f = state.folders.find(x => x.id === b.dataset.del);
    if (!(await confirmDialog(`Eliminare la cartella "${f.name}"? Le carte restano in collezione.`, 'Elimina', true))) return;
    state.folders = state.folders.filter(x => x.id !== f.id);
    state.cards.forEach(c => c.folders = c.folders.filter(x => x !== f.id));
    if (state.ui.colFolder === f.id) state.ui.colFolder = null;
    save(); draw();
  });
  sortable(body, {
    item: '[data-drag-id]',
    // dalla maniglia si trascina subito, dal resto della riga tenendo premuto un attimo
    longPress: (it, e) => e.target.closest('.handle') ? 0 : 220,
    onDrop: ({ order }) => { state.folders.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save(); }
  });
  modal({ title: 'Cartelle', body, cls: 'sheet' });
}

// ---------- Filtri ----------
function openFilter() {
  const f = JSON.parse(JSON.stringify(state.ui.colFilter || {}));
  const chips = (key, opts) => `<div class="chips">${opts.map(([v, l]) =>
    `<button type="button" class="chip ${(f[key] || []).includes(v) ? 'on' : ''}" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const body = document.createElement('div');
  body.className = 'filters';
  body.innerHTML = `
    <h4>Colori <small class="muted">(contiene tutti)</small></h4>
    <div class="chips">${COLORS.map(([v, l]) => `<button type="button" class="chip mana-chip ${(f.colors || []).includes(v) ? 'on' : ''}" data-k="colors" data-v="${v}" title="${l}">${v === 'M' ? 'Multi' : mana(`{${v}}`)}</button>`).join('')}</div>
    <h4>Rarità</h4>${chips('rarity', [['common', 'Comune'], ['uncommon', 'Non comune'], ['rare', 'Rara'], ['mythic', 'Mitica']])}
    <h4>Tipo</h4>${chips('types', TYPES)}
    <h4>Condizione</h4>${chips('cond', CONDITIONS.map(([v]) => [v, v]))}
    <h4>Lingua</h4>${chips('lang', LANGS.slice(0, 6).map(([v, l]) => [v, l]))}
    <div class="ed-grid">
      <label class="ed-row col"><span class="lbl">Foil</span><select name="foil"><option value="">Tutte</option><option value="yes">Solo foil</option><option value="no">Solo non foil</option></select></label>
      <label class="ed-row col"><span class="lbl">Costo di mana</span><select name="cmc"><option value="">Tutti</option>${[0, 1, 2, 3, 4, 5, 6].map(v => `<option>${v}</option>`).join('')}<option value="7">7+</option></select></label>
    </div>
    <div class="ed-grid">
      <label class="ed-row col"><span class="lbl">Set (sigla o nome)</span><input name="set" placeholder="es. DMU"></label>
      <label class="ed-row col"><span class="lbl">Prezzo minimo €</span><input name="minPrice" type="number" min="0" step="0.5" inputmode="decimal"></label>
    </div>`;
  ['foil', 'cmc', 'set', 'minPrice'].forEach(k => { const i = $(`[name=${k}]`, body); i.value = f[k] ?? ''; });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const arr = f[b.dataset.k] = f[b.dataset.k] || [];
    const i = arr.indexOf(b.dataset.v);
    if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.v);
    b.classList.toggle('on', i < 0);
  });
  modal({
    title: 'Filtri', body, cls: 'sheet',
    actions: [
      { label: 'Azzera', cls: 'ghost', onClick: m => { state.ui.colFilter = {}; save(); m.close(); } },
      { label: 'Applica', cls: 'primary', onClick: m => {
        ['foil', 'cmc', 'set', 'minPrice'].forEach(k => f[k] = $(`[name=${k}]`, body).value);
        state.ui.colFilter = f; save(); m.close();
      } }
    ]
  });
}

// ---------- Statistiche ----------
export function openStats() {
  const cards = state.cards.filter(c => c.list === 'collection');
  const total = cards.reduce((s, c) => s + c.qty, 0);
  const unique = cards.length; // ogni voce è una carta diversa (foil e non foil contano separatamente)
  const value = cards.reduce((s, c) => s + (cardPrice(c) || 0) * c.qty, 0);
  const dist = { W: 0, U: 0, B: 0, R: 0, G: 0, M: 0, C: 0 };
  const curve = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const c of cards) {
    const cols = c.colors || [];
    if (cols.length > 1) dist.M += c.qty; else if (cols.length === 1) dist[cols[0]] += c.qty; else dist.C += c.qty;
    if (!(c.type || '').includes('Land')) curve[Math.min(7, Math.floor(c.cmc || 0))] += c.qty;
  }
  const maxD = Math.max(1, ...Object.values(dist));
  const maxC = Math.max(1, ...curve);
  const labels = { W: 'Bianco', U: 'Blu', B: 'Nero', R: 'Rosso', G: 'Verde', M: 'Multi', C: 'Incolore' };
  const top = [...cards].sort((a, b) => (cardPrice(b) || 0) - (cardPrice(a) || 0)).slice(0, 5);
  modal({
    title: 'Statistiche collezione', cls: 'sheet',
    body: `
      <div class="stat-tiles">
        <div class="tile-stat"><b>${total}</b><span>Carte totali</span></div>
        <div class="tile-stat"><b>${unique}</b><span>Carte singole</span></div>
        <div class="tile-stat wide"><b>${eur(value)}</b><span>Valore stimato (Cardmarket)</span></div>
      </div>
      <h4>Distribuzione colori</h4>
      <div class="hbars">${Object.entries(dist).map(([k, v]) => `
        <div class="hbar"><span class="hb-l">${k === 'M' ? '<i class="pip-multi"></i>' : mana(`{${k}}`)} ${labels[k]}</span>
        <span class="hb-track"><i class="col-${k}" style="width:${(v / maxD) * 100}%"></i></span><b>${v}</b></div>`).join('')}</div>
      <h4>Curva di mana <small class="muted">(senza terre)</small></h4>
      ${curveChart(curve, maxC)}
      ${top.length ? `<h4>Le più preziose</h4><div class="top-list">${top.map(c => `<div class="row-mini"><span>${esc(c.printedName || c.name)}</span><b>${eur(cardPrice(c))}</b></div>`).join('')}</div>` : ''}`
  });
}
export function curveChart(curve, max = Math.max(1, ...curve)) {
  return `<div class="vbars">${curve.map((v, i) => `<div class="vbar"><b>${v || ''}</b><span style="height:${(v / max) * 100}%"></span><small>${i === 7 ? '7+' : i}</small></div>`).join('')}</div>`;
}

// ---------- Pagina ----------
export function renderCollection(view) {
  const ui = state.ui;
  const qInit = sessionStorage.getItem('mv-col-q') || '';
  view.innerHTML = `
    <div class="page">
      <div class="search-row">
        <div class="search">${icon('search')}<input type="search" placeholder="Cerca nella collezione" value="${esc(qInit)}" autocomplete="off"></div>
        <button class="icon-btn square" data-act="stats" aria-label="Statistiche">${icon('stats')}</button>
      </div>
      <div class="toolbar4">
        <button data-act="folders" aria-label="Cartelle">${icon('folder')}</button>
        <button data-act="sort" aria-label="Ordine">${icon('sort')}</button>
        <button data-act="filter" aria-label="Filtri">${icon('filter')}<i class="dotcount" hidden></i></button>
        <button data-act="view" aria-label="Lista o griglia"></button>
      </div>
      <div class="folder-chips"></div>
      <div class="seg"><button data-list="collection">Collezione</button><button data-list="wishlist">Wishlist</button></div>
      <div class="summary muted small"></div>
      <div class="cards"></div>
    </div>`;
  const input = $('input', view);
  const draw = () => {
    const q = input.value.trim();
    sessionStorage.setItem('mv-col-q', q);
    $('[data-act=view]', view).innerHTML = icon(ui.colView === 'grid' ? 'list' : 'grid');
    const fc = filterCount(ui.colFilter);
    const dot = $('.dotcount', view); dot.hidden = !fc; dot.textContent = fc;
    $$('[data-list]', view).forEach(b => b.classList.toggle('on', b.dataset.list === ui.colList));
    const fchips = $('.folder-chips', view);
    if (state.folders.length) {
      fchips.innerHTML = `<button class="chip ${!ui.colFolder ? 'on' : ''}" data-folder="">Tutte</button>` +
        state.folders.map(f => `<button class="chip ${ui.colFolder === f.id ? 'on' : ''}" data-folder="${f.id}">${icon('folder')} ${esc(f.name)}</button>`).join('');
      fchips.hidden = false;
    } else fchips.hidden = true;
    let cards = state.cards.filter(c => c.list === ui.colList && (!ui.colFolder || c.folders.includes(ui.colFolder))
      && matchesQuery(c, q) && matchesFilter(c, ui.colFilter || {}));
    sortCards(cards, ui.colSort);
    const tot = cards.reduce((s, c) => s + c.qty, 0);
    const val = cards.reduce((s, c) => s + (cardPrice(c) || 0) * c.qty, 0);
    $('.summary', view).textContent = `${tot} carte · ${eur(val)} · ${SORTS.find(s => s[0] === ui.colSort)[1]}`;
    const box = $('.cards', view);
    box.className = 'cards ' + (ui.colView === 'grid' ? 'grid4' : 'list');
    if (!cards.length) {
      box.innerHTML = `<div class="empty">${state.cards.some(c => c.list === ui.colList) ? 'Nessuna carta corrisponde alla ricerca o ai filtri.' : `${icon('camera')}<p>${ui.colList === 'wishlist' ? 'La wishlist è vuota.' : 'La collezione è vuota.'}<br>Premi <b>+</b> per scansionare la prima carta.</p>`}</div>`;
      return;
    }
    // disegno a blocchi per collezioni grandi
    const render = ui.colView === 'grid' ? cardTile : cardRow;
    const first = cards.slice(0, 200);
    box.innerHTML = first.map(render).join('');
    if (cards.length > 200) {
      const more = document.createElement('button');
      more.className = 'btn ghost more'; more.textContent = `Mostra tutte (${cards.length})`;
      more.onclick = () => { box.innerHTML = cards.map(render).join(''); };
      box.appendChild(more);
    }
  };
  input.addEventListener('input', debounce(draw, 120));
  view.addEventListener('click', async e => {
    const card = e.target.closest('[data-card]');
    if (card) return openCardDetail(card.dataset.card);
    const fb = e.target.closest('[data-folder]');
    if (fb) { ui.colFolder = fb.dataset.folder || null; save(); return; }
    const lb = e.target.closest('[data-list]');
    if (lb) { ui.colList = lb.dataset.list; save(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'stats') openStats();
    else if (act === 'folders') openFolders();
    else if (act === 'filter') openFilter();
    else if (act === 'view') { ui.colView = ui.colView === 'grid' ? 'list' : 'grid'; save(); }
    else if (act === 'sort') { const v = await choiceSheet('Ordina per', SORTS, ui.colSort); if (v) { ui.colSort = v; save(); } }
  });
  draw();
  const off = onChange(draw);
  const onExt = () => draw();
  window.addEventListener('manavault:changed', onExt);
  return () => { off(); window.removeEventListener('manavault:changed', onExt); };
}
