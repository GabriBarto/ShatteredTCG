# ShatteredTCG — Game Design Document

> Nome provvisorio. Versione 0.1 — 30/11/2026.
> Questo documento raccoglie le decisioni prese finora. Tutto ciò che è marcato **[DA TESTARE]** o **[APERTO]** è un punto di partenza, non una regola definitiva.

---

## 1. Visione

Un gioco di carte collezionabili **1 contro 1** ispirato allo Yu-Gi-Oh "classico": effetti intriganti, archetipi, Fenditure che ribaltano la partita. Rifiuta però i mazzi che "giocano da soli" e il campo illimitato.

Due meccaniche lo rendono unico:

- **Territorio**: ogni partita si gioca su un frammento di mondo estratto a caso, diverso ogni volta.
- **Entità Suprema**: una creatura unica e potentissima, immune alla distruzione in battaglia tranne che contro un'altra Suprema, resuscitabile solo dai suoi Servitori.

| Aspetto | Decisione |
|---|---|
| Formato | Prima digitale, progettato per essere stampabile |
| Giocatori | 1 contro 1 (2 contro 2 solo concettuale, vedi §13) |
| Durata | 12–30 minuti a partita |
| Modalità | Partita Veloce (singola) e Al meglio di 3 |
| Pubblico | Giocatori occasionali ed esperti |
| Complessità | 3/5 |
| Componenti | Carte, segnalini |
| Obiettivo | Progetto personale da provare con amici; possibile videogioco commerciale |

---

## 2. Lore (cornice)

Il **Multiverso si sta frantumando**. I frammenti dei mondi (i **Territori**) collidono tra loro.

Il giocatore è un **Esploratore del Multiverso**, inviato dalla **Entità Suprema** di un mondo o di un archetipo per garantire la sopravvivenza dei suoi **Servitori**, che a loro volta combattono al suo fianco.

- Gli Esploratori **senza Suprema** sono *esploratori liberi* o *mercenari*: un'identità narrativa a sé, da sviluppare in futuro.
- L'Esploratore **non è una carta**: esiste solo nella lore.
- Tono: **multi-mondo**. Ogni mondo ha il suo stile.

**Mondi del set base**
1. **Mondo dei Supereroi**: Eroi e Cattivi, tutti **non umani**.
2. **Mondo Elementale**: creature elementali.

**[APERTO]** Nome del gioco, storia dei mondi. I nomi dei tipi di carta sono decisi (vedi §11, *Terminologia*). Vanno evitati i marchi altrui (per esempio "Synchro", "Duel Monsters", "Planeswalker").

---

## 3. Mazzo e costruzione

| Regola | Valore |
|---|---|
| Mazzo principale | minimo **45**, massimo **70** carte |
| Copie per carta | massimo **3** |
| Entità Suprema | opzionale; se presente, **un solo nome**, massimo **2 copie** |
| Collassi | massimo **2 nomi diversi**, 3 copie ciascuno |
| Pool Territori | **3** Territori diversi, in una zona separata dal mazzo |
| Side deck | **15** carte (solo Al meglio di 3) |
| Extra Deck | nessuno (vedi §14) |
| Banlist | nessuna per ora |
| Rarità | solo estetica |

Un mazzo senza Suprema **non riceve compensazioni**: il suo vantaggio è avere slot liberi e nessun Servitore "obbligato".

---

## 4. Partita

| Regola | Valore |
|---|---|
| Punti vita iniziali | **6000** |
| Mano iniziale | **5** carte |
| Limite della mano | **7** (si applica nella Fase Finale); alcuni effetti lo cambiano (es. Biblioteca Infinita: 5) |
| Chi inizia | lo sceglie l'avversario di chi ha portato il Territorio estratto |
| Primo turno | chi inizia **non pesca** e **non attacca** |

### Preparazione della partita
1. Ogni giocatore mescola il mazzo principale.
2. I 3 Territori di ciascuno (6 in tutto) si mescolano coperti e se ne estrae **1**: è il Territorio **di entrambi i giocatori**. Gli altri 5 restano **scoperti a lato del campo** (servono solo alle carte che cambiano Territorio).
3. **Chi inizia:** se il Territorio estratto è tuo, sceglie l'avversario; se è dell'avversario, scegli tu. Il campo favorisce chi l'ha portato, la scelta compensa.
4. Ognuno pesca 5 carte.

### Condizioni di vittoria
- I punti vita dell'avversario scendono a **0**.
- L'avversario deve pescare ma il suo **mazzo è vuoto**: perde.
- **Vittorie alternative**: rarissime, stile Exodia. Possono arrivare da singole carte o Territori, ma devono essere lente e difficili.

### Al meglio di 3
- Tra una partita e l'altra si può scambiare carte con il **side deck** (15).
- Il Territorio **già estratto** in una partita **non può essere estratto** nella partita successiva.
- **[APERTO]** Chi inizia nelle partite 2 e 3 (per esempio sceglie chi ha perso).

---

