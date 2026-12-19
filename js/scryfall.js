// ManaVault - accesso alle API Scryfall (https://scryfall.com/docs/api)
// Scryfall chiede massimo ~10 richieste al secondo: usiamo una coda con 100 ms fra le chiamate.
import { idbGet, idbSet } from './store.js';

const API = 'https://api.scryfall.com';
let last = 0;
let chain = Promise.resolve();
const memo = new Map();

function throttle() {
  const p = chain.then(async () => {
    const wait = Math.max(0, last + 100 - Date.now());
    if (wait) await new Promise(r => setTimeout(r, wait));
    last = Date.now();
  });
  chain = p.catch(() => {});
  return p;
}

export async function api(path, opts = {}) {
  const cacheable = !opts.method || opts.method === 'GET';
  if (cacheable && memo.has(path)) return memo.get(path);
  const run = (async () => {
    await throttle();
    const res = await fetch(API + path, {
      ...opts,
      headers: { 'Accept': 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((data && data.details) || ('Errore Scryfall ' + res.status));
      err.status = res.status;
      throw err;
    }
    return data;
  })();
  if (cacheable) {
    memo.set(path, run);
    run.catch(() => memo.delete(path));
  }
  return run;
}

const q = encodeURIComponent;

export const named = (name) => api(`/cards/named?exact=${q(name)}`);
export const fuzzy = (name) => api(`/cards/named?fuzzy=${q(name)}`);
export const byId = (id) => api(`/cards/${id}`);
export async function bySetNum(set, num, lang) {
  const s = set.toLowerCase();
  if (lang && lang !== 'en') {
    try { return await api(`/cards/${q(s)}/${q(num)}/${q(lang)}`); } catch (e) { /* ripiega sull'inglese */ }
  }
  return api(`/cards/${q(s)}/${q(num)}`);
}
export async function autocomplete(text) {
  if (text.trim().length < 2) return [];
  const d = await api(`/cards/autocomplete?q=${q(text)}&include_extras=false`);
  return d.data || [];
}
export async function search(query, extra = '') {
  try {
    const d = await api(`/cards/search?q=${q(query)}${extra}`);
    return d.data || [];
  } catch (e) {
    if (e.status === 404) return [];
    throw e;
  }
}
// Tutte le stampe di una carta (per cambiare set/numero)
export async function prints(oracleId, lang) {
  const extra = '&unique=prints&order=released' + (lang && lang !== 'en' ? '&include_multilingual=true' : '');
  const query = `oracleid:${oracleId}` + (lang && lang !== 'en' ? ` (lang:${lang} or lang:en)` : '');
  let out = [];
  let d = await api(`/cards/search?q=${q(query)}${extra}`).catch(e => (e.status === 404 ? { data: [] } : Promise.reject(e)));
  out = out.concat(d.data || []);
  let guard = 0;
  while (d.has_more && guard++ < 5) {
    const next = d.next_page.replace(API, '');
    d = await api(next);
    out = out.concat(d.data || []);
  }
  return out;
}
// Cerca per nome stampato in un'altra lingua (es. italiano)
export async function searchPrinted(text, lang = 'it') {
  // togliamo i pezzetti spuri che l'OCR legge ai bordi (es. "i Fulmine ~")
  const clean = text.replace(/[^\p{L}\p{N}' ,-]/gu, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(\S{1,2} )+/, '').replace(/( \S{1,2})+$/, '').trim();
  if (clean.length < 3) return [];
  let res = await search(`lang:${lang} "${clean}"`, '&include_multilingual=true&unique=prints');
  if (!res.length) {
    // con errori di lettura proviamo con le parole più lunghe
    const words = clean.split(' ').filter(w => w.length >= 4).sort((a, b) => b.length - a.length).slice(0, 2);
    if (words.length) res = await search(`lang:${lang} ${words.join(' ')}`, '&include_multilingual=true&unique=prints');
  }
  return res;
}
// Fino a 75 identificatori per chiamata
export async function collection(identifiers) {
  const out = [], notFound = [];
  for (let i = 0; i < identifiers.length; i += 75) {
    const d = await api('/cards/collection', { method: 'POST', body: JSON.stringify({ identifiers: identifiers.slice(i, i + 75) }) });
    out.push(...(d.data || []));
    notFound.push(...(d.not_found || []));
  }
  return { data: out, notFound };
}

// Catalogo di tutti i nomi inglesi, salvato in IndexedDB e aggiornato ogni 7 giorni
let catalogP = null;
export function cardNames() {
  if (catalogP) return catalogP;
  catalogP = (async () => {
    const cached = await idbGet('card-names');
    const fresh = cached && Date.now() - cached.at < 7 * 864e5;
    if (fresh) return cached.names;
    try {
      const d = await api('/catalog/card-names');
      await idbSet('card-names', { at: Date.now(), names: d.data });
      return d.data;
    } catch (e) {
      if (cached) return cached.names;
      catalogP = null;
      throw e;
    }
  })();
  return catalogP;
}

export function symbolUrl(sym) {
  return `https://svgs.scryfall.io/card-symbols/${sym.replace(/\//g, '').toUpperCase()}.svg`;
}
