// ManaVault - Deckbuilder: elenco mazzi e pagina del mazzo
import { state, save, onChange, uid, fromScryfall, ownedCount } from './store.js';
import { $, $$, esc, icon, mana, colorPips, modal, confirmDialog, choiceSheet, numberDialog, sortable, toast, download, pickFile, bindSuggest, debounce } from './ui.js';
import * as sf from './scryfall.js';
import { norm } from './matcher.js';
import { SORTS, curveChart, matchesQuery } from './collection.js';

const FORMATS = ['Standard', 'Pioneer', 'Modern', 'Legacy', 'Vintage', 'Pauper', 'Commander', 'Brawl', 'Draft', 'Altro'];
const ZONES = [['main', 'Main'], ['side', 'Side'], ['maybe', 'Maybe']];
const TYPE_ORDER = [['Creature', 'Creature'], ['Planeswalker', 'Planeswalker'], ['Battle', 'Battaglie'], ['Instant', 'Istantanei'],
  ['Sorcery', 'Stregonerie'], ['Artifact', 'Artefatti'], ['Enchantment', 'Incantesimi'], ['Land', 'Terre']];

const isCommanderFormat = d => d.format === 'Commander' || d.format === 'Brawl';
const isBasic = c => /Basic\b.*Land/.test(c.type || '') || /^(Snow-Covered )?(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(c.name);
// Formato del mazzo -> chiave delle legalità di Scryfall (Draft e Altro: nessun controllo)
const LEGAL_KEY = { Standard: 'standard', Pioneer: 'pioneer', Modern: 'modern', Legacy: 'legacy', Vintage: 'vintage', Pauper: 'pauper', Commander: 'commander', Brawl: 'brawl' };
// true = legale, false = non legale, null = non verificabile
function legality(d, c) {
  const key = LEGAL_KEY[d.format];
  if (!key) return true;
  const l = c.legal || c.legalities;
  if (!l || !l[key]) return null;
  return l[key] === 'legal' || l[key] === 'restricted';
}
const isRestricted = (d, c) => { const l = c.legal || c.legalities; const k = LEGAL_KEY[d.format]; return !!(l && k && l[k] === 'restricted'); };
const maxCopies = (d, c) => isBasic(c) ? 999 : ((isCommanderFormat(d) || isRestricted(d, c)) ? 1 : 4);
const mainType = t => (TYPE_ORDER.find(([k]) => (t || '').includes(k)) || ['Other', 'Altro'])[0];

function counts(d) {
  const r = { main: 0, side: 0, maybe: 0 };
  d.cards.forEach(c => r[c.zone] += c.qty);
  return r;
}
function deckColors(d) {
  const cmd = d.cards.find(c => c.key === d.commander);
  if (cmd) return 'WUBRG'.split('').filter(x => (cmd.colorIdentity || []).includes(x));
  const s = new Set();
  d.cards.filter(c => c.zone === 'main').forEach(c => (c.colors || []).forEach(x => s.add(x)));
  return 'WUBRG'.split('').filter(x => s.has(x));
}
function deckCover(d) {
  const pick = d.cards.find(c => c.sid === d.cover) || d.cards.find(c => c.key === d.commander) || d.cards.find(c => c.zone === 'main') || d.cards[0];
  return pick ? (pick.art || pick.imgSmall || pick.img) : '';
}
function entryFrom(card) {
  const f = card.sid ? card : fromScryfall(card);
  return {
    key: uid(), sid: f.sid, oracleId: f.oracleId, name: f.name, printedName: f.printedName, mana: f.mana, cmc: f.cmc,
    colors: f.colors, colorIdentity: f.colorIdentity, type: f.type, img: f.img, imgSmall: f.imgSmall, art: f.art,
    set: f.set, num: f.num, legal: f.legal || null, qty: 1, zone: 'main'
  };
}
const touch = d => { d.updated = Date.now(); save(); };

// ---------------- Elenco mazzi ----------------
export function renderDecks(view) {
  const ui = state.ui;
  view.innerHTML = `
    <div class="page">
      <div class="search-row">
        <div class="search">${icon('search')}<input type="search" placeholder="Cerca mazzo" autocomplete="off"></div>
        <button class="icon-btn square" data-act="sort" aria-label="Ordine">${icon('sort')}</button>
        <button class="icon-btn square" data-act="view" aria-label="Lista o griglia"></button>
        <button class="icon-btn square accent" data-act="new" aria-label="Nuovo mazzo">${icon('plus')}</button>
      </div>
      <div class="cards decks list-top"></div>
    </div>`;
  const input = $('input', view);
  const draw = () => {
    $('[data-act=view]', view).innerHTML = icon(ui.deckView === 'grid' ? 'list' : 'grid');
    const q = norm(input.value);
    let decks = state.decks.filter(d => !q || norm(d.name).includes(q) || norm(d.format).includes(q));
    const by = { new: (a, b) => b.updated - a.updated, old: (a, b) => a.updated - b.updated, az: (a, b) => a.name.localeCompare(b.name, 'it'), za: (a, b) => b.name.localeCompare(a.name, 'it') };
    decks.sort(by[ui.deckSort] || by.new);
    const box = $('.cards', view);
    box.className = 'cards decks list-top ' + (ui.deckView === 'grid' ? 'grid2' : 'list');
    if (!decks.length) {
      box.innerHTML = `<div class="empty">${icon('deck')}<p>${state.decks.length ? 'Nessun mazzo trovato.' : 'Nessun mazzo.<br>Crea un mazzo con <b>+</b>: dentro il mazzo potrai anche importare una lista .txt.'}</p></div>`;
      return;
    }
    box.innerHTML = decks.map(d => {
      const n = counts(d);
      const cmd = d.cards.find(c => c.key === d.commander);
      const cnt = `${n.main} • ${n.side} • ${n.maybe}`;
      if (ui.deckView === 'grid') return `<a class="tile deck-tile" href="#/deck/${d.id}">
          <span class="tile-img art">${deckCover(d) ? `<img src="${esc(deckCover(d))}" alt="" loading="lazy">` : icon('deck')}</span>
          <span class="tile-name">${esc(d.name)}</span><span class="tile-sub">${cnt}</span></a>`;
      return `<a class="row deck-row" href="#/deck/${d.id}">
          <span class="row-main"><span class="row-title">${esc(d.name)}</span>
          <span class="row-sub"><span class="badge">${esc(d.format)}</span>${cmd ? ` <span class="cmd-name">${esc(cmd.printedName || cmd.name)}</span>` : ''}</span>
          <span class="row-sub muted">${cnt}</span></span>
          <span class="row-side">${colorPips(deckColors(d))}</span></a>`;
    }).join('');
  };
  input.addEventListener('input', debounce(draw, 100));
  view.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'new') newDeck();
    else if (act === 'view') { ui.deckView = ui.deckView === 'grid' ? 'list' : 'grid'; save(); }
    else if (act === 'sort') { const v = await choiceSheet('Ordina per', SORTS, ui.deckSort); if (v) { ui.deckSort = v; save(); } }
  });
  draw();
  return onChange(draw);
}

