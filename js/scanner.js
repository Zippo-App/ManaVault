// ManaVault - scansione carte: fotocamera + OCR (Tesseract.js) + ricerca su Scryfall
//
// Come funziona, in breve:
//  1. la fotocamera posteriore resta accesa e mostra una sagoma della carta;
//  2. circa 3 volte al secondo ritagliamo SOLO due strisce dell'immagine:
//     - la riga del nome (in alto)
//     - le info di collezione in basso a sinistra (es. "0123/0281 R" e "DMU • IT"), presenti dal 2014 in poi;
//  3. ogni striscia viene ingrandita, convertita in scala di grigi, contrastata e letta da un worker OCR separato;
//  4. se leggiamo set + numero, chiediamo a Scryfall la stampa esatta (anche nella lingua giusta);
//     altrimenti confrontiamo il nome con l'elenco locale dei nomi inglesi (ricerca fuzzy, istantanea)
//     o, per i nomi italiani, con la ricerca dei nomi stampati su Scryfall;
//  5. appena la carta è riconosciuta il telefono vibra e compare la scheda da confermare.
import { state, fromScryfall, addCard } from './store.js';
import * as sf from './scryfall.js';
import { NameIndex, bestSubSim, similarity, norm } from './matcher.js';
import { createEditor } from './editor.js';
import { $, esc, icon, toast, bindSuggest, mana } from './ui.js';

const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';

// Posizione delle strisce rispetto alla sagoma della carta (frazioni di larghezza/altezza)
const TITLE_BOX = { x: 0.05, y: 0.025, w: 0.76, h: 0.10 };
const INFO_BOX = { x: 0.025, y: 0.895, w: 0.50, h: 0.085 };

const LANG_CODES = { EN: 'en', IT: 'it', DE: 'de', FR: 'fr', SP: 'es', ES: 'es', PT: 'pt', JP: 'ja', JA: 'ja', KR: 'ko', KO: 'ko', RU: 'ru', CS: 'zhs', CT: 'zht' };

// ---------------- Motore OCR ----------------
let ocr = null; // { title, info }
let ocrP = null;
let ocrProgress = 0;
const progressListeners = new Set();

function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.Tesseract) return res();
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Impossibile caricare il motore OCR'));
    document.head.appendChild(s);
  });
}

export function preloadOCR() {
  if (ocrP) return ocrP;
  ocrP = (async () => {
    await loadScript(TESS);
    const langs = (state.settings.ocrLang || 'eng+ita').split('+');
    const logger = m => {
      if (m.status && m.status.includes('loading') && typeof m.progress === 'number') {
        ocrProgress = m.progress;
        progressListeners.forEach(f => f(m.progress));
      }
    };
    const [title, info] = await Promise.all([
      Tesseract.createWorker(langs, 1, { logger }),
      Tesseract.createWorker('eng', 1)
    ]);
    await title.setParameters({
      tessedit_pageseg_mode: '7', // una sola riga di testo
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzàèéìíòóùúÀÈÉÌÒÙçÇäöüÄÖÜñ',-: ",
      preserve_interword_spaces: '1'
    });
    await info.setParameters({
      tessedit_pageseg_mode: '6', // blocco di testo (2 righe)
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/•*.- '
    });
    ocr = { title, info };
    return ocr;
  })();
  ocrP.catch(() => { ocrP = null; });
  return ocrP;
}

// Indice locale dei nomi inglesi
let indexP = null;
function nameIndex() {
  if (!indexP) indexP = sf.cardNames().then(names => new NameIndex(names)).catch(e => { indexP = null; throw e; });
  return indexP;
}
export function preloadNames() { return nameIndex().catch(() => {}); }

