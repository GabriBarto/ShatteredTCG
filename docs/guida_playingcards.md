# Guida: giocare a ShatteredTCG su PlayingCards.io

PlayingCards.io è un tavolo virtuale gratuito nel browser. Le regole **le applicate voi**, come al tavolo vero.

> Nella guida, ✅ indica passaggi verificati sul sito (30/11/2026). Per gli altri, i nomi dei menu potrebbero essere leggermente diversi.

---

## 0. Prepara i file

Dalla cartella del progetto:

```powershell
python tools/generate_cards.py
python tools/generate_board.py
python tools/build_deck.py decks/eroi_baluardo.txt decks/cattivi_ragnatela.txt
```

Ti servono:

| File / cartella | Cosa contiene |
|---|---|
| `output/campo.png` | lo sfondo del campo |
| `output/decks/<mazzo>/mazzo/` | un'immagine per **ogni copia** delle carte del mazzo (45) |
| `output/decks/<mazzo>/territori/` | i 3 Territori del pool |
| `output/decks/<mazzo>/token/` | le copie dei Token |
| `output/decks/<mazzo>/retro.jpg` | il dorso delle carte |

`build_deck.py` controlla anche che il mazzo rispetti le regole (45–70 carte, massimo 3 copie, Suprema massimo 2 copie, massimo 2 Contro diverse, 3 Territori).

---

## 1. Crea la stanza

1. Vai su <https://playingcards.io/room/new>. ✅
2. In fondo alla pagina, sotto **"Start a Game"**, scegli **Blank Game**. ✅
3. La stanza ha un **codice** (es. `playingcards.io/abc123`): è il link da mandare agli amici. Non serve un account. ✅
4. Premi **ENTER** per entrare. ✅

## 2. Entra in modalità modifica

Clicca l'icona della **valigetta** nella barra in basso (Edit Mode). Compare il pannello **"Click to Add Widgets"**. ✅

## 3. Il campo

1. Nella sezione *Game Boards / Background Images* scegli **Custom Board / Image**. ✅
2. Carica `output/campo.png` e allargalo fino a coprire il tavolo.
3. La metà **in basso** è di chi crea la stanza, quella **in alto** è dell'avversario.

## 4. I giocatori

Nella sezione *Interactive* aggiungi **2 Player Seat** (uno per giocatore) e, se vuoi, un **Turn Button** per segnare di chi è il turno. ✅
Ogni giocatore ha una **mano privata**: le carte lì sono visibili solo a lui. ✅

## 5. I mazzi (ripeti per ogni giocatore)

1. Nella sezione *Card Decks* scegli **Custom Card Deck**. ✅
2. Sulla prima carta premi **Upload Image(s)** e seleziona **tutte** le immagini di `output/decks/<mazzo>/mazzo/`: verrà creata una carta per ogni immagine. ✅ (dalla documentazione)
3. Carica `retro.jpg` come dorso delle carte.
4. Metti il mazzo sulla zona **Mazzo** della metà del giocatore.

## 6. Territori e Token

1. Crea un altro **Custom Card Deck** con le 3 immagini di `territori/`, a faccia in giù: a inizio partita si mescola e se ne gira **uno a caso**, gli altri escono dal gioco.
2. Crea un **Custom Card Deck** con le immagini di `token/` e mettilo di lato.

## 7. Punti vita, moneta, segnalini

- **Punti vita:** aggiungi 2 **Counter** (sezione *Interactive*), uno per giocatore, partendo da 6000. ✅ (il widget esiste)
- **Moneta:** aggiungi un **Custom Dice** (sezione *Dice*) con 2 facce, "Testa" e "Croce". ✅ (il widget esiste)
- **Segnalini:** usa **Chips** o **Custom Pieces Collection** (sezione *Pieces*). ✅ (i widget esistono)

## 8. Salva la stanza

Premi **Finish** per uscire dalla modalità modifica. Poi, dal pannello **Room Options**, puoi **esportare** la stanza in un file `.pcio` da tenere come backup (si reimporta da <https://playingcards.io/import>). Senza account, una stanza inutilizzata viene cancellata dopo 2 settimane. ✅ (dalla documentazione)

---

## Come si gioca sul tavolo virtuale

| Azione nel gioco | Sul tavolo |
|---|---|
| Pescare | trascina la carta dal mazzo alla tua mano |
| Evocare in Attacco | metti la carta scoperta e dritta in una zona Mostro |
| Posizione di Difesa | ruota la carta di lato |
| Coprire una carta | clicca la carta per girarla a faccia in giù |
| Mandare al Cimitero / Esilio | trascina la carta sulla zona |
| Punti vita | modifica il tuo contatore |

---

## Promemoria regole (per la prima partita)

**Preparazione:** mescola il mazzo; gira 1 dei tuoi 3 Territori a caso (gli altri escono); lancia la moneta per chi inizia; pesca 5 carte. **6000 LP.**

**Turno:** Pescata → Preparazione (effetti di inizio turno, Token dei Territori) → Principale 1 → Battaglia → Principale 2 → Fine (mano massimo 7). Chi inizia non pesca e non attacca al primo turno.

**Evocazione:** 1 Evocazione Normale per turno (l'Evocazione con tributo conta come quella del turno). Lv 1–4 senza tributi · Lv 5–6: 1 tributo · Lv 7+: almeno 2 tributi con somma dei livelli ≥ al livello.

**Battaglia:**
- Attacchi **il giocatore**; chi difende sceglie se e con chi bloccare.
- I mostri in **Difesa devono bloccare per primi**. Ogni mostro blocca e attacca 1 volta per turno.
- Danni come Yu-Gi-Oh (ATK contro ATK: la differenza al perdente; ATK contro DEF: niente danni se vince l'attaccante).
- La **Suprema** sceglie il bersaglio, non può essere bloccata e non attacca direttamente il giocatore.

**Suprema:** in battaglia la distrugge solo un'altra Suprema (il danno al giocatore resta). Massimo **3 ingressi** per partita, resurrezioni solo tramite Servitori.

**Catena:** Normale (solo nel tuo turno) · Rapida (Trappole, Magie Rapide) · Contro (risponde solo un'altra Contro). Si risolve dall'ultima alla prima. Trappole e Contro coperte si attivano dal turno dopo.

**Si perde** a 0 LP o se devi pescare e il mazzo è vuoto.

Annotate durante la partita le carte che sembrano troppo forti o troppo deboli: servono per il bilanciamento.