function newDeck(initial = {}) {
  const body = document.createElement('form');
  body.innerHTML = `
    <label class="ed-row col"><span class="lbl">Nome</span><input name="name" required maxlength="60" placeholder="Il mio mazzo" value="${esc(initial.name || '')}"></label>
    <label class="ed-row col"><span class="lbl">Formato</span><select name="format">${FORMATS.map(f => `<option>${f}</option>`).join('')}</select></label>`;
  if (initial.format) body.format.value = initial.format;
  const create = m => {
    const name = body.name.value.trim(); if (!name) return body.name.focus();
    const d = { id: uid(), name, format: body.format.value, commander: null, cover: null, cards: [], created: Date.now(), updated: Date.now() };
    state.decks.push(d); save(); m.close(); location.hash = '#/deck/' + d.id;
  };
  const m = modal({ title: 'Nuovo mazzo', body, cls: 'small', actions: [{ label: 'Crea', cls: 'primary', onClick: create }] });
  body.addEventListener('submit', e => { e.preventDefault(); create(m); });
  setTimeout(() => body.name.focus(), 50);
}

// ---------------- Import / export .txt ----------------
function parseList(text) {
  const out = [];
  let zone = 'main', sawHeader = false, sawCards = false;
  for (let raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) { if (sawCards && !sawHeader && zone === 'main') zone = 'side'; continue; }
    if (/^\/\//.test(line) || /^#/.test(line)) continue;
    const h = line.toLowerCase().replace(/[:\s]+$/, '');
    if (/^(deck|main|mainboard|maindeck)$/.test(h)) { zone = 'main'; sawHeader = true; continue; }
    if (/^(sideboard|side)$/.test(h)) { zone = 'side'; sawHeader = true; continue; }
    if (/^(maybe|maybeboard|considering)$/.test(h)) { zone = 'maybe'; sawHeader = true; continue; }
    if (/^(commander|comandante)$/.test(h)) { zone = 'commander'; sawHeader = true; continue; }
    if (/^(companion|compagno|about|name .*)$/.test(h)) { zone = h.startsWith('comp') ? 'side' : 'skip'; continue; }
    if (zone === 'skip') continue;
    let z = zone;
    if (/^SB:\s*/i.test(line)) { z = 'side'; line = line.replace(/^SB:\s*/i, ''); }
    const m = line.match(/^(\d+)\s*x?\s+(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9\-★]+))?)?(?:\s+\*[A-Z]+\*)?\s*$/i);
    if (!m) { const m2 = line.match(/^(.+)$/); if (m2 && zone === 'commander') out.push({ qty: 1, name: m2[1], zone: z }); continue; }
    out.push({ qty: +m[1], name: m[2].trim(), set: m[3], num: m[4], zone: z });
    sawCards = true;
  }
  return out;
}

