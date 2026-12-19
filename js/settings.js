// ManaVault - Impostazioni
import { state, save, exportBackup, importBackup, resetAll, CONDITIONS, fromScryfall } from './store.js';
import { $, esc, icon, toast, confirmDialog, download, pickFile } from './ui.js';
import * as sf from './scryfall.js';

export function renderSettings(view) {
  const s = state.settings;
  view.innerHTML = `
    <div class="page settings">
      <h1 class="page-title">Impostazioni</h1>
      <section class="card-box">
        <label class="ed-row col"><span class="lbl">Nome Planeswalker</span>
          <input id="pwName" maxlength="30" placeholder="Planeswalker" value="${esc(s.name)}"></label>
        <p class="muted small">Compare in Home: "Bentornato, ${esc(s.name || 'Planeswalker')}".</p>
      </section>

      <section class="card-box">
        <h3>${icon('camera')} Scansione</h3>
        <label class="ed-row col"><span class="lbl">Lingue riconosciute</span>
          <select id="ocrLang">
            <option value="eng+ita">Italiano e inglese (consigliato)</option>
            <option value="eng">Solo inglese (più veloce)</option>
          </select></label>
        <label class="ed-row col"><span class="lbl">Condizione predefinita</span>
          <select id="defCond">${CONDITIONS.map(([v, l]) => `<option value="${v}">${v} · ${l}</option>`).join('')}</select></label>
        <label class="switch"><input type="checkbox" id="vib"><span></span> Vibrazione quando riconosce una carta</label>
        <label class="switch"><input type="checkbox" id="snd"><span></span> Suono quando riconosce una carta</label>
      </section>

      <section class="card-box">
        <h3>${icon('refresh')} Prezzi</h3>
        <p class="muted small">I prezzi sono quelli di Cardmarket (trend) forniti da Scryfall, aggiornati una volta al giorno.</p>
        <button class="btn" id="prices">${icon('refresh')} Aggiorna i prezzi di tutte le carte</button>
      </section>

      <section class="card-box">
        <h3>${icon('download')} Backup</h3>
        <p class="muted small">I dati sono salvati solo in questo browser. Esporta un backup ogni tanto, o per spostarli su un altro dispositivo.</p>
        <div class="btn-row">
          <button class="btn" id="exp">${icon('download')} Esporta backup</button>
          <button class="btn" id="imp">${icon('upload')} Importa backup</button>
        </div>
      </section>

      <section class="card-box danger-zone">
        <button class="btn danger" id="reset">${icon('trash')} Cancella tutti i dati</button>
      </section>
      <p class="muted small center">ManaVault · dati delle carte e immagini da <a href="https://scryfall.com" target="_blank" rel="noopener">Scryfall</a>. Magic: The Gathering è un marchio di Wizards of the Coast.</p>
    </div>`;
  $('#ocrLang', view).value = s.ocrLang;
  $('#defCond', view).value = s.defaultCond;
  $('#vib', view).checked = s.vibrate;
  $('#snd', view).checked = s.sound;
  $('#pwName', view).addEventListener('input', e => { s.name = e.target.value.trim(); save(); });
  $('#ocrLang', view).addEventListener('change', e => { s.ocrLang = e.target.value; save(); toast('Ricarica la pagina per applicare'); });
  $('#defCond', view).addEventListener('change', e => { s.defaultCond = e.target.value; save(); });
  $('#vib', view).addEventListener('change', e => { s.vibrate = e.target.checked; save(); });
  $('#snd', view).addEventListener('change', e => { s.sound = e.target.checked; save(); });
  $('#exp', view).addEventListener('click', () => download(`manavault-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(), 'application/json'));
  $('#imp', view).addEventListener('click', async () => {
    const t = await pickFile('.json,application/json'); if (!t) return;
    if (!(await confirmDialog('Il backup sostituirà tutti i dati attuali. Continuare?', 'Importa', true))) return;
    try { importBackup(t); toast('Backup importato', 'ok'); location.hash = '#/home'; } catch (e) { toast(e.message, 'error'); }
  });
  $('#reset', view).addEventListener('click', async () => {
    if (await confirmDialog('Cancellare collezione, wishlist, cartelle e mazzi? Non si può annullare.', 'Cancella tutto', true)) {
      resetAll(); toast('Dati cancellati'); location.hash = '#/home';
    }
  });
  $('#prices', view).addEventListener('click', async e => {
    const btn = e.currentTarget;
    const ids = [...new Set(state.cards.map(c => c.sid))];
    if (!ids.length) return toast('Nessuna carta in collezione');
    btn.disabled = true; btn.textContent = 'Aggiorno…';
    try {
      const { data } = await sf.collection(ids.map(id => ({ id })));
      const map = new Map(data.map(c => [c.id, c]));
      let n = 0;
      for (const c of state.cards) {
        const f = map.get(c.sid); if (!f) continue;
        const p = fromScryfall(f);
        if (p.priceEur != null || p.priceEurFoil != null) { c.priceEur = p.priceEur; c.priceEurFoil = p.priceEurFoil; c.priceAt = Date.now(); n++; }
      }
      save(); toast(`Prezzi aggiornati (${n} carte)`, 'ok');
    } catch (err) { toast('Aggiornamento non riuscito', 'error'); }
    btn.disabled = false; btn.innerHTML = `${icon('refresh')} Aggiorna i prezzi di tutte le carte`;
  });
}
