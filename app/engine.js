/*
 * ShatteredTCG — motore di gioco (regole base).
 *
 * Solo logica: nessun accesso al DOM. Lo stato è un oggetto JSON serializzabile
 * e cambia solo tramite apply(state, action), che restituisce un NUOVO stato o
 * lancia una RuleError con un messaggio leggibile. Questo rende semplice:
 *   - l'annulla (basta tenere gli stati precedenti),
 *   - il salvataggio (JSON.stringify),
 *   - l'online in futuro (le azioni viaggiano sulla rete, ogni client applica le stesse).
 *
 * Automatico: preparazione, fasi, pescata, Evocazione Normale (1 per turno, tributi
 * a somma), Suprema (zona dedicata, massimo 3 ingressi), Magie/Trappole/Contro
 * (coperte e attivazione dal turno dopo), cambi di posizione, attacchi, blocchi
 * (Difesa blocca per prima), calcolo dei danni, immunità della Suprema, vittoria.
 * Manuale: gli effetti delle carte (strumenti generici: sposta, modifica ATK/DEF,
 * segnalini, Token, punti vita).
 */
(function (root) {
  'use strict';

  const RULES = {
    startLp: 6000,
    startHand: 5,
    handLimit: 7,
    zones: 5,
    maxSupremaEntries: 3,
  };
  // Versione del formato della partita salvata (2 = un solo Territorio condiviso e scelta di chi inizia).
  const STATE_VERSION = 2;
  const PHASES = ['draw', 'prep', 'main1', 'battle', 'main2', 'end'];
  const PHASE_NAMES = {
    setup: 'Preparazione partita', draw: 'Pescata', prep: 'Preparazione', main1: 'Principale 1',
    battle: 'Battaglia', main2: 'Principale 2', end: 'Fine', over: 'Partita finita',
  };
  const FIELD = ['monster', 'suprema', 'st', 'territory'];

  class RuleError extends Error {}
  const fail = (msg) => { throw new RuleError(msg); };

  // ---------- casualità riproducibile (mulberry32) ----------
  function random(s) {
    s.rng = (s.rng + 0x6D2B79F5) >>> 0;
    let r = Math.imul(s.rng ^ (s.rng >>> 15), s.rng | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(random(s) * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function createEngine(data) {
    const db = data.cards;
    const def = (c) => db[c.id];
    const isMonsterCard = (d) => d.kind === 'Mostro' || d.kind === 'Suprema' || d.kind === 'Token';
    const isSTCard = (d) => d.kind === 'Magia' || d.kind === 'Trappola' || d.kind === 'Contro';

    // ---------- helper sullo stato ----------
    const card = (s, uid) => s.cards[uid] || fail('Carta inesistente.');
    const other = (p) => 1 - p;
    const nameOf = (s, c) => def(c).name;
    function log(s, text) { s.log.push({ turn: s.turn, text }); }
    const isMain = (s) => s.phase === 'main1' || s.phase === 'main2';
    // Limite di mano del giocatore (modificabile da effetti, es. Biblioteca Infinita). Si controlla a fine turno.
    const handLimitOf = (p) => (Number.isInteger(p.handLimit) ? p.handLimit : RULES.handLimit);
    const atkOf = (c) => Math.max(0, (def(c).atk || 0) + (c.atkMod || 0));
    const defOf = (c) => Math.max(0, (def(c).def || 0) + (c.defMod || 0));

    function makeCard(s, id, owner, zone) {
      if (!db[id]) fail(`Carta sconosciuta: ${id}`);
      const uid = 'c' + (s.nextUid++);
      s.cards[uid] = {
        uid, id, owner, ctrl: owner, zone, slot: null, faceUp: false, pos: 'atk',
        enteredTurn: 0, setTurn: 0, attacked: false, blocked: false, posChanged: false,
        atkMod: 0, defMod: 0, counters: 0,
      };
      return uid;
    }

    function detach(s, c) {
      const p = s.players[c.ctrl];
      const owner = s.players[c.owner];
      const drop = (arr) => { const i = arr.indexOf(c.uid); if (i >= 0) arr.splice(i, 1); };
      switch (c.zone) {
        case 'deck': drop(owner.deck); break;
        case 'hand': drop(owner.hand); break;
        case 'gy': drop(owner.gy); break;
        case 'exile': drop(owner.exile); break;
        case 'monster': p.monsters[c.slot] = null; break;
        case 'st': p.st[c.slot] = null; break;
        case 'suprema': p.suprema = null; break;
        case 'territory': p.territory = null; break;
      }
      c.zone = null; c.slot = null;
    }

    function resetFieldState(c) {
      Object.assign(c, { pos: 'atk', attacked: false, blocked: false, posChanged: false, atkMod: 0, defMod: 0, counters: 0 });
      c.ctrl = c.owner;
    }

    // Sposta una carta fuori dal campo (mano, cimitero, esilio, mazzo). I Token spariscono.
    function sendTo(s, c, to) {
      const wasOnField = FIELD.includes(c.zone);
      detach(s, c);
      if (def(c).kind === 'Token') { delete s.cards[c.uid]; return 'scompare'; }
      if (wasOnField) resetFieldState(c);
      const owner = s.players[c.owner];
      c.zone = to.startsWith('deck') ? 'deck' : to;
      c.faceUp = to === 'gy' || to === 'exile';
      if (to === 'hand') owner.hand.push(c.uid);
      else if (to === 'gy') owner.gy.push(c.uid);
      else if (to === 'exile') owner.exile.push(c.uid);
      else if (to === 'deckTop') owner.deck.push(c.uid);
      else if (to === 'deckBottom') owner.deck.unshift(c.uid);
      else fail('Destinazione non valida.');
      return null;
    }

    function placeOnField(s, c, player, zone, slot) {
      detach(s, c);
      const p = s.players[player];
      c.ctrl = player; c.zone = zone; c.slot = zone === 'monster' || zone === 'st' ? slot : null;
      c.enteredTurn = s.turn;
      if (zone === 'monster') p.monsters[slot] = c.uid;
      else if (zone === 'st') p.st[slot] = c.uid;
      else if (zone === 'suprema') p.suprema = c.uid;
      else if (zone === 'territory') p.territory = c.uid;
    }

    function drawCard(s, player) {
      const p = s.players[player];
      if (p.deck.length === 0) {
        log(s, `${p.name} deve pescare ma il mazzo è vuoto!`);
        return endGame(s, other(player), 'mazzo esaurito');
      }
      const uid = p.deck.pop();
      const c = s.cards[uid];
      c.zone = 'hand'; c.faceUp = false;
      p.hand.push(uid);
      return true;
    }

    function endGame(s, winner, reason) {
      s.winner = winner;
      s.phase = 'over';
      s.battle = null;
      log(s, `🏆 Vince ${s.players[winner].name} (${reason}).`);
      return false;
    }

    function changeLp(s, player, delta) {
      const p = s.players[player];
      p.lp = Math.max(0, p.lp + delta);
      if (p.lp === 0 && s.winner === null) endGame(s, other(player), 'punti vita a 0');
    }

    function monstersOf(s, player) {
      const p = s.players[player];
      const list = p.monsters.filter(Boolean);
      if (p.suprema) list.push(p.suprema);
      return list.map((u) => s.cards[u]);
    }

    function freeSlot(arr, wanted) {
      if (wanted !== undefined && wanted !== null) {
        if (wanted < 0 || wanted >= RULES.zones) fail('Zona non valida.');
        if (arr[wanted]) fail('Quella zona è occupata.');
        return wanted;
      }
      const i = arr.indexOf(null);
      if (i < 0) fail('Non ci sono zone libere.');
      return i;
    }

    // ---------- fasi ----------
    function enterPhase(s, phase) {
      s.phase = phase;
      const p = s.players[s.active];
      if (phase === 'draw') {
        if (s.turn === 1) log(s, `${p.name} inizia: niente pescata al primo turno.`);
        else if (drawCard(s, s.active)) log(s, `${p.name} pesca 1 carta.`);
      } else if (phase === 'prep') {
        log(s, 'Fase di Preparazione: risolvi gli effetti di inizio turno e i Token dei Territori.');
      }
    }

    function startTurn(s) {
      for (const c of Object.values(s.cards)) { c.attacked = false; c.blocked = false; c.posChanged = false; }
      s.players[s.active].normalSummonUsed = false;
      log(s, `— Turno ${s.turn}: ${s.players[s.active].name} —`);
      enterPhase(s, 'draw');
    }

    // ---------- nuova partita ----------
    function newGame(opts) {
      const s = {
        version: STATE_VERSION, rng: (opts.seed >>> 0) || 1, nextUid: 1,
        turn: 0, active: 0, first: 0, phase: 'setup', winner: null, battle: null,
        chooser: null, territoryPool: [],
        log: [], cards: {}, players: [],
      };
      const decks = [];
      for (let i = 0; i < 2; i++) {
        const deck = data.decks[opts.decks[i]] || fail(`Mazzo sconosciuto: ${opts.decks[i]}`);
        const name = (opts.names && opts.names[i]) || `Giocatore ${i + 1}`;
        s.players.push({
          name, deckKey: opts.decks[i], deckName: deck.name, lp: RULES.startLp,
          deck: [], hand: [], gy: [], exile: [],
          monsters: Array(RULES.zones).fill(null), st: Array(RULES.zones).fill(null),
          territory: null, suprema: null, normalSummonUsed: false, supremaEntries: 0, handLimit: RULES.handLimit,
          tokens: deck.tokens.slice(),
        });
        decks.push(deck);
        const p = s.players[i];
        for (const id of deck.main) p.deck.push(makeCard(s, id, i, 'deck'));
        shuffle(s, p.deck);
        log(s, `${name} gioca con "${deck.name}".`);
      }
      // Territorio: i 3 di ciascuno si mescolano insieme e se ne estrae 1, condiviso da entrambi.
      // Gli altri restano scoperti a lato del campo (per gli effetti che cambiano Territorio).
      const all = [];
      for (let i = 0; i < 2; i++) for (const id of decks[i].territories) all.push({ id, owner: i });
      shuffle(s, all);
      const drawn = all.shift();
      const tUid = makeCard(s, drawn.id, drawn.owner, null);
      s.cards[tUid].faceUp = true;
      placeOnField(s, s.cards[tUid], drawn.owner, 'territory');
      s.territoryPool = all;
      // Chi ha portato il Territorio estratto ha il campo a favore: l'avversario sceglie chi inizia.
      s.chooser = other(drawn.owner);
      log(s, `Territorio estratto: "${db[drawn.id].name}" (di ${s.players[drawn.owner].name}). ${s.players[s.chooser].name} sceglie chi inizia.`);
      s.active = s.chooser;
      return s;
    }

    // Il Territorio in campo (uno solo, condiviso).
    function territoryOf(s) {
      return s.players.map((p) => p.territory).find(Boolean) || null;
    }

    // ---------- battaglia ----------
    function blockOptions(s, defender) {
      const free = monstersOf(s, defender).filter((c) => !c.blocked);
      const mandatory = free.filter((c) => c.pos === 'def');
      return { mandatory, all: mandatory.length ? mandatory : free, canPass: mandatory.length === 0 };
    }

    function destroy(s, c, why) {
      const name = nameOf(s, c);
      const gone = sendTo(s, c, 'gy');
      log(s, `${name} è distrutto ${why}${gone ? ' (il Token scompare)' : ''}.`);
    }

    function resolveBattle(s, attacker, target, blocked) {
      const a = attacker;
      const att = s.players[a.ctrl];
      const dfn = s.players[other(a.ctrl)];
      a.attacked = true;
      s.battle = null;
      if (!target) {
        const dmg = atkOf(a);
        log(s, `${nameOf(s, a)} non viene bloccato: ${dfn.name} subisce ${dmg} danni.`);
        changeLp(s, other(a.ctrl), -dmg);
        return;
      }
      const t = target;
      if (blocked) t.blocked = true;
      if (!t.faceUp) { t.faceUp = true; log(s, `La carta coperta si rivela: ${nameOf(s, t)}.`); }
      const aSup = a.zone === 'suprema';
      const tSup = t.zone === 'suprema';
      const canDie = (victimSup, killerSup) => !victimSup || killerSup;
      const av = atkOf(a);
      const verb = blocked ? 'è bloccato da' : 'attacca';
      if (t.pos === 'atk') {
        const tv = atkOf(t);
        log(s, `${nameOf(s, a)} (${av}) ${verb} ${nameOf(s, t)} (ATK ${tv}).`);
        if (av > tv) {
          changeLp(s, t.ctrl, -(av - tv));
          log(s, `${s.players[t.ctrl].name} subisce ${av - tv} danni.`);
          if (canDie(tSup, aSup)) destroy(s, t, 'in battaglia');
          else log(s, `${nameOf(s, t)} è una Suprema: non può essere distrutta in battaglia.`);
        } else if (av < tv) {
          changeLp(s, a.ctrl, -(tv - av));
          log(s, `${att.name} subisce ${tv - av} danni.`);
          if (canDie(aSup, tSup)) destroy(s, a, 'in battaglia');
          else log(s, `${nameOf(s, a)} è una Suprema: non può essere distrutta in battaglia.`);
        } else {
          log(s, 'Parità.');
          if (canDie(aSup, tSup)) destroy(s, a, 'in battaglia');
          if (canDie(tSup, aSup)) destroy(s, t, 'in battaglia');
        }
      } else {
        const tv = defOf(t);
        log(s, `${nameOf(s, a)} (${av}) ${verb} ${nameOf(s, t)} (DEF ${tv}).`);
        if (av > tv) {
          if (canDie(tSup, aSup)) destroy(s, t, 'in battaglia');
          else log(s, `${nameOf(s, t)} è una Suprema: non può essere distrutta in battaglia.`);
        } else if (av < tv) {
          changeLp(s, a.ctrl, -(tv - av));
          log(s, `${att.name} subisce ${tv - av} danni.`);
        } else {
          log(s, 'Nessun effetto: ATK e DEF sono uguali.');
        }
      }
    }

    // ---------- azioni ----------
    const handlers = {
      // Chi non ha portato il Territorio estratto sceglie chi inizia.
      chooseFirst(s, a) {
        if (s.phase !== 'setup') fail('La partita è già iniziata.');
        if (a.player !== s.chooser) fail(`Sceglie ${s.players[s.chooser].name} chi inizia.`);
        if (a.first !== 0 && a.first !== 1) fail('Giocatore non valido.');
        log(s, `${s.players[s.chooser].name} sceglie: inizia ${s.players[a.first].name}.`);
        s.first = a.first;
        s.active = a.first;
        s.chooser = null;
        for (let i = 0; i < 2; i++) for (let k = 0; k < RULES.startHand; k++) drawCard(s, i);
        s.turn = 1;
        startTurn(s);
      },

      nextPhase(s, a) {
        if (a.player !== s.active) fail('Non è il tuo turno.');
        if (s.battle) fail('Prima risolvi l\'attacco in corso.');
        if (s.phase === 'end') {
          const p = s.players[s.active];
          const limit = handLimitOf(p);
          if (p.hand.length > limit) fail(`Hai ${p.hand.length} carte in mano: scartane fino ad averne ${limit}.`);
          s.active = other(s.active);
          s.turn += 1;
          startTurn(s);
          return;
        }
        enterPhase(s, PHASES[PHASES.indexOf(s.phase) + 1]);
      },

      // Avanza le fasi fino al turno dell'avversario, in un'unica azione (utile online).
      endTurn(s, a) {
        if (a.player !== s.active) fail('Non è il tuo turno.');
        const turn = s.turn;
        while (s.turn === turn && s.phase !== 'over') handlers.nextPhase(s, { type: 'nextPhase', player: a.player });
      },

      draw(s, a) {
        if (drawCard(s, a.player)) log(s, `${s.players[a.player].name} pesca 1 carta (effetto).`);
      },

      normalSummon(s, a) {
        const p = s.players[a.player];
        const c = card(s, a.uid);
        const d = def(c);
        if (c.zone !== 'hand' || c.owner !== a.player) fail('La carta deve essere nella tua mano.');
        if (d.kind === 'Suprema') fail('La Creatura Suprema non può essere Evocata Normalmente: usa "Evoca nella Zona Suprema".');
        if (d.kind !== 'Mostro') fail('Solo i mostri si possono Evocare.');
        if (a.player !== s.active || !isMain(s)) fail('Puoi Evocare Normalmente solo nella tua Fase Principale.');
        if (s.battle) fail('C\'è un attacco in corso.');
        if (p.normalSummonUsed) fail('Hai già fatto l\'Evocazione Normale in questo turno.');
        const tributes = [...new Set(a.tributes || [])].map((u) => card(s, u));
        for (const t of tributes) {
          if (t.ctrl !== a.player || t.zone !== 'monster') fail('Puoi tributare solo mostri nelle tue zone Mostro (non la Suprema).');
        }
        const lvl = d.level || 0;
        const sum = tributes.reduce((n, t) => n + (def(t).level || 0), 0);
        if (lvl <= 4 && tributes.length) fail('I mostri di Livello 1-4 non richiedono tributi.');
        if (lvl >= 5 && lvl <= 6 && tributes.length !== 1) fail(`Livello ${lvl}: serve esattamente 1 tributo.`);
        if (lvl >= 7 && (tributes.length < 2 || sum < lvl)) {
          fail(`Livello ${lvl}: servono almeno 2 tributi con somma dei livelli ≥ ${lvl} (ora: ${tributes.length} tributi, somma ${sum}).`);
        }
        const freedSlots = tributes.map((t) => t.slot);
        for (const t of tributes) {
          const gone = sendTo(s, t, 'gy');
          log(s, `${p.name} tributa ${def(t).name}${gone ? ' (il Token scompare)' : ''}.`);
        }
        const slot = a.slot ?? (freedSlots.length ? Math.min(...freedSlots) : undefined);
        const target = freeSlot(p.monsters, slot);
        placeOnField(s, c, a.player, 'monster', target);
        p.normalSummonUsed = true;
        if (a.set) {
          c.faceUp = false; c.pos = 'def';
          log(s, `${p.name} posiziona un mostro coperto in Difesa.`);
        } else {
          c.faceUp = true; c.pos = 'atk';
          log(s, `${p.name} Evoca Normalmente ${d.name} in Attacco.`);
        }
      },

      specialSummon(s, a) {
        const p = s.players[a.player];
        const c = card(s, a.uid);
        const d = def(c);
        if (!isMonsterCard(d) || d.kind === 'Token') fail('Si possono Evocare Specialmente solo mostri.');
        if (FIELD.includes(c.zone)) fail('La carta è già sul campo.');
        if (s.phase === 'over') fail('La partita è finita.');
        const from = { hand: 'dalla mano', gy: 'dal Cimitero', exile: 'dall\'Esilio', deck: 'dal Mazzo' }[c.zone] || '';
        if (d.kind === 'Suprema') {
          if (p.suprema) fail('La tua Zona Suprema è occupata.');
          if (p.supremaEntries >= RULES.maxSupremaEntries) fail(`La Suprema è già entrata in campo ${RULES.maxSupremaEntries} volte in questa partita.`);
          placeOnField(s, c, a.player, 'suprema');
          p.supremaEntries += 1;
          c.faceUp = true; c.pos = a.pos === 'def' ? 'def' : 'atk';
          const what = p.supremaEntries === 1 ? 'Evoca' : `Resuscita (ingresso ${p.supremaEntries}/${RULES.maxSupremaEntries})`;
          log(s, `${p.name} ${what} ${d.name} ${from} nella Zona Suprema.`);
          return;
        }
        const slot = freeSlot(p.monsters, a.slot);
        placeOnField(s, c, a.player, 'monster', slot);
        c.pos = a.pos === 'def' ? 'def' : 'atk';
        c.faceUp = !(a.faceDown && c.pos === 'def');
        log(s, `${p.name} Evoca Specialmente ${c.faceUp ? d.name : 'un mostro coperto'} ${from} in ${c.pos === 'atk' ? 'Attacco' : 'Difesa'}.`);
      },

      setST(s, a) {
        const p = s.players[a.player];
        const c = card(s, a.uid);
        const d = def(c);
        if (a.player !== s.active || !isMain(s)) fail('Puoi coprire carte solo nella tua Fase Principale.');
        if (c.zone !== 'hand' || c.owner !== a.player) fail('La carta deve essere nella tua mano.');
        if (!isSTCard(d)) fail('Si coprono solo Magie, Trappole e Contro.');
        const slot = freeSlot(p.st, a.slot);
        placeOnField(s, c, a.player, 'st', slot);
        c.faceUp = false; c.setTurn = s.turn;
        log(s, `${p.name} copre una carta.`);
      },

      activate(s, a) {
        const p = s.players[a.player];
        const c = card(s, a.uid);
        const d = def(c);
        if (!isSTCard(d)) fail('Questa azione è per Magie, Trappole e Contro. Per gli effetti dei mostri usa "Annuncia effetto".');
        if (s.phase === 'over') fail('La partita è finita.');
        const quick = (d.kind === 'Magia' && d.subtype === 'Rapida') || d.kind === 'Trappola' || d.kind === 'Contro';
        const ownMain = a.player === s.active && isMain(s) && !s.battle;
        if (c.zone === 'hand') {
          if (c.owner !== a.player) fail('Non è la tua carta.');
          if (d.kind === 'Trappola') fail('Le Trappole vanno prima coperte: si attivano dal turno successivo.');
          if (!quick && !ownMain) fail('Le Magie Normali si attivano solo nella tua Fase Principale.');
          const slot = freeSlot(p.st, a.slot);
          placeOnField(s, c, a.player, 'st', slot);
          c.faceUp = true;
          const extra = d.kind === 'Contro' ? ' (dalla mano: paga il costo aggiuntivo!)' : '';
          log(s, `${p.name} attiva ${d.name} dalla mano${extra}.`);
          return;
        }
        if (c.zone !== 'st' || c.ctrl !== a.player) fail('La carta deve essere nella tua mano o coperta nel tuo campo.');
        if (c.faceUp) fail('La carta è già attiva.');
        if (quick && c.setTurn >= s.turn) fail('Le carte coperte si possono attivare solo dal turno successivo.');
        if (!quick && !ownMain) fail('Le Magie Normali si attivano solo nella tua Fase Principale.');
        c.faceUp = true;
        log(s, `${p.name} attiva ${d.name}.`);
      },

      announce(s, a) {
        const c = card(s, a.uid);
        log(s, `${s.players[a.player].name} attiva l'effetto di ${def(c).name}.`);
      },

      changePos(s, a) {
        const c = card(s, a.uid);
        if (a.player !== s.active || !isMain(s)) fail('Puoi cambiare posizione solo nella tua Fase Principale.');
        if (c.ctrl !== a.player || (c.zone !== 'monster' && c.zone !== 'suprema')) fail('Il mostro deve essere nel tuo campo.');
        if (c.enteredTurn === s.turn) fail('Non puoi cambiare posizione a un mostro entrato in campo in questo turno.');
        if (c.posChanged) fail('Questo mostro ha già cambiato posizione in questo turno.');
        if (!c.faceUp) fail('Per un mostro coperto usa "Scopri (Evocazione per Scoperta)".');
        c.pos = c.pos === 'atk' ? 'def' : 'atk';
        c.posChanged = true;
        log(s, `${def(c).name} passa in ${c.pos === 'atk' ? 'Attacco' : 'Difesa'}.`);
      },

      flipSummon(s, a) {
        const c = card(s, a.uid);
        if (a.player !== s.active || !isMain(s)) fail('Puoi scoprire un mostro solo nella tua Fase Principale.');
        if (c.ctrl !== a.player || c.zone !== 'monster' || c.faceUp) fail('Serve un tuo mostro coperto.');
        if (c.enteredTurn === s.turn) fail('Non puoi scoprire un mostro coperto in questo turno.');
        if (c.posChanged) fail('Questo mostro ha già cambiato posizione in questo turno.');
        c.faceUp = true; c.pos = 'atk'; c.posChanged = true;
        log(s, `${s.players[a.player].name} scopre ${def(c).name} in Attacco.`);
      },

      move(s, a) {
        const c = card(s, a.uid);
        const names = { hand: 'in mano', gy: 'al Cimitero', exile: 'in Esilio', deckTop: 'in cima al Mazzo', deckBottom: 'in fondo al Mazzo' };
        if (!names[a.to]) fail('Destinazione non valida.');
        const visible = c.faceUp || c.zone === 'gy' || c.zone === 'exile';
        const label = visible || a.to === 'gy' || a.to === 'exile' ? def(c).name : 'una carta';
        const from = c.zone;
        const gone = sendTo(s, c, a.to);
        if (from === 'hand' && a.to === 'gy') log(s, `${s.players[a.player].name} manda ${label} dalla mano al Cimitero.`);
        else log(s, `${label} va ${names[a.to]}${gone ? ' (il Token scompare)' : ''}.`);
      },

      shuffleDeck(s, a) {
        shuffle(s, s.players[a.target ?? a.player].deck);
        log(s, `Il Mazzo di ${s.players[a.target ?? a.player].name} viene mescolato.`);
      },

      lp(s, a) {
        const target = a.target ?? a.player;
        const delta = Math.trunc(a.delta);
        if (!delta) fail('Indica un valore.');
        changeLp(s, target, delta);
        log(s, `${s.players[target].name} ${delta > 0 ? 'guadagna' : 'perde'} ${Math.abs(delta)} LP (ora ${s.players[target].lp}).`);
      },

      // Sostituisce il Territorio con uno di quelli a lato del campo (es. Sovrano Senza Mondo).
      // Il Territorio sostituito va a lato del campo al suo posto.
      changeTerritory(s, a) {
        const pool = s.territoryPool || [];
        const i = pool.findIndex((t) => t.id === a.territoryId);
        if (i < 0) fail('Quel Territorio non è tra quelli a lato del campo.');
        const entry = pool[i];
        const oldUid = territoryOf(s);
        const old = oldUid ? s.cards[oldUid] : null;
        if (old) {
          detach(s, old);
          delete s.cards[old.uid];
          pool[i] = { id: old.id, owner: old.owner };
        } else {
          pool.splice(i, 1);
        }
        const uid = makeCard(s, entry.id, entry.owner, null);
        s.cards[uid].faceUp = true;
        placeOnField(s, s.cards[uid], entry.owner, 'territory');
        log(s, `${s.players[a.player].name} cambia Territorio: ${old ? `"${def(old).name}" → ` : ''}"${db[entry.id].name}".`);
      },

      handLimit(s, a) {
        const target = a.target ?? a.player;
        const value = Math.trunc(a.value);
        if (!(value >= 0 && value <= 20)) fail('Il limite di mano deve essere tra 0 e 20.');
        s.players[target].handLimit = value;
        log(s, `Limite di mano di ${s.players[target].name}: ${value} carte (si controlla a fine turno).`);
      },

      stat(s, a) {
        const c = card(s, a.uid);
        if (!FIELD.includes(c.zone) || !isMonsterCard(def(c))) fail('Puoi modificare solo mostri sul campo.');
        c.atkMod += a.atk || 0; c.defMod += a.def || 0;
        log(s, `${def(c).name}: ATK ${atkOf(c)} / DEF ${defOf(c)}.`);
      },

      counter(s, a) {
        const c = card(s, a.uid);
        if (!FIELD.includes(c.zone)) fail('I segnalini vanno su carte sul campo.');
        c.counters = Math.max(0, c.counters + (a.delta || 0));
        log(s, `${def(c).name}: ${c.counters} segnalini.`);
      },

      token(s, a) {
        const p = s.players[a.player];
        const d = db[a.tokenId];
        if (!d || d.kind !== 'Token') fail('Token sconosciuto.');
        const slot = freeSlot(p.monsters, a.slot);
        const uid = makeCard(s, a.tokenId, a.player, null);
        const c = s.cards[uid];
        placeOnField(s, c, a.player, 'monster', slot);
        c.faceUp = true; c.pos = a.pos === 'atk' ? 'atk' : 'def';
        log(s, `${p.name} Evoca 1 ${d.name} in ${c.pos === 'atk' ? 'Attacco' : 'Difesa'}.`);
      },

      attack(s, a) {
        const c = card(s, a.attacker);
        if (s.phase !== 'battle' || a.player !== s.active) fail('Puoi attaccare solo nella tua Fase di Battaglia.');
        if (s.turn === 1) fail('Chi inizia non può attaccare al primo turno.');
        if (s.battle) fail('C\'è già un attacco in corso.');
        if (c.ctrl !== a.player || (c.zone !== 'monster' && c.zone !== 'suprema')) fail('Serve un tuo mostro sul campo.');
        if (!c.faceUp || c.pos !== 'atk') fail('Attaccano solo i mostri scoperti in Posizione di Attacco.');
        if (c.attacked) fail('Questo mostro ha già attaccato in questo turno.');
        const foe = other(a.player);
        if (c.zone === 'suprema') {
          if (!a.target) fail('La Suprema non può attaccare direttamente: scegli un mostro avversario come bersaglio.');
          const t = card(s, a.target);
          if (t.ctrl !== foe || (t.zone !== 'monster' && t.zone !== 'suprema')) fail('Il bersaglio deve essere un mostro avversario.');
          log(s, `${def(c).name} sceglie come bersaglio ${t.faceUp ? def(t).name : 'un mostro coperto'} (non può essere bloccata).`);
          resolveBattle(s, c, t, false);
          return;
        }
        if (a.target) fail('Gli attacchi dei mostri normali vanno al giocatore: sarà l\'avversario a scegliere se bloccare.');
        log(s, `${def(c).name} attacca ${s.players[foe].name}.`);
        if (blockOptions(s, foe).all.length === 0) {
          resolveBattle(s, c, null, false);
          return;
        }
        s.battle = { attacker: c.uid, defender: foe };
      },

      block(s, a) {
        if (!s.battle) fail('Non c\'è nessun attacco da bloccare.');
        if (a.player !== s.battle.defender) fail('Il blocco lo sceglie il giocatore attaccato.');
        const attacker = s.cards[s.battle.attacker];
        const opts = blockOptions(s, a.player);
        if (!a.blocker) {
          if (!opts.canPass) fail('Hai mostri in Difesa disponibili: devi bloccare con uno di loro.');
          resolveBattle(s, attacker, null, false);
          return;
        }
        const b = card(s, a.blocker);
        if (!opts.all.some((c) => c.uid === b.uid)) {
          fail(opts.mandatory.length ? 'Devi bloccare con un mostro in Posizione di Difesa.' : 'Questo mostro non può bloccare.');
        }
        resolveBattle(s, attacker, b, true);
      },

      concede(s, a) {
        endGame(s, other(a.player), 'resa');
      },
    };

    function apply(state, action) {
      const handler = handlers[action && action.type];
      if (!handler) fail(`Azione sconosciuta: ${action && action.type}`);
      if (state.phase === 'over' && !['move', 'lp'].includes(action.type)) fail('La partita è finita.');
      if (state.phase === 'setup' && !['chooseFirst', 'concede'].includes(action.type)) fail('Prima bisogna scegliere chi inizia.');
      const s = JSON.parse(JSON.stringify(state));
      handler(s, action);
      return s;
    }

    function check(state, action) {
      try { apply(state, action); return null; } catch (e) {
        if (e instanceof RuleError) return e.message;
        throw e;
      }
    }

    return {
      RULES, PHASES, PHASE_NAMES, RuleError, STATE_VERSION,
      newGame, apply, check, territoryOf,
      atkOf, defOf, handLimitOf, blockOptions: (s, p) => blockOptions(s, p),
      cardDef: (s, uid) => def(s.cards[uid]),
    };
  }

  const api = { createEngine, RuleError, RULES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShatteredEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
