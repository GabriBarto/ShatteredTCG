/*
 * ShatteredTCG — mazzi: regole di costruzione, mazzi personali salvati nel
 * browser, lettura/scrittura del formato .txt usato in decks/*.txt.
 * Nessun accesso al DOM: usato dal costruttore, dal tavolo e dai test.
 */
(function (root) {
  'use strict';

  const RULES = {
    deckMin: 45,
    deckMax: 70,
    maxCopies: 3,
    maxSupremaCopies: 2,
    maxSupremaNames: 1,
    maxControNames: 2,
    territoryPool: 3,
    maxTokens: 8,
  };
  const STORAGE_KEY = 'shattered-decks-v1';
  const CUSTOM_PREFIX = 'custom:';

  const count = (list) => list.reduce((m, id) => m.set(id, (m.get(id) || 0) + 1), new Map());

  // Sezione in cui va una carta.
  function sectionOf(card) {
    if (card.kind === 'Territorio') return 'territories';
    if (card.kind === 'Token') return 'tokens';
    return 'main';
  }

  // Ritorna { errors: [...], warnings: [...] } — errori = il mazzo non è giocabile.
  function validate(deck, cards) {
    const errors = [];
    const warnings = [];
    const all = [...deck.main, ...deck.territories, ...deck.tokens];
    for (const id of new Set(all)) if (!cards[id]) errors.push(`Carta sconosciuta: ${id}`);
    if (errors.length) return { errors, warnings };

    const n = deck.main.length;
    if (n < RULES.deckMin) errors.push(`Il mazzo ha ${n} carte: ne servono almeno ${RULES.deckMin}.`);
    if (n > RULES.deckMax) errors.push(`Il mazzo ha ${n} carte: al massimo ${RULES.deckMax}.`);

    const byName = new Map();
    for (const [id, k] of count(deck.main)) {
      const c = cards[id];
      if (sectionOf(c) !== 'main') errors.push(`${c.name} è un ${c.kind}: non va nel mazzo principale.`);
      byName.set(c.name, (byName.get(c.name) || 0) + k);
    }
    for (const [name, k] of byName) if (k > RULES.maxCopies) errors.push(`${name}: ${k} copie (massimo ${RULES.maxCopies}).`);

    const supreme = new Map();
    const contro = new Set();
    for (const id of deck.main) {
      const c = cards[id];
      if (c.kind === 'Suprema') supreme.set(c.name, (supreme.get(c.name) || 0) + 1);
      if (c.kind === 'Collasso') contro.add(c.name);
    }
    if (supreme.size > RULES.maxSupremaNames) errors.push(`Puoi avere una sola Entità Suprema (ora: ${[...supreme.keys()].join(', ')}).`);
    for (const [name, k] of supreme) if (k > RULES.maxSupremaCopies) errors.push(`${name}: ${k} copie (massimo ${RULES.maxSupremaCopies} per la Suprema).`);
    if (contro.size > RULES.maxControNames) errors.push(`${contro.size} Collassi diversi (massimo ${RULES.maxControNames}).`);

    const terr = deck.territories;
    if (terr.length !== RULES.territoryPool) errors.push(`Il pool deve avere ${RULES.territoryPool} Territori (ora ${terr.length}).`);
    if (new Set(terr).size !== terr.length) errors.push('I Territori del pool devono essere diversi.');
    for (const id of terr) if (cards[id].kind !== 'Territorio') errors.push(`${cards[id].name} non è un Territorio.`);

    for (const id of deck.tokens) if (cards[id].kind !== 'Token') errors.push(`${cards[id].name} non è un Token.`);
    if (deck.tokens.length > RULES.maxTokens) errors.push(`Troppi Token (massimo ${RULES.maxTokens}).`);

    if (!supreme.size) warnings.push('Nessuna Entità Suprema: giochi da "esploratore libero".');
    const servants = deck.main.filter((id) => cards[id].servant).length;
    if (supreme.size && servants < 8) warnings.push(`Solo ${servants} Servitori: la Suprema potrebbe essere difficile da Richiamare.`);
    const archetypes = new Set([...deck.main, ...terr].map((id) => cards[id].archetype).filter(Boolean));
    const tokenArch = new Set(deck.tokens.map((id) => cards[id].archetype));
    for (const id of terr) {
      const a = cards[id].archetype;
      if (a && /Token/.test(cards[id].text) && !tokenArch.has(a)) warnings.push(`${cards[id].name} crea Token, ma non hai Token di quell'archetipo.`);
    }
    if (archetypes.size > 2) warnings.push(`Mescoli ${archetypes.size} archetipi: alcune sinergie potrebbero non funzionare.`);
    return { errors, warnings };
  }

  // ---------- formato .txt (come decks/*.txt) ----------
  function parseTxt(text, cards) {
    const deck = { name: '', main: [], territories: [], tokens: [] };
    const map = { mazzo: 'main', territori: 'territories', token: 'tokens' };
    let section = null;
    const problems = [];
    text.split(/\r?\n/).forEach((raw, i) => {
      // Il nome è la prima riga di commento prima delle sezioni (esclusa la riga "Formato").
      if (!deck.name && !section && /^#/.test(raw) && !/^#\s*Formato/i.test(raw)) deck.name = raw.replace(/^#\s*/, '').trim();
      const line = raw.split('#')[0].trim();
      if (!line) return;
      const sec = line.match(/^\[(.+)\]$/);
      if (sec) { section = map[sec[1].trim().toLowerCase()] || null; if (!section) problems.push(`Riga ${i + 1}: sezione sconosciuta ${line}`); return; }
      const m = line.match(/^(\d+)\s+(\S+)/);
      if (!m || !section) { problems.push(`Riga ${i + 1}: formato atteso "<copie> <id>"`); return; }
      if (cards && !cards[m[2]]) { problems.push(`Riga ${i + 1}: carta sconosciuta ${m[2]}`); return; }
      for (let k = 0; k < +m[1]; k++) deck[section].push(m[2]);
    });
    return { deck, problems };
  }

  function toTxt(deck, cards) {
    const lines = [`# ${deck.name || 'Mazzo personale'}`, '# Formato: <copie> <id>  (il resto della riga è solo un promemoria)', ''];
    const groups = [
      ['Entità Supreme', (c) => c.kind === 'Suprema'],
      ['Servitori', (c) => c.kind === 'Entità' && c.servant],
      ['Altre Entità', (c) => c.kind === 'Entità' && !c.servant],
      ['Sigilli', (c) => c.kind === 'Sigillo'],
      ['Fenditure', (c) => c.kind === 'Fenditura'],
      ['Collassi', (c) => c.kind === 'Collasso'],
    ];
    const line = ([id, k]) => `${k} ${id.padEnd(9)} ${cards[id] ? cards[id].name : ''}`;
    const sorted = (list) => [...count(list)].sort((a, b) => a[0].localeCompare(b[0]));
    lines.push('[mazzo]');
    for (const [title, test] of groups) {
      const part = sorted(deck.main.filter((id) => cards[id] && test(cards[id])));
      if (part.length) lines.push(`# ${title}`, ...part.map(line), '');
    }
    lines.push('[territori]', ...sorted(deck.territories).map(line), '', '[token]', ...sorted(deck.tokens).map(line), '');
    return lines.join('\n');
  }

  // ---------- mazzi personali (localStorage) ----------
  function loadCustom(storage) {
    try { return JSON.parse(storage.getItem(STORAGE_KEY) || '{}'); } catch (_) { return {}; }
  }
  function saveCustom(storage, decks) {
    storage.setItem(STORAGE_KEY, JSON.stringify(decks));
  }
  // Mazzi pronti per il motore: { 'custom:<id>': { name, main, territories, tokens } }.
  function playableCustom(storage, cards) {
    const out = {};
    for (const [id, d] of Object.entries(loadCustom(storage))) {
      if (!validate(d, cards).errors.length) {
        out[CUSTOM_PREFIX + id] = { name: `★ ${d.name}`, main: d.main, territories: d.territories, tokens: [...new Set(d.tokens)] };
      }
    }
    return out;
  }

  const api = { RULES, STORAGE_KEY, CUSTOM_PREFIX, sectionOf, validate, parseTxt, toTxt, loadCustom, saveCustom, playableCustom };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ShatteredDecks = api;
})(typeof window !== 'undefined' ? window : globalThis);
