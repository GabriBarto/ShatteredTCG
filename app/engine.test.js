// Test del motore: node --test app/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createEngine } = require('./engine.js');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'), sandbox);
const data = sandbox.window.SHATTERED_DATA;
const E = createEngine(data);

const setup = (seed = 7) => E.newGame({ decks: ['eroi_baluardo', 'cattivi_ragnatela'], seed });
// Partita già iniziata: chi sceglie decide di iniziare lui.
const game = (seed = 7) => {
  const s = setup(seed);
  return E.apply(s, { type: 'chooseFirst', player: s.chooser, first: s.chooser });
};
const find = (s, pred) => Object.values(s.cards).find(pred);

// Mette in mano al giocatore una carta con l'id dato (dal mazzo, o già in mano).
function toHand(s, player, id) {
  const inHand = find(s, (c) => c.owner === player && c.id === id && c.zone === 'hand');
  if (inHand) return { s, uid: inHand.uid };
  const c = find(s, (c) => c.owner === player && c.id === id && c.zone === 'deck');
  assert.ok(c, `manca ${id} nel mazzo`);
  return { s: E.apply(s, { type: 'move', player, uid: c.uid, to: 'hand' }), uid: c.uid };
}
function goTo(s, phase) {
  while (s.phase !== phase) s = E.apply(s, { type: 'nextPhase', player: s.active });
  return s;
}
function nextTurn(s) {
  s = goTo(s, 'end');
  const p = s.players[s.active];
  while (p.hand.length > 7) {
    s = E.apply(s, { type: 'move', player: s.active, uid: s.players[s.active].hand[0], to: 'gy' });
    if (s.players[s.active].hand.length <= 7) break;
  }
  return E.apply(s, { type: 'nextPhase', player: s.active });
}

test('preparazione: 5 carte, Territorio, 6000 LP, niente pescata al primo turno', () => {
  const s = game();
  for (const p of s.players) {
    assert.strictEqual(p.hand.length, 5);
    assert.strictEqual(p.lp, 6000);
    assert.strictEqual(p.deck.length, 40);
  }
  assert.ok(E.territoryOf(s));
  assert.strictEqual(s.players.filter((p) => p.territory).length, 1);
  assert.strictEqual(s.territoryPool.length, 5);
  assert.strictEqual(s.turn, 1);
  assert.strictEqual(s.phase, 'draw');
  assert.strictEqual(s.players[s.active].hand.length, 5);
});

test('stesso seed, stessa partita', () => {
  assert.deepStrictEqual(game(42), game(42));
});

test('il secondo giocatore pesca al suo primo turno', () => {
  let s = game();
  const second = 1 - s.active;
  s = nextTurn(s);
  assert.strictEqual(s.active, second);
  assert.strictEqual(s.players[second].hand.length, 6);
});

test('un solo Schieramento per turno, livelli 1-4 senza Offerte', () => {
  let s = game();
  const p = s.active;
  const deckId = p === 0 ? 'EROE-002' : 'CATT-003';
  const otherId = p === 0 ? 'EROE-008' : 'CATT-008';
  let r = toHand(s, p, deckId); s = r.s; const a = r.uid;
  r = toHand(s, p, otherId); s = r.s; const b = r.uid;
  s = goTo(s, 'main1');
  s = E.apply(s, { type: 'normalSummon', player: p, uid: a });
  assert.strictEqual(s.cards[a].zone, 'monster');
  assert.match(E.check(s, { type: 'normalSummon', player: p, uid: b }), /già fatto/);
});

