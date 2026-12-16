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
const opts = (s) => ({ can: (a) => E.check(s, a), blockOptions: E.blockOptions });

// Fa giocare la CPU da entrambi i lati finché la partita finisce (o fino a un limite di sicurezza).
function playOut(decks, seed, maxSteps = 4000) {
  let s = E.newGame({ decks, names: ['CPU A', 'CPU B'], seed });
  let steps = 0;
  while (s.phase !== 'over' && steps < maxSteps) {
    let action = null;
    for (const seat of [0, 1]) {
      action = CPU.decide(s, seat, opts(s));
      if (action) break;
    }
    assert.ok(action, `la CPU non sa cosa fare (turno ${s.turn}, fase ${s.phase})`);
    s = E.apply(s, action);            // se la mossa non è permessa, il motore lancia un errore e il test fallisce
    steps += 1;
  }
  return { s, steps };
}

test('CPU contro CPU: le partite arrivano alla fine senza mosse illegali', () => {
  const pairs = [['eroi_baluardo', 'cattivi_ragnatela'], ['elementali_convergenza', 'eroi_baluardo'], ['cattivi_ragnatela', 'elementali_convergenza']];
  for (const decks of pairs) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { s } = playOut(decks, seed);
      assert.strictEqual(s.phase, 'over', `${decks.join(' vs ')} seme ${seed}: partita non finita (turno ${s.turn})`);
      assert.ok(s.winner === 0 || s.winner === 1);
    }
  }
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
  s = E.apply(s, { type: 'nextPhase', player: 0 });                 // Principale 1
  const uid = s.players[0].hand.find((u) => data.cards[s.cards[u].id].kind === 'Entità' && (data.cards[s.cards[u].id].level || 0) <= 4);
  s = E.apply(s, { type: 'normalSummon', player: 0, uid, set: true });
  assert.strictEqual(CPU.viewFor(s, 1).cards[uid].id, null);
  assert.ok(CPU.viewFor(s, 0).cards[uid].id);
});

test('quando deve scegliere chi inizia, la CPU lascia iniziare l\'avversario', () => {
  const s = E.newGame({ decks: ['eroi_baluardo', 'cattivi_ragnatela'], seed: 5 });
  const a = CPU.decide(s, s.chooser, opts(s));
  assert.deepStrictEqual(a, { type: 'chooseFirst', player: s.chooser, first: 1 - s.chooser });
  assert.strictEqual(CPU.decide(s, 1 - s.chooser, opts(s)), null);
});

test('la CPU non offre Entità per Schierarne una che non è più forte', () => {
  const pairs = [['eroi_baluardo', 'cattivi_ragnatela'], ['elementali_convergenza', 'eroi_baluardo']];
  for (const decks of pairs) {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let s = E.newGame({ decks, seed });
      let steps = 0;
      while (s.phase !== 'over' && steps < 4000) {
        let action = null;
        for (const seat of [0, 1]) { action = CPU.decide(s, seat, opts(s)); if (action) break; }
        if (action.type === 'normalSummon' && action.tributes.length) {
          const atkOf = (u) => E.atkOf(s.cards[u]);
          const offered = action.tributes.reduce((n, u) => n + atkOf(u), 0);
          assert.ok(atkOf(action.uid) >= offered + 300, `Offerta inutile: ${data.cards[s.cards[action.uid].id].name}`);
        }
        s = E.apply(s, action);
        steps += 1;
      }
    }
  }
});
