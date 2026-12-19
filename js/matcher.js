// ManaVault - confronto "fuzzy" tra il testo letto dall'OCR e i nomi delle carte
export function norm(s) {
  return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  let cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

// Similarità 0..1 (1 = identico)
export function similarity(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  const d = levenshtein(a, b);
  return 1 - d / Math.max(a.length, b.length);
}

// Similarità tollerante: l'OCR può aggiungere spazzatura all'inizio/fine, quindi
// confrontiamo anche il nome con la migliore sottostringa del testo letto.
export function bestSubSim(text, name) {
  const t = norm(text), n = norm(name);
  if (!t || !n) return 0;
  let best = 1 - levenshtein(t, n) / Math.max(t.length, n.length);
  if (t.length > n.length + 2) {
    const L = n.length;
    for (let i = 0; i + L <= t.length; i++) {
      for (const len of [L - 1, L, L + 1]) {
        if (len < 3 || i + len > t.length) continue;
        const s = 1 - levenshtein(t.substr(i, len), n) / Math.max(len, L);
        if (s > best) best = s;
      }
    }
    best -= 0.03; // piccola penalità per il ritaglio
  }
  return best;
}

// Indice a trigrammi per cercare velocemente in ~35.000 nomi
export class NameIndex {
  constructor(names) {
    this.names = [];
    this.normed = [];
    this.grams = new Map();
    for (const full of names) {
      const variants = [full];
      if (full.includes(' // ')) variants.push(...full.split(' // '));
      for (const v of variants) this._add(v, full);
    }
  }
  _add(label, full) {
    const n = norm(label);
    if (n.length < 2) return;
    const idx = this.names.length;
    this.names.push(full);
    this.normed.push(n);
    for (const g of trigrams(n)) {
      let arr = this.grams.get(g);
      if (!arr) this.grams.set(g, arr = []);
      arr.push(idx);
    }
  }
  // Ritorna [{name, score}] ordinati per punteggio
  match(text, limit = 5) {
    const t = norm(text);
    if (t.length < 3) return [];
    const counts = new Map();
    for (const g of new Set(trigrams(t))) {
      const arr = this.grams.get(g);
      if (!arr || arr.length > 4000) continue; // trigrammi troppo comuni non aiutano
      for (const i of arr) counts.set(i, (counts.get(i) || 0) + 1);
    }
    const cand = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60);
    const scored = [];
    const seen = new Set();
    for (const [i] of cand) {
      const n = this.normed[i];
      const s = bestSubSim(t, n);
      const name = this.names[i];
      if (seen.has(name)) continue;
      seen.add(name);
      scored.push({ name, score: s });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

function trigrams(s) {
  const p = `  ${s} `;
  const out = [];
  for (let i = 0; i < p.length - 2; i++) out.push(p.substr(i, 3));
  return out;
}