## 5. Campo

```
            (campo dell'avversario)
 ─────────────── [Territorio] ───────────────   <- zona condivisa, al centro
 [Suprema]
 [M] [M] [M] [M] [M]    <- 5 zone Entità
 [S] [S] [S] [S] [S]    <- 5 zone Sigillo / Fenditura / Collasso
 [Mazzo]  [Rovine]  [Vuoto]
```

Per ogni giocatore:
- **5 zone Entità**
- **5 zone Sigillo/Fenditura** (ci vanno anche i Collassi)
- **1 Zona Suprema**: la Suprema occupa solo questa, non una zona Entità

In comune, al centro del tavolo:
- **1 Zona Territorio condivisa**: c'è un solo Territorio, che vale per entrambi i giocatori

---

## 6. Struttura del turno

> Bozza **[DA TESTARE]**: le sottofasi verranno ampliate.

1. **Fase di Pescata**: peschi 1 carta.
2. **Fase di Preparazione**: si risolvono gli effetti "all'inizio del turno"; i Territori generano i Token.
3. **Fase Principale 1**: Schieramento e Richiami, Sigilli, carte coperte, cambi di posizione.
4. **Fase di Battaglia**
   1. Inizio
   2. Dichiarazione degli attaccanti
   3. Dichiarazione dei bloccanti
   4. Calcolo dei danni
   5. Fine
5. **Fase Principale 2**
6. **Fase Finale**: si applica il limite della mano (7).

---

## 7. Schierare e Richiamare

Non esiste il mana. Il modello è quello di Yu-Gi-Oh: **1 Schieramento per turno** (anche coperta in difesa). Le Richiami avvengono tramite effetti.

**Lo Schieramento con Offerta è lo Schieramento del turno** (decisione confermata il 30/11/2026): non si può Schierare un'Entità e offrirla nello stesso turno per Schierarne una più forte. Le Offerte devono essere già in campo da un turno precedente, oppure arrivati tramite Richiamo o Token.

| Livello | Requisito |
|---|---|
| 1–4 | nessun Offerta |
| 5–6 | 1 Offerta qualsiasi |
| 7+ | **almeno 2 Offerte**, con somma dei livelli **≥** al livello dell'Entità |

- **Livello massimo: 15.** Sopra il 10 solo carte rarissime.
- I **Token** sono Entità: si possono offrire e hanno livello 1–2.
- Cambio di posizione: 1 volta per turno per Entità.

### Scala delle statistiche [DA TESTARE]

| Livello | ATK tipico |
|---|---|
| 1–4 | 1000–1800 (max 1900) |
| 5–6 | 2000–2400 |
| 7–8 | 2500–2800 |
| 9–10 | 2800–3000 |
| Supreme | 2800–3200 |
| 11–15 | oltre 3000 (rarissime) |

Con 6000 LP servono circa 4 colpi pieni di un livello 4 non bloccati per chiudere la partita.

---

## 8. Costi ed effetti

Senza mana, gli effetti forti si pagano con:
- **Punti vita** ("paga 1000 LP")
- **Scarto** di carte dalla mano
- **Offerta** di Entità dal campo
- **Vuoto** di carte dal cimitero
- **Segnalini**: solo per alcuni archetipi

Le limitazioni d'uso hanno **diciture standard e ben visibili**: `[1/turno]`, `[1/partita]`.
Principio guida: effetti **comprensibili**, scritti in modo chiaro (lo stile di Magic).

---

## 9. Catena e velocità

| Velocità | Cosa | Quando |
|---|---|---|
| **1 – Normale** | Sigilli normali, effetti delle Entità (salvo eccezioni scritte) | Solo nel proprio turno, mai in risposta |
| **2 – Rapida** | Fenditure, Sigilli Rapidi, effetti marcati "Rapido" | In qualsiasi momento, anche in risposta |
| **3 – Collasso** | Collassi | In risposta; a un Collasso risponde **solo un altro Collasso** |

- La catena si risolve **dall'ultima carta alla prima**.
- **Nessun limite** di lunghezza.
- Niente regola del "perdere il tempismo".
- Nel turno avversario rispondono Fenditure, Sigilli Rapidi e Collassi; le Entità solo con effetti scritti come "Rapido".

---

## 10. Combattimento

Un ibrido tra Yu-Gi-Oh e Magic.

**Attacco e blocco**
- L'attaccante dichiara un attacco **al giocatore**.
- Il difensore sceglie **se e con cosa bloccare**.
- I **Entità in Posizione di Difesa devono bloccare per primi**, finché ce ne sono di disponibili.
- Il blocco con le Entità in Posizione di Attacco è **facoltativo**.
- Ogni Entità **blocca 1 volta per turno**; ogni Entità **attacca 1 volta per turno**.
- Le Entità **coperti** che bloccano si scoprono.
- Un attacco non bloccato infligge danno diretto pari all'ATK.
- Innesco dedicato: **"Quando questa carta blocca"** (e "quando viene bloccata"), usabile negli effetti delle carte.

