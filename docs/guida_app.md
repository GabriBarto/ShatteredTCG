# Guida: l'app "Tavolo di prova"

Un'app nel browser per giocare a ShatteredTCG **sullo stesso PC**, con le **regole base automatiche**. Gli effetti delle carte li applicate voi con i pulsanti.

## Aprirla

**Modo 1 – doppio clic:** apri `app/index.html` con Chrome o Edge.

**Modo 2 – se il doppio clic mostra una pagina vuota o senza immagini**, avvia un piccolo server dalla cartella del progetto:

```powershell
python -m http.server 8765
```

e apri <http://localhost:8765/app/> nel browser. (Chiudi il server con Ctrl + C.)

Se cambi carte o mazzi, prima di riaprire l'app:

```powershell
python tools/generate_cards.py
python tools/export_app.py
```

## Nuova partita

Scegli nomi e mazzi, poi la modalità:

- **Stesso PC, mani nascoste:** ognuno vede solo la sua mano. A fine turno (e quando vieni attaccato) compare la schermata **"Passa il PC a …"**: chi deve giocare clicca "Sono io" e vede la sua mano.
- **Vista libera:** si vede tutto. Comoda per provare da soli entrambi i mazzi.

Il **seme** è facoltativo: con lo stesso seme i mazzi vengono mescolati allo stesso modo (utile per rigiocare una partita).

La partita **si salva da sola** nel browser: riaprendo la pagina riprende da dove eri.

## Cosa fa da sola l'app

- Preparazione: mescola, estrae 1 Territorio a caso dal pool di 3, lancia la moneta, 5 carte a testa, 6000 LP.
- Fasi del turno e pescata (chi inizia non pesca e non attacca al primo turno).
- **Evocazione Normale**: 1 per turno, tributi controllati (Lv 5–6: 1 tributo; Lv 7+: almeno 2 con somma dei livelli sufficiente). L'Evocazione con tributo **è** l'Evocazione Normale del turno: i mostri da tributare devono essere già in campo (da un turno precedente, da un'Evocazione Speciale o come Token). Se un pulsante è grigio, sotto compare il motivo.
- **Suprema**: zona dedicata, contatore degli ingressi (massimo 3).
- **Magie, Trappole, Contro**: coperte; Trappole e Magie Rapide coperte si attivano dal turno dopo; le Trappole non si attivano dalla mano.
- **Cambio di posizione**: 1 volta per turno, non nel turno in cui il mostro è entrato.
- **Battaglia**: attacco al giocatore → il difensore sceglie il blocco (chi è in Difesa deve bloccare per primo) → calcolo dei danni → distruzione. La Suprema sceglie il bersaglio e non può essere distrutta in battaglia se non da un'altra Suprema.
- Limite di mano (7) a fine turno, sconfitta a 0 LP o con mazzo vuoto.

## Cosa fate voi (gli effetti delle carte)

Clicca una carta: a destra compaiono l'immagine e le azioni possibili. Le azioni non permesse sono grigie (passa sopra col mouse per sapere perché).

| Effetto | Come |
|---|---|
| Cerca nel mazzo / recupera dal Cimitero | clicca **Mazzo**, **Cimitero** o **Esilio**: si apre l'elenco con i pulsanti |
| Evocazione Speciale | pulsanti "Evocazione Speciale" sulla carta (mano, Cimitero, Esilio, Mazzo) |
| Distruggi, rimanda in mano, esilia | sezione "Sposta" della carta |
| +500 ATK, −600 DEF… | sezione "Modifica ATK / DEF" |
| Segnalini | sezione "Segnalini" |
| Token dei Territori | pulsante **"+ Token …"** accanto ai punti vita |
| Danni o cura da effetti | pulsanti −1000…+500 accanto ai punti vita, oppure scrivi un numero e premi Invio |
| Effetto di un mostro o del Territorio | **"Annuncia effetto"** (lo scrive nel registro) |
| Magia o Trappola risolta | **"Risolta → Cimitero"** |

**Catena:** l'app non la gestisce. Annunciate a voce le risposte e risolvetele dall'ultima alla prima.

**Sbagliato qualcosa?** **↶ Annulla** (o Ctrl + Z) torna indietro di un'azione, quante volte vuoi.

## Durante una battaglia

1. Nella Fase di Battaglia clicca un tuo mostro in Attacco → **Attacca**.
   - Con la **Suprema**: **Attacca (scegli bersaglio)** e clicca un mostro avversario evidenziato.
2. Il difensore vede l'attacco: può prima attivare Trappole o Contro, poi clicca un mostro evidenziato → **Blocca con …**, oppure **Non bloccare**.
3. L'app calcola danni e distruzioni e li scrive nel registro.

## In futuro: online

Il motore (`app/engine.js`) è separato dall'interfaccia e ogni mossa è un'"azione" in formato JSON: per giocare online basterà far viaggiare le azioni tra i due PC tramite un piccolo server, senza riscrivere le regole.

## Per chi sviluppa

- `app/engine.js` — regole e stato (nessun DOM). Test: `node --test app/engine.test.js`
- `app/ui.js`, `app/style.css`, `app/index.html` — interfaccia
- `app/data.js` — generato da `tools/export_app.py`, non modificarlo a mano