test('livello 5-6 vuole 1 Offerta, 7+ almeno 2 con somma sufficiente', () => {
  let s = game(3);
  const p = s.active;
  const ids = p === 0 ? { low: 'EROE-008', mid: 'EROE-004', high: 'EROE-013' } : { low: 'CATT-008', mid: 'CATT-009', high: 'CATT-011' };
  let r = toHand(s, p, ids.mid); s = r.s; const mid = r.uid;
  s = goTo(s, 'main1');
  assert.match(E.check(s, { type: 'normalSummon', player: p, uid: mid }), /esattamente 1 Offerta/);
  // Due Entità da offrire messe in campo via effetto.
  r = toHand(s, p, ids.low); s = r.s;
  s = E.apply(s, { type: 'specialSummon', player: p, uid: r.uid, slot: 0 });
  const t1 = r.uid;
  s = E.apply(s, { type: 'normalSummon', player: p, uid: mid, tributes: [t1] });
  assert.strictEqual(s.cards[t1].zone, 'gy');
  assert.strictEqual(s.cards[mid].zone, 'monster');
  // Livello 7 con una sola Offerta: errore.
  s = nextTurn(nextTurn(s));
  r = toHand(s, p, ids.high); s = r.s;
  s = goTo(s, 'main1');
  const msg = E.check(s, { type: 'normalSummon', player: p, uid: r.uid, tributes: [mid] });
  assert.match(msg, /almeno 2 Offerte/);
});

test('Suprema: zona dedicata, massimo 3 ingressi', () => {
  let s = game();
  const p = s.active;
  const supId = p === 0 ? 'EROE-001' : 'CATT-001';
  const r = toHand(s, p, supId); s = r.s;
  assert.match(E.check(s, { type: 'normalSummon', player: p, uid: r.uid }), /non può essere Schierata/);
  for (let i = 1; i <= 3; i++) {
    s = E.apply(s, { type: 'specialSummon', player: p, uid: r.uid });
    assert.strictEqual(s.players[p].supremaEntries, i);
    s = E.apply(s, { type: 'move', player: p, uid: r.uid, to: 'gy' });
  }
  assert.match(E.check(s, { type: 'specialSummon', player: p, uid: r.uid }), /3 volte/);
});

test('Fenditure: niente attivazione dalla mano né nello stesso turno in cui sono coperte', () => {
  let s = game();
  const p = s.active;
  const trapId = p === 0 ? 'EROE-019' : 'CATT-015';
  const r = toHand(s, p, trapId); s = r.s;
  s = goTo(s, 'main1');
  assert.match(E.check(s, { type: 'activate', player: p, uid: r.uid }), /vanno prima coperte/);
  s = E.apply(s, { type: 'setST', player: p, uid: r.uid });
  assert.match(E.check(s, { type: 'activate', player: p, uid: r.uid }), /turno successivo/);
  s = nextTurn(s);
  assert.strictEqual(E.check(s, { type: 'activate', player: p, uid: r.uid }), null);
});

// Prepara un campo: un attaccante del giocatore di turno al turno 2+.
function battleSetup(seed = 5) {
  let s = game(seed);
  s = nextTurn(s); // ora è il turno 2: si può attaccare
  const p = s.active, foe = 1 - p;
  const pick = (pl, ids) => ids.find((id) => find(s, (c) => c.owner === pl && c.id === id && c.zone === 'deck'));
  return { s, p, foe, pick };
}

test('attacco non bloccato: danno pieno', () => {
  let { s, p, foe } = battleSetup();
  const atkId = p === 0 ? 'EROE-009' : 'CATT-008'; // 1800 o 1900
  let r = toHand(s, p, atkId); s = r.s;
  s = E.apply(s, { type: 'specialSummon', player: p, uid: r.uid, slot: 0 });
  s = goTo(s, 'battle');
  s = E.apply(s, { type: 'attack', player: p, attacker: r.uid });
  // Anche senza Entità per bloccare, chi difende ha la sua finestra per rispondere.
  assert.deepStrictEqual(s.battle, { attacker: r.uid, defender: foe });
  assert.strictEqual(s.players[foe].lp, 6000);
  s = E.apply(s, { type: 'block', player: foe });
  const dmg = E.atkOf(s.cards[r.uid]);
  assert.strictEqual(s.players[foe].lp, 6000 - dmg);
  assert.match(E.check(s, { type: 'attack', player: p, attacker: r.uid }), /già attaccato/);
});