**Calcolo dei danni (come Yu-Gi-Oh)**
- **ATK contro ATK**: il più debole è distrutto e il suo controllore subisce la differenza. In caso di parità sono distrutti entrambi.
- **ATK contro DEF**: se ATK > DEF, il difensore è distrutto senza danni. Se ATK < DEF, l'attaccante subisce la differenza. Se sono uguali non succede nulla.

**La Suprema in battaglia** (ruling Yu-Gi-Oh)
- **Sceglie direttamente l'Entità bersaglio** e **non può essere bloccata**.
- **Non può attaccare direttamente** il giocatore.
- **Può bloccare.**

---

## 11. Tipi di carta

> Nomi di lavoro, da rinominare quando ci sarà la lore.

| Tipo | Note |
|---|---|
| **Entità** | Livello, ATK/DEF, Attributo, Tipo. Può avere la parola chiave **Servitore**. |
| **Sigillo** | Normale (velocità 1) o Rapida (velocità 2). |
| **Fenditura** | Si prepara coperta; si attiva dal turno successivo; velocità 2. |
| **Collasso** | Tipo a sé, velocità 3, **nega sempre** qualcosa (più o meno specifico). Si gioca **coperto** come una Fenditura oppure **dalla mano** con un costo più alto. Formato del testo: `Costo: <costo base> (se attivata dalla mano: <costo aggiuntivo>).` |
| **Territorio** | Vedi §12.1. |
| **Entità Suprema** | Vedi §12.2. |
| **Token** | Entità generata da effetti. Livello 1–2, offribile, mai Servitore. |

### Terminologia (decisa il 16/12/2026)

Per distinguersi da Yu-Gi-Oh, i tipi di carta e i termini simbolo hanno nomi propri. I termini generici dei giochi di carte (Attacco, Difesa, Mazzo, Mano, coprire, attivare) restano.

| Prima | Ora | Inglese |
|---|---|---|
| Mostro | **Entità** | Entity |
| Creatura Suprema | **Entità Suprema** | Supreme Entity |
| Magia (Normale / Rapida) | **Sigillo** (Normale / Rapido) | Sigil |
| Trappola | **Fenditura** | Rift |
| Contro | **Collasso** | Collapse |
| Evocazione Normale / Evoca Normalmente | **Schieramento** / **Schierare** | Deploy |
| Evocazione Speciale / Evoca Specialmente | **Richiamo** / **Richiamare** | Call |
| Evocare (in generale) | **portare in campo** / **entrare in campo** | bring into play |
| Tributo / tributare | **Offerta** / **offrire** | Offering / offer |
| Cimitero | **Rovine** | Ruins |
| Esilio / esiliare | **Vuoto** / **mandare nel Vuoto** | Void |