// ---------------- Elaborazione immagine ----------------
function cropToCanvas(video, box, targetW) {
  const c = document.createElement('canvas');
  const scale = Math.min(4, Math.max(1, targetW / box.w));
  c.width = Math.round(box.w * scale);
  c.height = Math.round(box.h * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  const g = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    g[j] = v; hist[v]++;
  }
  // allungamento del contrasto (2°-98° percentile)
  const n = g.length; let acc = 0, lo = 0, hi = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break; } }
  const range = Math.max(30, hi - lo);
  let sum = 0;
  for (let j = 0; j < n; j++) { const v = Math.max(0, Math.min(255, ((g[j] - lo) * 255) / range)); g[j] = v; sum += v; }
  // testo chiaro su sfondo scuro? invertiamo (Tesseract preferisce testo scuro su chiaro)
  const invert = sum / n < 118;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = invert ? 255 - g[j] : g[j];
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function parseInfo(text) {
  const t = (text || '').toUpperCase().replace(/[|]/g, '/');
  let set = null, lang = null, num = null;
  const m = t.match(/\b([A-Z0-9]{3,5})\s*[•·*.\-+°O]?\s*(EN|IT|DE|FR|SP|ES|PT|JP|JA|KR|KO|RU|CS|CT)\b/);
  if (m && /[A-Z]/.test(m[1])) { set = m[1]; lang = LANG_CODES[m[2]]; }
  const slash = t.match(/\b(\d{1,4})\s*\/\s*\d{2,4}\b/);
  if (slash) num = slash[1];
  else {
    const rest = set ? t.replace(m[0], ' ') : t;
    const cands = [...rest.matchAll(/(?:^|[^A-Z0-9])(\d{1,4})(?=[^0-9]|$)/g)].map(x => x[1]);
    num = cands.find(x => x.length >= 3) || null;
  }
  if (num) num = num.replace(/^0+(?=\d)/, '');
  return { set, lang, num };
}

// ---------------- Interfaccia ----------------
let el = null, stream = null, running = false, loopTimer = null, paused = false;
let lastTitle = '', lastTop = '', lastKey = '', triedPrinted = new Set(), failedKeys = new Set();
let printedBusy = false, fuzzyBusy = false;
let ignoreSid = null, ignoreUntil = 0, sessionCount = 0;
let editor = null, current = null;

