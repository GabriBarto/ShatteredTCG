# Guida: lo Studio (solo per te)

Lo Studio è la pagina da cui crei e modifichi **carte**, **espansioni**, **Structure Deck** e la pagina **Il Multiverso**. Funziona **solo sul tuo PC**: non è sul sito e nessun altro può usarlo. Salva direttamente nei file del progetto; per far arrivare le novità ai giocatori basta fare commit e push.

## Aprirlo

Dalla cartella del progetto:

```powershell
python tools/studio.py
```

Si apre da solo il browser su <http://127.0.0.1:8770>. Per chiuderlo: **Ctrl + C** nella finestra del terminale.

Se lo Studio è già aperto, un secondo avvio si ferma con un messaggio: usa quello aperto. **Dopo un aggiornamento dello Studio** chiudilo (Ctrl + C) e riaprilo, altrimenti continua a usare la versione vecchia.

## Carte

- A sinistra c'è l'elenco, con ricerca (nome, id, testo, flavor) e filtri per espansione e tipo. **+ Nuova carta** ne crea una.
- Al centro c'è la scheda della carta:
  - **Dati base**: nome, espansione, tipo, sottotipo (per i Sigilli: Normale o Rapida), archetipo, rarità e fase (solo una nota interna).
  - **Entità**: elemento, tipo di Entità, livello, ATK, DEF e Servitore. Compare solo per Entità, Supreme e Token.
  - **Effetto**: una riga per paragrafo. "Richiamo:", "Resurrezione:" e "Costo:" a inizio riga diventano grassetto.
  - **Flavor text**: la frase d'atmosfera in corsivo in fondo alla carta, massimo 200 caratteri.
  - **Illustrazione**: carica un PNG, JPG o WEBP; viene ritagliata al centro per riempire il riquadro. **Togli illustrazione** torna al segnaposto.
- A destra c'è l'**anteprima**, che si aggiorna mentre scrivi.
- **Salva carta** scrive in `cards/cards.csv`, crea l'immagine in `output/cards/` e aggiorna l'app.
- **Duplica** prepara una copia da modificare; **Elimina carta** la toglie, ma solo se non è usata in nessun mazzo.

**Effetti automatici (⚙).** Le carte che la CPU sa usare hanno il simbolo ⚙ nell'elenco. Se ne cambi il testo, lo Studio te lo segnala con ⚠: la CPU gioca quella carta senza effetto finché l'effetto automatico non viene aggiornato (chiedilo a Claude). L'elenco è in `cards/effetti_auto.json`.

**L'id** (es. `EROE-023`) lo sceglie lo Studio al primo salvataggio, in base all'archetipo: per un archetipo nuovo usa le prime lettere del nome. L'id non cambia più, così i mazzi restano collegati anche se rinomini la carta.

## Espansioni

- Ogni carta appartiene a un'espansione, con una **sigla** (2–6 lettere o numeri) stampata in basso a destra sulla carta.
- Le carte attuali sono nell'espansione **PRT · Prototipo**: rinominala o crea le tue.
- Se cambi la sigla, si aggiorna anche su tutte le sue carte, immagini comprese.
- Un'espansione si può eliminare solo quando è vuota.

## Structure Deck

Sono i mazzi pronti, come i 3 di prova: compaiono nel gioco tra i "Mazzi di prova".

- **+ Nuovo Structure Deck**, poi scegli un nome.
- Nel catalogo: **clic** aggiunge una copia, **clic destro** la toglie. Territori e Token vanno da soli nella loro sezione.
- A destra vedi le carte e il **controllo delle regole** (45–70 carte, massimo 3 copie, 1 Suprema, 2 Collassi, 3 Territori diversi).
- Puoi salvare anche un mazzo **non ancora valido**: resta in `decks/` ma non compare nel gioco finché non è a posto.

## Il Multiverso

La scheda **Multiverso** modifica la pagina della lore del sito (`app/multiverso.html`). A destra c'è l'**anteprima della pagina vera**, che si aggiorna mentre scrivi.

- **Inizio pagina**: titolo, sottotitolo e introduzione.
- **Racconti**: uno per archetipo o per mondo. Ognuno ha il mondo (titoletto, mostrato solo quando cambia), titolo, racconto, citazione, riga finale (es. i Territori) e una **carta da mostrare** accanto (scrivi l'id, es. `EROE-001`, oppure sceglilo dall'elenco). Con ↑ ↓ cambi l'ordine.
- **Cronache (PDF)**: i tuoi racconti scritti a mano. **+ Aggiungi cronaca** → **Carica PDF** (massimo 25 MB): il file va in `docs/lore/`. Titolo e descrizione compaiono nell'elenco della pagina.
- Nel testo: un paragrafo per riga, `**grassetto**` e `*corsivo*`.
- **Salva pagina** scrive `cards/lore.json` e rigenera `app/lore.js`. Le modifiche non salvate si perdono se cambi scheda.

## Pubblicare

Lo Studio salva solo sul tuo PC: il sito non cambia finché non pubblichi.

1. Salva quello che hai modificato (carta, mazzo, pagina…).
2. Clicca **🚀 Pubblica** in alto. Il numero sul pulsante dice quanti file sono cambiati.
3. Controlla l'elenco, se vuoi cambia la descrizione e conferma.

Lo Studio fa commit e push solo dei suoi file (carte, espansioni, illustrazioni, mazzi, Multiverso e cronache). Le altre modifiche in corso nel progetto restano fuori e intatte. In alto compare lo stato del sito: **⏳ Sito in aggiornamento…** e poi **✔ Sito aggiornato** dopo un paio di minuti. Se vedi ancora la versione vecchia, ricarica con Ctrl + F5.

Se qualcosa va storto (ad esempio GitHub ha modifiche in conflitto), lo Studio si ferma e lo spiega; il commit resta fatto e il pulsante diventa "commit da inviare". Chiedi a Claude prima di riprovare.

Il pulsante pubblica solo dal branch `app/online`, quello del sito. Regolamento PDF e file per Screentop non sono gestiti dallo Studio: rigenerali con `python tools/build_rulebook.py` e `python tools/export_screentop.py`, poi chiedi a Claude di pubblicarli.

## File usati

| File | Contenuto |
|---|---|
| `cards/cards.csv` | tutte le carte (colonna `espansione` = sigla) |
| `cards/espansioni.csv` | le espansioni |
| `cards/art/<id>.jpg` | le illustrazioni caricate |
| `decks/<nome>.txt` | gli Structure Deck |
| `cards/lore.json` | i testi della pagina Il Multiverso |
| `docs/lore/*.pdf` | le cronache in PDF |
| `output/cards/<id>.png` | le immagini delle carte (generate) |
| `app/data.js`, `app/lore.js` | i dati per il gioco e per la pagina della lore (generati) |