test('effetti per la CPU: eventi numerati, effetti continui, modifiche fino a fine turno, attacchi multipli', () => {
  let { s, p, foe } = battleSetup();
  const r = toHand(s, p, p === 0 ? 'EROE-009' : 'CATT-008'); s = r.s;
  s = E.apply(s, { type: 'specialSummon', player: p, uid: r.uid, slot: 0 });
  const enter = s.events[s.events.length - 1];
  assert.strictEqual(enter.type, 'enter');
  assert.strictEqual(enter.uid, r.uid);
  assert.strictEqual(enter.seq, s.eventSeq);
  const base = E.atkOf(s.cards[r.uid]);
  s = E.apply(s, { type: 'aura', player: p, uid: r.uid, atk: 300, extraAttacks: 1 });
  s = E.apply(s, { type: 'aura', player: p, uid: r.uid, atk: 300, extraAttacks: 1 });    // imposta, non somma
  assert.strictEqual(E.atkOf(s.cards[r.uid]), base + 300);
  s = E.apply(s, { type: 'stat', player: p, uid: r.uid, atk: -500, untilEndOfTurn: true });
  assert.strictEqual(E.atkOf(s.cards[r.uid]), base - 200);
  s = goTo(s, 'battle');
  s = E.apply(s, { type: 'attack', player: p, attacker: r.uid });
  s = E.apply(s, { type: 'block', player: foe });
  assert.strictEqual(E.check(s, { type: 'attack', player: p, attacker: r.uid }), null, 'il secondo attacco deve essere permesso');
  s = E.apply(s, { type: 'attack', player: p, attacker: r.uid });
  s = E.apply(s, { type: 'block', player: foe });
  assert.match(E.check(s, { type: 'attack', player: p, attacker: r.uid }), /già attaccato/);
  s = nextTurn(s);
  assert.strictEqual(E.atkOf(s.cards[r.uid]), base + 300, 'la modifica fino a fine turno è finita');
  s = E.apply(s, { type: 'announce', player: s.active, uid: r.uid, text: 'prova', key: 'k', scope: 'game' });
  assert.strictEqual(s.used[`p${s.active}|${s.cards[r.uid].id}|k`], s.turn);
});

test('le Entità in Difesa devono bloccare per prime', () => {
  let { s, p, foe } = battleSetup();
  const atkId = p === 0 ? 'EROE-011' : 'CATT-009';
  let r = toHand(s, p, atkId); s = r.s; const attacker = r.uid;
  s = E.apply(s, { type: 'specialSummon', player: p, uid: attacker, slot: 0 });
  const defIds = foe === 0 ? ['EROE-008', 'EROE-009'] : ['CATT-008', 'CATT-002'];
  r = toHand(s, foe, defIds[0]); s = r.s; const wall = r.uid;
  s = E.apply(s, { type: 'specialSummon', player: foe, uid: wall, slot: 0, pos: 'def' });
  r = toHand(s, foe, defIds[1]); s = r.s; const runner = r.uid;
  s = E.apply(s, { type: 'specialSummon', player: foe, uid: runner, slot: 1, pos: 'atk' });
  s = goTo(s, 'battle');
  s = E.apply(s, { type: 'attack', player: p, attacker });
  assert.ok(s.battle);
  assert.match(E.check(s, { type: 'block', player: foe, blocker: null }), /devi bloccare/);
  assert.match(E.check(s, { type: 'block', player: foe, blocker: runner }), /Difesa/);
  assert.match(E.check(s, { type: 'block', player: p, blocker: wall }), /giocatore attaccato/);
  s = E.apply(s, { type: 'block', player: foe, blocker: wall });
  assert.strictEqual(s.battle, null);
  assert.ok(s.cards[wall] === undefined || s.cards[wall].blocked || s.cards[wall].zone === 'gy');
});

