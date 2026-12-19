// ManaVault - salvataggio dati nel browser (localStorage + IndexedDB per le cache grandi)
const KEY = 'manavault-v1';
const listeners = new Set();

const defaults = () => ({
  version: 1,
  settings: { name: '', gender: 'm', vibrate: true, sound: false, ocrLang: 'eng+ita', defaultCond: 'NM', defaultLang: 'auto' },
  cards: [],     // carte in collezione e wishlist
  folders: [],   // {id, name}
  decks: [],     // mazzi
  ui: { colView: 'list', colSort: 'new', colFilter: {}, colFolder: null, colList: 'collection', deckView: 'list', deckSort: 'new' }
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const d = JSON.parse(raw);
    const def = defaults();
    return { ...def, ...d, settings: { ...def.settings, ...d.settings }, ui: { ...def.ui, ...d.ui } };
  } catch (e) { console.error(e); return defaults(); }
}

export const state = load();

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { alertQuota(e); }
  }, 120);
  listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
}
function alertQuota(e) {
  console.error(e);
  import('./ui.js').then(m => m.toast('Memoria del browser piena: esporta un backup dalle Impostazioni', 'error'));
}
export function saveNow() { clearTimeout(saveTimer); saveTimer = null; localStorage.setItem(KEY, JSON.stringify(state)); }
// salva subito le modifiche in sospeso quando si chiude la pagina
window.addEventListener('pagehide', () => { if (saveTimer) { try { saveNow(); } catch (e) {} } });
// se il sito è aperto in un'altra scheda e salva, ricarichiamo i dati per non sovrascriverli
window.addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { const d = JSON.parse(e.newValue); Object.keys(d).forEach(k => state[k] = d[k]); listeners.forEach(fn => fn()); } catch (err) {}
});

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- Carte ----------
export const CONDITIONS = [
  ['MT', 'Mint'], ['NM', 'Near Mint'], ['EX', 'Excellent'], ['GD', 'Good'],
  ['LP', 'Light Played'], ['PL', 'Played'], ['PO', 'Poor']
];
export const LANGS = [
  ['en', 'Inglese'], ['it', 'Italiano'], ['de', 'Tedesco'], ['fr', 'Francese'], ['es', 'Spagnolo'],
  ['pt', 'Portoghese'], ['ja', 'Giapponese'], ['ko', 'Coreano'], ['ru', 'Russo'], ['zhs', 'Cinese S.'], ['zht', 'Cinese T.']
];

// Converte un oggetto carta Scryfall nei campi che salviamo
export function fromScryfall(c) {
  const face0 = c.card_faces && c.card_faces[0];
  const img = c.image_uris || (face0 && face0.image_uris) || {};
  const mana = c.mana_cost ?? (c.card_faces ? c.card_faces.map(f => f.mana_cost).filter(Boolean).join(' // ') : '');
  const colors = c.colors || (face0 && face0.colors) || [];
  return {
    sid: c.id,
    oracleId: c.oracle_id || (face0 && face0.oracle_id) || '',
    name: c.name,
    printedName: c.printed_name || (face0 && face0.printed_name) || '',
    lang: c.lang || 'en',
    mana: mana || '',
    cmc: c.cmc || 0,
    colors,
    colorIdentity: c.color_identity || [],
    type: c.type_line || (face0 && face0.type_line) || '',
    set: (c.set || '').toUpperCase(),
    setName: c.set_name || '',
    num: c.collector_number || '',
    rarity: c.rarity || '',
    img: img.normal || img.large || '',
    imgSmall: img.small || img.normal || '',
    art: img.art_crop || '',
    priceEur: c.prices ? (c.prices.eur ? +c.prices.eur : null) : null,
    priceEurFoil: c.prices ? (c.prices.eur_foil ? +c.prices.eur_foil : null) : null,
    finishes: c.finishes || ['nonfoil'],
    legal: c.legalities || null,
    priceAt: Date.now()
  };
}

export function cardPrice(c) {
  const p = c.foil ? (c.priceEurFoil ?? c.priceEur) : c.priceEur;
  return p == null ? null : p;
}

// Due voci sono "copie" solo se tutti i campi coincidono: stessa stampa, lingua, condizione, lista
// e stesso valore di foil. Una foil e una non foil restano sempre voci separate.
export const sameCopy = (a, b) => a.sid === b.sid && a.lang === b.lang && !!a.foil === !!b.foil && a.cond === b.cond && a.list === b.list;

// Aggiunge una carta: se esiste già una copia identica aumenta la quantità
export function addCard(data, list = 'collection') {
  const same = state.cards.find(x => sameCopy(x, { ...data, list }));
  if (same) {
    same.qty += data.qty || 1;
    same.added = Date.now();
    save();
    return same;
  }
  const card = { ...data, id: uid(), qty: data.qty || 1, list, folders: data.folders || [], added: Date.now() };
  state.cards.push(card);
  save();
  return card;
}
export function updateCard(id, patch) {
  const c = state.cards.find(x => x.id === id);
  if (!c) return;
  Object.assign(c, patch);
  // se dopo la modifica è identica a un'altra voce (foil compreso), le uniamo in una sola con quantità sommata
  const twin = state.cards.find(x => x !== c && sameCopy(x, c));
  if (twin) {
    twin.qty += c.qty;
    twin.folders = [...new Set([...(twin.folders || []), ...(c.folders || [])])];
    state.cards = state.cards.filter(x => x !== c);
    save();
    return twin;
  }
  save();
  return c;
}
export function removeCard(id) {
  state.cards = state.cards.filter(x => x.id !== id);
  save();
}
export function ownedCount(nameOrOracle) {
  let n = 0;
  for (const c of state.cards) if (c.list === 'collection' && (c.oracleId === nameOrOracle || c.name === nameOrOracle)) n += c.qty;
  return n;
}

// ---------- IndexedDB (cache catalogo nomi ecc.) ----------
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('manavault-cache', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
export async function idbGet(key) {
  try {
    const d = await db();
    return await new Promise((res, rej) => {
      const t = d.transaction('kv').objectStore('kv').get(key);
      t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error);
    });
  } catch (e) { return undefined; }
}
export async function idbSet(key, val) {
  try {
    const d = await db();
    await new Promise((res, rej) => {
      const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(val, key);
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
  } catch (e) { console.warn(e); }
}

// ---------- Backup ----------
export function exportBackup() {
  return JSON.stringify({ app: 'ManaVault', exported: new Date().toISOString(), ...state }, null, 1);
}
export function importBackup(text) {
  const d = JSON.parse(text);
  if (!d || !Array.isArray(d.cards) || !Array.isArray(d.decks)) throw new Error('File di backup non valido');
  const def = defaults();
  state.settings = { ...def.settings, ...d.settings };
  state.cards = d.cards; state.folders = d.folders || []; state.decks = d.decks;
  state.ui = { ...def.ui, ...d.ui };
  saveNow(); save();
}
export function resetAll() {
  const def = defaults();
  Object.keys(def).forEach(k => state[k] = def[k]);
  saveNow(); save();
}
