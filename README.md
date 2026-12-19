# ManaVault

Sito personale per gestire la collezione di carte Magic: The Gathering: scansione con la fotocamera, collezione con cartelle e wishlist, deckbuilder e quiz.

È un sito **statico**: solo file HTML, CSS e JavaScript, senza server e senza installare nulla. Lo ospita gratis GitHub Pages. I dati delle carte arrivano da [Scryfall](https://scryfall.com) e i tuoi dati restano salvati nel browser del dispositivo.

---

## Come pubblicarlo su GitHub Pages (solo dal browser)

### 1. Crea il repository
1. Vai su [github.com](https://github.com) e accedi.
2. In alto a destra premi **+** e poi **New repository**.
3. Come nome scrivi per esempio `manavault`.
4. Lascialo **Public**. Con un account gratuito GitHub Pages funziona solo sui repository pubblici. I dati della tua collezione non finiscono comunque su GitHub, perché restano nel tuo browser.
5. Premi **Create repository**.

### 2. Carica i file
1. Nella pagina del repository appena creato premi il link **uploading an existing file** (oppure **Add file** e poi **Upload files**).
2. Trascina nella pagina **tutto il contenuto** della cartella `ManaVault`: i file `index.html`, `quiz.html`, `sw.js`, `manifest.webmanifest`, `.nojekyll`, `README.md` e le cartelle `css`, `js` e `img`.
   - Da computer puoi trascinare direttamente le cartelle e GitHub mantiene la struttura.
   - Da telefono è più comodo usare lo ZIP: estrailo sul computer e trascina i file, perché GitHub non estrae gli ZIP da solo.
   - Il file `.nojekyll` è nascosto su alcuni sistemi. Se non lo vedi non è grave: il sito funziona lo stesso.
3. In fondo premi **Commit changes**.

### 3. Attiva GitHub Pages
1. Nel repository vai su **Settings**, poi su **Pages** nel menu a sinistra.
2. In **Build and deployment**, alla voce **Source** scegli **Deploy from a branch**.
3. In **Branch** scegli `main` e la cartella `/ (root)`, poi premi **Save**.
4. Dopo uno o due minuti, in cima alla stessa pagina compare l'indirizzo del sito, per esempio `https://tuonome.github.io/manavault/`.

### 4. Installalo sul telefono (facoltativo)
Apri l'indirizzo dal telefono.
- **Android (Chrome):** menu ⋮ e poi **Aggiungi a schermata Home** (oppure **Installa app**).
- **iPhone (Safari):** pulsante Condividi e poi **Aggiungi alla schermata Home**.

Si apre a schermo intero come un'app.

### Aggiornare il sito
Per caricare una nuova versione di un file usa di nuovo **Add file** e poi **Upload files**: il file con lo stesso nome viene sostituito. Il sito si aggiorna in un paio di minuti. Se vedi ancora la versione vecchia, ricarica la pagina.

---

## Come funziona la scansione

1. Premi **+** e consenti l'uso della fotocamera. La fotocamera funziona solo in HTTPS, e GitHub Pages lo è già.
2. Inquadra la carta dentro la sagoma. **Non devi premere nulla**: la lettura è continua.
3. Il sito legge due zone della carta:
   - **la riga del nome** (riquadro viola tratteggiato);
   - **il codice in basso a sinistra**, per esempio `0123/0281 R` e `DMU • IT`, presente sulle carte stampate dal 2014 in poi. Con questo codice trova **la stampa esatta**, nella lingua giusta.
4. Quando riconosce la carta, il telefono vibra e compare la scheda. Lì puoi cambiare edizione, lingua, foil, condizione e quantità, poi premere **Collezione** o **Wishlist**. La fotocamera resta pronta per la carta successiva.
5. Se la lettura non riesce, puoi scrivere il nome in basso, in italiano o in inglese, e scegliere dai suggerimenti.

Consigli per una lettura rapida: tieni la carta su un fondo scuro, con buona luce e senza riflessi sul nome. Sulle carte foil aiuta inclinarla leggermente. Se il telefono lo permette, il pulsante ⚡ accende la torcia.

La prima volta il motore di lettura (Tesseract.js, circa 5 MB) viene scaricato e poi resta in memoria. Dalla seconda volta parte subito.

---

## Dati e backup
- Collezione, wishlist, cartelle e mazzi sono salvati **solo nel browser** del dispositivo che usi.
- In **Impostazioni** trovi **Esporta backup** e **Importa backup** (file `.json`). Usali per non perdere i dati o per spostarli su un altro dispositivo.
- In **Impostazioni** puoi anche aggiornare i prezzi. Sono i prezzi Cardmarket forniti da Scryfall, che li aggiorna una volta al giorno.

## Mazzi: importare ed esportare
Il formato `.txt` accettato è quello standard (Arena, Moxfield, Archidekt):
```
Commander
1 Atraxa, Praetors' Voice

Deck
4 Lightning Bolt
1 Sol Ring (C21) 263

Sideboard
2 Duress
```

## Struttura dei file
```
index.html            pagina principale (menu, pulsante +)
quiz.html             il quiz
css/style.css         grafica
js/app.js             avvio e navigazione
js/scanner.js         fotocamera + lettura del testo + riconoscimento
js/matcher.js         confronto "fuzzy" dei nomi letti
js/scryfall.js        richieste a Scryfall
js/editor.js          scheda di modifica della carta
js/home.js            Home
js/collection.js      Collezione, cartelle, filtri, statistiche
js/decks.js           Deckbuilder
js/settings.js        Impostazioni e backup
js/store.js           salvataggio dei dati nel browser
sw.js                 cache per aprire il sito più in fretta
manifest.webmanifest  installazione come app
img/                  logo e icone
```

Dati delle carte e immagini: © Scryfall e Wizards of the Coast. ManaVault è un progetto personale non ufficiale.