test('calcolo danni ATK contro ATK e immunità della Suprema', () => {
  let { s, p, foe } = battleSetup(9);
  const supId = p === 0 ? 'EROE-001' : 'CATT-001';
  let r = toHand(s, p, supId); s = r.s; const sup = r.uid;
  s = E.apply(s, { type: 'specialSummon', player: p, uid: sup });
  // Un'Entità avversaria potentissima grazie a una modifica manuale.
  const foeId = foe === 0 ? 'EROE-014' : 'CATT-012';
  r = toHand(s, foe, foeId); s = r.s; const big = r.uid;
  s = E.apply(s, { type: 'specialSummon', player: foe, uid: big, slot: 2 });
  s = E.apply(s, { type: 'stat', player: foe, uid: big, atk: 1000 });
  s = goTo(s, 'battle');
  assert.match(E.check(s, { type: 'attack', player: p, attacker: sup }), /non può attaccare direttamente/);
  const before = s.players[p].lp;
  s = E.apply(s, { type: 'attack', player: p, attacker: sup, target: big });
  const diff = E.atkOf(s.cards[big]) - E.atkOf(s.cards[sup]);
  assert.ok(diff > 0);
  assert.strictEqual(s.players[p].lp, before - diff, 'il danno arriva comunque al giocatore');
  assert.strictEqual(s.cards[sup].zone, 'suprema', 'la Suprema non muore in battaglia');
});

test('limite di mano a fine turno', () => {
  let s = game();
  const p = s.active;
  for (let i = 0; i < 3; i++) s = E.apply(s, { type: 'draw', player: p });
  s = goTo(s, 'end');
  assert.match(E.check(s, { type: 'nextPhase', player: p }), /scartane/);
});

test('limite di mano modificabile, controllato solo a fine turno', () => {
  let s = game();
  const p = s.active;
  assert.strictEqual(s.players[p].handLimit, 7);
  s = E.apply(s, { type: 'handLimit', player: p, target: p, value: 5 });
  assert.strictEqual(s.players[p].hand.length, 5);
  s = E.apply(s, { type: 'draw', player: p }); // 6 carte: si può continuare a giocare
  s = goTo(s, 'end');
  assert.match(E.check(s, { type: 'nextPhase', player: p }), /fino ad averne 5/);
  s = E.apply(s, { type: 'move', player: p, uid: s.players[p].hand[0], to: 'gy' });
  assert.strictEqual(E.check(s, { type: 'nextPhase', player: p }), null);
  assert.match(E.check(s, { type: 'handLimit', player: p, value: -1 }), /tra 0 e 20/);
});

test('partite salvate prima del limite modificabile: vale 7', () => {
  let s = game();
  delete s.players[s.active].handLimit;
  for (let i = 0; i < 3; i++) s = E.apply(s, { type: 'draw', player: s.active });
  s = goTo(s, 'end');
  assert.match(E.check(s, { type: 'nextPhase', player: s.active }), /fino ad averne 7/);
});

test('Territorio unico: estratto dai 6, l\'avversario di chi l\'ha portato sceglie chi inizia', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = setup(seed);
    const t = s.cards[E.territoryOf(s)];
    const ids = [t.id, ...s.territoryPool.map((x) => x.id)].sort();
    const decks = [...data.decks.eroi_baluardo.territories, ...data.decks.cattivi_ragnatela.territories].sort();
    assert.deepStrictEqual(ids, decks);
    assert.strictEqual(t.owner, 1 - s.chooser);
    assert.strictEqual(s.phase, 'setup');
    assert.strictEqual(s.active, s.chooser);
    assert.strictEqual(s.turn, 0);
  }
});

