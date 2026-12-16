/* ShatteredTCG — giocatore CPU.
 *
 * Onestà: la CPU decide guardando una COPIA del tavolo in cui le carte che un giocatore
 * vero non vedrebbe (la mano e il mazzo dell'avversario, le sue carte coperte, l'ordine del
 * proprio mazzo) hanno perso il nome. L'unica eccezione sono gli effetti che dicono di
 * cercare nel PROPRIO mazzo ("aggiungi alla tua mano dal Mazzo…"): lì, come un giocatore vero,
 * la CPU guarda il suo mazzo. Il motore serve solo a sapere se una mossa è permessa.
 *
 * Effetti: la CPU applica gli effetti delle SUE carte con le stesse azioni che usereste voi
 * (danni, Richiami, ricerche…), scritte nel registro. Usa solo le carte segnate come
 * "automatiche" (card.auto, vedi cards/effetti_auto.json): le altre le gioca senza effetto.
 *
 * plan(state, seat, opts) restituisce { actions, seen }: le prossime azioni da eseguire in ordine
 * (anche nel turno dell'avversario, per reagire) e il numero dell'ultimo evento considerato.
 * opts: { can(azione) -> null|motivo, blockOptions(state, seat), seen }.
 */
(function (root) {
  'use strict';

  const FIELD = ['monster', 'suprema', 'st', 'territory'];
  const ELEMENTS = ['Fuoco', 'Acqua', 'Terra', 'Aria', 'Luce', 'Oscurità'];
  const UNKNOWN_DEF = 1500;          // stima della DEF di un'Entità coperta avversaria

  function createCpu(data) {
    const db = data.cards;

    // ---------- la vista onesta ----------
    function viewFor(state, seat) {
      const v = JSON.parse(JSON.stringify(state));
      for (const c of Object.values(v.cards)) {
        const visible = c.faceUp
          || c.zone === 'gy' || c.zone === 'exile'
          || (c.owner === seat && c.zone === 'hand')
          || (c.ctrl === seat && FIELD.includes(c.zone));
        if (!visible) c.id = null;
      }
      v.rng = null;                   // niente seme: non si possono prevedere i mescolamenti
      return v;
    }

    // ---------- utilità sulle carte ----------
    const info = (c) => (c && c.id ? db[c.id] : null);
    const atk = (c) => (info(c) ? Math.max(0, (info(c).atk || 0) + (c.atkMod || 0) + (c.autoAtk || 0) + (c.turnAtk || 0)) : null);
    const dfn = (c) => (info(c) ? Math.max(0, (info(c).def || 0) + (c.defMod || 0) + (c.autoDef || 0) + (c.turnDef || 0)) : null);
    const lvl = (c) => (info(c) ? info(c).level || 0 : 0);
    const isAuto = (c) => !!(info(c) && info(c).auto);
    const has = (c, id) => !!(c && c.id === id && isAuto(c));
    const isElem = (c) => !!(info(c) && info(c).archetype === 'Elementale');
    const isServant = (c) => !!(info(c) && info(c).servant);
    const isMonsterKind = (c) => !!(info(c) && ['Entità', 'Suprema', 'Token'].includes(info(c).kind));
    function elementOf(c) {
      const e = c.element || (info(c) && info(c).attribute);
      return e === 'Tutti' || ELEMENTS.includes(e) ? e : null;
    }
    const hasElement = (c, e) => elementOf(c) === e || elementOf(c) === 'Tutti';

    function fieldMonsters(v, player) {
      const p = v.players[player];
      const list = p.monsters.filter(Boolean).map((u) => v.cards[u]);
      if (p.suprema) list.push(v.cards[p.suprema]);
      return list;
    }
    const zoneMonsters = (v, player) => v.players[player].monsters.filter(Boolean).map((u) => v.cards[u]);
    const handCards = (v, player) => v.players[player].hand.map((u) => v.cards[u]);
    const gyCards = (v, player) => v.players[player].gy.map((u) => v.cards[u]);
    const stCards = (v, player) => v.players[player].st.filter(Boolean).map((u) => v.cards[u]);
    const freeMonsterSlots = (v, player) => v.players[player].monsters.filter((x) => !x).length;
    const freeStSlots = (v, player) => v.players[player].st.filter((x) => !x).length;
    const territory = (v) => {
      const uid = v.players.map((p) => p.territory).find(Boolean);
      return uid ? v.cards[uid] : null;
    };

    // Risonanza: elementi diversi tra le tue Entità scoperte sul campo ("Tutti" conta come 1).
    function resonance(v, seat) {
      const set = new Set();
      for (const c of fieldMonsters(v, seat)) if (c.faceUp && elementOf(c)) set.add(elementOf(c));
      return set.size;
    }
    const gyElements = (v, seat) => new Set(gyCards(v, seat).filter(isMonsterKind).map(elementOf).filter(Boolean)).size;

    // Memoria degli effetti usati (scritta dal motore con l'azione "announce").
    const usedThisTurn = (v, c, key) => (v.used || {})[`${c.uid}|${key}`] === v.turn;
    const nameUsedThisTurn = (v, seat, id, key) => (v.used || {})[`p${seat}|${id}|${key}`] === v.turn;
    const usedInGame = (v, seat, id, key) => (v.used || {})[`p${seat}|${id}|${key}`] !== undefined;
    const say = (seat, c, text, key, scope) => ({ type: 'announce', player: seat, uid: c.uid, text, key, scope });

    // Cerca nel PROPRIO mazzo (solo per gli effetti che lo dicono).
    const ownDeck = (state, seat) => state.players[seat].deck.map((u) => state.cards[u]);

    // Valore che un'Entità avversaria oppone se blocca (o la stima, se è coperta).
    function threat(c) {
      if (!c.faceUp) return { pos: 'def', value: UNKNOWN_DEF };
      return { pos: c.pos, value: c.pos === 'atk' ? atk(c) : dfn(c) };
    }

    // =========================================================================
    // EFFETTI CONTINUI (aura): si ricalcolano sempre, per le proprie Entità
    // =========================================================================
    function desiredAura(v, seat, c) {
      const R = resonance(v, seat);
      let a = 0; let d = 0; let extra = 0;
      if (!c.faceUp) return { a, d, extra };
      const mine = fieldMonsters(v, seat).filter((x) => x.faceUp);
      if (R >= 2 && isElem(c)) for (const b of mine) if (b.uid !== c.uid && has(b, 'ELEM-010')) d += 300;   // Behemoth di Granito
      if (has(c, 'ELEM-013') && R >= 4) a += 500;                                                             // Spettro dell'Eclisse
      if (has(c, 'ELEM-011') && R >= 3) extra = 1;                                                            // Grifone delle Tempeste
      if (has(c, 'ELEM-001')) a += 200 * gyElements(v, seat);                                                  // Avatar della Convergenza
      const t = territory(v);
      if (has(t, 'ELEM-T02') && (hasElement(c, 'Fuoco') || hasElement(c, 'Acqua'))) a += 300;                // Vulcano Sommerso
      if (has(t, 'GEN-T03') && (hasElement(c, 'Luce') || hasElement(c, 'Oscurità'))) a += 200;               // Cuore dell'Eclisse
      return { a, d, extra };
    }

    function auraActions(v, seat) {
      const out = [];
      for (const c of fieldMonsters(v, seat)) {
        const want = desiredAura(v, seat, c);
        if ((c.autoAtk || 0) !== want.a || (c.autoDef || 0) !== want.d || (c.extraAttacks || 0) !== want.extra) {
          out.push({ type: 'aura', player: seat, uid: c.uid, atk: want.a, def: want.d, extraAttacks: want.extra });
        }
      }
      return out;
    }

    // =========================================================================
    // RISOLUZIONE delle proprie carte attivate (Sigilli, Fenditure, Collassi scoperti sul campo)
    // =========================================================================
    function lastEvent(v, pred) {
      for (let i = (v.events || []).length - 1; i >= 0; i--) if (pred(v.events[i])) return v.events[i];
      return null;
    }

    function resolve(v, state, seat, c) {
      const foe = 1 - seat;
      const R = resonance(v, seat);
      const done = { type: 'move', player: seat, uid: c.uid, to: 'gy' };
      const acts = [];
      switch (c.id) {
        case 'ELEM-014': {   // Convergenza Elementale: Servitore di un elemento che non controlli
          const owned = new Set(fieldMonsters(v, seat).map(elementOf));
          const pick = ownDeck(state, seat).filter((x) => isServant(x) && isElem(x) && !owned.has(elementOf(x)))
            .sort((a, b) => atk(b) - atk(a))[0];
          acts.push(say(seat, c, pick ? `aggiunge ${info(pick).name} alla mano` : 'nessun Servitore adatto nel Mazzo', 'use', 'game'));
          if (pick) acts.push({ type: 'move', player: seat, uid: pick.uid, to: 'hand' }, { type: 'shuffleDeck', player: seat, target: seat });
          break;
        }
        case 'ELEM-015': {   // Eruzione: distruggi un'Entità avversaria con ATK ≤ 600 × Risonanza
          const target = fieldMonsters(v, foe).filter((x) => x.faceUp && atk(x) <= 600 * R).sort((a, b) => atk(b) - atk(a))[0];
          acts.push(say(seat, c, target ? `distrugge ${info(target).name}` : 'nessun bersaglio valido'));
          if (target && R >= 2) acts.push({ type: 'move', player: seat, uid: target.uid, to: 'gy' });
          break;
        }
        case 'ELEM-016': {   // Marea Rigenerante: Servitore dalle Rovine alla mano (+1 carta con Risonanza 4)
          const pick = gyCards(v, seat).filter((x) => isServant(x) && isElem(x)).sort((a, b) => atk(b) - atk(a))[0];
          acts.push(say(seat, c, pick ? `riprende ${info(pick).name} dalle Rovine` : 'nessun Servitore nelle Rovine', 'use', 'game'));
          if (pick) acts.push({ type: 'move', player: seat, uid: pick.uid, to: 'hand' });
          if (pick && R >= 4) acts.push({ type: 'draw', player: seat });
          break;
        }
        case 'ELEM-017': {   // Ciclo degli Elementi: fino a 3 Entità "Elementale" dalle Rovine nel Mazzo, poi pesca
          const picks = gyCards(v, seat).filter((x) => isElem(x) && isMonsterKind(x)).slice(0, 3);
          acts.push(say(seat, c, `rimescola ${picks.length} Entità nel Mazzo e pesca 1 carta`));
          for (const x of picks) acts.push({ type: 'move', player: seat, uid: x.uid, to: 'deckBottom' });
          if (picks.length) acts.push({ type: 'shuffleDeck', player: seat, target: seat });
          acts.push({ type: 'draw', player: seat });
          break;
        }
        case 'ELEM-019': {   // Muro di Pietra Viva: l'attaccante perde 300 ATK per punto di Risonanza
          const attacker = v.battle ? v.cards[v.battle.attacker] : null;
          acts.push(say(seat, c, attacker ? `${info(attacker).name} perde ${300 * R} ATK fino alla fine del turno` : 'l\'attacco non c\'è più'));
          if (attacker && R > 0) acts.push({ type: 'stat', player: seat, uid: attacker.uid, atk: -300 * R, untilEndOfTurn: true });
          break;
        }
        case 'ELEM-020': {   // Vortice Reciproco: manda una tua Elementale nelle Rovine, l'Entità avversaria torna in mano
          const ev = lastEvent(v, (e) => e.type === 'enter' && e.player === foe);
          const target = ev && v.cards[ev.uid] && ['monster', 'suprema'].includes(v.cards[ev.uid].zone) ? v.cards[ev.uid] : null;
          const cost = zoneMonsters(v, seat).filter(isElem).sort((a, b) => atk(a) - atk(b))[0];
          acts.push(say(seat, c, target && cost ? `manda ${info(cost).name} nelle Rovine e rimanda in mano l'Entità avversaria` : 'non ha più effetto'));
          if (target && cost) acts.push({ type: 'move', player: seat, uid: cost.uid, to: 'gy', cause: 'offered' }, { type: 'move', player: seat, uid: target.uid, to: 'hand' });
          break;
        }
        case 'ELEM-021': {   // Esplosione Elementale: 300 danni per elemento diverso nelle tue Rovine
          const n = gyElements(v, seat);
          acts.push(say(seat, c, `infligge ${300 * n} danni`));
          if (n) acts.push({ type: 'lp', player: seat, target: foe, delta: -300 * n });
          break;
        }
        case 'ELEM-022': {   // Equilibrio Spezzato: nega il Sigillo avversario e lo distrugge
          const ev = lastEvent(v, (e) => e.type === 'activate' && e.player === foe && e.kind === 'Sigillo');
          const target = ev && v.cards[ev.uid] && v.cards[ev.uid].zone === 'st' ? v.cards[ev.uid] : null;
          const cost = zoneMonsters(v, seat).filter(isElem).sort((a, b) => atk(a) - atk(b))[0];
          const own = lastEvent(v, (e) => e.type === 'activate' && e.uid === c.uid);
          acts.push(say(seat, c, target ? `nega ${info(target).name} e lo distrugge (non applicare il suo effetto)` : 'non c\'è più niente da negare'));
          if (cost) acts.push({ type: 'move', player: seat, uid: cost.uid, to: 'gy', cause: 'offered' });
          if (own && own.fromHand) acts.push({ type: 'lp', player: seat, target: seat, delta: -1000 });
          if (target) acts.push({ type: 'move', player: seat, uid: target.uid, to: 'gy' });
          break;
        }
        default:
          break;                // carta senza effetto automatico: si limita a risolverla
      }
      acts.push(done);
      return acts;
    }

    // =========================================================================
    // INNESCHI: cosa è successo dall'ultimo evento visto
    // =========================================================================
    function canActivateSet(v, c) {
      return c && c.zone === 'st' && !c.faceUp && (c.setTurn || 0) < v.turn;
    }
    const setCard = (v, seat, id) => stCards(v, seat).find((c) => has(c, id) && canActivateSet(v, c));

    function triggerActions(v, state, seat, events) {
      const foe = 1 - seat;
      const acts = [];
      for (const e of events) {
        const c = v.cards[e.uid];
        // --- le tue carte che entrano in campo
        if (e.type === 'enter' && e.player === seat && c && ['monster', 'suprema'].includes(c.zone) && c.faceUp) {
          const R = resonance(v, seat);
          if (has(c, 'ELEM-002') && !usedThisTurn(v, c, 'enter')) {
            const dmg = R >= 3 ? 600 : 300;
            acts.push(say(seat, c, `infligge ${dmg} danni`, 'enter'), { type: 'lp', player: seat, target: foe, delta: -dmg });
          }
          if (has(c, 'ELEM-003') && !usedThisTurn(v, c, 'enter')) {
            const inHand = handCards(v, seat).some((x) => info(x) && info(x).kind === 'Suprema' && isElem(x));
            const pick = inHand ? null : ownDeck(state, seat).find((x) => info(x) && info(x).kind === 'Suprema' && isElem(x));
            if (pick) acts.push(say(seat, c, `aggiunge ${info(pick).name} alla mano`, 'enter'),
              { type: 'move', player: seat, uid: pick.uid, to: 'hand' }, { type: 'shuffleDeck', player: seat, target: seat });
          }
          if (has(c, 'ELEM-004') && e.how === 'deploy' && !usedThisTurn(v, c, 'enter') && freeMonsterSlots(v, seat) > 0) {
            const pick = handCards(v, seat).filter((x) => isServant(x) && isElem(x) && info(x).kind === 'Entità' && lvl(x) <= 3 && elementOf(x) !== elementOf(c))
              .sort((a, b) => atk(b) - atk(a))[0];
            if (pick) acts.push(say(seat, c, `Richiama ${info(pick).name} dalla mano`, 'enter'),
              { type: 'specialSummon', player: seat, uid: pick.uid, pos: atk(pick) >= 1000 ? 'atk' : 'def' });
          }
          if (has(c, 'ELEM-009')) {
            const target = stCards(v, foe)[0];
            if (target) acts.push(say(seat, c, 'rimanda in mano una carta Sigillo/Fenditura avversaria'), { type: 'move', player: seat, uid: target.uid, to: 'hand' });
          }
          if (has(c, 'ELEM-012') && R > 0) acts.push(say(seat, c, `guadagna ${300 * R} LP`), { type: 'lp', player: seat, target: seat, delta: 300 * R });
        }
        // --- l'avversario porta in campo un'Entità: Vortice Reciproco
        if (e.type === 'enter' && e.player === foe && c && c.faceUp && ['monster', 'suprema'].includes(c.zone)) {
          const vortex = setCard(v, seat, 'ELEM-020');
          const cost = zoneMonsters(v, seat).filter(isElem).sort((a, b) => atk(a) - atk(b))[0];
          if (vortex && cost && (atk(c) >= 1800 || info(c).kind === 'Suprema') && atk(c) > atk(cost)) acts.push({ type: 'activate', player: seat, uid: vortex.uid });
        }
        // --- l'avversario attiva un Sigillo: Equilibrio Spezzato
        if (e.type === 'activate' && e.player === foe && e.kind === 'Sigillo') {
          const cost = zoneMonsters(v, seat).filter(isElem);
          const set = setCard(v, seat, 'ELEM-022');
          const inHand = handCards(v, seat).find((x) => has(x, 'ELEM-022'));
          if (cost.length && set) acts.push({ type: 'activate', player: seat, uid: set.uid });
          else if (cost.length && inHand && v.players[seat].lp > 3000 && freeStSlots(v, seat) > 0) acts.push({ type: 'activate', player: seat, uid: inHand.uid });
        }
        // --- l'avversario dichiara un attacco: Muro di Pietra Viva, Silfide del Vento
        if (e.type === 'attack' && e.player === foe && v.battle && v.battle.defender === seat && v.cards[v.battle.attacker]) {
          const attacker = v.cards[v.battle.attacker];
          const R = resonance(v, seat);
          const wall = setCard(v, seat, 'ELEM-019');
          const myBest = Math.max(0, ...fieldMonsters(v, seat).map((x) => (x.pos === 'atk' ? atk(x) : dfn(x))));
          if (wall && R > 0 && atk(attacker) > myBest - 300 * R) acts.push({ type: 'activate', player: seat, uid: wall.uid });
          const sylph = handCards(v, seat).find((x) => has(x, 'ELEM-005') && !nameUsedThisTurn(v, seat, 'ELEM-005', 'react'));
          const blockers = fieldMonsters(v, seat).filter((x) => !x.blocked).length;
          if (sylph && freeMonsterSlots(v, seat) > 0 && (blockers === 0 || atk(attacker) >= v.players[seat].lp)) {
            acts.push(say(seat, sylph, 'si Richiama in Difesa per proteggere', 'react', 'game'), { type: 'specialSummon', player: seat, uid: sylph.uid, pos: 'def' });
          }
        }
        // --- Entità distrutte
        if (e.type === 'destroyed') {
          const victim = { id: e.id, element: null };
          if (e.ctrl === seat && db[e.id] && db[e.id].archetype === 'Elementale') {
            const boom = setCard(v, seat, 'ELEM-021');
            if (boom && gyElements(v, seat) >= 2) acts.push({ type: 'activate', player: seat, uid: boom.uid });
          }
          const killer = e.by ? v.cards[e.by] : null;
          if (e.cause === 'battle' && e.ctrl === foe && killer && has(killer, 'ELEM-008') && killer.ctrl === seat) {
            acts.push(say(seat, killer, 'infligge 500 danni'), { type: 'lp', player: seat, target: foe, delta: -500 });
          }
          const t = territory(v);
          if (e.cause === 'battle' && e.ctrl === seat && has(t, 'ELEM-T02')) {
            acts.push(say(seat, t, `${db[victim.id].name} distrutta in battaglia: la CPU subisce 200 danni`), { type: 'lp', player: seat, target: seat, delta: -200 });
          }
          if (e.ctrl === seat && db[e.id] && db[e.id].kind === 'Suprema' && has(t, 'GEN-T03')) {
            acts.push(say(seat, t, 'la Suprema è distrutta: pesca 1 carta'), { type: 'draw', player: seat });
          }
        }
      }
      return acts;
    }

    // =========================================================================
    // FASE PRINCIPALE: usare gli effetti
    // =========================================================================
    function combos(list, k) {
      if (k === 0) return [[]];
      const out = [];
      list.forEach((x, i) => combos(list.slice(i + 1), k - 1).forEach((rest) => out.push([x, ...rest])));
      return out;
    }

    // Offerta di più Servitori per Richiamare la Suprema: sceglie la combinazione meno preziosa.
    function cheapestOffering(cands, ok) {
      let best = null;
      for (let k = 2; k <= Math.min(5, cands.length); k++) {
        for (const set of combos(cands, k)) {
          if (!ok(set)) continue;
          const cost = set.reduce((n, x) => n + atk(x), 0);
          if (!best || cost < best.cost) best = { set, cost };
        }
        if (best) break;
      }
      return best && best.set;
    }

    function offerActions(seat, set, forCard) {
      const acts = [];
      for (const x of set) {
        acts.push({ type: 'move', player: seat, uid: x.uid, to: 'gy', cause: 'offered', for: forCard.uid });
        if (has(x, 'ELEM-006')) acts.push(say(seat, x, 'offerto per una Suprema "Elementale": guadagna 1000 LP'), { type: 'lp', player: seat, target: seat, delta: 1000 });
      }
      return acts;
    }

    function supremaActions(v, seat) {
      const p = v.players[seat];
      if (p.suprema || p.supremaEntries >= 3) return null;
      const servants = zoneMonsters(v, seat).filter((x) => x.faceUp && isServant(x) && isElem(x));
      // Richiamo dalla mano: almeno 2 Servitori di almeno 3 elementi diversi, livelli ≥ 10
      const avatar = handCards(v, seat).find((x) => has(x, 'ELEM-001'));
      if (avatar) {
        const set = cheapestOffering(servants, (s) => new Set(s.map(elementOf)).size >= 3 && s.reduce((n, x) => n + lvl(x), 0) >= 10);
        if (set) return [say(seat, avatar, `offre ${set.map((x) => info(x).name).join(', ')}`), ...offerActions(seat, set, avatar),
          { type: 'specialSummon', player: seat, uid: avatar.uid, pos: 'atk' }];
      }
      // Resurrezione dalle Rovine: 2 Servitori di elementi diversi, livelli ≥ 8
      const fallen = gyCards(v, seat).find((x) => has(x, 'ELEM-001'));
      if (fallen) {
        const set = combos(servants, 2).filter((s) => elementOf(s[0]) !== elementOf(s[1]) && lvl(s[0]) + lvl(s[1]) >= 8)
          .sort((a, b) => (atk(a[0]) + atk(a[1])) - (atk(b[0]) + atk(b[1])))[0];
        if (set) return [say(seat, fallen, `Resurrezione: offre ${set.map((x) => info(x).name).join(', ')}`), ...offerActions(seat, set, fallen),
          { type: 'specialSummon', player: seat, uid: fallen.uid, pos: 'atk' }];
      }
      return null;
    }

    function spellActions(v, state, seat) {
      if (freeStSlots(v, seat) === 0) return null;
      const R = resonance(v, seat);
      const foe = 1 - seat;
      const hand = handCards(v, seat);
      const go = (c) => [{ type: 'activate', player: seat, uid: c.uid }];
      const eruption = hand.find((x) => has(x, 'ELEM-015'));
      if (eruption && R >= 2 && fieldMonsters(v, foe).some((x) => x.faceUp && atk(x) <= 600 * R && atk(x) >= 1000)) return go(eruption);
      const conv = hand.find((x) => has(x, 'ELEM-014'));
      if (conv && !nameUsedThisTurn(v, seat, 'ELEM-014', 'use')) {
        const owned = new Set(fieldMonsters(v, seat).map(elementOf));
        if (ownDeck(state, seat).some((x) => isServant(x) && isElem(x) && !owned.has(elementOf(x)))) return go(conv);
      }
      const tide = hand.find((x) => has(x, 'ELEM-016'));
      if (tide && !nameUsedThisTurn(v, seat, 'ELEM-016', 'use') && gyCards(v, seat).some((x) => isServant(x) && isElem(x))) return go(tide);
      const cycle = hand.find((x) => has(x, 'ELEM-017'));
      if (cycle && gyCards(v, seat).filter((x) => isElem(x) && isMonsterKind(x)).length >= 2 && hand.length <= 3) return go(cycle);
      return null;
    }

    function monsterEffectActions(v, seat) {
      const foe = 1 - seat;
      // Fuoco Fatuo: si Richiama dalla mano se controlli un'Elementale
      const wisp = handCards(v, seat).find((x) => has(x, 'ELEM-006') && !nameUsedThisTurn(v, seat, 'ELEM-006', 'call'));
      if (wisp && freeMonsterSlots(v, seat) > 0 && fieldMonsters(v, seat).some((x) => x.faceUp && isElem(x))) {
        return [say(seat, wisp, 'si Richiama dalla mano', 'call', 'game'), { type: 'specialSummon', player: seat, uid: wisp.uid, pos: 'def' }];
      }
      // Fenice Ardente: dalle Rovine con Risonanza 3 (1 volta per partita)
      const phoenix = gyCards(v, seat).find((x) => has(x, 'ELEM-008'));
      if (phoenix && resonance(v, seat) >= 3 && freeMonsterSlots(v, seat) > 0 && !usedInGame(v, seat, 'ELEM-008', 'rise')) {
        return [say(seat, phoenix, 'rinasce dalle Rovine', 'rise', 'game'), { type: 'specialSummon', player: seat, uid: phoenix.uid, pos: 'atk' }];
      }
      // Spettro dell'Eclisse: manda nel Vuoto 1 carta dalle Rovine avversarie
      const specter = fieldMonsters(v, seat).find((x) => x.faceUp && has(x, 'ELEM-013') && !usedThisTurn(v, x, 'void'));
      const target = gyCards(v, foe).slice().sort((a, b) => (atk(b) || 0) - (atk(a) || 0))[0];
      if (specter && target) return [say(seat, specter, `manda nel Vuoto ${info(target).name}`, 'void'), { type: 'move', player: seat, uid: target.uid, to: 'exile' }];
      return null;
    }

    // Fase di Preparazione: Santuario dei Sei Venti crea un Token Scintilla
    function prepActions(v, seat) {
      const t = territory(v);
      if (!has(t, 'ELEM-T01') || resonance(v, seat) < 2 || freeMonsterSlots(v, seat) === 0) return null;
      if (nameUsedThisTurn(v, seat, 'ELEM-T01', 'token')) return null;
      const owned = new Set(fieldMonsters(v, seat).map(elementOf));
      const element = ELEMENTS.find((e) => !owned.has(e)) || 'Fuoco';
      return [say(seat, t, `Richiama 1 Token Scintilla di ${element}`, 'token', 'game'),
        { type: 'token', player: seat, tokenId: 'ELEM-TK1', pos: 'def', element }];
    }

    // =========================================================================
    // SCHIERAMENTO, BATTAGLIA, BLOCCO, SCARTI (livello Facile)
    // =========================================================================
    function bestSummon(v, seat, can) {
      const mine = zoneMonsters(v, seat);
      const foes = fieldMonsters(v, 1 - seat);
      const strongestFoe = Math.max(0, ...foes.filter((c) => c.faceUp && c.pos === 'atk').map(atk));
      const plans = [];
      for (const c of handCards(v, seat)) {
        const d = info(c);
        if (!d || d.kind !== 'Entità') continue;
        const L = d.level || 0;
        // Bonus per le Entità con un buon effetto quando vengono Schierate.
        let bonus = 0;
        if (has(c, 'ELEM-004') && handCards(v, seat).some((x) => x.uid !== c.uid && isServant(x) && isElem(x) && lvl(x) <= 3 && elementOf(x) !== elementOf(c))) bonus += 900;
        if (has(c, 'ELEM-002') || has(c, 'ELEM-003')) bonus += 300;
        if (L <= 4) {
          plans.push({ card: c, tributes: [], score: atk(c) + bonus });
        } else if (L <= 6) {
          for (const t of mine) plans.push({ card: c, tributes: [t], score: atk(c) - 0.8 * atk(t) - 200 + bonus });
        } else {
          for (const k of [2, 3]) {
            for (const set of combos(mine, k)) {
              if (set.reduce((n, t) => n + lvl(t), 0) < L) continue;
              plans.push({ card: c, tributes: set, score: atk(c) - 0.8 * set.reduce((n, t) => n + atk(t), 0) - 200 * k + bonus });
            }
          }
        }
      }
      plans.sort((a, b) => b.score - a.score);
      for (const plan of plans) {
        // Un'Offerta ha senso solo se l'Entità nuova è davvero più forte di quelle che offri.
        if (plan.tributes.length && atk(plan.card) < plan.tributes.reduce((n, t) => n + atk(t), 0) + 300) continue;
        const c = plan.card;
        // Coperta in Difesa solo se conviene e se la carta non ha un effetto quando entra in campo (da coperta non scatterebbe).
        const enterEffect = ['ELEM-002', 'ELEM-003', 'ELEM-004', 'ELEM-009', 'ELEM-012'].some((id) => has(c, id));
        const set = !enterEffect && atk(c) < strongestFoe && dfn(c) > atk(c);
        const action = { type: 'normalSummon', player: seat, uid: c.uid, set, tributes: plan.tributes.map((t) => t.uid) };
        if (!can(action)) return action;
      }
      return null;
    }

    function bestPositionChange(v, seat, can) {
      const foes = fieldMonsters(v, 1 - seat);
      const strongestFoe = Math.max(0, ...foes.filter((c) => c.faceUp && c.pos === 'atk').map(atk));
      for (const c of fieldMonsters(v, seat)) {
        if (c.zone !== 'monster' || c.pos !== 'def') continue;
        if (atk(c) <= strongestFoe || atk(c) < 1000) continue;
        const action = c.faceUp ? { type: 'changePos', player: seat, uid: c.uid } : { type: 'flipSummon', player: seat, uid: c.uid };
        if (!can(action)) return action;
      }
      return null;
    }

    // Copre le Fenditure e i Collassi automatici (servono a reagire nel turno avversario).
    function setTrapActions(v, seat, can) {
      for (const c of handCards(v, seat)) {
        const d = info(c);
        if (!d || !['Fenditura', 'Collasso'].includes(d.kind) || !isAuto(c)) continue;
        const action = { type: 'setST', player: seat, uid: c.uid };
        if (!can(action)) return [action];
      }
      return null;
    }

    function worthAttacking(v, seat, attacker) {
      const myAtk = atk(attacker);
      const free = fieldMonsters(v, 1 - seat).filter((c) => !c.blocked);
      if (!free.length) return true;
      const defenders = free.filter((c) => threat(c).pos === 'def');
      if (defenders.length) return myAtk > Math.min(...defenders.map((c) => threat(c).value));
      return myAtk > Math.max(...free.map((c) => threat(c).value));
    }

    function bestAttack(v, seat, can) {
      const attackers = fieldMonsters(v, seat)
        .filter((c) => c.zone === 'monster' && c.faceUp && c.pos === 'atk' && !c.attacked)
        .sort((a, b) => atk(b) - atk(a));
      for (const c of attackers) {
        if (!worthAttacking(v, seat, c)) continue;
        const action = { type: 'attack', player: seat, attacker: c.uid };
        if (!can(action)) return action;
      }
      // La Suprema sceglie il bersaglio: la Entità avversaria che riesce a distruggere senza rischi.
      const sup = v.players[seat].suprema ? v.cards[v.players[seat].suprema] : null;
      if (sup && sup.faceUp && sup.pos === 'atk' && !sup.attacked) {
        const target = fieldMonsters(v, 1 - seat).filter((c) => c.faceUp && threat(c).value < atk(sup)).sort((a, b) => atk(b) - atk(a))[0]
          || fieldMonsters(v, 1 - seat).find((c) => !c.faceUp);
        if (target) {
          const action = { type: 'attack', player: seat, attacker: sup.uid, target: target.uid };
          if (!can(action)) return action;
        }
      }
      return null;
    }

    function bestBlock(v, seat, options) {
      const attacker = v.cards[v.battle.attacker];
      const aAtk = atk(attacker);
      const lp = v.players[seat].lp;
      const mine = options.all.map((c) => v.cards[c.uid]);
      if (!options.canPass) {
        const survivors = mine.filter((c) => dfn(c) >= aAtk).sort((a, b) => dfn(a) - dfn(b));
        const pick = survivors[0] || mine.sort((a, b) => (atk(a) + dfn(a)) - (atk(b) + dfn(b)))[0];
        return { type: 'block', player: seat, blocker: pick.uid };
      }
      const winners = mine.filter((c) => (c.pos === 'atk' ? atk(c) > aAtk : dfn(c) > aAtk)).sort((a, b) => atk(a) - atk(b));
      if (winners.length) return { type: 'block', player: seat, blocker: winners[0].uid };
      if (aAtk >= lp && mine.length) {
        const pick = mine.slice().sort((a, b) => (info(a).kind === 'Token' ? -1 : 0) - (info(b).kind === 'Token' ? -1 : 0) || atk(a) - atk(b))[0];
        return { type: 'block', player: seat, blocker: pick.uid };
      }
      return { type: 'block', player: seat };
    }

    function worstCardInHand(v, seat) {
      const value = (c) => {
        const d = info(c);
        if (!d) return 0;
        if (d.kind === 'Suprema') return isAuto(c) ? 3000 : 400;
        if (d.kind === 'Entità') return 1000 + atk(c);
        return isAuto(c) ? 1500 : 100;      // Sigilli/Fenditure/Collassi: utili solo se la CPU li sa usare
      };
      return handCards(v, seat).slice().sort((a, b) => value(a) - value(b))[0];
    }

    // =========================================================================
    // PIANO
    // =========================================================================
    function plan(state, seat, opts) {
      const can = opts.can;
      const v = viewFor(state, seat);
      const seen = v.eventSeq || 0;
      const out = (actions) => ({ actions: actions || [], seen });
      if (v.phase === 'over') return out([]);
      if (v.phase === 'setup') return out(v.chooser === seat ? [{ type: 'chooseFirst', player: seat, first: 1 - seat }] : []);

      // 1. Effetti continui aggiornati
      const auras = auraActions(v, seat);
      if (auras.length) return { actions: auras, seen: opts.seen || 0 };

      // 2. Le proprie carte attivate (in attesa di risolversi)
      const pending = stCards(v, seat).find((c) => c.faceUp && info(c) && ['Sigillo', 'Fenditura', 'Collasso'].includes(info(c).kind));
      if (pending) return { actions: resolve(v, state, seat, pending), seen: opts.seen || 0 };

      // 3. Reazioni e inneschi: eventi successi dopo l'ultimo visto
      const fresh = (v.events || []).filter((e) => e.seq > (opts.seen || 0));
      if (fresh.length) {
        const trig = triggerActions(v, state, seat, fresh);
        if (trig.length) return out(trig);
      }

      // 4. Blocco, se ti stanno attaccando
      if (v.battle) {
        if (v.battle.defender !== seat) return out([]);
        return out([bestBlock(v, seat, opts.blockOptions(state, seat))]);
      }
      if (v.active !== seat) return out([]);

      // 5. Il proprio turno
      const next = { type: 'nextPhase', player: seat };
      switch (v.phase) {
        case 'prep':
          return out(prepActions(v, seat) || [next]);
        case 'main1': {
          const one = (a) => (a ? [a] : null);
          return out(supremaActions(v, seat) || spellActions(v, state, seat) || monsterEffectActions(v, seat)
            || one(bestPositionChange(v, seat, can)) || one(bestSummon(v, seat, can)) || setTrapActions(v, seat, can) || [next]);
        }
        case 'battle':
          return out([bestAttack(v, seat, can) || next]);
        case 'main2':
          return out(setTrapActions(v, seat, can) || [next]);
        case 'end': {
          const p = v.players[seat];
          const limit = Number.isInteger(p.handLimit) ? p.handLimit : 7;
          if (p.hand.length > limit) return out([{ type: 'move', player: seat, uid: worstCardInHand(v, seat).uid, to: 'gy' }]);
          return out([next]);
        }
        default:
          return out([next]);
      }
    }

    // Compatibilità: la prima azione del piano.
    function decide(state, seat, opts) {
      const p = plan(state, seat, opts);
      return p.actions[0] || null;
    }

    return { plan, decide, viewFor, resonance: (s, seat) => resonance(viewFor(s, seat), seat), LEVELS: { facile: 'Facile' } };
  }

  const api = { createCpu };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShatteredCPU = api;
})(typeof window !== 'undefined' ? window : globalThis);
