/* ShatteredTCG — costruttore di mazzi. I mazzi si salvano nel browser e compaiono nel tavolo di prova. */
(function () {
  'use strict';

  const DATA = window.SHATTERED_DATA;
  const DK = window.ShatteredDecks;
  const CARDS = DATA.cards;
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  let decks = DK.loadCustom(localStorage);   // { id: deck }
  let currentId = null;

  const KIND_ORDER = ['Suprema', 'Entità', 'Sigillo', 'Fenditura', 'Collasso', 'Territorio', 'Token'];
  const ATTRS = ['Fuoco', 'Acqua', 'Terra', 'Aria', 'Luce', 'Oscurità'];
  const allCards = Object.values(CARDS).sort((a, b) =>
    (a.archetype || 'zz').localeCompare(b.archetype || 'zz') ||
    KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
    (a.level || 0) - (b.level || 0) || a.name.localeCompare(b.name));

  // ---------- stato del mazzo corrente ----------
  const current = () => decks[currentId];
  function persist() { DK.saveCustom(localStorage, decks); }

  function newDeck(from) {
    const id = 'd' + Date.now().toString(36);
    const base = from ? DATA.decks[from] : null;
    decks[id] = base
      ? { name: `${base.name.replace(/^Mazzo\s+/, '')} (copia)`, main: base.main.slice(), territories: base.territories.slice(), tokens: base.tokens.map((t) => t) }
      : { name: 'Nuovo mazzo', main: [], territories: [], tokens: [] };
    // Nei mazzi di prova i Token sono un tipo per riga: qui ne mettiamo 4 copie, come nei file .txt.
    if (base) decks[id].tokens = base.tokens.flatMap((t) => [t, t, t, t]);
    currentId = id;
    persist();
    renderAll();
  }

  function countIn(list, id) { return list.reduce((n, x) => n + (x === id), 0); }

  function add(id) {
    const d = current();
    const c = CARDS[id];
    const sec = DK.sectionOf(c);
    if (sec === 'territories') {
      if (d.territories.includes(id)) return toast('Questo Territorio è già nel pool.');
      if (d.territories.length >= DK.RULES.territoryPool) return toast(`Il pool ha già ${DK.RULES.territoryPool} Territori: togline uno.`);
    }
    if (sec === 'main') {
      const sameName = d.main.filter((x) => CARDS[x].name === c.name).length;
      const max = c.kind === 'Suprema' ? DK.RULES.maxSupremaCopies : DK.RULES.maxCopies;
      if (sameName >= max) return toast(`${c.name}: massimo ${max} copie.`);
      if (d.main.length >= DK.RULES.deckMax) return toast(`Il mazzo ha già ${DK.RULES.deckMax} carte.`);
    }
    if (sec === 'tokens' && d.tokens.length >= DK.RULES.maxTokens) return toast(`Massimo ${DK.RULES.maxTokens} Token.`);
    d[sec].push(id);
    persist();
    renderAll();
  }

  function remove(id) {
    const d = current();
    const sec = DK.sectionOf(CARDS[id]);
    const i = d[sec].lastIndexOf(id);
    if (i < 0) return;
    d[sec].splice(i, 1);
    persist();
    renderAll();
  }

  // ---------- rendering ----------
  function renderDeckPicker() {
    const sel = $('#my-decks');
    const ids = Object.keys(decks);
    sel.innerHTML = ids.length
      ? ids.map((id) => `<option value="${id}" ${id === currentId ? 'selected' : ''}>${esc(decks[id].name)}</option>`).join('')
      : '<option value="">(nessun mazzo)</option>';
  }

  function filters() {
    return { q: $('#f-search').value.trim().toLowerCase(), arch: $('#f-arch').value, kind: $('#f-kind').value, attr: $('#f-attr').value };
  }

  function matches(c, f) {
    if (f.q && !(c.name.toLowerCase().includes(f.q) || c.text.toLowerCase().includes(f.q))) return false;
    if (f.arch === '_none' ? c.archetype : f.arch && c.archetype !== f.arch) return false;
    if (f.kind === 'Servitore' ? !c.servant : f.kind && c.kind !== f.kind) return false;
    if (f.attr && c.attribute !== f.attr) return false;
    return true;
  }

  function renderCatalog() {
    const d = current();
    const f = filters();
    const shown = allCards.filter((c) => matches(c, f));
    $('#f-count').textContent = `${shown.length} carte`;
    $('#catalog').innerHTML = shown.map((c) => {
      const n = d ? countIn(d[DK.sectionOf(c)], c.id) : 0;
      return `<div class="cat-card${n ? ' in-deck' : ''}" data-id="${c.id}" title="${esc(c.name)}" style="background-image:url('${esc(c.image)}')">
        ${n ? `<span class="cat-count">${n}</span>` : ''}</div>`;
    }).join('') || '<p class="note">Nessuna carta con questi filtri.</p>';
  }

  function row(id, n) {
    const c = CARDS[id];
    const meta = c.level ? `Lv ${c.level}` : (c.subtype || '');
    return `<div class="deck-row" data-id="${id}">
      <button class="small" data-dec="${id}">−</button><span class="qty">${n}×</span>
      <span class="nm">${esc(c.name)}</span><span class="meta">${esc(meta)}</span>
      <button class="small" data-inc="${id}">+</button></div>`;
  }

  function renderDeck() {
    const d = current();
    if (!d) {
      $('#deck-name').value = '';
      $('#deck-summary').innerHTML = '';
      $('#deck-check').innerHTML = '<div class="note">Crea un mazzo con "Nuovo" o parti da un mazzo di prova.</div>';
      $('#deck-list').innerHTML = '';
      return;
    }
    if (document.activeElement !== $('#deck-name')) $('#deck-name').value = d.name;
    const monsters = d.main.filter((id) => ['Entità', 'Suprema'].includes(CARDS[id].kind));
    const lv = (lo, hi) => monsters.filter((id) => (CARDS[id].level || 0) >= lo && (CARDS[id].level || 0) <= hi).length;
    $('#deck-summary').innerHTML = `
      <div class="sum"><b>${d.main.length}</b> carte <span class="note">(${DK.RULES.deckMin}–${DK.RULES.deckMax})</span> ·
      <b>${d.territories.length}</b>/${DK.RULES.territoryPool} Territori · <b>${d.tokens.length}</b> Token</div>
      <div class="note">Entità ${monsters.length} (Lv 1–4: ${lv(1, 4)} · 5–6: ${lv(5, 6)} · 7+: ${lv(7, 15)}) ·
      Servitori ${d.main.filter((id) => CARDS[id].servant).length} · Sigilli ${d.main.filter((id) => CARDS[id].kind === 'Sigillo').length} ·
      Fenditure ${d.main.filter((id) => CARDS[id].kind === 'Fenditura').length} · Collassi ${d.main.filter((id) => CARDS[id].kind === 'Collasso').length}</div>`;
    const { errors, warnings } = DK.validate(d, CARDS);
    $('#deck-check').innerHTML = (errors.length
      ? errors.map((e) => `<div class="why">✖ ${esc(e)}</div>`).join('')
      : '<div class="ok">✔ Mazzo valido: lo trovi nel tavolo di prova (Nuova partita).</div>')
      + warnings.map((w) => `<div class="warn">⚠ ${esc(w)}</div>`).join('');

    const groups = [
      ['Entità Suprema', (c) => c.kind === 'Suprema', 'main'],
      ['Servitori', (c) => c.kind === 'Entità' && c.servant, 'main'],
      ['Altre Entità', (c) => c.kind === 'Entità' && !c.servant, 'main'],
      ['Sigilli', (c) => c.kind === 'Sigillo', 'main'],
      ['Fenditure', (c) => c.kind === 'Fenditura', 'main'],
      ['Collassi', (c) => c.kind === 'Collasso', 'main'],
      ['Territori (pool)', () => true, 'territories'],
      ['Token', () => true, 'tokens'],
    ];
    $('#deck-list').innerHTML = groups.map(([title, test, sec]) => {
      const ids = [...new Set(d[sec])].filter((id) => test(CARDS[id])).sort((a, b) => (CARDS[a].level || 0) - (CARDS[b].level || 0) || CARDS[a].name.localeCompare(CARDS[b].name));
      if (!ids.length) return '';
      const total = ids.reduce((n, id) => n + countIn(d[sec], id), 0);
      return `<h4>${title} <span class="note">${total}</span></h4>${ids.map((id) => row(id, countIn(d[sec], id))).join('')}`;
    }).join('') || '<div class="note">Il mazzo è vuoto: clicca le carte a sinistra per aggiungerle.</div>';
  }

  function renderAll() {
    renderDeckPicker();
    renderCatalog();
    renderDeck();
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false; el.className = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
  }

  function preview(id) {
    const c = CARDS[id];
    $('#hover-preview').innerHTML = `<img src="${esc(c.image)}" alt="${esc(c.name)}">`;
  }

  // ---------- eventi ----------
  function needDeck() {
    if (current()) return true;
    newDeck();
    return true;
  }

  $('#catalog').addEventListener('click', (e) => {
    const el = e.target.closest('[data-id]');
    if (el && needDeck()) add(el.dataset.id);
  });
  $('#catalog').addEventListener('contextmenu', (e) => {
    const el = e.target.closest('[data-id]');
    if (!el) return;
    e.preventDefault();
    if (current()) remove(el.dataset.id);
  });
  $('#catalog').addEventListener('mouseover', (e) => {
    const el = e.target.closest('[data-id]');
    if (el) preview(el.dataset.id);
  });
  $('#deck-list').addEventListener('click', (e) => {
    const inc = e.target.closest('[data-inc]');
    const dec = e.target.closest('[data-dec]');
    if (inc) add(inc.dataset.inc);
    if (dec) remove(dec.dataset.dec);
  });
  $('#deck-list').addEventListener('mouseover', (e) => {
    const el = e.target.closest('.deck-row');
    if (el) preview(el.dataset.id);
  });
  ['#f-search', '#f-arch', '#f-kind', '#f-attr'].forEach((s) => $(s).addEventListener('input', renderCatalog));

  $('#deck-name').addEventListener('input', (e) => {
    if (!current()) return;
    current().name = e.target.value.trim() || 'Senza nome';
    persist();
    renderDeckPicker();
  });
  $('#my-decks').addEventListener('change', (e) => { currentId = e.target.value || null; renderAll(); });
  $('#new-deck').addEventListener('click', () => newDeck());
  $('#template').addEventListener('change', (e) => {
    if (!e.target.value) return;
    newDeck(e.target.value);
    e.target.value = '';
    toast('Copia creata: modificala come vuoi.');
  });
  $('#delete').addEventListener('click', () => {
    if (!current()) return;
    if (!confirm(`Eliminare il mazzo "${current().name}"? Non si può annullare.`)) return;
    delete decks[currentId];
    currentId = Object.keys(decks)[0] || null;
    persist();
    renderAll();
  });
  $('#export').addEventListener('click', () => {
    const d = current();
    if (!d) return toast('Nessun mazzo da esportare.');
    const blob = new Blob([DK.toTxt(d, CARDS)], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (d.name.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '') || 'mazzo') + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('#import').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const { deck, problems } = DK.parseTxt(await file.text(), CARDS);
    e.target.value = '';
    if (problems.length) toast(`Importato con ${problems.length} problemi: ${problems[0]}`);
    const id = 'd' + Date.now().toString(36);
    decks[id] = { ...deck, name: deck.name || file.name.replace(/\.txt$/, '') };
    currentId = id;
    persist();
    renderAll();
  });

  // ---------- avvio ----------
  function boot() {
    const archs = [...new Set(allCards.map((c) => c.archetype).filter(Boolean))];
    $('#f-arch').innerHTML = '<option value="">Tutti gli archetipi</option>' + archs.map((a) => `<option>${esc(a)}</option>`).join('') + '<option value="_none">Generiche</option>';
    $('#f-kind').innerHTML = '<option value="">Tutti i tipi</option>' + ['Suprema', 'Servitore', 'Entità', 'Sigillo', 'Fenditura', 'Collasso', 'Territorio', 'Token'].map((k) => `<option>${k}</option>`).join('');
    $('#f-attr').innerHTML = '<option value="">Tutti gli elementi</option>' + ATTRS.map((a) => `<option>${a}</option>`).join('');
    $('#template').innerHTML += Object.entries(DATA.decks).map(([k, d]) => `<option value="${k}">${esc(d.name)}</option>`).join('');
    currentId = Object.keys(decks)[0] || null;
    renderAll();
  }
  boot();
})();