async function importDialog(text) {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="ed-row col"><span class="lbl">Nome mazzo</span><input name="name" placeholder="Mazzo importato"></label>
    <label class="ed-row col"><span class="lbl">Formato</span><select name="format">${FORMATS.map(f => `<option>${f}</option>`).join('')}</select></label>
    <label class="ed-row col"><span class="lbl">Lista (una carta per riga, es. "4 Lightning Bolt")</span><textarea rows="10" placeholder="Commander&#10;1 Atraxa, Praetors' Voice&#10;&#10;Deck&#10;4 Lightning Bolt&#10;&#10;Sideboard&#10;2 Duress"></textarea></label>`;
  $('textarea', body).value = text;
  if (/^commander/im.test(text)) $('select', body).value = 'Commander';
  modal({
    title: 'Importa mazzo', body, cls: 'wide', actions: [{ label: 'Importa', cls: 'primary', onClick: async m => {
      const lines = parseList($('textarea', body).value);
      if (!lines.length) return toast('Nessuna carta trovata nel testo', 'error');
      const btn = m.foot.lastChild; btn.disabled = true; btn.textContent = 'Cerco le carte…';
      try {
        let format = $('select', body).value;
        if (format === 'Standard' && lines.some(l => l.zone === 'commander')) format = 'Commander';
        const d = { id: uid(), name: $('input', body).value.trim() || 'Mazzo importato', format, commander: null, cover: null, cards: [], created: Date.now(), updated: Date.now() };
        const { missing, illegal } = await addLines(d, lines);
        state.decks.push(d); save(); m.close();
        if (illegal.length) toast(`Non legali in ${d.format}, non aggiunte: ${illegal.slice(0, 4).join(', ')}${illegal.length > 4 ? '…' : ''}`, 'error');
        if (missing.length) toast(`Non trovate: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''}`, 'error');
        else if (!illegal.length) toast('Mazzo importato', 'ok');
        location.hash = '#/deck/' + d.id;
      } catch (e) { toast('Importazione non riuscita: ' + e.message, 'error'); btn.disabled = false; btn.textContent = 'Importa'; }
    } }]
  });
}

async function addLines(d, lines, merge = false) {
  const ids = lines.map(l => l.set && l.num ? { set: l.set.toLowerCase(), collector_number: l.num } : (l.set ? { name: l.name, set: l.set.toLowerCase() } : { name: l.name }));
  const { data } = await sf.collection(ids);
  const missing = [], illegal = [];
  for (const l of lines) {
    const n = norm(l.name);
    const c = data.find(x => l.set && l.num && x.set === l.set.toLowerCase() && x.collector_number === l.num)
      || data.find(x => norm(x.name) === n || norm(x.name.split(' // ')[0]) === n);
    if (!c) { missing.push(l.name); continue; }
    if (legality(d, { legalities: c.legalities }) === false) { illegal.push(c.name); continue; }
    const zone = l.zone === 'commander' ? 'main' : l.zone;
    const ex = d.cards.find(x => x.oracleId === c.oracle_id && x.zone === zone && (merge || x.sid === c.id));
    if (ex) ex.qty += l.qty;
    else { const e = entryFrom(c); e.qty = l.qty; e.zone = zone; d.cards.push(e); if (l.zone === 'commander' && !d.commander) d.commander = e.key; }
  }
  return { missing, illegal };
}

function exportText(d) {
  const line = c => `${c.qty} ${c.name}`;
  const cmd = d.cards.filter(c => c.key === d.commander);
  const parts = [];
  if (cmd.length) parts.push('Commander\n' + cmd.map(line).join('\n'));
  const z = zone => d.cards.filter(c => c.zone === zone && c.key !== d.commander);
  parts.push('Deck\n' + z('main').map(line).join('\n'));
  if (z('side').length) parts.push('Sideboard\n' + z('side').map(line).join('\n'));
  if (z('maybe').length) parts.push('Maybeboard\n' + z('maybe').map(line).join('\n'));
  return parts.join('\n\n') + '\n';
}

// ---------------- Pagina del mazzo ----------------
export function renderDeck(view, id) {
  const d = state.decks.find(x => x.id === id);
  if (!d) { view.innerHTML = `<div class="page"><div class="empty">Mazzo non trovato. <a href="#/decks">Torna ai mazzi</a></div></div>`; return; }
  let zoneTarget = 'main';
  let mode = state.ui.deckDetailView || 'list';
  view.innerHTML = `
    <div class="page deck-page">
      <div class="deck-head">
        <a href="#/decks" class="icon-btn" aria-label="Indietro"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg></a>
        <div class="grow"><h1 class="deck-title"></h1><div class="deck-sub muted small"></div></div>
        <button class="icon-btn" data-act="export" aria-label="Importa o esporta">${icon('impexp')}</button>
        <button class="icon-btn" data-act="edit" aria-label="Modifica mazzo">${icon('edit')}</button>
      </div>
      <div class="search-row">
        <div class="search-wrap grow">
          <div class="search">${icon('search')}<input type="search" placeholder="Aggiungi carta al mazzo" autocomplete="off" enterkeyhint="search"></div>
          <div class="suggest" hidden></div>
        </div>
        <button class="icon-btn square zone-btn" data-act="zone" aria-label="Destinazione"></button>
        <button class="icon-btn square" data-act="view" aria-label="Lista o griglia"></button>
      </div>
      <div class="deck-layout">
        <div class="deck-lists"></div>
        <aside class="deck-stats"></aside>
      </div>
      <section class="hand-sim card-box">
        <div class="hand-head"><h3>${icon('hand')} Mano iniziale</h3>
          <div class="btn-row"><button class="btn" data-act="draw1">Pesca</button><button class="btn primary" data-act="hand">Nuova mano</button></div></div>
        <div class="hand"></div>
      </section>
    </div>`;

  const lists = $('.deck-lists', view);
  const draw = () => {
    if (!state.decks.includes(d)) return;
    const n = counts(d);
    $('.deck-title', view).textContent = d.name;
    $('.deck-sub', view).innerHTML = `${esc(d.format)} · ${n.main} • ${n.side} • ${n.maybe} ${colorPips(deckColors(d))}`;
    $('[data-act=zone]', view).textContent = ZONES.find(z => z[0] === zoneTarget)[1];
    $('[data-act=view]', view).innerHTML = icon(mode === 'grid' ? 'list' : 'grid');
    lists.innerHTML = ZONES.map(([z, label]) => {
      let cards = d.cards.filter(c => c.zone === z);
      const cmd = z === 'main' ? cards.find(c => c.key === d.commander) : null;
      if (cmd) cards = cards.filter(c => c !== cmd);
      cards.sort((a, b) => (a.cmc - b.cmc) || a.name.localeCompare(b.name));
      const tot = d.cards.filter(c => c.zone === z).reduce((s, c) => s + c.qty, 0);
      const body = mode === 'grid'
        ? `<div class="grid4 deck-grid">${cards.map(c => tileHtml(c)).join('')}</div>`
        : cards.map(c => rowHtml(c)).join('');
      const closed = !!(d.collapsed && d.collapsed[z]);
      return `<section class="zone zone-drop ${closed ? 'collapsed' : ''}" data-zone="${z}">
        <button type="button" class="zone-h" data-toggle="${z}" aria-expanded="${!closed}">
          <svg class="ic chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>
          ${label} <span class="muted">${tot}</span></button>
        <div class="zone-body" ${closed ? 'hidden' : ''}>
        ${cmd ? `<div class="commander-slot"><small class="muted">Comandante</small>${mode === 'grid' ? `<div class="grid4 deck-grid">${tileHtml(cmd)}</div>` : rowHtml(cmd)}</div>` : ''}
        ${body || (cmd ? '' : '<p class="muted small zone-empty">Trascina qui le carte o aggiungile con la ricerca.</p>')}
        </div>
      </section>`;
    }).join('');
    drawStats();
  };
  const ownedHtml = c => {
    const o = ownedCount(c.oracleId) || ownedCount(c.name);
    return `<span class="owned ${o >= c.qty ? 'ok' : 'ko'}" title="Possedute / nel mazzo">${Math.min(o, 99)}/${c.qty}</span>`;
  };
  const rowHtml = c => `
    <div class="deck-row-item" data-drag-id="${c.key}">
      <span class="handle" aria-label="Trascina">${icon('drag')}</span>
      <span class="qctl"><button data-dq="-1" data-key="${c.key}">${icon('minus')}</button><b>${c.qty}</b><button data-dq="1" data-key="${c.key}">${icon('plus')}</button></span>
      <button class="dname" data-open="${c.key}"><span class="dn">${esc(c.printedName || c.name)}</span>${c.mana ? mana(c.mana, 'small') : ''}</button>
      ${legality(d, c) === false ? '<span class="illegal">Non legale</span>' : ''}
      ${ownedHtml(c)}
    </div>`;
  const tileHtml = c => `
    <div class="tile deck-tilecard" data-drag-id="${c.key}">
      <button class="tile-img handle" data-open="${c.key}"><img src="${esc(c.imgSmall || c.img)}" alt="" loading="lazy"><b class="qty-badge big">×${c.qty}</b></button>
      <span class="tile-name">${esc(c.printedName || c.name)}</span>
      ${ownedHtml(c)}
    </div>`;

  function drawStats() {
    const main = d.cards.filter(c => c.zone === 'main');
    const total = main.reduce((s, c) => s + c.qty, 0);
    const owned = d.cards.filter(c => c.zone !== 'maybe').reduce((s, c) => s + Math.min(c.qty, ownedCount(c.oracleId) || ownedCount(c.name)), 0);
    const totAll = d.cards.filter(c => c.zone !== 'maybe').reduce((s, c) => s + c.qty, 0);
    const curve = [0, 0, 0, 0, 0, 0, 0, 0];
    const types = {};
    const pips = { W: 0, U: 0, B: 0, R: 0, G: 0 };
    for (const c of main) {
      const t = mainType(c.type);
      types[t] = (types[t] || 0) + c.qty;
      if (t !== 'Land') curve[Math.min(7, Math.floor(c.cmc || 0))] += c.qty;
      for (const s of (c.mana || '').match(/\{[^}]+\}/g) || []) for (const k of 'WUBRG') if (s.includes(k)) pips[k] += c.qty;
    }
    const cols = deckColors(d);
    $('.deck-stats', view).innerHTML = `
      <div class="stat-tiles">
        <div class="tile-stat"><b>${total}</b><span>Carte (main)</span></div>
        <div class="tile-stat"><b>${owned}<small>/${totAll}</small></b><span>Possedute</span></div>
      </div>
      <h4>Colori</h4><div>${cols.length ? colorPips(cols) : '<span class="muted">Incolore</span>'}
        ${Object.values(pips).some(Boolean) ? `<div class="muted small">Simboli: ${Object.entries(pips).filter(([, v]) => v).map(([k, v]) => `${mana(`{${k}}`, 'small')} ${v}`).join(' ')}</div>` : ''}</div>
      <h4>Curva di mana</h4>${curveChart(curve)}
      <h4>Tipi</h4>
      <div class="type-list">${TYPE_ORDER.concat([['Other', 'Altro']]).filter(([k]) => types[k]).map(([k, l]) => `<div class="row-mini"><span>${l}</span><b>${types[k]}</b></div>`).join('') || '<p class="muted small">Nessuna carta nel main.</p>'}</div>`;
  }

  // --- aggiunta carte ---
  const input = $('.search-wrap input', view);
  const suggest = bindSuggest(input, $('.suggest', view), async v => {
    const own = state.cards.filter(c => c.list === 'collection' && matchesQuery(c, v));
    const seen = new Set();
    const out = [];
    for (const c of own) { if (seen.has(c.name)) continue; seen.add(c.name); out.push({ own: c, label: c.name, html: `${esc(c.printedName || c.name)} <small class="ok">✓ in collezione</small>` }); if (out.length >= 5) break; }
    const ac = await sf.autocomplete(v).catch(() => []);
    for (const n of ac) if (!seen.has(n)) out.push({ label: n, html: esc(n) });
    return out;
  }, async it => {
    input.value = '';
    try {
      const card = it.own ? it.own : await sf.named(it.label);
      addToDeck(card);
    } catch (e) { toast('Carta non trovata', 'error'); }
  });
  input.addEventListener('keydown', async e => {
    if (e.key !== 'Enter' || !input.value.trim()) return;
    const v = input.value.trim(); input.value = ''; suggest.clear();
    try { addToDeck(await sf.fuzzy(v)); }
    catch (err) {
      const it = await sf.searchPrinted(v, 'it').catch(() => []);
      if (it.length) addToDeck(it[0]); else toast('Carta non trovata', 'error');
    }
  });
  async function addToDeck(card) {
    let e = entryFrom(card);
    if (legality(d, e) === null && LEGAL_KEY[d.format]) {
      try { const full = await sf.byId(e.sid); e = { ...e, legal: full.legalities }; } catch (err) { /* senza dati: la lasciamo passare */ }
    }
    if (legality(d, e) === false) return toast(`${e.printedName || e.name} non è legale in ${d.format}`, 'error');
    const ex = d.cards.find(x => x.zone === zoneTarget && (x.oracleId ? x.oracleId === e.oracleId : x.name === e.name));
    if (ex) {
      if (ex.qty >= maxCopies(d, ex)) return toast(`Massimo ${maxCopies(d, ex)} copie`, 'error');
      ex.qty++;
    } else { e.zone = zoneTarget; d.cards.push(e); }
    toast(`${e.printedName || e.name} → ${ZONES.find(z => z[0] === zoneTarget)[1]}`, 'ok');
    touch(d);
  }

  // --- click ---
  view.addEventListener('click', async e => {
    const q = e.target.closest('[data-dq]');
    if (q) {
      const c = d.cards.find(x => x.key === q.dataset.key); if (!c) return;
      const nq = c.qty + +q.dataset.dq;
      if (nq > maxCopies(d, c)) return toast(`Massimo ${maxCopies(d, c)} copie`, 'error');
      if (nq <= 0) { d.cards = d.cards.filter(x => x !== c); if (d.commander === c.key) d.commander = null; }
      else c.qty = nq;
      return touch(d);
    }
    const tg = e.target.closest('[data-toggle]');
    if (tg) { d.collapsed = { ...(d.collapsed || {}), [tg.dataset.toggle]: !(d.collapsed && d.collapsed[tg.dataset.toggle]) }; save(); return; }
    const o = e.target.closest('[data-open]');
    if (o) return openDeckCard(d, o.dataset.open);
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'zone') { zoneTarget = ZONES[(ZONES.findIndex(z => z[0] === zoneTarget) + 1) % 3][0]; draw(); }
    else if (act === 'view') { mode = mode === 'grid' ? 'list' : 'grid'; state.ui.deckDetailView = mode; save(); }
    else if (act === 'edit') editDeck(d);
    else if (act === 'export') exportDeck(d);
    else if (act === 'hand') newHand();
    else if (act === 'draw1') drawOne();
  });

  // --- drag & drop fra Main / Side / Maybe ---
  sortable(lists, {
    item: '[data-drag-id]', zones: '.zone-drop', longPress: (it, e) => e.target.closest('.deck-row-item .handle') ? 0 : 280,
    onDrop: async ({ id, zone }) => {
      if (!zone) return;
      const to = zone.dataset.zone;
      const c = d.cards.find(x => x.key === id);
      if (!c || c.zone === to) return;
      let n = c.qty;
      if (c.qty > 1) { n = await numberDialog(`Quante copie di ${c.printedName || c.name} spostare in ${ZONES.find(z => z[0] === to)[1]}?`, c.qty); if (!n) return; }
      const ex = d.cards.find(x => x.zone === to && x.oracleId === c.oracleId && x !== c);
      if (ex) ex.qty = Math.min(maxCopies(d, ex), ex.qty + n);
      else if (n === c.qty) { c.zone = to; if (d.commander === c.key && to !== 'main') d.commander = null; touch(d); return; }
      else d.cards.push({ ...c, key: uid(), qty: n, zone: to });
      c.qty -= n;
      if (c.qty <= 0) { d.cards = d.cards.filter(x => x !== c); if (d.commander === c.key) d.commander = null; }
      touch(d);
    }
  });

  // --- mano iniziale ---
  let library = [], hand = [];
  function newHand() {
    library = [];
    d.cards.filter(c => c.zone === 'main' && c.key !== d.commander).forEach(c => { for (let i = 0; i < c.qty; i++) library.push(c); });
    for (let i = library.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [library[i], library[j]] = [library[j], library[i]]; }
    hand = library.splice(0, 7);
    drawHand();
  }
  function drawOne() { if (!hand.length) return newHand(); if (library.length) { hand.push(library.shift()); drawHand(); } else toast('Grimorio finito'); }
  function drawHand() {
    $('.hand', view).innerHTML = hand.length ? hand.map(c => `<img src="${esc(c.imgSmall || c.img)}" alt="${esc(c.name)}" title="${esc(c.printedName || c.name)}">`).join('') + `<p class="muted small">In grimorio: ${library.length}</p>`
      : '<p class="muted small">Servono carte nel main.</p>';
  }

  draw();
  return onChange(draw);
}

function openDeckCard(d, key) {
  const c = d.cards.find(x => x.key === key); if (!c) return;
  const canCmd = isCommanderFormat(d) && /Legendary/.test(c.type) && (/Creature|Planeswalker/.test(c.type)) && c.zone === 'main';
  const owned = ownedCount(c.oracleId) || ownedCount(c.name);
  modal({
    title: c.printedName || c.name, cls: 'small',
    body: `<div class="detail-img"><img src="${esc(c.img || c.imgSmall)}" alt=""></div>
      <p class="center">${mana(c.mana)} <span class="muted">${esc(c.type)}</span></p>
      <p class="center muted small">In collezione: ${owned} · nel mazzo: ${c.qty}</p>`,
    actions: [
      ...(canCmd ? [{ label: d.commander === key ? 'Togli comandante' : 'Imposta comandante', cls: '', onClick: m => { d.commander = d.commander === key ? null : key; touch(d); m.close(); } }] : []),
      { label: 'Usa come immagine', cls: 'ghost', onClick: m => { d.cover = c.sid; touch(d); m.close(); toast('Immagine del mazzo aggiornata', 'ok'); } },
      { label: 'Rimuovi', cls: 'danger', onClick: m => { d.cards = d.cards.filter(x => x !== c); if (d.commander === key) d.commander = null; touch(d); m.close(); } }
    ]
  });
}

function editDeck(d) {
  const body = document.createElement('div');
  const legends = d.cards.filter(c => c.zone === 'main' && /Legendary/.test(c.type) && /Creature|Planeswalker/.test(c.type));
  const uniqueCards = [...new Map(d.cards.map(c => [c.sid, c])).values()];
  body.innerHTML = `
    <label class="ed-row col"><span class="lbl">Nome</span><input name="name" maxlength="60" value="${esc(d.name)}"></label>
    <label class="ed-row col"><span class="lbl">Formato</span><select name="format">${FORMATS.map(f => `<option ${f === d.format ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
    <label class="ed-row col cmd-row"><span class="lbl">Comandante</span><select name="commander"><option value="">Nessuno</option>${legends.map(c => `<option value="${c.key}" ${c.key === d.commander ? 'selected' : ''}>${esc(c.printedName || c.name)}</option>`).join('')}</select></label>
    <h4>Immagine del mazzo</h4>
    <div class="cover-pick">${uniqueCards.map(c => `<button type="button" data-sid="${esc(c.sid)}" class="${c.sid === d.cover ? 'on' : ''}"><img src="${esc(c.art || c.imgSmall)}" alt="${esc(c.name)}" loading="lazy"></button>`).join('') || '<p class="muted small">Aggiungi carte al mazzo per scegliere l\'immagine.</p>'}</div>`;
  let cover = d.cover;
  const fmt = $('[name=format]', body);
  const syncCmd = () => $('.cmd-row', body).hidden = !['Commander', 'Brawl'].includes(fmt.value);
  fmt.addEventListener('change', syncCmd); syncCmd();
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-sid]'); if (!b) return;
    cover = cover === b.dataset.sid ? null : b.dataset.sid;
    $$('[data-sid]', body).forEach(x => x.classList.toggle('on', x.dataset.sid === cover));
  });
  modal({
    title: 'Modifica mazzo', body, cls: 'wide', actions: [
      { html: icon('trash'), cls: 'danger icon-only', onClick: async m => {
        if (await confirmDialog(`Eliminare il mazzo "${d.name}"?`, 'Elimina', true)) { state.decks = state.decks.filter(x => x !== d); save(); m.close(); location.hash = '#/decks'; }
      } },
      { label: 'Annulla', cls: 'ghost', onClick: m => m.close() },
      { label: 'Salva', cls: 'primary', onClick: m => {
        d.name = $('[name=name]', body).value.trim() || d.name;
        d.format = fmt.value;
        d.commander = ['Commander', 'Brawl'].includes(d.format) ? ($('[name=commander]', body).value || null) : null;
        d.cover = cover;
        touch(d); m.close();
        const bad = d.cards.filter(c => legality(d, c) === false).length;
        if (bad) toast(`${bad} carte non sono legali in ${d.format}: sono segnate in rosso`, 'error');
      } }
    ]
  });
}