**Cornici.** Le Entità hanno la cornice del colore del loro **elemento** (l'Avatar della Convergenza, di tutti gli elementi, ha una cornice sfumata). L'Entità Suprema aggiunge un doppio bordo dorato; senza elemento è tutta dorata. Sigilli: neutro chiaro. Fenditure: neutro scuro. Collassi: nero inchiostro con finiture argento. Territori: pietra antica con reticolo da mappa. Token: colore dell'elemento sbiadito, bordo tratteggiato. Ogni tipo ha la sua **icona** (rombo, corona, cerchio-sigillo, crepa, implosione, montagne).

### Attributi (elementi universali)
**Fuoco · Acqua · Terra · Aria · Luce · Oscurità.** Ogni Entità ne ha uno.

### Tipi di Entità
**[APERTO]** Lista di tipi stile Yu-Gi-Oh (Guerriero, Incantatore, Drago…). Nome di lavoro usato negli esempi: *Guardiano*.

### Archetipi
Famiglie di carte che si supportano a vicenda, con un nome comune nel testo.

---

## 12. Meccaniche distintive

### 12.1 Territorio
- Ogni giocatore ha un **pool di 3 Territori** in una zona separata. A inizio partita i 6 Territori dei due giocatori si mescolano e se ne estrae **1**, **condiviso**: c'è un solo Territorio in campo. Gli altri 5 restano a lato del campo (vedi §4).
- Gli effetti del Territorio valgono **per tutti i giocatori**: non esiste più l'effetto "personale" (cambio del 2026-12, su consiglio di un playtester).
- Per mantenere l'identità degli archetipi, gli effetti sono **di parte**: premiano uno **stile di gioco** (difesa, Fenditure, Risonanza, Entità grandi…), non un nome d'archetipo. Così chi ha portato il Territorio ne approfitta di più, ma anche l'avversario può usarlo.
- Un effetto [1/turno] di un Territorio si usa una volta per turno **da ciascun giocatore**, nella propria Fase di Preparazione se lo dice il testo.
- È **fisso** per tutta la partita; solo **poche carte rare** possono modificarlo.
- I Territori sono legati ad **archetipi** o a **tipi di Entità**. Esistono anche Territori **generici**.
- Alcuni Territori **generano Token** per **ogni giocatore che rispetta la condizione** (es. "controlla meno Entità del suo avversario").
- Il Territorio **non genera risorse**.

### 12.2 Entità Suprema
**Nel mazzo**
- Opzionale. Se presente: **un solo nome**, massimo **2 copie**.
- Sta nel mazzo principale e si pesca normalmente. I **Servitori** aiutano a cercarla.

**Richiamo**
- È la carta stessa a stabilire come si Richiama, di solito offrendo Servitori.
- Va nella **Zona Suprema**. Non possono esserci due Supreme dello stesso giocatore in campo.

**Regole speciali**
- Conta come **Entità sul terreno** per gli effetti.
- **Non può essere offerta.**
- **Non può essere coperta.**
- **Non può attaccare direttamente** il giocatore; sceglie il suo bersaglio e non può essere bloccata (§10).

**Immunità** (come i Numeri di *Yu-Gi-Oh Zexal*)
- È **immune alla distruzione in battaglia**, tranne che contro un'altra Suprema.
- Se combatte contro un'Entità più forte non è distrutta, ma il suo controllore **subisce comunque il danno**.
- Tra due Supreme, in caso di parità sono **distrutte entrambe**.
- Gli **effetti di distruzione funzionano** su di lei, come ogni altro effetto (rimando in mano, controllo, ecc.).
- Se viene **mandata nel Vuoto**, può tornare solo tramite **Servitori con effetti appositi e difficili**.

**Ingressi e resurrezione**
- Massimo **3 ingressi in campo per partita** (1 Richiamo + **2 resurrezioni**), **qualunque copia** venga usata.
- Ogni ritorno in campo dopo il primo conta come resurrezione e **costa sempre**, qualunque sia la causa della morte.
- Si resuscita **solo tramite i Servitori**, con una condizione specifica scritta su ogni Suprema.
- **[APERTO]** Uso secondario delle copie rimaste dopo il terzo ingresso (proposta: scartarle per cercare un Servitore), da scrivere nelle regole.

### 12.3 Servitori
- **Parola chiave** sulle Entità normali, non un tipo di carta.
- Generici, ma ogni Suprema chiede Servitori con caratteristiche precise (livello, attributo, tipo…).
- In futuro: carte che richiedono Servitori di **archetipi precisi**.
- Ruolo tipico: **cercare** la Suprema, **Richiamarla** e **resuscitarla** tramite Offerta.
- I Token **non sono mai** Servitori.

### 12.4 Risonanza (parola chiave degli Elementali)
- **Risonanza** = numero di **elementi diversi** tra le Entità che controlli (da 0 a 6).
- Le carte la usano come **soglia** ("*Risonanza 3:* …") o come **moltiplicatore** ("300 danni per ogni punto della tua Risonanza").
- Una carta "di tutti gli elementi" (Avatar della Convergenza) conta come **1 solo elemento**.
- Il Token Scintilla ha l'elemento dichiarato quando entra in campo.

---

## 13. Modalità 2 contro 2 (concettuale)

> Solo nota di design. Si riprenderà più avanti.

- Punti vita **separati**; la squadra perde quando cadono entrambi i giocatori.
- Turni alternati: A1 → B1 → A2 → B2.
- Ogni giocatore ha il **proprio campo**, non condiviso.
- Si può attaccare **qualsiasi avversario**.
- Le Fenditure si possono attivare anche **per proteggere l'alleato**.
- Territorio: 1 solo, estratto dai 12 dei quattro giocatori; sceglie chi inizia la squadra che non l'ha portato **[DA TESTARE]**.
- **Regola di scrittura già da ora**: i testi dicono "un avversario" / "ogni avversario", mai "l'avversario".

---

## 14. Set base (100 carte)

### Composizione per archetipo (22 carte diverse)
Regola **variabile**: ogni archetipo ha **22 carte**, di cui **1 Entità Suprema** e **6 Servitori** fissi. Le altre 15 si distribuiscono secondo l'identità dell'archetipo (con almeno 1 Collasso).

| Tipo | Eroi | Cattivi | Elementali |
|---|---|---|---|
| Entità Suprema | 1 | 1 | 1 |
| Servitori | 6 | 6 | 6 |
| Altri Entità | 7 | 5 | 6 |
| Sigilli | 4 | 2 | 5 |
| Fenditure | 3 | 7 | 3 |
| Collasso | 1 | 1 | 1 |

### Fase 1: Mondo dei Supereroi (66 carte)
| Cosa | Carte |
|---|---|
| Archetipo **Eroi** | 22 |
| Archetipo **Cattivi** | 22 |
| Territori Eroi + Cattivi (2 + 2) | 4 |
| Territori generici | 3 |
| Carte generiche | 15 |

### Fase 2: Mondo Elementale (34 carte)
| Cosa | Carte |
|---|---|
| Archetipo **Elementali** (un unico archetipo, con l'elemento come sotto-tipo; 1 Suprema) | 22 |
| Territori Elementali | 2 |
| Territori generici | 2 |
| Carte generiche | 8 |

**Totale: 100 carte**, di cui 11 Territori (6 di archetipo + 5 generici) e 23 generiche.

### Future espansioni (idee)
- Un **tipo di Richiamo originale** con una propria zona (l'equivalente di un Extra Deck).
- Una Suprema per ogni elemento.
- Archetipi per gli "esploratori liberi".

---

## 15. Carte di esempio

Sono nel file `cards/cards.csv`; le immagini si generano con lo script.

**Titano Solare, Ultimo Baluardo** — Entità Suprema · Eroe · Luce · Guardiano · Livello 10 · ATK 3000 / DEF 2500
- *Richiamo:* Non può essere Schierata. Puoi Richiamarla dalla mano nella tua Zona Suprema offrendo almeno 2 Servitori "Eroe" con somma dei livelli ≥ 10.
- *(1)* Le altre Entità "Eroe" che controlli guadagnano 500 ATK.
- *(2)* [1/turno, Rapido] Quando un'Entità "Eroe" che controlli viene scelta come bersaglio da un effetto di un avversario: puoi pagare 1000 LP; questa carta diventa il nuovo bersaglio.
- *Resurrezione:* Se questa carta è nelle Rovine: puoi offrire 2 Servitori "Eroe" con somma dei livelli ≥ 8; Richiamala nella tua Zona Suprema.

**Scudiero dell'Alba** — Entità · Servitore · Eroe · Luce · Guardiano · Livello 4 · ATK 1600 / DEF 1800
- *(1)* [1/turno] Quando questa carta viene Schierata: puoi aggiungere alla tua mano dal Mazzo 1 Entità Suprema "Eroe".
- *(2)* [1/turno] Se questa carta viene offerta per il Richiamo o la Resurrezione di un'Entità Suprema "Eroe": peschi 1 carta.

**Metropoli Sospesa** — Territorio · Eroe (vale per tutti)
- *(1)* Tutte le Entità in Posizione di Difesa guadagnano 300 DEF.
- *(2)* [1/turno] Nella Fase di Preparazione di ogni giocatore: se quel giocatore controlla meno Entità del suo avversario, Richiama 1 "Token Cittadino" (Luce · Livello 1 · ATK 0 / DEF 1000) in Posizione di Difesa.

**Token Cittadino** — Token · Luce · Livello 1 · ATK 0 / DEF 1000

---

### Archetipo Eroi (completo, 22 carte + 2 Territori)

Tutte le carte sono in `cards/cards.csv` (EROE-001…022, EROE-T01/T02, EROE-TK1).

**Identità:** archetipo **difensivo e protettivo**. Vince bloccando e contrattaccando, protegge i Cittadini (Token), sopravvive alla rimozione e punisce chi distrugge le sue Entità. Creature **non umane** (animali, robot, costrutti). Attributo **Luce** per quasi tutte le carte; unica eccezione la *Pantera d'Argento* (Oscurità, l'"antieroe").

| Ruolo | Carte |
|---|---|
| Suprema | Titano Solare |
| Servitori (Lv) | Scudiero dell'Alba (4), Falco Vigilante (3), Golem Custode del Viale (5), Volpe Tessiluce (2), Leone di Cromo (6), Robo-Sentinella M-7 (4) |
| Altri Entità | Tartaruga Bastione, Pantera d'Argento, Gufo Archivista, Rinoceronte Ariete, Ape Soccorritrice, Drago di Vetro Prismatico, Colosso Aurora |
| Sigilli | Chiamata all'Alba, Evacuazione Eroica (Rapida), Giuramento del Baluardo, Ritorno all'Alba |
| Fenditure | Muro di Luce, Contrattacco Eroico, Ultima Linea |
| Collasso | Veto della Giustizia |
| Territori | Metropoli Sospesa, Osservatorio Celeste |

Note di design:
- *Robo-Sentinella M-7* è il Servitore "difficile" che recupera la Suprema dal Vuoto (1/partita, conta come resurrezione).
- *Chiamata all'Alba* cerca Servitori di Livello ≤ 4 senza condizioni; *Giuramento del Baluardo* ne cerca uno di qualsiasi livello ma richiede di mostrare la Suprema, poi si rimescola il Mazzo.
- *Contrattacco Eroico* rimanda in mano (non distrugge) e costa 1000 LP: funziona anche contro una Suprema, il cui ritorno conta come uno dei 3 ingressi.
- *Osservatorio Celeste*: premia chi blocca bene (+500 LP), ma il primo attacco di ogni turno è imbloccabile per tutti.

**[DA TESTARE]** Leone di Cromo (Richiamo gratuito con la Suprema in campo), velocità del motore di ricerca (Scudiero + Falco + Gufo + Chiamata + Giuramento).

### Archetipo Cattivi (completo, 22 carte + 2 Territori)

Tutte le carte sono in `cards/cards.csv` (CATT-001…022, CATT-T01/T02, CATT-TK1).

**Identità:** archetipo **a Fenditure**. Il campo sembra vuoto, ma ogni carta coperta è una minaccia: punisce le mosse dell'avversario nel suo turno, ricicla le Fenditure usate e chiude la partita con poche Entità grossi. Creature non umane di tema **misto**: animali predatori, robot corrotti, demoni, alieni. Attributo **Oscurità** quasi ovunque; unica eccezione il *Demone dalla Maschera Dorata* (Luce, considerato anche "Eroe").

| Ruolo | Carte |
|---|---|
| Suprema | Kraken Sovrano, Signore delle Trame |
| Servitori (Lv) | Ratto Informatore (2), Ragno Tessitore d'Inganni (3), Imp delle Fiamme Nere (4), Parassita Xenomorfo (1), Scorpione Carceriere (6), Drone Spia Corrotto (4) |
| Altri Entità | Squalo d'Abisso (senza effetto), Mantide Sicaria, Demone dalla Maschera Dorata, Alieno Divoratore di Stelle, Robo-Despota X-0 |
| Sigilli | Piano Diabolico, Covo Segreto (Rapida) |
| Fenditure | Rete d'Ombra, Ostaggio, Imboscata, Fossa dell'Abisso, Specchio Ingannatore, Sussurro Corruttore, Patto di Sangue |
| Collasso | Tradimento |
| Territori | Prigione Orbitale, Pianeta Alveare (Token Larva) |

Note di design:
- **Regola chiave:** le Fenditure hanno inneschi **vari** (ingresso in campo, attivazione, blocco, Token, attacco, distruzione), così funzionano anche contro chi attacca poco come gli Eroi.
- *Ragno Tessitore d'Inganni* riporta una Fenditura dalle Rovine **in mano** (va poi coperta normalmente). Solo il *Kraken* permette di attivarne 1 nel turno in cui è coperta.
- *Drone Spia Corrotto* è lo specchio della Robo-Sentinella: recupera la Suprema dal Vuoto consumando Fenditure.
- *Covo Segreto* protegge dal punto debole dell'archetipo, cioè la rimozione delle carte coperte.
- *Demone dalla Maschera Dorata* apre ai mazzi misti Eroi/Cattivi.

### Confronto Eroi / Cattivi

| Aspetto | Eroi | Cattivi |
|---|---|---|
| Identità | Resistono e proteggono | Tendono trappole e puniscono |
| Forti nel… | proprio turno (costruiscono il muro) | turno avversario (scattano le Fenditure) |
| Campo tipico | molte Entità in Difesa e Token | poche Entità, 3–5 carte coperte |
| Vantaggio di carte | ricerche costanti | riciclo delle Fenditure dalle Rovine |
| La Suprema… | protegge gli alleati | potenzia le Fenditure |
| Punti vita | li guadagnano | li spendono |
| Ritmo | inizio solido, chiusura lenta | inizio lento, chiusura esplosiva |
| Punto debole | pochi danni, faticano a chiudere | carte coperte vulnerabili alla rimozione |
| Difficoltà | facile | più difficile |

**[DA TESTARE]** Specchio Ingannatore (metà ATK come danno), Tradimento (ruba la carta negata), Pianeta Alveare contro gli Eroi (Token senza blocco).

### Archetipo Elementali (completo, 22 carte + 2 Territori)

Tutte le carte sono in `cards/cards.csv` (ELEM-001…022, ELEM-T01/T02, ELEM-TK1).

**Identità:** archetipo **a convergenza**: più elementi diversi controlli, più diventi forte (parola chiave **Risonanza**, §12.4). Stile combo e crescita: tanti Entità piccoli e diversi, poi Entità grossi e la Suprema. Spiriti della natura dei **6 elementi**, tipo di Entità di lavoro *Spirito*; un Servitore e un'Entità grande per ogni elemento.

| Elemento | Ruolo | Servitore (Lv) | Entità grande (Lv) |
|---|---|---|---|
| Fuoco | danni diretti | Salamandra di Brace (3) | Fenice Ardente (7) |
| Acqua | ricerca e recupero | Ondina delle Maree (3) | Leviatano Abissale (8) |
| Terra | difesa, Richiami extra | Gnomo delle Radici (4) | Behemoth di Granito (6) |
| Aria | velocità, entra nel turno avversario | Silfide del Vento (2) | Grifone delle Tempeste (5) |
| Luce | punti vita | Fuoco Fatuo (1) | Serafino Prismatico (6) |
| Oscurità | Rovine e Vuoto | Ombra del Vuoto (4) | Spettro dell'Eclisse (5) |

| Ruolo | Carte |
|---|---|
| Suprema | Avatar della Convergenza (tutti gli elementi; Richiamo con Servitori di almeno 3 elementi, somma ≥ 10) |
| Sigilli | Convergenza Elementale, Eruzione (Rapida), Marea Rigenerante, Ciclo degli Elementi, Prisma (Rapida) |
| Fenditure | Muro di Pietra Viva, Vortice Reciproco, Esplosione Elementale |
| Collasso | Equilibrio Spezzato (costo: un Elementale in campo, quindi abbassa la Risonanza) |
| Territori | Santuario dei Sei Venti (Token Scintilla), Vulcano Sommerso |

Note di design:
- **Gnomo**, **Silfide** e **Fuoco Fatuo** permettono più Entità nello stesso turno: è il modo degli Elementali di aggirare "l'Offerta è lo Schieramento".
- *Ombra del Vuoto* è il Servitore "difficile" che recupera la Suprema dal Vuoto.
- Punto debole: le **rimozioni di massa** fanno crollare la Risonanza.

**[DA TESTARE]** Gnomo + Fuoco Fatuo + Silfide (troppi Richiami per turno?), Eruzione ad alta Risonanza, Grifone delle Tempeste (2 attacchi), Avatar con le Rovine piene.

---

### Carte generiche (24 carte + 5 Territori)

Senza archetipo, utilizzabili in qualsiasi mazzo (ID `GEN-…`, tipo di Entità di lavoro *Viandante*). Tema comune: gli **esploratori liberi** (mazzi senza Suprema) e carte di supporto.

| Fase | Entità | Sigilli | Fenditure | Collassi |
|---|---|---|---|---|
| 1 (GEN-001…015) | Mercenario Errante, Cartografo dei Frammenti, Golem di Frammenti, **Servo Senza Padrone** (Servitore), Bestia del Varco (senza effetto), Custode dei Frammenti | Frammento di Ricordo, Squarcio Dimensionale (R), Tempesta di Frammenti, Ancoraggio, Riflesso del Multiverso (R) | Crollo del Varco, Eco Spezzata, Catene del Vuoto | Rifiuto del Multiverso |
| 2 (GEN-016…023) | Chimera Instabile, Sentinella di Confine, **Mutaforma del Varco** (Servitore), Spirito Smarrito | Scambio di Frammenti, Ritorno al Varco (R), Patto dell'Esploratore Libero | Frattura Improvvisa | — |

**Entità Suprema generica — GEN-024 Sovrano Senza Mondo** · Lv 10 · ATK 2800 / DEF 2600 · nessun elemento, nessun archetipo.
- Richiamo: almeno 2 Servitori **di qualsiasi archetipo**, somma dei livelli ≥ 10.
- (1) Finché la controlli, puoi usare **2 volte per turno** gli effetti [1/turno] del Territorio.
- (2) [1/partita] Quando lascia il campo: puoi **sostituire il Territorio** con uno qualsiasi dei 5 a lato del campo (una delle "poche carte rare che modificano il Territorio"). Chi ha iniziato resta invariato.
- Resurrezione: paga 1000 LP + 2 Servitori con somma ≥ 8.
- Bilanciamento: statistiche più basse delle Supreme d'archetipo e resurrezione più cara, perché si può giocare in qualsiasi mazzo; non attiva il supporto d'archetipo ("Suprema Eroe", ecc.).

**[DA TESTARE]** Sovrano Senza Mondo (finisce in tutti i mazzi?), Servo Senza Padrone e Mutaforma (Supreme Richiamate con Servitori di altri archetipi), Frattura Improvvisa (manda nel Vuoto anche le resurrezioni della Suprema), Crollo del Varco (ferma un'intera Battaglia), Biblioteca Infinita (mano massima 5).

### Territori generici (5)

Tutti gli effetti valgono per entrambi i giocatori; la colonna "Premia" dice quale stile ne approfitta.

| Id | Nome | Effetto | Premia |
|---|---|---|---|
| GEN-T01 | Crocevia del Multiverso | [1/turno] in Preparazione: metti in fondo al Mazzo 1 carta dalla mano e peschi 1 · chi Richiama dalle Rovine paga 300 LP | mazzi che cercano carte |
| GEN-T02 | Rovine Fratturate | le Entità Lv 7+ guadagnano 300 ATK · [1/turno] Schieramento di un Lv 5–6 senza Offerte, ATK dimezzato nel turno | Entità grandi |
| GEN-T03 | Cuore dell'Eclisse | le Entità di Luce e Oscurità guadagnano 200 ATK · quando una Suprema viene distrutta, il suo controllore pesca 1 | Suprema |
| GEN-T04 | Biblioteca Infinita | mano massima 5 · [1/turno] in Preparazione: pesca 1 se hai 3 carte o meno | mazzi veloci |
| GEN-T05 | Campo di Battaglia Eterno | le Entità in Attacco guadagnano 300 ATK · quando un'Entità viene distrutto in battaglia, il suo controllore subisce 300 danni | mazzi aggressivi |

**Territori d'archetipo** (vedi `cards/cards.csv`): Metropoli Sospesa (Difesa +300 DEF, Token Cittadino a chi ha meno Entità), Osservatorio Celeste (+500 LP a chi blocca senza perdere l'Entità), Prigione Orbitale (Fenditure attivabili nel turno in cui le copri, pagando 500 LP), Pianeta Alveare (i Token non bloccano, Token Larva a chi ha 2+ Fenditure nelle Rovine), Santuario dei Sei Venti (cambio d'elemento, Token Scintilla con Risonanza 2+), Vulcano Sommerso (Fuoco e Acqua +300 ATK, 200 danni a chi perde un'Entità in battaglia).

### Mazzi di prova

| File | Mazzo | Pool Territori |
|---|---|---|
| `decks/eroi_baluardo.txt` | Eroi "Il Baluardo" (45: 29 Entità, 9 Sigilli, 5 Fenditure, 2 Collassi) | Metropoli Sospesa, Osservatorio Celeste, Rovine Fratturate |
| `decks/cattivi_ragnatela.txt` | Cattivi "La Ragnatela" (45: 24 Entità, 5 Sigilli, 14 Fenditure, 2 Collassi) | Prigione Orbitale, Pianeta Alveare, Crocevia del Multiverso |
| `decks/elementali_convergenza.txt` | Elementali "La Convergenza" (45: 29 Entità, 9 Sigilli, 5 Fenditure, 2 Collassi) | Santuario dei Sei Venti, Vulcano Sommerso, Cuore dell'Eclisse |

`tools/build_deck.py` controlla le regole di costruzione e prepara le immagini per il tavolo virtuale.

---

## 16. Produzione

| Fase | Strumento |
|---|---|
| Prototipo | **Screentop.gg** (tavolo virtuale online gratuito, regole applicate a mano). Carte caricate come **un foglio a griglia per mazzo** con `tools/export_screentop.py`. Guida: `docs/guida_screentop.md`. Scartati: Untap.gg (nessun supporto confermato alle carte personalizzate), PlayingCards.io (caricamento carta per carta poco affidabile) |
| App di test | **Tavolo di prova** in `app/` (browser, stesso PC, regole base automatiche, effetti manuali) e **costruttore di mazzi** (`app/deckbuilder.html`: catalogo con filtri, controllo delle regole di costruzione, mazzi salvati nel browser, import/export .txt). Guida: `docs/guida_app.md`. **Online** tra due PC con un codice di partita (WebRTC/PeerJS, il PC di chi crea fa da arbitro); pubblicabile su GitHub Pages |
| Campo | `tools/generate_board.py` → `output/campo.png` |
| Mazzi | `decks/*.txt` → `tools/build_deck.py` → `output/decks/<mazzo>/` |
| Studio | `python tools/studio.py`: pagina **solo locale** per creare e modificare carte (con flavor text e illustrazione), **espansioni** (`cards/espansioni.csv`, sigla stampata sulla carta) e **Structure Deck** (`decks/*.txt`). Guida: `docs/guida_studio.md` |
| Grafica | Segnaposto (testo e cornice); illustrazioni caricabili dallo Studio in `cards/art/` |
| Dati delle carte | `cards/cards.csv`, la fonte unica di verità |
| Immagini | `tools/generate_cards.py` → `output/cards/*.png` |
| Lingua | Italiano; il CSV ha una colonna `id` stabile per le future traduzioni |
| Dopo i test | Tavolo digitale **automatizzato** online |

Note per il futuro commerciale: le immagini generate con IA hanno uno status di copyright incerto. Per la versione commerciale conviene un illustratore.

---

## 17. Punti aperti

- [ ] Nome del gioco
- [x] CPU livello Facile senza effetti (`app/cpu.js`, 16/12/2026)
- [ ] CPU: effetti automatici del mazzo Elementali e reazioni (Fenditure/Collassi che scattano da soli; "Vuoi rispondere?" sugli attacchi e le attivazioni della CPU)
- [ ] CPU livello Normale (valuta le mosse in anticipo)
- [ ] CPU: effetti automatici degli altri mazzi (Cattivi per ultimi); avviso nello Studio sulle carte con effetto automatico
- [ ] Valutare la fusione di Sigilli e Fenditure in un solo tipo con parole chiave di velocità (idea del 16/12/2026)
- [ ] Lista dei tipi di Entità
- [ ] Sottofasi definitive del turno
- [ ] Chi inizia nelle partite 2 e 3 dell'Al meglio di 3
- [ ] Uso secondario delle copie di Suprema dopo il terzo ingresso
- [x] Archetipo Eroi completo
- [x] Archetipo Cattivi completo
- [x] 3 Territori generici della Fase 1, 2 mazzi di prova, esportazione per Screentop.gg
- [ ] Prima partita di prova e note di bilanciamento
- [x] Archetipo Elementali (Fase 2) completo
- [x] Carte generiche della Fase 1 e della Fase 2: set base completo
- [ ] Mazzi di prova che usano le carte generiche
- [x] Mazzo di prova Elementali
- [ ] Bilanciamento: scala statistiche, 6000 LP, effetto globale con 4 Territori nel 2 contro 2
