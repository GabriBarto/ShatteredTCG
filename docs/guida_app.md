# Guida: l'app "Tavolo di prova"

Un'app nel browser per giocare a ShatteredTCG **sullo stesso PC**, con le **regole base automatiche**. Gli effetti delle carte li applicate voi con i pulsanti.

## Aprirla

**Modo 1 – doppio clic:** apri `app/index.html` con Chrome o Edge.

**Modo 2 – se il doppio clic mostra una pagina vuota o senza immagini**, avvia un piccolo server dalla cartella del progetto:

```powershell
python -m http.server 8765
```

e apri <http://localhost:8765/app/> nel browser. (Chiudi il server con Ctrl + C.)

**Dopo un aggiornamento dell'app**, se qualcosa non funziona o manca, ricarica la pagina con **Ctrl + F5**: il browser potrebbe usare ancora i file vecchi.

Se cambi carte o mazzi, prima di riaprire l'app:

```powershell
python tools/generate_cards.py
python tools/export_app.py
```

## Nuova partita

Scegli nomi e mazzi, poi la modalità:

- **Contro la CPU:** giochi da solo contro il computer (vedi sotto). Il Giocatore 2 è la CPU: scegli tu il suo mazzo.
- **Stesso PC, mani nascoste:** ognuno vede solo la sua mano. A fine turno (e quando vieni attaccato) compare la schermata **"Passa il PC a …"**: chi deve giocare clicca "Sono io" e vede la sua mano.
- **Vista libera:** si vede tutto. Comoda per provare da soli entrambi i mazzi.

Il **seme** è facoltativo: con lo stesso seme i mazzi vengono mescolati allo stesso modo (utile per rigiocare una partita).

La partita **si salva da sola** nel browser: riaprendo la pagina riprende da dove eri.

## Giocare contro la CPU

In **Nuova partita** scegli la modalità **Contro la CPU**, il tuo mazzo (Giocatore 1) e quello della CPU (Giocatore 2).

- La CPU gioca **una mossa per volta**, con una breve pausa, e la carta su cui sta per agire è **evidenziata in arancione**. Il pulsante **⏩ Veloce** accorcia le pause.
- È **onesta**: decide solo con quello che vedrebbe un giocatore vero (la sua mano, le carte scoperte). Non conosce la tua mano, le tue carte coperte né l'ordine dei mazzi.
- Quando la CPU ti attacca, il gioco si ferma e scegli tu se e con chi bloccare. Prima puoi attivare le tue Fenditure o i tuoi Collassi.
- I **tuoi effetti** li applichi tu, come sempre: puoi spostare anche le carte della CPU (es. distruggere una sua Entità con un tuo Sigillo). Ogni mossa resta nel registro.
- **↶ Annulla** torna a prima della tua ultima mossa e toglie anche le mosse della CPU che sono venute dopo.
- La partita si salva da sola: riaprendo la pagina riprende, e se toccava alla CPU, lei continua.

**Livello Facile (adesso):** la CPU Schiera l'Entità migliore (con le Offerte solo se ne vale la pena), attacca quando non rischia di perdere l'Entità, blocca se vince lo scontro o se il danno la sconfiggerebbe, e scarta le carte meno utili.

**Effetti automatici.** La CPU applica da sola gli effetti delle **sue** carte "automatiche", con le stesse azioni che usereste voi (danni, Richiami, ricerche nel mazzo…), scritte nel registro come "CPU attiva l'effetto di …". Oggi sono automatiche le carte del mazzo **Elementali "La Convergenza"** (tutte tranne Ombra del Vuoto e Prisma) e i suoi Territori: Santuario dei Sei Venti, Vulcano Sommerso e Cuore dell'Eclisse. Con gli altri mazzi, o con quelle due carte, la CPU gioca senza effetti. Nello Studio le carte automatiche hanno il simbolo ⚙.

