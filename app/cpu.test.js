// Test della CPU: node --test app/cpu.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createEngine } = require('./engine.js');
const { createCpu } = require('./cpu.js');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'), sandbox);
const data = JSON.parse(JSON.stringify(sandbox.window.SHATTERED_DATA));
const E = createEngine(data);
const CPU = createCpu(data);
const opts = (s, seen = 0) => ({ can: (a) => E.check(s, a), blockOptions: E.blockOptions, seen });

// Fa giocare la CPU da entrambi i lati, come fa il tavolo: piani di azioni eseguiti in ordine.
function playOut(decks, seed, maxSteps = 6000) {
  let s = E.newGame({ decks, names: ['CPU A', 'CPU B'], seed });
  const seen = [0, 0];
  let queue = [];
  const rejected = [];
  const effects = new Set();
  let steps = 0;
  while (s.phase !== 'over' && steps < maxSteps) {
    if (!queue.length) {
      for (const seat of [0, 1]) {
        const p = CPU.plan(s, seat, opts(s, seen[seat]));
        seen[seat] = p.seen;
        if (p.actions.length) { queue = p.actions.slice(); break; }
      }
      assert.ok(queue.length, `la CPU non sa cosa fare (turno ${s.turn}, fase ${s.phase})`);
    }
    const a = queue.shift();
    const why = E.check(s, a);
    if (why) { rejected.push(`${a.type}: ${why}`); queue = []; steps += 1; continue; }
    if (a.type === 'announce') effects.add(data.cards[s.cards[a.uid].id].name);
    s = E.apply(s, a);
    steps += 1;
  }
  return { s, steps, rejected, effects };
}

const PAIRS = [['eroi_baluardo', 'cattivi_ragnatela'], ['elementali_convergenza', 'eroi_baluardo'], ['cattivi_ragnatela', 'elementali_convergenza'], ['elementali_convergenza', 'elementali_convergenza']];

test('CPU contro CPU: le partite arrivano alla fine, quasi senza mosse rifiutate', () => {
  const allRejected = [];
  for (const decks of PAIRS) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { s, rejected } = playOut(decks, seed);
      assert.strictEqual(s.phase, 'over', `${decks.join(' vs ')} seme ${seed}: partita non finita (turno ${s.turn})`);
      allRejected.push(...rejected);
    }
  }
  assert.deepStrictEqual(allRejected, [], 'mosse rifiutate dal motore');
});

test('con gli Elementali la CPU usa davvero i suoi effetti', () => {
  const used = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const e of playOut(['elementali_convergenza', 'eroi_baluardo'], seed).effects) used.add(e);
  }
  for (const name of ['Salamandra di Brace', 'Ondina delle Maree']) assert.ok(used.has(name), `${name} mai usata`);
  assert.ok(used.size >= 8, `pochi effetti usati: ${[...used].join(', ')}`);
});

test('la CPU non vede le carte nascoste', () => {
  let s = E.newGame({ decks: ['eroi_baluardo', 'cattivi_ragnatela'], seed: 3 });
  s = E.apply(s, { type: 'chooseFirst', player: s.chooser, first: 0 });
  const v = CPU.viewFor(s, 1);
  for (const u of v.players[0].hand) assert.strictEqual(v.cards[u].id, null, 'mano avversaria visibile');
  for (const u of v.players[0].deck) assert.strictEqual(v.cards[u].id, null, 'mazzo avversario visibile');
  for (const u of v.players[1].deck) assert.strictEqual(v.cards[u].id, null, 'ordine del proprio mazzo visibile');
  for (const u of v.players[1].hand) assert.ok(v.cards[u].id, 'la propria mano deve essere visibile');
  assert.strictEqual(v.rng, null);
});

test('le carte coperte avversarie restano anonime, le proprie no', () => {
  let s = E.newGame({ decks: ['eroi_baluardo', 'cattivi_ragnatela'], seed: 9 });
  s = E.apply(s, { type: 'chooseFirst', player: s.chooser, first: 0 });
  s = E.apply(s, { type: 'nextPhase', player: 0 });
  s = E.apply(s, { type: 'nextPhase', player: 0 });
  const uid = s.players[0].hand.find((u) => data.cards[s.cards[u].id].kind === 'Entità' && (data.cards[s.cards[u].id].level || 0) <= 4);
  s = E.apply(s, { type: 'normalSummon', player: 0, uid, set: true });
  assert.strictEqual(CPU.viewFor(s, 1).cards[uid].id, null);
  assert.ok(CPU.viewFor(s, 0).cards[uid].id);
});

test('quando deve scegliere chi inizia, la CPU lascia iniziare l\'avversario', () => {
  const s = E.newGame({ decks: ['eroi_baluardo', 'cattivi_ragnatela'], seed: 5 });
  assert.deepStrictEqual(CPU.decide(s, s.chooser, opts(s)), { type: 'chooseFirst', player: s.chooser, first: 1 - s.chooser });
  assert.strictEqual(CPU.decide(s, 1 - s.chooser, opts(s)), null);
});

test('una carta con il testo cambiato perde l\'effetto automatico', () => {
  const changed = JSON.parse(JSON.stringify(data));
  changed.cards['ELEM-002'].auto = false;                   // come fa l'esportazione se il testo non torna
  const cpu2 = createCpu(changed);
  const E2 = createEngine(changed);
  let s = E2.newGame({ decks: ['elementali_convergenza', 'eroi_baluardo'], seed: 2 });
  s = E2.apply(s, { type: 'chooseFirst', player: s.chooser, first: 0 });
  const r = Object.values(s.cards).find((c) => c.owner === 0 && c.id === 'ELEM-002');
  s = E2.apply(s, { type: 'specialSummon', player: 0, uid: r.uid });
  const p = cpu2.plan(s, 0, { can: (a) => E2.check(s, a), blockOptions: E2.blockOptions, seen: 0 });
  assert.ok(!p.actions.some((a) => a.type === 'announce' && a.uid === r.uid), 'la Salamandra non deve usare l\'effetto');
});

test('la CPU non offre Entità per Schierarne una che non è più forte', () => {
  for (const decks of PAIRS.slice(0, 2)) {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = E.newGame({ decks, seed });
      const seen = [0, 0];
      let queue = [];
      let steps = 0;
      while (s.phase !== 'over' && steps < 6000) {
        if (!queue.length) {
          for (const seat of [0, 1]) { const p = CPU.plan(s, seat, opts(s, seen[seat])); seen[seat] = p.seen; if (p.actions.length) { queue = p.actions.slice(); break; } }
        }
        const action = queue.shift();
        if (action.type === 'normalSummon' && action.tributes.length) {
          const atkOf = (u) => E.atkOf(s.cards[u]);
          const offered = action.tributes.reduce((n, u) => n + atkOf(u), 0);
          assert.ok(atkOf(action.uid) >= offered + 300, `Offerta inutile: ${data.cards[s.cards[action.uid].id].name}`);
        }
        if (E.check(s, action)) { queue = []; } else s = E.apply(s, action);
        steps += 1;
      }
    }
  }
});