test('scelta di chi inizia: solo chi sceglie, una volta; prima non si gioca', () => {
  let s = setup();
  const chooser = s.chooser;
  assert.match(E.check(s, { type: 'nextPhase', player: chooser }), /scegliere chi inizia/);
  assert.match(E.check(s, { type: 'chooseFirst', player: 1 - chooser, first: 0 }), /sceglie/i);
  s = E.apply(s, { type: 'chooseFirst', player: chooser, first: 1 - chooser });
  assert.strictEqual(s.active, 1 - chooser);
  assert.strictEqual(s.first, 1 - chooser);
  assert.strictEqual(s.turn, 1);
  assert.strictEqual(s.phase, 'draw');
  assert.strictEqual(s.players[s.active].hand.length, 5);
  assert.match(E.check(s, { type: 'chooseFirst', player: chooser, first: chooser }), /già iniziata/);
});

test('cambia Territorio con uno a lato del campo; quello vecchio va a lato', () => {
  let s = game();
  const oldCard = s.cards[E.territoryOf(s)];
  const next = s.territoryPool[0];
  s = E.apply(s, { type: 'changeTerritory', player: s.active, territoryId: next.id });
  const now = s.cards[E.territoryOf(s)];
  assert.strictEqual(now.id, next.id);
  assert.strictEqual(now.owner, next.owner);
  assert.strictEqual(now.zone, 'territory');
  assert.ok(now.faceUp);
  assert.strictEqual(s.territoryPool.length, 5);
  assert.ok(s.territoryPool.some((t) => t.id === oldCard.id && t.owner === oldCard.owner));
  assert.strictEqual(Object.values(s.cards).filter((c) => c.zone === 'territory').length, 1);
  assert.match(E.check(s, { type: 'changeTerritory', player: s.active, territoryId: 'EROE-001' }), /a lato del campo/);
});

test('Fine turno in un\'unica azione; bloccato dal limite di mano senza cambiare lo stato', () => {
  let s = game();
  const p = s.active;
  s = E.apply(s, { type: 'endTurn', player: p });
  assert.strictEqual(s.active, 1 - p);
  assert.strictEqual(s.turn, 2);
  assert.strictEqual(s.phase, 'draw');
  assert.match(E.check(s, { type: 'endTurn', player: p }), /Non è il tuo turno/);
  const q = s.active;
  for (let i = 0; i < 3; i++) s = E.apply(s, { type: 'draw', player: q });
  assert.match(E.check(s, { type: 'endTurn', player: q }), /scartane/);
});

test('mazzo vuoto: chi deve pescare perde', () => {
  let s = game();
  const second = 1 - s.active;
  for (const uid of s.players[second].deck.slice()) s = E.apply(s, { type: 'move', player: second, uid, to: 'exile' });
  s = nextTurn(s);
  assert.strictEqual(s.phase, 'over');
  assert.strictEqual(s.winner, 1 - second);
});

test('punti vita a 0: vittoria', () => {
  let s = game();
  s = E.apply(s, { type: 'lp', player: 0, target: 1, delta: -6000 });
  assert.strictEqual(s.winner, 0);
});

