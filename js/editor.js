// ManaVault - modulo di modifica di una carta (usato dopo la scansione e in "Modifica")
import { fromScryfall, CONDITIONS, LANGS, cardPrice } from './store.js';
import * as sf from './scryfall.js';
import { esc, icon, mana, eur, RARITY, toast, $ } from './ui.js';

// Se una stampa in lingua straniera non ha prezzo, usiamo quello della stessa stampa in inglese
export async function withPrice(data) {
  if ((data.priceEur == null || (data.foil && data.priceEurFoil == null)) && data.lang !== 'en' && data.set && data.num) {
    try {
      const en = await sf.bySetNum(data.set, data.num, 'en');
      if (data.priceEur == null && en.prices.eur) data.priceEur = +en.prices.eur;
      if (data.priceEurFoil == null && en.prices.eur_foil) data.priceEurFoil = +en.prices.eur_foil;
      if (!data.img) { const f = fromScryfall(en); data.img = f.img; data.imgSmall = f.imgSmall; }
    } catch (e) { /* niente prezzo */ }
  }
  return data;
}

export function createEditor(root, initial, { showList = false } = {}) {
  const data = { foil: false, cond: 'NM', qty: 1, ...initial };
  let printsCache = null;

  root.innerHTML = `
    <div class="editor">
      <div class="editor-img"><img alt=""><span class="foil-shine" hidden></span></div>
      <div class="editor-fields">
        <div class="ed-name"></div>
        <div class="ed-row"><span class="lbl">Costo</span><span class="ed-cost"></span></div>
        <div class="ed-row"><span class="lbl">Rarità</span><span class="ed-rarity"></span></div>
        <label class="ed-row col"><span class="lbl">Set e numero</span>
          <select class="ed-print"></select></label>
        <div class="ed-grid">
          <label class="ed-row col"><span class="lbl">Lingua</span>
            <select class="ed-lang">${LANGS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
          <label class="ed-row col"><span class="lbl">Condizione</span>
            <select class="ed-cond">${CONDITIONS.map(([v, l]) => `<option value="${v}">${v} · ${l}</option>`).join('')}</select></label>
        </div>
        <div class="ed-grid">
          <label class="switch"><input type="checkbox" class="ed-foil"><span></span> Foil</label>
          <div class="stepper"><button type="button" data-q="-1">${icon('minus')}</button><output class="ed-qty"></output><button type="button" data-q="1">${icon('plus')}</button></div>
        </div>
        <div class="ed-row"><span class="lbl">Prezzo (Cardmarket)</span><b class="ed-price"></b></div>
      </div>
    </div>`;

  const els = {
    img: $('.editor-img img', root), shine: $('.foil-shine', root), name: $('.ed-name', root),
    cost: $('.ed-cost', root), rarity: $('.ed-rarity', root), print: $('.ed-print', root),
    lang: $('.ed-lang', root), cond: $('.ed-cond', root), foil: $('.ed-foil', root),
    qty: $('.ed-qty', root), price: $('.ed-price', root)
  };

  function render() {
    els.img.src = data.img || data.imgSmall || '';
    els.shine.hidden = !data.foil;
    els.name.innerHTML = `<h3>${esc(data.printedName || data.name)}</h3>${data.printedName && data.printedName !== data.name ? `<small>${esc(data.name)}</small>` : ''}`;
    els.cost.innerHTML = mana(data.mana) || '—';
    els.rarity.innerHTML = `<span class="rar rar-${esc(data.rarity)}">${esc(RARITY[data.rarity] || data.rarity || '—')}</span>`;
    if (!printsCache) els.print.innerHTML = `<option value="${esc(data.sid)}">${esc(data.set)} #${esc(data.num)} · ${esc(data.setName)}</option><option value="__load">Mostra altre edizioni…</option>`;
    els.print.value = data.sid;
    els.lang.value = data.lang;
    if (els.lang.value !== data.lang) els.lang.value = 'en';
    els.cond.value = data.cond;
    els.foil.checked = !!data.foil;
    els.qty.textContent = data.qty;
    els.price.textContent = eur(cardPrice(data));
  }

  async function loadPrints() {
    els.print.disabled = true;
    try {
      const list = await sf.prints(data.oracleId, data.lang);
      printsCache = list.map(fromScryfall);
      // una voce per set/numero (preferendo la lingua scelta)
      const byKey = new Map();
      for (const p of printsCache) {
        const k = p.set + '#' + p.num;
        const prev = byKey.get(k);
        if (!prev || (p.lang === data.lang && prev.lang !== data.lang)) byKey.set(k, p);
      }
      printsCache = [...byKey.values()];
      if (!printsCache.some(p => p.sid === data.sid)) printsCache.unshift({ ...data });
      els.print.innerHTML = printsCache.map(p =>
        `<option value="${esc(p.sid)}">${esc(p.set)} #${esc(p.num)} · ${esc(p.setName)}${p.lang !== 'en' ? ' (' + p.lang.toUpperCase() + ')' : ''}</option>`).join('');
      els.print.value = data.sid;
    } catch (e) { toast('Impossibile caricare le edizioni', 'error'); }
    els.print.disabled = false;
  }

  function applyPrint(p) {
    const keep = { foil: data.foil, cond: data.cond, qty: data.qty, lang: data.lang };
    Object.assign(data, p, keep);
    if (p.lang !== keep.lang) data.lang = keep.lang;
  }

  els.print.addEventListener('focus', () => { if (!printsCache) loadPrints(); }, { once: true });
  els.print.addEventListener('change', async () => {
    if (els.print.value === '__load') { await loadPrints(); return; }
    const p = printsCache && printsCache.find(x => x.sid === els.print.value);
    if (!p) return;
    applyPrint(p);
    if (data.lang !== p.lang) await changeLang(data.lang, true); else { await withPrice(data); render(); }
    render();
  });
  async function changeLang(lang, silent) {
    data.lang = lang;
    try {
      const c = await sf.bySetNum(data.set, data.num, lang);
      if (c.lang === lang) {
        const f = fromScryfall(c);
        Object.assign(data, f, { foil: data.foil, cond: data.cond, qty: data.qty });
      } else {
        data.printedName = '';
        if (!silent) toast('Immagine non disponibile in questa lingua: uso quella inglese');
      }
    } catch (e) { /* mantieni */ }
    await withPrice(data);
    render();
  }
  els.lang.addEventListener('change', () => changeLang(els.lang.value));
  els.cond.addEventListener('change', () => { data.cond = els.cond.value; });
  els.foil.addEventListener('change', () => { data.foil = els.foil.checked; render(); withPrice(data).then(render); });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    data.qty = Math.max(1, Math.min(999, data.qty + +b.dataset.q));
    render();
  });

  render();
  withPrice(data).then(render);

  return {
    get: () => ({ ...data }),
    set(newData) { Object.assign(data, newData); printsCache = null; render(); withPrice(data).then(render); }
  };
}