- Le sue **Fenditure** e i suoi **Collassi** li copre e li attiva da sola quando una tua mossa li fa scattare (es. Vortice Reciproco quando porti in campo un'Entità forte, Equilibrio Spezzato quando attivi un Sigillo).
- Quando la CPU **attiva** un Sigillo, una Fenditura o un Collasso, il gioco si ferma: in alto compare **▶ Continua**. Prima puoi rispondere con le tue carte (anche spostando le sue, se la tua carta la nega); poi premi Continua e la CPU risolve l'effetto.
- Quando ti **attacca**, scegli tu il blocco; ora puoi rispondere anche se non hai Entità (poi "Non bloccare").
- Mentre la CPU sta giocando o rispondendo, i tuoi clic aspettano un attimo ("Aspetta un attimo: la CPU sta giocando").
- Gli effetti dei Territori la CPU li applica solo alle sue Entità e a sé stessa (es. Vulcano Sommerso: +300 ATK alle sue Entità di Fuoco e Acqua, 200 danni a lei quando perde un'Entità in battaglia). Per le tue carte continui ad applicarli tu.


## Giocare online con un amico lontano

L'app si apre anche dal sito (dopo aver attivato GitHub Pages): **<https://gabribarto.github.io/ShatteredTCG/app/>**. Serve internet.

1. **Chi crea la partita:** **Gioca online** → scrivi il tuo nome, scegli il mazzo → **Crea partita**. Compare un **codice di 6 caratteri** (es. `K7QF2M`): mandalo al tuo amico.
2. **L'amico:** apre l'app → **Gioca online** → nome e mazzo → scrive il codice → **Unisciti**.
3. La partita parte da sola. Ognuno vede il **suo** lato del tavolo in basso e solo la **sua** mano.

Come funziona: i due browser si collegano direttamente (WebRTC, con il servizio gratuito PeerJS per "presentarli"). Il PC di chi ha creato la partita fa da **arbitro**: applica le regole e manda lo stato all'altro. Per questo:

- chi ha creato la partita deve **tenere la pagina aperta**;
- se l'amico perde la connessione, si ricollega con **lo stesso codice** e ritrova la partita;
- **Annulla** funziona per entrambi (l'altro vede un avviso);
- si gioca **con fiducia**: i dati della partita arrivano su entrambi i PC.

Il mazzo dell'amico può essere anche uno dei suoi mazzi personali: viene controllato all'inizio.

## Costruire i tuoi mazzi

Clicca **Mazzi** in alto (oppure apri `app/deckbuilder.html`).

- **Nuovo** crea un mazzo vuoto; **Parti da** copia un mazzo di prova da modificare.
- A sinistra c'è il catalogo di tutte le carte, con filtri per archetipo, tipo, elemento e una ricerca nel nome e nel testo (es. "Risonanza").
- **Clic** su una carta: la aggiungi · **clic destro**: la togli · passa sopra: la vedi in grande. Puoi anche usare − / + nell'elenco a destra.
- Territori e Token vanno da soli nella loro sezione.
- A destra vedi il conteggio, la curva dei livelli e il **controllo delle regole**: in rosso gli errori (il mazzo non si può usare), in giallo i consigli.
- Il mazzo si salva da solo nel browser. Quelli **validi** compaiono nella finestra **Nuova partita**, sotto "I miei mazzi" (con la ★).
- **Esporta .txt** / **Importa .txt** usano lo stesso formato dei file in `decks/`: puoi scambiarti i mazzi con gli amici o salvarli nel progetto.

Regole di costruzione controllate: 45–70 carte, massimo 3 copie per nome, al massimo 1 Entità Suprema (2 copie), al massimo 2 Collassi diversi, esattamente 3 Territori diversi nel pool.

## Cosa fa da sola l'app

- Preparazione: mescola, estrae **1 Territorio dai 6** dei due giocatori (vale per entrambi e sta **al centro del tavolo**, tra i due lati), poi chi **non** l'ha portato sceglie chi inizia (finestra "Chi inizia?"); 5 carte a testa, 6000 LP.
- Fasi del turno e pescata (chi inizia non pesca e non attacca al primo turno).
- **Schieramento**: 1 per turno, Offerte controllate (Lv 5–6: 1 Offerta; Lv 7+: almeno 2 con somma dei livelli sufficiente). Lo Schieramento con Offerta **è** lo Schieramento del turno: le Entità da offrire devono essere già in campo (da un turno precedente, da un'Richiamo o come Token). Se un pulsante è grigio, sotto compare il motivo.
- **Suprema**: zona dedicata, contatore degli ingressi (massimo 3).
- **Sigilli, Fenditure, Collassi**: si coprono; Fenditure e Sigilli Rapidi coperti si attivano dal turno dopo; le Fenditure non si attivano dalla mano.
- **Cambio di posizione**: 1 volta per turno, non nel turno in cui l'Entità è entrato.
- **Battaglia**: attacco al giocatore → il difensore sceglie il blocco (chi è in Difesa deve bloccare per primo) → calcolo dei danni → distruzione. La Suprema sceglie il bersaglio e non può essere distrutta in battaglia se non da un'altra Suprema.
- Limite di mano (7) a fine turno, sconfitta a 0 LP o con mazzo vuoto.

## Cosa fate voi (gli effetti delle carte)

Clicca una carta: a destra compaiono l'immagine e le azioni possibili. Le azioni non permesse sono grigie (passa sopra col mouse per sapere perché).

| Effetto | Come |
|---|---|
| Cerca nel mazzo / recupera dalle Rovine | clicca **Mazzo**, **Rovine** o **Vuoto**: si apre l'elenco con i pulsanti |
| Richiamo | pulsanti "Richiamo" sulla carta (mano, Rovine, Vuoto, Mazzo) |
| Distruggi, rimanda in mano, manda nel Vuoto | sezione "Sposta" della carta |
| +500 ATK, −600 DEF… | sezione "Modifica ATK / DEF" |
| Segnalini | sezione "Segnalini" |
| Token dei Territori | pulsante **"+ Token …"** accanto ai punti vita: compaiono anche i Token del Territorio in campo, perché valgono per tutti |
| Limite di mano diverso (es. Biblioteca Infinita: 5) | pulsanti **− / +** accanto a "Mano … max": vale da subito e si controlla a fine turno |
| Danni o cura da effetti | pulsanti −1000…+500 accanto ai punti vita, oppure scrivi un numero e premi Invio |
| Sostituire il Territorio (es. Sovrano Senza Mondo) | clicca il Territorio al centro del tavolo → **Cambia Territorio** → scegli uno dei 5 a lato del campo (quello vecchio va a lato al suo posto) |
| Effetto di un'Entità o del Territorio | **"Annuncia effetto"** (lo scrive nel registro) |
| Sigillo o Fenditura risolta | **"Risolta → Rovine"** |

**Catena:** l'app non la gestisce. Annunciate a voce le risposte e risolvetele dall'ultima alla prima.

**Sbagliato qualcosa?** **↶ Annulla** (o Ctrl + Z) torna indietro di un'azione, quante volte vuoi.

## Durante una battaglia

1. Nella Fase di Battaglia clicca un tuo Entità in Attacco → **Attacca**.
   - Con la **Suprema**: **Attacca (scegli bersaglio)** e clicca un'Entità avversaria evidenziato.
2. Il difensore vede l'attacco: può prima attivare Fenditure o Collassi, poi clicca un'Entità evidenziata → **Blocca con …**, oppure **Non bloccare**.
3. L'app calcola danni e distruzioni e li scrive nel registro.

## Il Multiverso (lore)

Il pulsante **Il Multiverso** apre `app/multiverso.html`: la storia del gioco, i mondi e gli archetipi.

Testi, racconti e cronache in PDF si modificano dallo **Studio**, scheda **Multiverso** (vedi `docs/guida_studio.md`). I testi stanno in `cards/lore.json`, i PDF in `docs/lore/`.

## Statistiche e commenti

Due funzioni facoltative, **spente** finché non compili `app/config.js`. Sono gratuite e anonime: niente cookie, niente dati personali.

### Contatore delle partite (GoatCounter)

1. Crea un account gratuito su <https://www.goatcounter.com/signup>. Scegli un codice, es. `shatteredtcg`: la tua pagina sarà `https://shatteredtcg.goatcounter.com`.
2. In `app/config.js` scrivi il codice: `goatcounter: 'shatteredtcg',`
3. Commit e push.

Nella tua pagina GoatCounter vedrai:

| Voce | Significato |
|---|---|
| `pagina/index.html/…` | visite all'app |
| `partita-locale/…` | partite iniziate sullo stesso PC |
| `online-creata/…` · `online-unito/…` | partite online create e raggiunte |
| `partita-finita/…` | partite arrivate alla fine |
| `commento-inviato/…` | moduli di commento inviati |

La parte dopo la `/` è **da dove arriva** il giocatore. Quando condividi tu il link, aggiungi un'etichetta:

- `https://gabribarto.github.io/ShatteredTCG/app/?da=telegram`
- `https://gabribarto.github.io/ShatteredTCG/app/?da=amici`

Chi arriva senza etichetta (es. da un link girato da altri) conta come **esterno**. L'etichetta resta ricordata nel browser, quindi vale anche per le visite successive. Le visite da `localhost` non vengono contate.

### Modulo di fine partita (Google Form)

A fine partita compare "Com'è andata?" con: carta più forte, carta più inutile, voto 1–5, come hai conosciuto il gioco, commento. Si può saltare.

1. Crea un Google Form con 5 domande a **risposta breve** (testo), in quest'ordine: Carta più forte, Carta più inutile, Voto, Come hai conosciuto il gioco, Commento.
2. Nel Form: ⋮ → **Ottieni link precompilato**, scrivi qualcosa in ogni domanda → **Ottieni link** → copia il link.
3. Mandami il link (o leggi tu i codici `entry.123…` nel link) e compila `feedbackForm` in `app/config.js`: `action` è l'indirizzo del Form con `/formResponse` al posto di `/viewform`.
4. Commit e push. Le risposte le trovi nel Form, scheda **Risposte** (anche come foglio Google).

## Per chi sviluppa

- `app/engine.js` — regole e stato (nessun DOM). Test: `node --test app/engine.test.js app/decks.test.js`
- `app/decks.js` — regole di costruzione, mazzi personali, formato .txt
- `app/net.js` — collegamento online (PeerJS): chi crea fa da arbitro, l'altro manda azioni e riceve lo stato
- `app/deckbuilder.html`, `app/deckbuilder.js` — costruttore di mazzi
- `app/ui.js`, `app/style.css`, `app/index.html` — interfaccia
- `app/config.js` — codici di GoatCounter e del Google Form · `app/stats.js` — contatore anonimo e invio del modulo
- `app/multiverso.html` — pagina della lore
- `tools/studio.py` + `tools/studio/` — lo Studio per creare carte, espansioni e Structure Deck (solo sul tuo PC, vedi `docs/guida_studio.md`)
- `app/data.js` — generato da `tools/export_app.py`, non modificarlo a mano
- `app/cpu.js` — la CPU (vista onesta del tavolo + scelte del livello Facile). Test: `node --test app/cpu.test.js`