test('l\'attaccante che lascia il campo prima del blocco annulla l\'attacco', () => {
  let { s, p, foe } = battleSetup();
  const atkId = p === 0 ? 'EROE-009' : 'CATT-008';
  const r = toHand(s, p, atkId); s = r.s;
  s = E.apply(s, { type: 'specialSummon', player: p, uid: r.uid, slot: 0 });
  s = goTo(s, 'battle');
  s = E.apply(s, { type: 'attack', player: p, attacker: r.uid });
  s = E.apply(s, { type: 'move', player: foe, uid: r.uid, to: 'hand' });   // es. Fenditura che rimanda in mano
  assert.strictEqual(s.battle, null);
  assert.match(E.check(s, { type: 'block', player: foe }), /Non c'è nessun attacco/);
  assert.strictEqual(s.players[foe].lp, 6000);
  s = E.apply(s, { type: 'nextPhase', player: p });                          // la battaglia non resta bloccata
  assert.strictEqual(s.phase, 'main2');
});

test('un Token attaccante distrutto prima del blocco non manda in crash la battaglia', () => {
  let { s, p, foe } = battleSetup();
  s = goTo(s, 'battle');
  s = E.apply(s, { type: 'token', player: p, tokenId: p === 0 ? 'EROE-TK1' : 'CATT-TK1', slot: 0, pos: 'atk' });
  const uid = s.players[p].monsters[0];
  s = E.apply(s, { type: 'attack', player: p, attacker: uid });
  s = E.apply(s, { type: 'move', player: foe, uid, to: 'gy' });
  assert.strictEqual(s.cards[uid], undefined);
  assert.strictEqual(s.battle, null);
  assert.strictEqual(s.players[foe].lp, 6000);
});

test('i Token spariscono quando lasciano il campo', () => {
  let s = game();
  const p = s.active;
  const tokenId = p === 0 ? 'EROE-TK1' : 'CATT-TK1';
  s = E.apply(s, { type: 'token', player: p, tokenId, slot: 4 });
  const uid = s.players[p].monsters[4];
  s = E.apply(s, { type: 'move', player: p, uid, to: 'gy' });
  assert.strictEqual(s.cards[uid], undefined);
  assert.strictEqual(s.players[p].gy.includes(uid), false);
});

test('vista dell\'ospite online: niente mano, Mazzo coperto e seme dell\'avversario', () => {
  let s = game(11);
  const host = 0, guest = 1;
  // l'host posiziona un'Entità coperta: né la carta né l'evento devono dire quale è
  while (s.active !== host) s = nextTurn(s);
  s = goTo(s, 'main1');
  const u = s.players[host].hand.find((x) => E.cardDef(s, x).kind === 'Entità' && (E.cardDef(s, x).level || 0) <= 4);
  assert.ok(u, 'serve un\'Entità di livello basso in mano');
  s = E.apply(s, { type: 'normalSummon', player: host, uid: u, set: true });
  const v = E.viewFor(s, guest, { ownDeck: true });
  assert.strictEqual(v.rng, null);
  for (const x of v.players[host].hand) assert.strictEqual(v.cards[x].id, null, 'mano dell\'host visibile');
  for (const x of v.players[host].deck) assert.strictEqual(v.cards[x].id, null, 'Mazzo dell\'host visibile');
  assert.strictEqual(v.cards[u].id, null, 'Entità coperta visibile');
  assert.ok(v.events.filter((e) => e.uid === u).every((e) => e.id === null), 'l\'evento rivela la carta coperta');
  for (const x of v.players[guest].hand) assert.ok(v.cards[x].id, 'la propria mano deve restare visibile');
  for (const x of v.players[guest].deck) assert.ok(v.cards[x].id, 'il contenuto del proprio Mazzo serve agli effetti');
  const n = (x) => Number(x.slice(1));
  assert.deepStrictEqual(v.players[guest].deck.map(n), v.players[guest].deck.map(n).sort((a, b) => a - b), 'l\'ordine di pescata non deve trapelare');
  // senza ownDeck (la CPU) il proprio Mazzo resta coperto
  const cpuView = E.viewFor(s, guest);
  for (const x of cpuView.players[guest].deck) assert.strictEqual(cpuView.cards[x].id, null);
});

test('gli uid non rivelano la carta (non seguono la lista del mazzo)', () => {
  // con uid in ordine di lista, la stessa carta avrebbe sempre lo stesso uid: qui deve cambiare tra i semi
  const ids = new Set();
  for (let seed = 1; seed <= 12; seed++) ids.add(setup(seed).cards.c1.id + '|' + setup(seed).cards.c1.owner);
  assert.ok(ids.size > 3, `c1 è quasi sempre la stessa carta: ${[...ids].join(', ')}`);
});