// Importa / esporta dentro il mazzo
function exportDeck(d) {
  const txt = exportText(d);
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="seg full"><button data-tab="exp" class="on">${icon('download')} Esporta</button><button data-tab="imp">${icon('upload')} Importa</button></div>
    <div data-pane="exp"><textarea rows="12" readonly></textarea></div>
    <div data-pane="imp" hidden>
      <button type="button" class="btn ghost" data-file>${icon('upload')} Carica file .txt</button>
      <label class="ed-row col"><span class="lbl">Oppure incolla la lista (una carta per riga, es. "4 Lightning Bolt")</span>
        <textarea rows="10" placeholder="Deck&#10;4 Lightning Bolt&#10;&#10;Sideboard&#10;2 Duress"></textarea></label>
      <label class="switch"><input type="checkbox" data-replace><span></span> Sostituisci le carte attuali del mazzo</label>
    </div>`;
  const [expTa, impTa] = $$('textarea', body);
  expTa.value = txt;
  const m = modal({ title: d.name, body, cls: 'wide', actions: [
    { html: `${icon('copy')} Copia`, cls: '', onClick: async () => { try { await navigator.clipboard.writeText(txt); toast('Lista copiata', 'ok'); } catch (e) { expTa.select(); } } },
    { html: `${icon('download')} Scarica .txt`, cls: 'primary', onClick: () => download(`${d.name.replace(/[^\w\- ]+/g, '').trim() || 'mazzo'}.txt`, txt) },
    { label: 'Importa', cls: 'primary', onClick: async m => {
      const lines = parseList(impTa.value);
      if (!lines.length) return toast('Nessuna carta trovata nel testo', 'error');
      const btn = m.foot.lastChild; btn.disabled = true; btn.textContent = 'Cerco le carte…';
      try {
        if ($('[data-replace]', body).checked) { d.cards = []; d.commander = null; d.cover = null; }
        if (d.format === 'Standard' && lines.some(l => l.zone === 'commander')) d.format = 'Commander';
        const { missing, illegal } = await addLines(d, lines, true);
        touch(d); m.close();
        if (illegal.length) toast(`Non legali in ${d.format}, non aggiunte: ${illegal.slice(0, 4).join(', ')}${illegal.length > 4 ? '…' : ''}`, 'error');
        if (missing.length) toast(`Non trovate: ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''}`, 'error');
        else if (!illegal.length) toast(`Importate ${lines.reduce((s, l) => s + l.qty, 0)} carte`, 'ok');
      } catch (e) { toast('Importazione non riuscita: ' + e.message, 'error'); btn.disabled = false; btn.textContent = 'Importa'; }
    } }
  ] });
  const btns = [...m.foot.children];
  const show = t => {
    $$('[data-tab]', body).forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    $$('[data-pane]', body).forEach(p => p.hidden = p.dataset.pane !== t);
    btns[0].hidden = btns[1].hidden = t !== 'exp';
    btns[2].hidden = t !== 'imp';
  };
  body.addEventListener('click', async e => {
    const tb = e.target.closest('[data-tab]'); if (tb) return show(tb.dataset.tab);
    if (e.target.closest('[data-file]')) { const t = await pickFile('.txt,.dec,.dek,text/plain'); if (t) impTa.value = t; }
  });
  show('exp');
}
