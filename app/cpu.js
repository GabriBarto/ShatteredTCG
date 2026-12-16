/* ShatteredTCG — giocatore CPU.
 *
 * Onestà: la CPU decide guardando solo una COPIA del tavolo in cui le carte che un giocatore
 * vero non vedrebbe (la mano e il mazzo dell'avversario, le sue carte coperte, l'ordine del
 * proprio mazzo) hanno perso il nome. Il motore serve solo a sapere se una mossa è permessa,
 * e la legalità di una mossa non rivela niente di nascosto.
 *
 * Livello "facile": regole fisse e sensate. Gli effetti delle carte non sono ancora
 * automatici: la CPU gioca le sue Entità solo con ATK e DEF.
 *
 * decide(state, seat, { can }) restituisce UNA azione per il motore, oppure null se in
 * questo momento non tocca alla CPU (es. sta aspettando il tuo blocco).
 */
(function (root) {
  'use strict';

  const FIELD = ['monster', 'suprema', 'st', 'territory'];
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

    const info = (c) => (c && c.id ? db[c.id] : null);
    const atk = (c) => (info(c) ? Math.max(0, (info(c).atk || 0) + (c.atkMod || 0)) : null);
    const dfn = (c) => (info(c) ? Math.max(0, (info(c).def || 0) + (c.defMod || 0)) : null);
    const lvl = (c) => (info(c) ? info(c).level || 0 : 0);

    function fieldMonsters(v, player) {
      const p = v.players[player];
      const list = p.monsters.filter(Boolean).map((u) => v.cards[u]);
      if (p.suprema) list.push(v.cards[p.suprema]);
      return list;
    }
    const handCards = (v, player) => v.players[player].hand.map((u) => v.cards[u]);

    // Il valore che un'Entità avversaria oppone se blocca (o la stima, se è coperta).
    function threat(c) {
      if (!c.faceUp) return { pos: 'def', value: UNKNOWN_DEF };
      return { pos: c.pos, value: c.pos === 'atk' ? atk(c) : dfn(c) };
    }

    // ---------- Schieramento ----------
    function combos(list, k) {
      if (k === 0) return [[]];
      const out = [];
      list.forEach((x, i) => combos(list.slice(i + 1), k - 1).forEach((rest) => out.push([x, ...rest])));
      return out;
    }

    function bestSummon(v, seat, can) {
      const mine = fieldMonsters(v, seat).filter((c) => c.zone === 'monster');
      const foes = fieldMonsters(v, 1 - seat);
      const strongestFoe = Math.max(0, ...foes.filter((c) => c.faceUp && c.pos === 'atk').map(atk));
      const plans = [];
      for (const c of handCards(v, seat)) {
        const d = info(c);
        if (!d || d.kind !== 'Entità') continue;
        const L = d.level || 0;
        if (L <= 4) {
          plans.push({ card: c, tributes: [], score: atk(c) });
        } else if (L <= 6) {
          for (const t of mine) plans.push({ card: c, tributes: [t], score: atk(c) - 0.8 * atk(t) - 200 });
        } else {
          for (const k of [2, 3]) {
            for (const set of combos(mine, k)) {
              if (set.reduce((n, t) => n + lvl(t), 0) < L) continue;
              plans.push({ card: c, tributes: set, score: atk(c) - 0.8 * set.reduce((n, t) => n + atk(t), 0) - 200 * k });
            }
          }
        }
      }
      plans.sort((a, b) => b.score - a.score);
      for (const plan of plans) {
        // Un'Offerta ha senso solo se l'Entità nuova è davvero più forte di quelle che offri.
        if (plan.tributes.length && atk(plan.card) < plan.tributes.reduce((n, t) => n + atk(t), 0) + 300) continue;
        const c = plan.card;
        // In Attacco se regge il confronto, altrimenti coperta in Difesa se la DEF è migliore.
        const set = atk(c) < strongestFoe && dfn(c) > atk(c);
        const action = { type: 'normalSummon', player: seat, uid: c.uid, set, tributes: plan.tributes.map((t) => t.uid) };
        if (!can(action)) return action;
      }
      return null;
    }

    // Un'Entità in Difesa ma ormai più forte di tutto: passa in Attacco.
    function bestPositionChange(v, seat, can) {
      const foes = fieldMonsters(v, 1 - seat);
      const strongestFoe = Math.max(0, ...foes.filter((c) => c.faceUp && c.pos === 'atk').map(atk));
      for (const c of fieldMonsters(v, seat)) {
        if (c.zone !== 'monster' || c.pos !== 'def') continue;
        if (atk(c) <= strongestFoe) continue;
        const action = c.faceUp ? { type: 'changePos', player: seat, uid: c.uid } : { type: 'flipSummon', player: seat, uid: c.uid };
        if (!can(action)) return action;
      }
      return null;
    }

    // ---------- Battaglia ----------
    function worthAttacking(v, seat, attacker) {
      const myAtk = atk(attacker);
      const free = fieldMonsters(v, 1 - seat).filter((c) => !c.blocked);
      if (!free.length) return true;                             // nessuno può bloccare: danno diretto
      const defenders = free.filter((c) => threat(c).pos === 'def');
      if (defenders.length) {
        // Chi è in Difesa deve bloccare per primo, e in Difesa non può distruggere chi attacca:
        // si attacca se si supera almeno la DEF più bassa (meglio non prendere danni di rimbalzo).
        return myAtk > Math.min(...defenders.map((c) => threat(c).value));
      }
      // Solo Entità in Attacco: si attacca se nessuna può distruggere l'attaccante.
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
      return null;
    }

    // ---------- Blocco (nel turno dell'avversario) ----------
    function bestBlock(v, seat, options) {
      const attacker = v.cards[v.battle.attacker];
      const aAtk = atk(attacker);
      const lp = v.players[seat].lp;
      const mine = options.all.map((c) => v.cards[c.uid]);
      if (!options.canPass) {
        // Obbligati a bloccare con un'Entità in Difesa: meglio una che resiste, altrimenti la meno preziosa.
        const survivors = mine.filter((c) => dfn(c) >= aAtk).sort((a, b) => dfn(a) - dfn(b));
        const pick = survivors[0] || mine.sort((a, b) => (atk(a) + dfn(a)) - (atk(b) + dfn(b)))[0];
        return { type: 'block', player: seat, blocker: pick.uid };
      }
      // Blocco che distrugge l'attaccante e salva l'Entità.
      const winners = mine.filter((c) => (c.pos === 'atk' ? atk(c) > aAtk : dfn(c) > aAtk))
        .sort((a, b) => atk(a) - atk(b));
      if (winners.length) return { type: 'block', player: seat, blocker: winners[0].uid };
      // Il danno sarebbe letale: si sacrifica l'Entità meno preziosa.
      if (aAtk >= lp && mine.length) {
        const pick = mine.slice().sort((a, b) => (info(a).kind === 'Token' ? -1 : 0) - (info(b).kind === 'Token' ? -1 : 0) || atk(a) - atk(b))[0];
        return { type: 'block', player: seat, blocker: pick.uid };
      }
      return { type: 'block', player: seat };     // niente blocco: si prende il danno
    }

    // ---------- Fine turno: scarti ----------
    function worstCardInHand(v, seat) {
      const hand = handCards(v, seat);
      const value = (c) => {
        const d = info(c);
        if (!d) return 0;
        if (d.kind === 'Entità') return 1000 + atk(c);
        if (d.kind === 'Suprema') return 500;    // senza effetti automatici non si può ancora Richiamare
        return 100;                             // Sigilli, Fenditure, Collassi: per ora non li usa
      };
      return hand.slice().sort((a, b) => value(a) - value(b))[0];
    }

    // ---------- la decisione ----------
    function decide(state, seat, opts) {
      const can = opts.can;                     // can(azione) -> null se è permessa, altrimenti il motivo
      const v = viewFor(state, seat);
      if (v.phase === 'over') return null;
      if (v.phase === 'setup') {
        // Chi inizia non pesca e non attacca: la CPU preferisce lasciar iniziare l'avversario.
        return v.chooser === seat ? { type: 'chooseFirst', player: seat, first: 1 - seat } : null;
      }
      if (v.battle) {
        if (v.battle.defender !== seat) return null;   // aspetta che l'avversario scelga il blocco
        return bestBlock(v, seat, opts.blockOptions(state, seat));
      }
      if (v.active !== seat) return null;
      const next = { type: 'nextPhase', player: seat };
      switch (v.phase) {
        case 'main1':
          return bestPositionChange(v, seat, can) || bestSummon(v, seat, can) || next;
        case 'battle':
          return bestAttack(v, seat, can) || next;
        case 'end': {
          const p = v.players[seat];
          const limit = Number.isInteger(p.handLimit) ? p.handLimit : 7;
          if (p.hand.length > limit) return { type: 'move', player: seat, uid: worstCardInHand(v, seat).uid, to: 'gy' };
          return next;
        }
        default:
          return next;                          // Pescata, Preparazione, Principale 2
      }
    }

    return { decide, viewFor, LEVELS: { facile: 'Facile' } };
  }

  const api = { createCpu };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShatteredCPU = api;
})(typeof window !== 'undefined' ? window : globalThis);