export async function openScanner() {
  if (el) return;
  el = document.createElement('div');
  el.id = 'scanner';
  el.innerHTML = `
    <video playsinline muted autoplay></video>
    <div class="scan-mask"><div class="scan-guide"><i class="band title"></i><i class="band info"></i><b class="corner tl"></b><b class="corner tr"></b><b class="corner bl"></b><b class="corner br"></b></div></div>
    <div class="scan-top">
      <button class="icon-btn round" data-act="close" aria-label="Chiudi">${icon('close')}</button>
      <div class="scan-status"><span class="dot"></span><span class="txt">Avvio fotocamera…</span></div>
      <button class="icon-btn round" data-act="torch" aria-label="Torcia" hidden>${icon('flash')}</button>
    </div>
    <div class="scan-bottom">
      <div class="scan-count" hidden></div>
      <div class="search-wrap">
        <div class="search">${icon('search')}<input type="search" placeholder="Oppure scrivi il nome (ita o eng)…" enterkeyhint="search" autocomplete="off"></div>
        <div class="suggest up" hidden></div>
      </div>
    </div>
    <div class="scan-sheet" hidden>
      <div class="sheet-body"></div>
      <div class="sheet-actions">
        <button class="btn ghost" data-act="cancel">Annulla</button>
        <button class="btn" data-act="wish">${icon('heart')} Wishlist</button>
        <button class="btn primary" data-act="add">${icon('plus')} Collezione</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  document.body.classList.add('no-scroll');
  history.pushState({ scanner: true }, '');
  window.addEventListener('popstate', onPop);

  el.addEventListener('click', onClick);
  const input = $('.scan-bottom input', el);
  const sug = $('.scan-bottom .suggest', el);
  bindSuggest(input, sug, manualSuggest, async it => {
    input.value = ''; input.blur();
    setStatus('Cerco…', 'busy');
    try {
      const card = it.card || await sf.named(it.label);
      showResult(card, 'manuale');
    } catch (e) { setStatus('Carta non trovata', 'warn'); }
  });
  input.addEventListener('keydown', async e => {
    if (e.key !== 'Enter') return;
    const v = input.value.trim(); if (!v) return;
    input.blur(); sug.hidden = true;
    setStatus('Cerco…', 'busy');
    try { showResult(await sf.fuzzy(v), 'manuale'); }
    catch (err) {
      const it = await sf.searchPrinted(v, 'it').catch(() => []);
      if (it.length) showResult(it[0], 'manuale'); else setStatus('Carta non trovata', 'warn');
    }
  });
  input.addEventListener('focus', () => { paused = true; });
  input.addEventListener('blur', () => { if (!current) paused = false; });

  progressListeners.add(onProgress);
  await startCamera();
  preloadNames();
  try {
    if (!ocr) {
      setStatus('Carico il motore di lettura…', 'busy');
      setTimeout(() => { if (el && !ocr) setStatus('Il motore di lettura è lento a caricarsi: intanto puoi scrivere il nome', 'warn'); }, 25000);
    }
    await preloadOCR();
    if (el) { setStatus('Inquadra la carta nella sagoma', 'ok'); startLoop(); }
  } catch (e) {
    setStatus('Lettura automatica non disponibile: scrivi il nome', 'warn');
  }
}

function onProgress(p) { if (el && !running) setStatus(`Carico il motore di lettura… ${Math.round(p * 100)}%`, 'busy'); }
function onPop() { if (el) closeScanner(true); }

export function closeScanner(fromPop = false) {
  if (!el) return;
  running = false; clearTimeout(loopTimer);
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  el.remove(); el = null; editor = null; current = null;
  document.body.classList.remove('no-scroll');
  progressListeners.delete(onProgress);
  window.removeEventListener('popstate', onPop);
  if (!fromPop && history.state && history.state.scanner) history.back();
  if (sessionCount) window.dispatchEvent(new Event('manavault:changed'));
  sessionCount = 0;
}

async function startCamera() {
  const video = $('video', el);
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }
    });
    if (!el) { stream.getTracks().forEach(t => t.stop()); return; }
    video.srcObject = stream;
    await video.play().catch(() => {});
    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    const adv = [];
    if (caps.focusMode && caps.focusMode.includes('continuous')) adv.push({ focusMode: 'continuous' });
    if (caps.exposureMode && caps.exposureMode.includes('continuous')) adv.push({ exposureMode: 'continuous' });
    if (adv.length) track.applyConstraints({ advanced: adv }).catch(() => {});
    if (caps.torch) $('[data-act="torch"]', el).hidden = false;
  } catch (e) {
    console.warn(e);
    setStatus(location.protocol === 'https:' || location.hostname === 'localhost'
      ? 'Fotocamera non disponibile: consenti l\'accesso o scrivi il nome'
      : 'La fotocamera funziona solo in HTTPS (GitHub Pages)', 'warn');
  }
}

function setStatus(text, kind = '') {
  if (!el) return;
  const s = $('.scan-status', el);
  s.className = 'scan-status ' + kind;
  $('.txt', s).textContent = text;
}

// Converte la posizione della sagoma sullo schermo in coordinate del video
function boxes(video) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return null;
  const vr = video.getBoundingClientRect();
  const g = $('.scan-guide', el).getBoundingClientRect();
  const scale = Math.max(vr.width / vw, vr.height / vh);
  const offX = vr.left + (vr.width - vw * scale) / 2;
  const offY = vr.top + (vr.height - vh * scale) / 2;
  const map = b => {
    const x = (g.left + g.width * b.x - offX) / scale;
    const y = (g.top + g.height * b.y - offY) / scale;
    const w = (g.width * b.w) / scale, h = (g.height * b.h) / scale;
    const cx = Math.max(0, x), cy = Math.max(0, y);
    return { x: cx, y: cy, w: Math.min(vw - cx, w), h: Math.min(vh - cy, h) };
  };
  return { title: map(TITLE_BOX), info: map(INFO_BOX) };
}

function startLoop() {
  running = true;
  const tick = async () => {
    if (!running || !el) return;
    const video = $('video', el);
    if (!paused && !current && video.readyState >= 2 && ocr) {
      try { await scanFrame(video); } catch (e) { console.warn(e); }
    }
    loopTimer = setTimeout(tick, current ? 400 : 120);
  };
  tick();
}

async function scanFrame(video) {
  const b = boxes(video);
  if (!b) return;
  const titleCanvas = cropToCanvas(video, b.title, 900);
  const infoCanvas = cropToCanvas(video, b.info, 1000);
  const [tr, ir] = await Promise.all([ocr.title.recognize(titleCanvas), ocr.info.recognize(infoCanvas)]);
  if (!el || current || paused) return;
  const title = (tr.data.text || '').replace(/\s+/g, ' ').trim();
  const info = parseInfo(ir.data.text);
  if (window.MV_DEBUG) window.__crops = [titleCanvas.toDataURL(), infoCanvas.toDataURL()];
  if (window.MV_DEBUG) console.log('[scan]', JSON.stringify(title), JSON.stringify(ir.data.text), info);
  if (title.length >= 3) setStatus('Leggo: ' + title, 'busy'); else setStatus('Inquadra la carta nella sagoma', 'ok');
  if (Date.now() > ignoreUntil && norm(title).length < 3) ignoreSid = null; // carta tolta: si può riscansionare la stessa

  // 1) set + numero (stampa esatta)
  if (info.set && info.num) {
    const key = `${info.set}/${info.num}/${info.lang || 'en'}`;
    if (!failedKeys.has(key)) {
      try {
        const card = await sf.bySetNum(info.set, info.num, info.lang);
        const names = [card.name, card.printed_name, ...(card.card_faces || []).flatMap(f => [f.name, f.printed_name])].filter(Boolean);
        const sim = Math.max(0, ...names.map(n => bestSubSim(title, n)));
        if (norm(title).length < 3 || sim >= 0.5 || key === lastKey) {
          if (accept(card, 'set e numero')) return;
        }
        lastKey = key;
      } catch (e) { if (e.status === 404) failedKeys.add(key); }
    }
  }

  const t = norm(title);
  if (t.length < 3) { lastTitle = ''; lastTop = ''; return; }
  const stable = lastTitle && similarity(t, lastTitle) >= 0.8;
  const prevTitle = lastTitle;
  lastTitle = t;

  // 2) nome inglese con l'indice locale
  let idx = null;
  try { idx = await Promise.race([nameIndex(), new Promise(r => setTimeout(() => r(null), 30))]); } catch (e) { idx = null; }
  if (idx) {
    const top = idx.match(title, 3);
    const best = top[0];
    const short = best && norm(best.name).length <= 5;
    if (best && ((best.score >= 0.86 && !short) || (best.score >= 0.72 && lastTop === best.name && stable))) {
      lastTop = best.name;
      const card = await resolveName(best.name, info);
      if (card) { accept(card, 'nome'); return; }
    }
    lastTop = best ? best.name : '';
  } else if (stable && !fuzzyBusy) {
    // indice non ancora pronto: usa la ricerca fuzzy di Scryfall
    fuzzyBusy = true;
    sf.fuzzy(title).then(card => { if (bestSubSim(title, card.name) >= 0.6) accept(card, 'nome'); })
      .catch(() => {}).finally(() => { fuzzyBusy = false; });
  }

  // 3) nome stampato in italiano (o altra lingua): serve una lettura stabile su 2 fotogrammi
  if (stable && !printedBusy && t.length >= 4 && !triedPrinted.has(t) && (state.settings.ocrLang || '').includes('ita')) {
    triedPrinted.add(t);
    printedBusy = true;
    sf.searchPrinted(title, 'it').then(list => {
      let best = null, bs = 0;
      for (const c of list) {
        const s = bestSubSim(title, c.printed_name || (c.card_faces && c.card_faces[0].printed_name) || '');
        if (s > bs) { bs = s; best = c; }
      }
      if (best && bs >= 0.7) {
        if (info.set && best.set.toUpperCase() !== info.set) {
          const same = list.find(c => c.set.toUpperCase() === info.set && c.oracle_id === best.oracle_id);
          if (same) best = same;
        }
        accept(best, 'nome italiano');
      }
    }).catch(() => {}).finally(() => { printedBusy = false; });
  }
}

// Dal nome inglese alla stampa: se abbiamo letto il set lo usiamo
async function resolveName(name, info) {
  try {
    if (info.set) {
      const lang = info.lang && info.lang !== 'en' ? ` lang:${info.lang}` : '';
      const r = await sf.search(`!"${name}" set:${info.set.toLowerCase()}${lang}`, '&unique=prints&include_multilingual=true');
      if (r.length) return r[0];
    }
    return await sf.named(name);
  } catch (e) { return null; }
}

function accept(card, how) {
  if (!el || current) return false;
  if (card.id === ignoreSid && Date.now() < ignoreUntil + 60000) return false;
  showResult(card, how);
  return true;
}

function feedback() {
  if (state.settings.vibrate && navigator.vibrate) navigator.vibrate(60);
  if (state.settings.sound) {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = 880; g.gain.value = 0.08;
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.09);
    } catch (e) {}
  }
}

function showResult(card, how) {
  feedback();
  const data = fromScryfall(card);
  data.cond = state.settings.defaultCond || 'NM';
  data.foil = false;
  data.qty = 1;
  current = data;
  const sheet = $('.scan-sheet', el);
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add('open'));
  editor = createEditor($('.sheet-body', sheet), data);
  setStatus(`Riconosciuta (${how})`, 'ok');
}

function hideResult() {
  const sheet = $('.scan-sheet', el);
  sheet.classList.remove('open');
  setTimeout(() => { if (el && !current) sheet.hidden = true; }, 200);
  current = null; editor = null;
  lastTitle = ''; lastTop = ''; lastKey = '';
  setStatus('Inquadra la prossima carta', 'ok');
}

async function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'close') closeScanner();
  else if (act === 'torch' && stream) {
    const track = stream.getVideoTracks()[0];
    const on = !b.classList.contains('on');
    track.applyConstraints({ advanced: [{ torch: on }] }).then(() => b.classList.toggle('on', on)).catch(() => {});
  } else if (act === 'cancel') {
    if (current) { ignoreSid = current.sid; ignoreUntil = Date.now() + 2500; }
    hideResult();
  } else if (act === 'add' || act === 'wish') {
    const d = editor.get();
    addCard(d, act === 'add' ? 'collection' : 'wishlist');
    sessionCount += d.qty;
    ignoreSid = d.sid; ignoreUntil = Date.now() + 2500;
    toast(`${d.printedName || d.name} ${act === 'add' ? 'aggiunta alla collezione' : 'aggiunta alla wishlist'}`, 'ok');
    const cnt = $('.scan-count', el);
    cnt.hidden = false; cnt.textContent = `Aggiunte in questa sessione: ${sessionCount}`;
    hideResult();
  }
}

// Suggerimenti per la ricerca manuale: nomi inglesi (autocomplete) + nomi italiani
async function manualSuggest(v) {
  const [en, it] = await Promise.all([
    sf.autocomplete(v).catch(() => []),
    v.length >= 3 ? sf.search(`lang:it ${v}`, '&include_multilingual=true').catch(() => []) : Promise.resolve([])
  ]);
  const out = en.map(n => ({ label: n, html: esc(n) }));
  const seen = new Set(en);
  for (const c of it.slice(0, 6)) {
    const pn = c.printed_name || (c.card_faces && c.card_faces[0].printed_name);
    if (!pn || seen.has(pn)) continue;
    seen.add(pn);
    out.push({ label: pn, card: c, html: `${esc(pn)} <small>(IT · ${esc(c.name)})</small>` });
  }
  return out;
}
