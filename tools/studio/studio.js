/* Studio di ShatteredTCG: carte, espansioni e Structure Deck.
   Parla con tools/studio.py (solo sul tuo PC), che salva nei file del progetto. */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const MONSTER = ['Mostro', 'Suprema', 'Token'];
  const SECTION_NAMES = { mazzo: 'Mazzo', territori: 'Territori', token: 'Token' };

  const S = {
    data: null,
    tab: localStorage.getItem('studio-tab') || 'cards',
    stamp: Date.now(),                       // cambia dopo ogni salvataggio: immagini sempre fresche
    filters: { q: '', set: '', kind: '' },
    card: { id: null, form: null, art: null, dirty: false },
    setEdit: null,                           // espansione in modifica ({} = nuova)
    deck: null,                              // { key, name, sections, dirty, errors }
    deckFilters: { q: '', set: '', kind: '' },
  };

  // ---------- comunicazione con lo Studio ----------
  async function api(path, body) {
    const opts = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    const res = await fetch(path, opts);
    if (path === '/api/preview' && res.ok) return res.blob();
    const json = await res.json().catch(() => ({ error: 'Risposta non valida dallo Studio.' }));
    if (!res.ok) throw new Error(json.error || 'Errore');
    return json;
  }

  async function reload() {
    S.data = await api('/api/state');
    S.stamp = Date.now();
  }

  let toastTimer = null;
  function toast(msg, ok = true) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = ok ? 'info' : '';
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ok ? 2500 : 6000);
  }

  function status() {
    const dirty = (S.tab === 'cards' && S.card.dirty) || (S.tab === 'decks' && S.deck && S.deck.dirty);
    $('#status').textContent = dirty ? '● modifiche non salvate' : '';
  }

  const imgUrl = (id) => `/output/cards/${encodeURIComponent(id)}.png?t=${S.stamp}`;
  const cardById = (id) => S.data.cards.find((c) => c.id === id);
  const setOptions = (sel, empty) => (empty ? `<option value="">${empty}</option>` : '')
    + S.data.sets.map((s) => `<option value="${esc(s.sigla)}" ${s.sigla === sel ? 'selected' : ''}>${esc(s.sigla)} · ${esc(s.nome)}</option>`).join('');
  const kindOptions = (sel, empty) => (empty ? `<option value="">${empty}</option>` : '')
    + S.data.options.kinds.map((k) => `<option ${k === sel ? 'selected' : ''}>${k}</option>`).join('');

  function matches(c, f) {
    if (f.set && c.espansione !== f.set) return false;
    if (f.kind && c.tipo_carta !== f.kind) return false;
    if (f.q) {
      const q = f.q.toLowerCase();
      if (![c.nome, c.id, c.testo, c.archetipo, c.flavor].some((v) => String(v || '').toLowerCase().includes(q))) return false;
    }
    return true;
  }

  function leaveGuard() {
    const dirty = (S.card.dirty) || (S.deck && S.deck.dirty);
    return !dirty || confirm('Ci sono modifiche non salvate. Vuoi perderle?');
  }

  // ---------- schede ----------
  function render() {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('current', b.dataset.tab === S.tab));
    const view = $('#view');
    view.className = S.tab;
    if (S.tab === 'cards') renderCards();
    else if (S.tab === 'sets') renderSets();
    else renderDecks();
    status();
  }

  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tab === S.tab) return;
    if (!leaveGuard()) return;
    S.card.dirty = false;
    if (S.deck) S.deck.dirty = false;
    S.tab = b.dataset.tab;
    localStorage.setItem('studio-tab', S.tab);
    render();
  }));

  // =====================================================================
  // CARTE
  // =====================================================================
  function blankCard() {
    const last = localStorage.getItem('studio-last-set');
    const set = S.data.sets.some((s) => s.sigla === last) ? last : (S.data.sets[0] || {}).sigla || '';
    return { espansione: set, fase: '', nome: '', tipo_carta: 'Mostro', sottotipo: '', archetipo: '', servitore: false,
      attributo: '', tipo_mostro: '', livello: '4', atk: '1000', def: '1000', testo: '', flavor: '', rarita: 'Comune' };
  }

  function formFromCard(c) {
    return { espansione: c.espansione, fase: c.fase, nome: c.nome, tipo_carta: c.tipo_carta, sottotipo: c.sottotipo,
      archetipo: c.archetipo, servitore: c.servitore === 'si', attributo: c.attributo, tipo_mostro: c.tipo_mostro,
      livello: c.livello, atk: c.atk, def: c.def, testo: c.testo, flavor: c.flavor, rarita: c.rarita };
  }

  function renderCards() {
    $('#view').innerHTML = `
      <section class="pane" id="card-list">
        <div class="row"><h2 class="grow" style="margin:0">Carte</h2><button class="primary" id="new-card">+ Nuova carta</button></div>
        <div class="row" style="margin-top:8px"><input id="f-q" class="grow" placeholder="Cerca nome, id, testo…" value="${esc(S.filters.q)}"></div>
        <div class="row" style="margin-top:6px">
          <select id="f-set" class="grow">${setOptions(S.filters.set, 'Tutte le espansioni')}</select>
          <select id="f-kind" class="grow">${kindOptions(S.filters.kind, 'Tutti i tipi')}</select>
        </div>
        <div class="note" id="list-count" style="margin-top:6px"></div>
        <div class="list" id="items"></div>
      </section>
      <section class="pane" id="card-form"></section>
      <section class="pane preview" id="card-preview">
        <h2>Anteprima</h2>
        <img id="pv" alt="">
        <div class="flavor-show" id="pv-flavor"></div>
        <div class="error" id="pv-error" style="margin-top:8px"></div>
      </section>`;
    $('#new-card').onclick = () => selectCard(null);
    $('#f-q').oninput = (e) => { S.filters.q = e.target.value; renderItems(); };
    $('#f-set').onchange = (e) => { S.filters.set = e.target.value; renderItems(); };
    $('#f-kind').onchange = (e) => { S.filters.kind = e.target.value; renderItems(); };
    renderItems();
    if (!S.card.form) S.card = { id: null, form: blankCard(), art: null, dirty: false };
    renderCardForm();
    schedulePreview(0);
  }

  function renderItems() {
    const list = S.data.cards.filter((c) => matches(c, S.filters));
    $('#list-count').textContent = `${list.length} carte`;
    $('#items').innerHTML = list.map((c) => `
      <div class="item ${c.id === S.card.id ? 'current' : ''}" data-id="${esc(c.id)}">
        <img src="${imgUrl(c.id)}" loading="lazy" alt="">
        <div><div class="name">${esc(c.nome)}</div><div class="id">${esc(c.id)} · ${esc(c.tipo_carta)} · ${esc(c.espansione)}</div></div>
      </div>`).join('') || '<div class="note">Nessuna carta.</div>';
    $('#items').onclick = (e) => {
      const it = e.target.closest('.item');
      if (it) selectCard(it.dataset.id);
    };
  }

  function selectCard(id) {
    if (S.card.dirty && !confirm('Ci sono modifiche non salvate. Vuoi perderle?')) return;
    const c = id ? cardById(id) : null;
    S.card = { id: c ? c.id : null, form: c ? formFromCard(c) : blankCard(), art: null, dirty: false };
    renderItems();
    renderCardForm();
    schedulePreview(0);
    status();
  }

  function field(label, f, input, cls = '') {
    return `<label class="field ${cls}">${label}${input}</label>`;
  }

  function renderCardForm() {
    const F = S.card.form;
    const o = S.data.options;
    const c = S.card.id ? cardById(S.card.id) : null;
    const hasArt = S.card.art ? S.card.art !== 'remove' : !!(c && c.hasArt);
    const isMonster = MONSTER.includes(F.tipo_carta);
    $('#card-form').innerHTML = `
      <div class="row"><h2 class="grow" style="margin:0">${c ? `${esc(c.nome)} <span class="note">${esc(c.id)}</span>` : 'Nuova carta'}</h2></div>
      <p class="note">${c ? 'L\'id non cambia: i mazzi restano collegati anche se cambi nome.' : 'L\'id viene assegnato al salvataggio, in base all\'archetipo (es. EROE-023).'}</p>

      <div class="section-box">
        <h3 style="margin-top:0">Dati base</h3>
        <div class="fields">
          ${field('Nome', 'nome', `<input data-f="nome" value="${esc(F.nome)}" maxlength="60">`, 'wide')}
          ${field('Espansione', 'espansione', `<select data-f="espansione">${setOptions(F.espansione)}</select>`)}
          ${field('Tipo di carta', 'tipo_carta', `<select data-f="tipo_carta">${kindOptions(F.tipo_carta)}</select>`)}
          ${field('Sottotipo (Magia)', 'sottotipo', `<select data-f="sottotipo">${(o.subtypes.Magia).map((s) => `<option ${s === F.sottotipo ? 'selected' : ''}>${s}</option>`).join('')}</select>`, 'only-magia')}
          ${field('Archetipo', 'archetipo', `<input data-f="archetipo" list="dl-arch" value="${esc(F.archetipo)}" placeholder="vuoto = generica">`)}
          ${field('Rarità', 'rarita', `<select data-f="rarita">${o.rarities.map((r) => `<option ${r === F.rarita ? 'selected' : ''}>${r}</option>`).join('')}</select>`)}
          ${field('Fase (nota interna)', 'fase', `<input data-f="fase" value="${esc(F.fase)}" placeholder="es. 1" inputmode="numeric">`)}
        </div>
      </div>

      <div class="section-box only-monster">
        <h3 style="margin-top:0">Mostro</h3>
        <div class="fields">
          ${field('Elemento', 'attributo', `<select data-f="attributo"><option value="">— nessuno —</option>${o.attributes.map((a) => `<option ${a === F.attributo ? 'selected' : ''}>${a}</option>`).join('')}</select>`)}
          ${field('Tipo di mostro', 'tipo_mostro', `<input data-f="tipo_mostro" list="dl-mtype" value="${esc(F.tipo_mostro)}">`)}
          ${field('Livello', 'livello', `<input data-f="livello" type="number" min="1" max="15" value="${esc(F.livello)}">`)}
          ${field('ATK', 'atk', `<input data-f="atk" value="${esc(F.atk)}" placeholder="es. 1800 o ?">`)}
          ${field('DEF', 'def', `<input data-f="def" value="${esc(F.def)}" placeholder="es. 1200 o ?">`)}
          <label class="field check"><input type="checkbox" data-f="servitore" ${F.servitore ? 'checked' : ''}> Servitore</label>
        </div>
      </div>

      <div class="section-box">
        <h3 style="margin-top:0">Effetto</h3>
        <textarea data-f="testo" rows="7" placeholder="Un paragrafo per riga. Es.&#10;(1) [1/turno] Quando questa carta viene Evocata Normalmente: peschi 1 carta.&#10;(2) …">${esc(F.testo)}</textarea>
        <p class="note">Ogni riga diventa un paragrafo sulla carta. "Evocazione:", "Resurrezione:" e "Costo:" a inizio riga vengono scritti in grassetto.</p>
      </div>

      <div class="section-box flavor-box">
        <h3 style="margin-top:0">Flavor text</h3>
        <textarea class="flavor" data-f="flavor" rows="3" maxlength="200" placeholder="Una frase d'atmosfera, in corsivo in fondo alla carta.">${esc(F.flavor)}</textarea>
        <p class="note"><span id="flavor-count"></span> · Va sotto l'effetto, in corsivo. Se la carta ha molto testo, tienilo breve.</p>
      </div>

      <div class="section-box">
        <h3 style="margin-top:0">Illustrazione</h3>
        <div class="row">
          <img class="art-thumb" id="art-thumb" ${hasArt ? '' : 'hidden'} alt="">
          <span class="note" id="art-none" ${hasArt ? 'hidden' : ''}>Nessuna illustrazione: la carta usa il segnaposto.</span>
        </div>
        <div class="row" style="margin-top:8px">
          <input type="file" id="art-file" accept="image/png,image/jpeg,image/webp">
          <button id="art-remove" ${hasArt ? '' : 'disabled'}>Togli illustrazione</button>
        </div>
        <p class="note">PNG, JPG o WEBP. Viene ritagliata al centro per riempire il riquadro (proporzione circa 3:2 in orizzontale).</p>
      </div>

      <div class="actions">
        <button class="primary" id="save-card">💾 Salva carta</button>
        ${c ? '<button id="revert-card">Annulla modifiche</button><button id="dup-card">Duplica</button><span class="grow"></span><button class="danger" id="del-card">Elimina carta</button>' : ''}
      </div>
      <div class="error" id="form-error" style="margin-top:8px"></div>

      <datalist id="dl-arch">${o.archetypes.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
      <datalist id="dl-mtype">${o.monsterTypes.map((a) => `<option value="${esc(a)}">`).join('')}</datalist>`;

    const form = $('#card-form');
    form.addEventListener('input', onFormInput);
    form.addEventListener('change', onFormInput);
    toggleKind();
    updateFlavor();
    updateArtThumb();
    $('#art-file').onchange = onArtFile;
    $('#art-remove').onclick = () => { S.card.art = 'remove'; S.card.dirty = true; $('#art-file').value = ''; updateArtThumb(); schedulePreview(); status(); };
    $('#save-card').onclick = saveCard;
    if (c) {
      $('#revert-card').onclick = () => { S.card.dirty = false; selectCard(c.id); };
      $('#dup-card').onclick = () => {
        S.card = { id: null, form: { ...S.card.form, nome: `${S.card.form.nome} (copia)`.slice(0, 60) }, art: null, dirty: true };
        renderItems(); renderCardForm(); schedulePreview(0); status();
        toast('Copia pronta: modificala e salva per crearla.');
      };
      $('#del-card').onclick = deleteCard;
    }
  }

  function onFormInput(e) {
    const f = e.target.dataset.f;
    if (!f) return;
    S.card.form[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    S.card.dirty = true;
    if (f === 'tipo_carta') toggleKind();
    if (f === 'flavor') updateFlavor();
    if (f === 'espansione') localStorage.setItem('studio-last-set', e.target.value);
    schedulePreview();
    status();
  }

  function toggleKind() {
    const kind = S.card.form.tipo_carta;
    document.querySelectorAll('#card-form .only-monster').forEach((el) => { el.hidden = !MONSTER.includes(kind); });
    document.querySelectorAll('#card-form .only-magia').forEach((el) => { el.hidden = kind !== 'Magia'; });
    if (kind === 'Magia' && !S.card.form.sottotipo) S.card.form.sottotipo = 'Normale';
  }

  function updateFlavor() {
    const n = (S.card.form.flavor || '').length;
    $('#flavor-count').textContent = `${n}/200 caratteri`;
    $('#pv-flavor').textContent = S.card.form.flavor ? `“${S.card.form.flavor}”` : '';
  }

  function updateArtThumb() {
    const thumb = $('#art-thumb');
    const c = S.card.id ? cardById(S.card.id) : null;
    let src = null;
    if (S.card.art && S.card.art !== 'remove') src = S.card.art;
    else if (S.card.art !== 'remove' && c && c.hasArt) src = `/cards/art/${encodeURIComponent(c.id)}.jpg?t=${S.stamp}`;
    thumb.hidden = !src;
    $('#art-none').hidden = !!src;
    $('#art-remove').disabled = !src;
    if (src) {
      thumb.src = src;
      thumb.onerror = () => { thumb.src = `/cards/art/${encodeURIComponent(c.id)}.png?t=${S.stamp}`; thumb.onerror = null; };
    }
  }

  function onArtFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) { toast('Immagine troppo grande (massimo 12 MB).', false); return; }
    const reader = new FileReader();
    reader.onload = () => { S.card.art = reader.result; S.card.dirty = true; updateArtThumb(); schedulePreview(0); status(); };
    reader.readAsDataURL(file);
  }

  let previewTimer = null;
  let previewSeq = 0;
  function schedulePreview(delay = 350) {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      const seq = ++previewSeq;
      try {
        const blob = await api('/api/preview', { id: S.card.id || '', card: S.card.form, art: S.card.art });
        if (seq !== previewSeq) return;
        const img = $('#pv');
        if (!img) return;
        if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
        img.dataset.url = URL.createObjectURL(blob);
        img.src = img.dataset.url;
        $('#pv-error').textContent = '';
      } catch (err) {
        if (seq === previewSeq && $('#pv-error')) $('#pv-error').textContent = `⚠ ${err.message}`;
      }
    }, delay);
  }

  async function saveCard() {
    const btnEl = $('#save-card');
    btnEl.disabled = true;
    $('#form-error').textContent = '';
    try {
      const res = await api('/api/card', { originalId: S.card.id || '', card: S.card.form, art: S.card.art });
      await reload();
      S.card.dirty = false;
      S.card = { id: res.id, form: formFromCard(cardById(res.id)), art: null, dirty: false };
      toast(`Carta salvata: ${res.id}`);
      renderItems();
      renderCardForm();
      schedulePreview(0);
      status();
    } catch (err) {
      $('#form-error').textContent = `⚠ ${err.message}`;
    } finally {
      if ($('#save-card')) $('#save-card').disabled = false;
    }
  }

  async function deleteCard() {
    const c = cardById(S.card.id);
    if (!confirm(`Eliminare definitivamente "${c.nome}" (${c.id})? Si toglie dal CSV, con immagine e illustrazione.`)) return;
    try {
      await api('/api/card/delete', { id: c.id });
      await reload();
      S.card = { id: null, form: blankCard(), art: null, dirty: false };
      toast(`Carta eliminata: ${c.id}`);
      renderItems();
      renderCardForm();
      schedulePreview(0);
      status();
    } catch (err) {
      toast(err.message, false);
    }
  }

  // =====================================================================
  // ESPANSIONI
  // =====================================================================
  function renderSets() {
    const rows = S.data.sets.map((s) => `
      <tr>
        <td><b>${esc(s.sigla)}</b></td><td>${esc(s.nome)}</td><td>${esc(s.descrizione)}</td><td>${esc(s.uscita)}</td>
        <td>${s.count}</td>
        <td class="row"><button class="small" data-edit="${esc(s.sigla)}">Modifica</button>
          <button class="small" data-see="${esc(s.sigla)}">Vedi carte</button>
          <button class="small danger" data-del="${esc(s.sigla)}" ${s.count ? 'disabled title="Contiene ancora delle carte"' : ''}>Elimina</button></td>
      </tr>`).join('');
    const e = S.setEdit;
    $('#view').innerHTML = `
      <section class="pane">
        <div class="row"><h2 class="grow" style="margin:0">Espansioni</h2><button class="primary" id="new-set">+ Nuova espansione</button></div>
        <p class="note">Ogni carta appartiene a un'espansione. La sigla è stampata in basso a destra sulla carta.</p>
        <table><thead><tr><th>Sigla</th><th>Nome</th><th>Descrizione</th><th>Uscita</th><th>Carte</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="note">Nessuna espansione.</td></tr>'}</tbody></table>
      </section>
      <section class="pane">
        ${e ? `<h2>${e.sigla ? `Modifica ${esc(e.sigla)}` : 'Nuova espansione'}</h2>
          <div class="fields">
            ${field('Sigla (2–6 lettere o numeri)', '', `<input id="s-sigla" value="${esc(e.sigla || '')}" maxlength="6" style="text-transform:uppercase">`)}
            ${field('Uscita', '', `<input id="s-uscita" value="${esc(e.uscita || '')}" placeholder="es. 2027">`)}
            ${field('Nome', '', `<input id="s-nome" value="${esc(e.nome || '')}" placeholder="es. Set Base">`, 'wide')}
            ${field('Descrizione', '', `<textarea id="s-desc" rows="4">${esc(e.descrizione || '')}</textarea>`, 'wide')}
          </div>
          ${e.sigla && e.count ? `<p class="note">Se cambi la sigla, si aggiorna anche sulle ${e.count} carte (immagini comprese).</p>` : ''}
          <div class="actions"><button class="primary" id="save-set">💾 Salva espansione</button><button id="cancel-set">Annulla</button></div>
          <div class="error" id="set-error"></div>`
        : '<p class="note">Scegli "Modifica" su un\'espansione o creane una nuova.</p>'}
      </section>`;
    $('#new-set').onclick = () => { S.setEdit = {}; renderSets(); };
    $('#view').querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => { S.setEdit = { ...S.data.sets.find((s) => s.sigla === b.dataset.edit) }; renderSets(); });
    $('#view').querySelectorAll('[data-see]').forEach((b) => b.onclick = () => {
      S.filters = { q: '', set: b.dataset.see, kind: '' };
      S.tab = 'cards'; localStorage.setItem('studio-tab', 'cards'); render();
    });
    $('#view').querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
      if (!confirm(`Eliminare l'espansione ${b.dataset.del}?`)) return;
      try { await api('/api/set/delete', { sigla: b.dataset.del }); await reload(); S.setEdit = null; renderSets(); toast('Espansione eliminata.'); } catch (err) { toast(err.message, false); }
    });
    if (e) {
      $('#cancel-set').onclick = () => { S.setEdit = null; renderSets(); };
      $('#save-set').onclick = async () => {
        try {
          const res = await api('/api/set', { originalSigla: e.sigla || '', sigla: $('#s-sigla').value, nome: $('#s-nome').value, descrizione: $('#s-desc').value, uscita: $('#s-uscita').value });
          await reload();
          S.setEdit = null;
          renderSets();
          toast(`Espansione salvata: ${res.sigla}`);
        } catch (err) { $('#set-error').textContent = `⚠ ${err.message}`; }
      };
    }
  }

  // =====================================================================
  // STRUCTURE DECK
  // =====================================================================
  const sectionOf = (c) => (c.tipo_carta === 'Territorio' ? 'territori' : c.tipo_carta === 'Token' ? 'token' : 'mazzo');
  const total = (obj) => Object.values(obj).reduce((a, b) => a + b, 0);

  function openDeck(key) {
    if (S.deck && S.deck.dirty && !confirm('Ci sono modifiche non salvate. Vuoi perderle?')) return;
    const d = key ? S.data.decks.find((x) => x.key === key) : null;
    S.deck = d
      ? { key: d.key, name: d.name, sections: JSON.parse(JSON.stringify(d.sections)), dirty: false, errors: d.errors }
      : { key: null, name: 'Nuovo Structure Deck', sections: { mazzo: {}, territori: {}, token: {} }, dirty: false, errors: [] };
    renderDecks();
    validateDeckSoon(0);
  }

  function renderDecks() {
    const decks = S.data.decks.map((d) => `
      <div class="item ${S.deck && d.key === S.deck.key ? 'current' : ''}" data-key="${esc(d.key)}">
        <div><div class="name">${esc(d.name)}</div><div class="id">${esc(d.key)} · ${total(d.sections.mazzo)} carte · ${d.errors.length ? '<span class="error">non valido</span>' : '<span class="ok">valido</span>'}</div></div>
      </div>`).join('');
    const D = S.deck;
    $('#view').innerHTML = `
      <section class="pane">
        <div class="row"><h2 class="grow" style="margin:0">Structure Deck</h2></div>
        <button class="primary" id="new-deck" style="margin-top:8px;width:100%">+ Nuovo Structure Deck</button>
        <p class="note">Sono i mazzi pronti che compaiono nel gioco tra i "Mazzi di prova" (solo se validi).</p>
        <div class="list">${decks || '<div class="note">Nessun mazzo.</div>'}</div>
      </section>
      ${D ? `<section class="pane">
        <h2>Catalogo</h2>
        <div class="row"><input id="d-q" class="grow" placeholder="Cerca…" value="${esc(S.deckFilters.q)}"></div>
        <div class="row" style="margin-top:6px">
          <select id="d-set" class="grow">${setOptions(S.deckFilters.set, 'Tutte le espansioni')}</select>
          <select id="d-kind" class="grow">${kindOptions(S.deckFilters.kind, 'Tutti i tipi')}</select>
        </div>
        <p class="note">Clic: aggiungi · clic destro: togli. Territori e Token vanno da soli nella loro sezione.</p>
        <div class="catalog" id="catalog"></div>
      </section>
      <section class="pane" id="deck-pane"></section>` : '<section class="pane" style="grid-column: span 2"><p class="note">Scegli un mazzo a sinistra o creane uno nuovo.</p></section>'}`;
    $('#new-deck').onclick = () => openDeck(null);
    $('#view').querySelectorAll('[data-key]').forEach((el) => el.onclick = () => openDeck(el.dataset.key));
    if (!D) { status(); return; }
    $('#d-q').oninput = (e) => { S.deckFilters.q = e.target.value; renderCatalog(); };
    $('#d-set').onchange = (e) => { S.deckFilters.set = e.target.value; renderCatalog(); };
    $('#d-kind').onchange = (e) => { S.deckFilters.kind = e.target.value; renderCatalog(); };
    const cat = $('#catalog');
    cat.onclick = (e) => { const el = e.target.closest('[data-id]'); if (el) changeCount(el.dataset.id, 1); };
    cat.oncontextmenu = (e) => { const el = e.target.closest('[data-id]'); if (el) { e.preventDefault(); changeCount(el.dataset.id, -1); } };
    renderCatalog();
    renderDeckPane();
    status();
  }

  function countOf(id) {
    const c = cardById(id);
    return c ? (S.deck.sections[sectionOf(c)][id] || 0) : 0;
  }

  function renderCatalog() {
    const list = S.data.cards.filter((c) => matches(c, S.deckFilters));
    $('#catalog').innerHTML = list.map((c) => {
      const n = countOf(c.id);
      return `<div class="c" data-id="${esc(c.id)}" title="${esc(c.nome)} (${esc(c.id)})"><img src="${imgUrl(c.id)}" loading="lazy" alt="${esc(c.nome)}">${n ? `<span class="n">${n}</span>` : ''}</div>`;
    }).join('') || '<div class="note">Nessuna carta.</div>';
  }

  function changeCount(id, delta) {
    const c = cardById(id);
    if (!c) return;
    const sec = S.deck.sections[sectionOf(c)];
    const max = c.tipo_carta === 'Territorio' ? 1 : c.tipo_carta === 'Suprema' ? 2 : c.tipo_carta === 'Token' ? 9 : 3;
    const n = Math.max(0, Math.min(max, (sec[id] || 0) + delta));
    if (n === (sec[id] || 0)) { if (delta > 0) toast(`Massimo ${max} copie per questa carta.`, false); return; }
    if (n) sec[id] = n; else delete sec[id];
    S.deck.dirty = true;
    renderCatalog();
    renderDeckPane();
    validateDeckSoon();
    status();
  }

  function renderDeckPane() {
    const D = S.deck;
    const order = S.data.options.kinds;
    const lines = (key) => Object.entries(D.sections[key])
      .map(([id, n]) => ({ id, n, c: cardById(id) }))
      .sort((a, b) => order.indexOf(a.c?.tipo_carta) - order.indexOf(b.c?.tipo_carta) || String(a.c?.nome).localeCompare(String(b.c?.nome)))
      .map(({ id, n, c }) => `<div class="deck-line"><button class="small" data-dec="${esc(id)}">−</button><span class="count">${n}</span><button class="small" data-inc="${esc(id)}">+</button>
        <span>${esc(c ? c.nome : id)}</span><span class="kind">${esc(c ? c.tipo_carta : '?')}</span></div>`).join('') || '<div class="note">Vuoto.</div>';
    const errs = D.errors.length
      ? `<div class="error">${D.errors.map((e) => `⚠ ${esc(e)}`).join('<br>')}</div><p class="note">Un mazzo non valido si può salvare, ma non compare nel gioco finché non è a posto.</p>`
      : '<div class="ok">✔ Mazzo valido: comparirà nel gioco.</div>';
    $('#deck-pane').innerHTML = `
      ${field('Nome del mazzo', '', `<input id="d-name" value="${esc(D.name)}" maxlength="60">`)}
      <p class="note">${D.key ? `File: decks/${esc(D.key)}.txt` : 'Il file viene creato al primo salvataggio.'}</p>
      <div style="margin:8px 0">${errs}</div>
      ${['mazzo', 'territori', 'token'].map((k) => `<h3>${SECTION_NAMES[k]} (${total(D.sections[k])})</h3>${lines(k)}`).join('')}
      <div class="actions"><button class="primary" id="save-deck">💾 Salva mazzo</button>
        ${D.key ? '<span class="grow"></span><button class="danger" id="del-deck">Elimina mazzo</button>' : ''}</div>`;
    $('#d-name').oninput = (e) => { D.name = e.target.value; D.dirty = true; status(); };
    $('#deck-pane').querySelectorAll('[data-inc]').forEach((b) => b.onclick = () => changeCount(b.dataset.inc, 1));
    $('#deck-pane').querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => changeCount(b.dataset.dec, -1));
    $('#save-deck').onclick = saveDeck;
    if (D.key) $('#del-deck').onclick = deleteDeck;
  }

  let validateTimer = null;
  function validateDeckSoon(delay = 300) {
    clearTimeout(validateTimer);
    validateTimer = setTimeout(async () => {
      if (!S.deck) return;
      try {
        const res = await api('/api/deck/validate', { sections: S.deck.sections });
        S.deck.errors = res.errors;
        if ($('#deck-pane')) renderDeckPane();
      } catch (err) { toast(err.message, false); }
    }, delay);
  }

  async function saveDeck() {
    try {
      const res = await api('/api/deck', { originalKey: S.deck.key || '', name: S.deck.name, sections: S.deck.sections });
      await reload();
      S.deck.dirty = false;
      S.deck.key = res.key;
      S.deck.errors = res.errors;
      renderDecks();
      toast(res.errors.length ? 'Mazzo salvato (non ancora valido: non compare nel gioco).' : 'Mazzo salvato: compare nel gioco.', true);
    } catch (err) { toast(err.message, false); }
  }

  async function deleteDeck() {
    if (!confirm(`Eliminare il mazzo "${S.deck.name}"? Il file decks/${S.deck.key}.txt viene cancellato.`)) return;
    try {
      await api('/api/deck/delete', { key: S.deck.key });
      await reload();
      S.deck = null;
      renderDecks();
      toast('Mazzo eliminato.');
    } catch (err) { toast(err.message, false); }
  }

  window.addEventListener('beforeunload', (e) => {
    if (S.card.dirty || (S.deck && S.deck.dirty)) { e.preventDefault(); e.returnValue = ''; }
  });

  // ---------- avvio ----------
  (async function boot() {
    try {
      await reload();
    } catch (_) {
      $('#view').className = '';
      $('#view').innerHTML = `<section class="pane" style="max-width:640px;margin:40px auto">
        <h2>Lo Studio funziona solo sul tuo PC</h2>
        <p>Questa pagina ha bisogno del programma dello Studio, che salva nei file del progetto. Avvialo dalla cartella del progetto:</p>
        <pre style="background:#111;padding:10px;border-radius:8px">python tools/studio.py</pre>
        <p class="note">Si apre da solo su http://127.0.0.1:8770.</p></section>`;
      return;
    }
    if (!S.data.sets.length) S.tab = 'sets';
    render();
  })();
})();
