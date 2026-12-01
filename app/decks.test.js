// Test del modulo mazzi: node --test app/decks.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const D = require('./decks.js');

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'), sandbox);
const { cards, decks } = JSON.parse(JSON.stringify(sandbox.window.SHATTERED_DATA));
const deckDir = path.join(__dirname, '..', 'decks');
// Per i Token conta solo quali tipi ci sono (nell'app servono per i pulsanti "+ Token").
const sortDeck = (d) => ({ main: [...d.main].sort(), territories: [...d.territories].sort(), tokens: [...new Set(d.tokens)].sort() });

test('i mazzi di prova sono validi', () => {
  for (const [key, deck] of Object.entries(decks)) {
    assert.deepStrictEqual(D.validate(deck, cards).errors, [], key);
  }
});

test('i file .txt si leggono e corrispondono a data.js', () => {
  for (const file of fs.readdirSync(deckDir).filter((f) => f.endsWith('.txt'))) {
    const { deck, problems } = D.parseTxt(fs.readFileSync(path.join(deckDir, file), 'utf8'), cards);
    assert.deepStrictEqual(problems, [], file);
    assert.deepStrictEqual(sortDeck(deck), sortDeck(decks[file.replace('.txt', '')]), file);
    assert.match(deck.name, /^Mazzo/);
  }
});

test('esporta e rileggi: stesso mazzo', () => {
  const original = { ...decks.eroi_baluardo, name: 'Prova' };
  const { deck, problems } = D.parseTxt(D.toTxt(original, cards), cards);
  assert.deepStrictEqual(problems, []);
  assert.deepStrictEqual(sortDeck(deck), sortDeck(original));
  assert.strictEqual(deck.name, 'Prova');
});

test('errori di costruzione', () => {
  const base = decks.eroi_baluardo;
  const errs = (patch) => D.validate({ ...base, ...patch }, cards).errors.join(' | ');
  assert.match(errs({ main: base.main.slice(0, 40) }), /almeno 45/);
  assert.match(errs({ main: [...base.main, 'EROE-002'] }), /Scudiero dell'Alba: 4 copie/);
  assert.match(errs({ main: [...base.main, 'CATT-001'] }), /una sola Creatura Suprema/);
  assert.match(errs({ main: [...base.main, 'EROE-001'] }), /3 copie \(massimo 2 per la Suprema\)/);
  assert.match(errs({ main: [...base.main, 'CATT-022', 'ELEM-022'] }), /3 carte Contro diverse/);
  assert.match(errs({ territories: base.territories.slice(0, 2) }), /3 Territori/);
  assert.match(errs({ territories: [base.territories[0], base.territories[0], base.territories[1]] }), /diversi/);
  assert.match(errs({ main: [...base.main, 'EROE-T01'] }), /non va nel mazzo principale/);
  assert.match(errs({ main: [...base.main, 'NON-ESISTE'] }), /sconosciuta/);
});

test('avvisi utili ma non bloccanti', () => {
  const noSup = { ...decks.eroi_baluardo, main: decks.eroi_baluardo.main.filter((id) => id !== 'EROE-001').concat(['EROE-007', 'EROE-013']) };
  const r = D.validate(noSup, cards);
  assert.deepStrictEqual(r.errors, []);
  assert.match(r.warnings.join(' '), /esploratore libero/);
});

test('mazzi personali salvati: solo quelli validi diventano giocabili', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  D.saveCustom(storage, {
    buono: { ...decks.cattivi_ragnatela, name: 'Buono' },
    rotto: { name: 'Rotto', main: [], territories: [], tokens: [] },
  });
  const playable = D.playableCustom(storage, cards);
  assert.deepStrictEqual(Object.keys(playable), ['custom:buono']);
  assert.match(playable['custom:buono'].name, /Buono/);
});
