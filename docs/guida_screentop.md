# Guida: giocare a ShatteredTCG su Screentop.gg

Screentop.gg è un tavolo virtuale gratuito nel browser, pensato per i prototipi. Le regole **le applicate voi**.

> ✅ = passaggio preso dalla documentazione ufficiale di Screentop (tutorial, concetti base, FAQ), verificata il 30/11/2026.
> Gli altri passaggi seguono la stessa logica, ma i nomi esatti dei campi potrebbero essere leggermente diversi.
> Aiuto ufficiale: <https://screentop.gg/learn> e il loro Discord.

---

## 0. Prepara i file

```powershell
python tools/export_screentop.py
```

In `output/screentop/` trovi le immagini da caricare, gli script da incollare e `info.txt` con righe e colonne di ogni foglio.

**Perché un foglio per mazzo?** Su Screentop un *asset* è un'immagine divisa in una griglia; ogni *variante* di un componente ne prende una cella. Mettendo **tutte le copie** del mazzo nello stesso foglio, ogni copia è una variante: dal Chest, "Select All → Create" crea il mazzo completo in un colpo.

---

## 1. Crea il gioco ✅

1. Registrati o accedi su <https://screentop.gg> (serve un account per creare giochi).
2. Vai al tuo profilo e crea un **nuovo gioco**.
3. Apri la pagina del gioco e clicca **Edit**.

## 2. Carica gli asset ✅

Nella sezione **Assets** crea un asset per ogni riga di `info.txt`. **Il nome deve essere identico**, perché gli script lo cercano per nome:

| Nome asset | File | Rows | Columns |
|---|---|---|---|
| `Mazzo Eroi` | `mazzo_eroi_baluardo.jpg` | 6 | 10 |
| `Mazzo Cattivi` | `mazzo_cattivi_ragnatela.jpg` | 6 | 10 |
| `Campo` | `campo.jpg` | 1 | 1 |
| `LP Migliaia` | `lp_migliaia.png` | 4 | 4 |
| `LP Centinaia` | `lp_centinaia.png` | 4 | 5 |
| `Moneta` | `moneta.png` | 1 | 2 |

## 3. I due mazzi (ripeti per Eroi e Cattivi) ✅

1. **Components** → crea un **Blank Tile** chiamato `Mazzo Eroi`:
   - Shape: **Rectangle**, Width **160**, Height **224**, Corner **12** (stesse proporzioni delle carte).
2. **Variants** → aggiorna *Variant 1*: Front Asset `Mazzo Eroi`, indice 1; Back Asset `Mazzo Eroi`, indice **53** (il dorso).
3. Dal menu di *Variant 1* usa **Clone...** fino ad avere **52 varianti**.
   *Suggerimento non verificato:* prova a selezionarne più di una e clonarle insieme; se funziona, raddoppi ogni volta (1→2→4→…→64, poi elimini le 12 in più).
4. Seleziona **tutte** le varianti → **Update** → sostituisci il testo con il contenuto di `varianti_eroi_baluardo.js` → **Save**. Ogni variante prende la sua carta.
5. Ripeti con `Mazzo Cattivi` e `varianti_cattivi_ragnatela.js`.

**Non rinominare le varianti:** gli script le contano in ordine (Variant 1, 2, 3…).

## 4. Il campo

1. **Components** → crea un **Blank Tile** chiamato `Campo`, Rectangle **1200 × 800**.
2. Nella sua variante: Front e Back Asset `Campo`, indice 1.
3. Crea **1 oggetto** e posizionalo al centro: le carte ci vanno sopra.

## 5. Le mani private ✅

1. **Components** → crea un **Blank Container** chiamato `Mano`, Rectangle **1000 × 256**.
2. **Dropzones** → crea un dropzone **Anchor** con Components: `Mazzo Eroi`, `Mazzo Cattivi`.
3. **Anchors** del dropzone → crea un anchor **Line**.
4. **Objects** → crea 2 oggetti su *Surface 1*:
   - il primo con **Seats: Seat 1** e **View Policy: Allow Seats**, sotto il campo;
   - il secondo con **Seats: Seat 2** e **View Policy: Allow Seats**, sopra il campo.

Le carte in una Mano sono visibili solo a chi siede in quel posto.

## 6. Punti vita e moneta ✅ (dalla FAQ)

I punti vita usano **due contatori**: migliaia (0–15) e centinaia (000–950, a passi di 50). 6000 LP = `6` + `000`.

1. **Components** → crea un **Counter** `LP Migliaia` con **Size 16** e asset `LP Migliaia`.
2. Crea un **Counter** `LP Centinaia` con **Size 20** e asset `LP Centinaia`.
3. Crea **2 oggetti** di ciascuno (uno per giocatore) e impostali su `6` e `000`.
4. **Components** → crea un **Die** `Moneta` con **Sides 2** e asset `Moneta`; crea 1 oggetto.

> Esempio: 6000 − 1450 = 4550 → migliaia da 6 a 4, centinaia da 000 a 550.

## 7. Prova da solo ✅

1. Nel main view clicca **Join** (in alto a sinistra) e scegli **Seat 1**.
2. Apri il **Chest** (in alto a destra), scegli `Mazzo Eroi`, **Select All**, **Create**: compare il mazzo completo (52 carte).
3. Sposta fuori dal mazzo le **ultime 7** (3 Territori e 4 Token): sono quelle elencate in fondo ai commenti di `varianti_eroi_baluardo.js`.
4. Ripeti con `Mazzo Cattivi`.

## 8. Gioca con un amico ✅

Torna alla pagina del gioco e clicca **Play**: si crea una stanza con un codice. **Mandagli il link.** Ognuno clicca *Join* e sceglie il suo posto.

Le stanze scadono dopo **2 giorni**: per tenerle, mettile tra i preferiti (**stella**).

---

## Comandi utili ✅

| Azione nel gioco | Su Screentop |
|---|---|
| Spostare una carta | trascinala |
| Coprire / scoprire | **F** |
| Posizione di Difesa | ruota con **Q** / **E** |
| Mescolare | seleziona le carte (Ctrl + clic, oppure doppio clic) e premi **Z** |
| Selezionare più carte | **Shift + clic** o **Ctrl + clic** (solo carte dello stesso componente) |

Tutti i comandi: <https://screentop.gg/learn/controls-and-shortcuts>.

---

## Quando cambi le carte

1. Modifica `cards/cards.csv` o le liste in `decks/`.
2. Rilancia `python tools/export_screentop.py`.
3. Su Screentop, nell'asset del mazzo, **carica la nuova immagine** al posto della vecchia.
4. Se il **numero** di carte (mazzo + Territori + Token) è cambiato, aggiungi o togli varianti e incolla di nuovo lo script.

Il promemoria delle regole per la prima partita è in fondo a `docs/guida_playingcards.md`.
