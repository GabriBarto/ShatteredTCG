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

1. **Components** → crea un **Blank Tile** chiamato `Campo`, Rectangle **2160 × 1440** (a questa misura ogni zona disegnata è grande quanto una carta da 160 × 224).
2. Nella sua variante: Front e Back Asset `Campo`, indice 1.
3. Crea **1 oggetto** dal Chest, in X 0 / Y 0, con **Locked: True**.
4. Nell'elenco *Surface 1 → Objects*, il Campo deve stare **prima** degli oggetti che gli finiscono sopra (l'ordine dell'elenco è l'ordine di disegno).

## 5. Le mani private ✅

1. **Components** → crea un **Blank Container** chiamato `Mano`, Rectangle **1000 × 256**.
2. **Dropzones** → crea un dropzone **Anchor** con Components: `Mazzo Eroi`, `Mazzo Cattivi`.
3. **Anchors** del dropzone → crea un anchor **Line**.
4. Crea 2 oggetti `Mano` dal **Chest** (il pulsante "+" in *Objects* non c'è: gli oggetti si creano dal Chest dopo aver fatto *Join*), poi in ognuno imposta:
   - Mano#1: **Seats: Seat 1**, **View Policy** e **Interact Policy: Allow Seats**, X 0 / Y **880**;
   - Mano#2: **Seats: Seat 2**, **View Policy** e **Interact Policy: Allow Seats**, X 0 / Y **−880**, Rotation **180**.

Le carte in una Mano sono visibili solo a chi siede in quel posto.

## 6. Punti vita e moneta ✅ (dalla FAQ)

I punti vita usano **due contatori**: migliaia (0–15) e centinaia (000–950, a passi di 50). 6000 LP = `6` + `000`.

1. **Components** → crea un **Counter** `LP Migliaia` con **Size 16**, forma **128 × 64** e asset `LP Migliaia` nella variante.
2. Crea un **Counter** `LP Centinaia` con **Size 20**, forma **128 × 64** e asset `LP Centinaia`.
3. Crea **2 oggetti** di ciascuno dal Chest. Il valore si chiama **State**: Migliaia su `6`, Centinaia su `0` (= "000").
4. **Components** → crea un **Die** `Moneta` con **Sides 2** e asset `Moneta`; crea 1 oggetto.

**Posizioni usate** (X / Y / Rotation):

| Oggetto | Seat 1 | Seat 2 |
|---|---|---|
| LP Migliaia | −720 / 880 / 0 | 720 / −880 / 180 |
| LP Centinaia | −590 / 880 / 0 | 590 / −880 / 180 |
| Mazzo (45 carte, coperte) | 891 / 436 / 0 | −891 / −436 / 180 |
| Territori + Token (7, scoperti) | 1250 / 436 / 0 | −1250 / −436 / 180 |
| Moneta | 1180 / 0 / 0 | — |

Per spostare tante carte insieme: in *Objects* seleziona tutto (casella in alto), clicca la **matita** (Update) e incolla uno script come questo, che usa il componente e il numero (`tag`) di ogni oggetto:

```js
export default function(object, index) {
  const t = parseInt(object.tag);
  if (object.component === "Mazzo Eroi") return t <= 45 ? {x: 891, y: 436, rotation: 0, state: "DOWN"} : {x: 1250, y: 436, rotation: 0, state: "UP"};
  if (object.component === "Mazzo Cattivi") return t <= 45 ? {x: -891, y: -436, rotation: 180, state: "DOWN"} : {x: -1250, y: -436, rotation: 180, state: "UP"};
  return {};
}
```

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
