/* ShatteredTCG — interfaccia del tavolo di prova (gioco sullo stesso PC). */
(function () {
  'use strict';

  const DATA = window.SHATTERED_DATA;
  const E = window.ShatteredEngine.createEngine(DATA);
  // Online l'ospite riceve le carte che non può vedere senza id: le mostra come questa carta segnaposto.
  const HIDDEN_ID = '__coperta';
  DATA.cards[HIDDEN_ID] = { id: HIDDEN_ID, name: 'Carta coperta', kind: 'Coperta', atk: null, def: null, level: 0, text: '', image: '' };
  const SAVE_KEY = 'shattered-save-v1';
  const DK = window.ShatteredDecks;
  const CPU = window.ShatteredCPU ? window.ShatteredCPU.createCpu(DATA) : null;
  const CPU_LEVELS = { facile: 'Facile' };
  const ST = window.ShatteredStats || { event() {}, feedbackEnabled: () => false, sendFeedback: () => Promise.resolve(false) };

  // Aggiunge ai mazzi di prova quelli creati nel costruttore (solo i validi).
  function refreshCustomDecks() {
    for (const key of Object.keys(DATA.decks)) if (key.startsWith(DK.CUSTOM_PREFIX)) delete DATA.decks[key];
    Object.assign(DATA.decks, DK.playableCustom(localStorage, DATA.cards));
  }
  refreshCustomDecks();
  const $ = (sel) => document.querySelector(sel);
  const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  let state = null;     // stato del motore
  let history = [];     // stati precedenti, per Annulla
  const ui = {
    hotseat: true,      // true = mani nascoste, si passa il PC; false = vista libera
    viewer: 0,          // il giocatore che sta guardando lo schermo
    selected: null,     // uid della carta selezionata
    mode: null,         // { kind: 'tributes' | 'attackTarget', ... }
    pass: null,         // giocatore a cui passare il PC (schermata di passaggio)
    modal: null,        // { kind: 'pile' | 'start' | 'rules' | 'online', ... }
    online: null,       // { role: 'host' | 'guest', seat, net, status, code, name, deckKey, peerName, started, canUndo, error }
    cpu: null,          // { seat, level, fast }: partita contro la CPU
    cpuFocus: null,     // carta su cui la CPU sta per agire (evidenziata)
    wasOver: false,     // la partita era già finita all'ultimo aggiornamento
    feedbackAsked: false, // il modulo di commento è già stato proposto in questa partita
  };
  const GUEST_SEAT = 1;

  // ---------- azioni ----------
  function dispatch(action, fromCpu = false) {
    if (!fromCpu && cpuBusy()) { toast('Aspetta un attimo: la CPU sta giocando.', true); return false; }
    // Online, l'ospite non applica le regole: manda l'azione a chi ha creato la partita.
    if (ui.online && ui.online.role === 'guest') {
      ui.online.net.send({ t: 'action', action: { ...action } });
      ui.mode = null;
      render();
      return true;
    }
    try {
      const next = E.apply(state, action);
      history.push(state);
      if (history.length > 300) history.shift();
      state = next;
      ui.mode = null;
      $('#toast').hidden = true;
      if (ui.selected && !state.cards[ui.selected]) ui.selected = null;
      afterChange();
      return true;
    } catch (e) {
      if (e instanceof window.ShatteredEngine.RuleError) { toast(e.message); return false; }
      throw e;
    }
  }
  const can = (action) => E.check(state, action);

  function undo() {
    if (ui.online && ui.online.role === 'guest') { ui.online.net.send({ t: 'undo' }); return; }
    if (!history.length) return;
    state = history.pop();
    if (ui.cpu) {
      cancelCpu();
      ui.cpuWait = null;
      while (history.length && cpuToAct(state)) state = history.pop();   // salta anche le mosse della CPU
      ui.cpu.seen = state.eventSeq || 0;                                  // non reagire di nuovo a cose annullate
    }
    ui.mode = null; ui.selected = null;
    afterChange();
    toast('Azione annullata.', true);
  }

  // ---------- online ----------
  function broadcast() {
    if (ui.online && ui.online.role === 'host' && state) {
      // All'ospite va solo ciò che può vedere: niente mano e Mazzo dell'host, niente seme dei mescolamenti.
      ui.online.net.send({ t: 'state', state: E.viewFor(state, GUEST_SEAT, { ownDeck: true }), canUndo: history.length > 0 });
    }
  }

  function onlineEvents() {
    return {
      onStatus(status, detail) {
        const o = ui.online;
        if (!o) return;
        o.status = status;
        if (status === 'waiting') o.code = detail;
        if (status === 'error') o.error = detail;
        if (status === 'connected' && o.role === 'guest') {
          const deck = DATA.decks[o.deckKey];
          o.net.send({ t: 'hello', name: o.name, deck: { name: deck.name, main: deck.main, territories: deck.territories, tokens: deck.tokens } });
        }
        if (status === 'connected' && o.role === 'host' && o.started) broadcast();
        if (status === 'disconnected') {
          toast(o.role === 'host'
            ? 'Il tuo amico si è disconnesso: può ricollegarsi con lo stesso codice.'
            : 'Collegamento perso: apri "Online" e unisciti di nuovo con lo stesso codice.');
        }
        render();
      },
      onMessage(msg) {
        const o = ui.online;
        if (!o || !msg || typeof msg !== 'object') return;
        if (o.role === 'host') return onHostMessage(msg);
        return onGuestMessage(msg);
      },
    };
  }

  function onHostMessage(msg) {
    const o = ui.online;
    if (msg.t === 'hello') {
      o.peerName = String(msg.name || 'Ospite').slice(0, 30);
      if (o.started) { broadcast(); return; }          // si è ricollegato: riceve la partita in corso
      const deck = msg.deck || {};
      const check = DK.validate({ main: deck.main || [], territories: deck.territories || [], tokens: deck.tokens || [] }, DATA.cards);
      if (check.errors.length) { o.net.send({ t: 'error', message: `Il tuo mazzo non è valido: ${check.errors[0]}` }); return; }
      DATA.decks['remote:guest'] = { name: deck.name || 'Mazzo ospite', main: deck.main, territories: deck.territories, tokens: [...new Set(deck.tokens)] };
      state = E.newGame({ decks: [o.deckKey, 'remote:guest'], names: [o.name, o.peerName], seed: (Math.random() * 2 ** 32) >>> 0 });
      history = [];
      o.started = true;
      resetGameFlags();
      ST.event('online-creata');
      ui.hotseat = true; ui.modal = null; ui.selected = null; ui.mode = null;
      afterChange();
      return;
    }
    if (msg.t === 'action' && msg.action) {
      const action = { ...msg.action, player: GUEST_SEAT };   // l'ospite agisce sempre come Giocatore 2
      try {
        const next = E.apply(state, action);
        history.push(state);
        state = next;
        if (ui.selected && !state.cards[ui.selected]) ui.selected = null;
        afterChange();
      } catch (e) {
        if (e instanceof window.ShatteredEngine.RuleError) o.net.send({ t: 'error', message: e.message });
        else throw e;
      }
      return;
    }
    if (msg.t === 'undo') {
      if (!history.length) { o.net.send({ t: 'error', message: 'Niente da annullare.' }); return; }
      undo();
      o.net.send({ t: 'info', message: 'Azione annullata.' });
      toast(`${o.peerName} ha annullato l'ultima azione.`, true);
    }
  }

  function onGuestMessage(msg) {
    const o = ui.online;
    if (msg.t === 'state' && msg.state) {
      state = msg.state;
      for (const c of Object.values(state.cards)) if (!c.id) c.id = HIDDEN_ID;
      if (!o.started) { resetGameFlags(); ST.event('online-unito'); }
      o.started = true;
      o.canUndo = !!msg.canUndo;
      if (ui.modal && ui.modal.kind === 'online') ui.modal = null;
      if (ui.selected && !state.cards[ui.selected]) ui.selected = null;
      ui.viewer = o.seat; ui.pass = null; ui.hotseat = true;
      $('#toast').hidden = true;
      checkGameOver();
      render();
    } else if (msg.t === 'error') {
      toast(msg.message);
    } else if (msg.t === 'info') {
      toast(msg.message, true);
    }
  }

  function startOnline(role) {
    const name = ($('#on-name').value.trim() || (role === 'host' ? 'Giocatore 1' : 'Giocatore 2')).slice(0, 30);
    const deckKey = $('#on-deck').value;
    try { localStorage.setItem('shattered-online-name', name); } catch (_) { /* ignora */ }
    const o = { role, seat: role === 'host' ? 0 : GUEST_SEAT, name, deckKey, status: 'starting', started: false, error: null };
    cancelCpu();
    ui.cpu = null;                        // l'online non si gioca contro la CPU
    ui.online = o;
    try {
      o.net = role === 'host'
        ? window.ShatteredNet.host(onlineEvents())
        : window.ShatteredNet.join($('#on-code').value, onlineEvents());
      if (role === 'guest') o.code = o.net.code;
    } catch (e) {
      ui.online = null;
      toast(e.message);
    }
    render();
  }

  function leaveOnline() {
    if (ui.online && ui.online.net) ui.online.net.close();
    ui.online = null;
    ui.modal = { kind: 'start' };
    render();
  }

  // Nuova partita: si potrà di nuovo proporre il modulo di commento.
  function resetGameFlags() { ui.wasOver = false; ui.feedbackAsked = false; }

  // Quando la partita finisce: conta l'evento e propone il modulo di commento (una volta per partita).
  function checkGameOver() {
    const over = state.phase === 'over';
    if (over && !ui.wasOver) {
      ST.event('partita-finita');
      if (ST.feedbackEnabled() && !ui.feedbackAsked) {
        ui.feedbackAsked = true;
        ui.modal = { kind: 'feedback' };
      }
    }
    ui.wasOver = over;
  }

  // Chi deve guardare lo schermo adesso.
  function desiredViewer() {
    if (state.battle) return state.battle.defender;
    return state.active;
  }

  function afterChange() {
    if (ui.online) {                      // online ognuno guarda sempre il proprio lato
      ui.viewer = ui.online.seat;
      ui.pass = null;
      if (ui.online.role === 'host') { save(); broadcast(); }
      checkGameOver();
      render();
      return;
    }
    if (ui.cpu) {
      ui.viewer = 1 - ui.cpu.seat;
      ui.pass = null;
      save();
      checkGameOver();
      render();
      scheduleCpu();
      return;
    }
    const want = desiredViewer();
    if (want !== ui.viewer) {
      if (ui.hotseat && state.phase !== 'over') ui.pass = want;
      else ui.viewer = want;
    }
    save();
    checkGameOver();
    render();
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state, hotseat: ui.hotseat, viewer: ui.viewer, cpu: ui.cpu })); } catch (_) { /* ignora */ }
  }

  // ---------- CPU ----------
  // La CPU prepara un piano (una o più azioni) e lo esegue una mossa per volta.
  // Dopo ogni sua attivazione (Sigillo, Fenditura, Collasso) si ferma: tu puoi rispondere, poi premi "Continua".
  let cpuTimer = null;
  let cpuQueue = [];
  let cpuSteps = 0;          // mosse della CPU in questo turno (sicurezza contro i cicli)
  let cpuTurn = null;
  const cpuOpts = (s, seen) => ({ can: (a) => E.check(s, a), blockOptions: E.blockOptions, seen });
  // In questo stato tocca alla CPU (senza contare le reazioni agli eventi già visti)?
  const cpuToAct = (s) => !!(ui.cpu && CPU && CPU.plan(s, ui.cpu.seat, cpuOpts(s, s.eventSeq || 0)).actions.length);
  const cpuBusy = () => !!(ui.cpu && (cpuTimer || cpuQueue.length));
  function cancelCpu() { clearTimeout(cpuTimer); cpuTimer = null; cpuQueue = []; ui.cpuFocus = null; }

  function scheduleCpu() {
    clearTimeout(cpuTimer); cpuTimer = null;
    if (!ui.cpu || !CPU || !state || state.phase === 'over' || ui.modal || ui.cpuWait) { ui.cpuFocus = null; return; }
    if (!cpuQueue.length) {
      const p = CPU.plan(state, ui.cpu.seat, cpuOpts(state, ui.cpu.seen || 0));
      ui.cpu.seen = p.seen;
      cpuQueue = p.actions.slice();
      if (!cpuQueue.length) { ui.cpuFocus = null; return; }
    }
    const next = cpuQueue[0];
    ui.cpuFocus = next.uid || next.attacker || next.blocker || null;
    render();
    // Le azioni "di contorno" (effetti continui, annunci) vanno più veloci.
    const quick = next.type === 'aura' || next.type === 'announce';
    cpuTimer = setTimeout(cpuStep, quick ? 200 : (ui.cpu.fast ? 250 : 900));
  }

  function cpuStep() {
    cpuTimer = null;
    ui.cpuFocus = null;
    if (!ui.cpu || !state || state.phase === 'over') { cpuQueue = []; return; }
    if (cpuTurn !== state.turn) { cpuTurn = state.turn; cpuSteps = 0; }
    cpuSteps += 1;
    const seat = ui.cpu.seat;
    let action = cpuQueue.shift();
    if (!action) return scheduleCpu();
    if (cpuSteps > 150 && state.active === seat) { cpuQueue = []; action = { type: 'endTurn', player: seat }; }   // non dovrebbe mai servire
    if (E.check(state, action)) {          // il piano non vale più (es. hai cambiato il tavolo): se ne fa uno nuovo
      cpuQueue = [];
      if (state.active === seat && cpuSteps > 140) dispatch({ type: 'endTurn', player: seat }, true);
      return scheduleCpu();
    }
    if (action.type === 'activate') {
      // Dopo un'attivazione la CPU aspetta: puoi rispondere con le tue carte, poi "Continua".
      cpuQueue = [];
      ui.cpuWait = { uid: action.uid, name: DATA.cards[state.cards[action.uid].id].name };
      toast(`La CPU attiva ${ui.cpuWait.name}. Vuoi rispondere? Poi premi "Continua".`, true);
    }
    dispatch(action, true);
  }

  function cpuContinue() {
    ui.cpuWait = null;
    render();
    scheduleCpu();
  }

  let toastTimer = null;
  function toast(msg, info) {
    const el = $('#toast');
    el.textContent = msg;
    el.className = info ? 'info' : '';
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
  }

  // ---------- carta in grande ----------
  function zoomCard(uid) {
    const c = uid && state && state.cards[uid];
    if (!c || !visible(c)) return;
    const d = def(c);
    let el = $('#zoom');
    if (!el) {
      el = document.createElement('div');
      el.id = 'zoom';
      el.addEventListener('click', closeZoom);
      document.body.appendChild(el);
    }
    const stats = d.atk !== null && ['monster', 'suprema'].includes(c.zone)
      ? `<div class="zoom-stats">ATK ${E.atkOf(c)} / DEF ${E.defOf(c)} in campo</div>` : '';
    el.innerHTML = `<img src="${esc(d.image)}" alt="${esc(d.name)}">${stats}<div class="zoom-hint">Clicca ovunque o premi Esc per chiudere</div>`;
    el.hidden = false;
  }
  function closeZoom() { const el = $('#zoom'); if (el) el.hidden = true; }
  const zoomOpen = () => { const el = $('#zoom'); return !!(el && !el.hidden); };

  // ---------- visibilità ----------
  function visible(c) {
    if (!ui.hotseat) return true;
    if (c.zone === 'gy' || c.zone === 'exile') return true;
    if (c.zone === 'hand') return c.owner === ui.viewer;
    if (c.zone === 'deck') return false;
    return c.faceUp || c.ctrl === ui.viewer;
  }
  const def = (c) => DATA.cards[c.id];

  // ---------- rendering ----------
  function cardHtml(c, extraClass = '') {
    const d = def(c);
    const show = visible(c);
    const classes = ['card', extraClass];
    if (['monster', 'suprema'].includes(c.zone) && c.pos === 'def') classes.push('def');
    if (!show) classes.push('back');
    else if (!c.faceUp && !['hand', 'gy', 'exile'].includes(c.zone)) classes.push('facedown-own');
    if (ui.selected === c.uid) classes.push('selected');
    if (ui.cpuFocus === c.uid) classes.push('cpu-focus');
    if (ui.mode && ui.mode.kind === 'tributes') {
      if (ui.mode.chosen.includes(c.uid)) classes.push('chosen');
      else if (ui.mode.options.includes(c.uid)) classes.push('choosable');
    }
    if (ui.mode && ui.mode.kind === 'attackTarget' && ui.mode.options.includes(c.uid)) classes.push('choosable');
    if (blockChoices().includes(c.uid)) classes.push('choosable');
    const style = show ? `style="background-image:url('${esc(d.image)}')"` : '';
    let inner = '';
    if (show && ['monster', 'suprema'].includes(c.zone) && d.atk !== null) {
      const a = E.atkOf(c), df = E.defOf(c);
      const cls = (v, base) => (v > base ? 'up' : v < base ? 'down' : '');
      inner += `<div class="badge"><span class="${cls(a, d.atk)}">${a}</span> / <span class="${cls(df, d.def)}">${df}</span></div>`;
    }
    if (c.counters) inner += `<div class="counter-badge">${c.counters}</div>`;
    if (c.zone === 'monster' || c.zone === 'suprema') {
      if (c.attacked) inner += '<div class="used-badge">ha attaccato</div>';
      else if (c.blocked) inner += '<div class="used-badge">ha bloccato</div>';
    }
    return `<div class="${classes.join(' ')}" data-uid="${c.uid}" ${style} title="${show ? esc(d.name) : 'Carta coperta'}">${inner}</div>`;
  }

  function slotHtml(kind, uid, label) {
    const content = uid ? cardHtml(state.cards[uid]) : `<span class="label">${label}</span>`;
    return `<div class="slot ${kind}">${content}</div>`;
  }

  function pileHtml(player, zone, label) {
    const p = state.players[player];
    const list = p[zone];
    const top = list.length && zone !== 'deck' ? state.cards[list[list.length - 1]] : null;
    const content = top ? cardHtml(top) : '';
    return `<div class="slot pile" data-pile="${zone}" data-player="${player}" title="Apri ${label}">
      ${content}<span class="label">${label}</span><span class="count">${list.length}</span></div>`;
  }

  // Token evocabili: quelli del mazzo e quelli nominati dal Territorio in campo (vale per tutti).
  function tokenChoices(p) {
    const ids = new Set(p.tokens);
    const t = E.territoryOf(state);
    if (t) {
      const text = DATA.cards[state.cards[t].id].text || '';
      for (const [id, d] of Object.entries(DATA.cards)) if (d.kind === 'Token' && text.includes(`"${d.name}"`)) ids.add(id);
    }
    return [...ids];
  }

  function halfHtml(player, bottom) {
    const p = state.players[player];
    const mons = p.monsters.map((u, i) => slotHtml('monster', u, `Entità ${i + 1}`)).join('');
    const sts = p.st.map((u, i) => slotHtml('st', u, `Sigillo / Fenditura ${i + 1}`)).join('');
    const rows = bottom
      ? `<div class="row-zones">${mons}</div><div class="row-zones">${sts}</div>`
      : `<div class="row-zones">${sts}</div><div class="row-zones">${mons}</div>`;
    const tokens = tokenChoices(p).map((id) => `<button class="small" data-act="token" data-player="${player}" data-token="${id}">+ ${esc(DATA.cards[id].name)}</button>`).join('');
    const info = `
      <div class="pinfo">
        <span class="name">${esc(p.name)}</span><span class="deck">${esc(p.deckName)}</span>
        <span class="lp">${p.lp}</span>
        <span class="lp-buttons">
          <button class="small" data-lp="-1000" data-player="${player}">−1000</button>
          <button class="small" data-lp="-500" data-player="${player}">−500</button>
          <button class="small" data-lp="-100" data-player="${player}">−100</button>
          <button class="small" data-lp="100" data-player="${player}">+100</button>
          <button class="small" data-lp="500" data-player="${player}">+500</button>
          <input type="number" step="50" placeholder="±LP" data-lp-input="${player}">
        </span>
        <span class="meta hand-limit">Mano ${p.hand.length} · max ${E.handLimitOf(p)}
          <button class="small" data-hl="-1" data-player="${player}" title="Abbassa il limite di mano (si controlla a fine turno)">−</button><button class="small" data-hl="1" data-player="${player}" title="Alza il limite di mano">+</button></span>
        <span class="meta">Suprema ${p.supremaEntries}/${E.RULES.maxSupremaEntries} · Schieramento ${p.normalSummonUsed ? 'usato' : 'disponibile'}</span>
        <span class="meta">${tokens}</span>
        <button class="small" data-act="draw" data-player="${player}">Pesca</button>
        <button class="small" data-act="shuffle" data-player="${player}">Mescola mazzo</button>
      </div>`;
    const field = `
      <div class="field">
        <div class="side">${slotHtml('suprema', p.suprema, 'Zona Suprema')}</div>
        <div class="rows">${rows}</div>
        <div class="side">${pileHtml(player, 'deck', 'Mazzo')}${pileHtml(player, 'gy', 'Rovine')}${pileHtml(player, 'exile', 'Vuoto')}</div>
      </div>`;
    const hand = handHtml(player, bottom);
    const active = state.active === player ? ' active' : '';
    return bottom
      ? `<div class="half bottom${active}">${field}${info}${hand}</div>`
      : `<div class="half top${active}">${hand}${info}${field}</div>`;
  }

  function handHtml(player, bottom) {
    const p = state.players[player];
    const showCards = !ui.hotseat || player === ui.viewer;
    if (!showCards && !bottom) {
      const backs = p.hand.map(() => '<div class="card back" style="--card-w:46px;--card-h:64px;width:46px;height:64px"></div>').join('');
      return `<div class="hand" style="min-height:auto">${backs || '<span class="empty">Nessuna carta in mano</span>'}</div>`;
    }
    const cards = p.hand.map((u) => cardHtml(state.cards[u])).join('');
    return `<div class="hand-label">Mano di ${esc(p.name)}</div><div class="hand">${cards || '<span class="empty">Nessuna carta in mano</span>'}</div>`;
  }

  function renderTopbar() {
    const phases = E.PHASES.map((ph) => `<span class="phase${state.phase === ph ? ' current' : ''}">${E.PHASE_NAMES[ph]}</span>`).join('');
    const p = state.players[state.active];
    const over = state.phase === 'over';
    const canAdvance = !over && state.phase !== 'setup' && ui.viewer === state.active && !state.battle;
    const o = ui.online;
    const canUndo = o && o.role === 'guest' ? o.canUndo : history.length > 0;
    const statusText = { connected: 'connesso', waiting: 'in attesa', disconnected: 'disconnesso', connecting: 'collegamento…', error: 'errore', starting: 'avvio…' };
    const badge = o
      ? `<span class="online-badge ${o.status}">🌐 Online · ${esc(o.code || '')} · ${o.peerName ? esc(o.peerName) + ' · ' : ''}${statusText[o.status] || o.status}</span>`
      : ui.cpu
        ? `<span class="online-badge connected">🤖 Contro la CPU · ${CPU_LEVELS[ui.cpu.level] || ui.cpu.level}${state.active === ui.cpu.seat && !over ? ' · sta giocando…' : ''}</span>
           <button data-act="cpuFast" class="${ui.cpu.fast ? 'primary' : ''}" title="Pause più brevi tra le mosse della CPU">⏩ Veloce</button>
           ${ui.cpuWait ? `<button class="primary pulse" data-act="cpuContinue" title="Hai finito di rispondere: la CPU risolve la sua carta">▶ Continua (${esc(ui.cpuWait.name)})</button>` : ''}`
        : '';
    $('#topbar').innerHTML = `
      <span class="title">SHATTERED · tavolo di prova</span>
      ${badge}
      <span class="turn">Turno <b>${state.turn}</b> · tocca a <b>${esc(p.name)}</b></span>
      <span class="phases">${over ? '<span class="phase current">Partita finita</span>' : phases}</span>
      <button class="primary" data-act="next" ${canAdvance ? '' : 'disabled'}>Fase successiva ▶</button>
      <button data-act="endturn" ${canAdvance ? '' : 'disabled'}>Fine turno ⏭</button>
      <span class="spacer"></span>
      <button data-act="undo" ${canUndo ? '' : 'disabled'} title="Annulla l'ultima azione">↶ Annulla</button>
      ${o || ui.cpu ? '' : `<button data-act="view">${ui.hotseat ? 'Mani nascoste' : 'Vista libera'}</button>`}
      <button data-act="rules">Regole</button>
      <a class="button" href="multiverso.html" target="_blank">Il Multiverso</a>
      ${o ? '<button data-act="leaveOnline" class="danger">Esci dall\'online</button>' : `<a class="button" href="deckbuilder.html">Mazzi</a>
      <button data-act="online">Gioca online</button>
      <button data-act="new">Nuova partita</button>`}`;
  }

  // Zona condivisa al centro del tavolo: il Territorio vale per entrambi i giocatori.
  function centerHtml() {
    const uid = E.territoryOf(state);
    const c = uid ? state.cards[uid] : null;
    const pool = state.territoryPool || [];
    const info = c
      ? `<b>${esc(DATA.cards[c.id].name)}</b><span>Territorio condiviso · portato da ${esc(state.players[c.owner].name)}</span>`
      : '<b>Nessun Territorio</b>';
    const aside = pool.length
      ? `<span title="${esc(pool.map((t) => `${DATA.cards[t.id].name} (di ${state.players[t.owner].name})`).join(' · '))}">A lato del campo: ${pool.length}</span>`
      : '';
    return `<div class="center-zone"><div class="center-line"></div>
      <div class="territory-zone">${slotHtml('territory', uid, 'Territorio')}<div class="territory-info">${info}${aside}</div></div>
      <div class="center-line"></div></div>`;
  }

  function render() {
    if (!state) { renderOverlay(); return; }
    renderTopbar();
    const bottom = ui.viewer;
    const top = 1 - bottom;
    $('#board').innerHTML = halfHtml(top, false) + centerHtml() + halfHtml(bottom, true);
    renderSidebar();
    renderLog();
    renderOverlay();
  }

  function renderLog() {
    const el = $('#log');
    el.innerHTML = state.log.map((e) => `<div class="entry${e.text.startsWith('—') ? ' turn' : ''}">${esc(e.text)}</div>`).join('');
    el.scrollTop = el.scrollHeight;
  }

  // ---------- pannello laterale ----------
  function btn(label, action, opts = {}) {
    const err = opts.disabledWhy || (action ? can(action) : null);
    const id = registerAction(action, opts.run);
    return `<button class="${opts.cls || ''}" data-run="${id}" ${err ? `disabled title="${esc(err)}"` : ''}>${label}</button>`;
  }
  let actionRegistry = [];
  function registerAction(action, run) {
    actionRegistry.push(run || (() => dispatch(action)));
    return actionRegistry.length - 1;
  }

  function blockChoices() {
    if (!state.battle || ui.viewer !== state.battle.defender) return [];
    return E.blockOptions(state, state.battle.defender).all.map((c) => c.uid);
  }

  function renderSidebar() {
    actionRegistry = [];
    const prev = $('#preview');
    const acts = $('#actions');
    const c = ui.selected && state.cards[ui.selected];

    // Anteprima
    if (c && visible(c)) {
      const d = def(c);
      const stats = d.atk !== null && ['monster', 'suprema'].includes(c.zone) ? `<div class="stats">ATK ${E.atkOf(c)} / DEF ${E.defOf(c)}${c.faceUp ? '' : ' · coperta'}</div>` : '';
      prev.innerHTML = `<div class="preview-tools">
          <button class="small" data-act="zoomCard" title="Vedi la carta in grande (anche: doppio clic su una carta)">🔍 Ingrandisci</button>
          <button class="small" data-act="closePreview" title="Chiudi l'anteprima (anche: Esc)">✕ Chiudi</button>
        </div>
        <img src="${esc(d.image)}" alt="${esc(d.name)}" data-act="zoomCard" title="Clicca per ingrandire">${stats}`;
    } else if (c) {
      prev.innerHTML = `<div class="preview-tools"><button class="small" data-act="closePreview">✕ Chiudi</button></div><div class="hint">Carta coperta.</div>`;
    } else {
      prev.innerHTML = `<div class="hint">Clicca una carta per vederla e scegliere cosa farne.<br>Clicca Mazzo, Rovine o Vuoto per aprirli.</div>`;
    }

    // Modalità speciali
    if (state.battle) return renderBlockPanel(acts);
    if (ui.mode && ui.mode.kind === 'tributes') return renderTributePanel(acts);
    if (ui.mode && ui.mode.kind === 'attackTarget') {
      acts.innerHTML = `<div class="note">La Suprema sceglie il bersaglio: clicca un'Entità avversaria evidenziata.</div>
        <div class="row">${btn('Annulla', null, { run: () => { ui.mode = null; render(); } })}</div>`;
      return;
    }
    if (!c) { acts.innerHTML = phaseHelp(); return; }
    acts.innerHTML = cardActions(c);
  }

  function phaseHelp() {
    const tips = {
      draw: 'Fase di Pescata: la pescata è automatica. Passa alla fase successiva.',
      prep: 'Fase di Preparazione: risolvi gli effetti "all\'inizio del turno" e i Token del Territorio (pulsanti "+ Token").',
      main1: 'Fase Principale: Schiera, copri e attiva carte. Clicca una carta della mano.',
      battle: 'Battaglia: clicca una tua Entità in Attacco e scegli "Attacca".',
      main2: 'Seconda Fase Principale.',
      end: `Fase Finale: se hai più di ${E.handLimitOf(state.players[state.active])} carte, scartane fino a ${E.handLimitOf(state.players[state.active])} (clicca una carta della mano → Scarta).`,
      over: 'La partita è finita. Puoi iniziarne una nuova dalla barra in alto.',
    };
    return `<div class="note">${tips[state.phase] || ''}</div>`;
  }

  function renderTributePanel(acts) {
    const m = ui.mode;
    const d = def(state.cards[m.uid]);
    const sum = m.chosen.reduce((n, u) => n + (def(state.cards[u]).level || 0), 0);
    const action = { type: 'normalSummon', player: ui.viewer, uid: m.uid, set: m.set, tributes: m.chosen };
    const why = can(action);
    acts.innerHTML = `
      <div class="note">Schieramento di <b>${esc(d.name)}</b> (Livello ${d.level}): clicca le Entità da offrire.<br>
      ${d.level <= 6 ? 'Serve 1 Offerta.' : `Servono almeno 2 Offerte con somma dei livelli ≥ ${d.level}.`}<br>
      Scelti: ${m.chosen.length} · somma livelli: ${sum}</div>
      <div class="row">${btn(m.set ? 'Conferma (coperta)' : 'Conferma Schieramento', action, { cls: 'primary' })}
      ${btn('Annulla', null, { run: () => { ui.mode = null; render(); } })}</div>
      ${why ? `<div class="why">⚠ ${esc(why)}</div>` : ''}`;
  }

  function renderBlockPanel(acts) {
    const atk = state.cards[state.battle.attacker];
    const defender = state.battle.defender;
    if (ui.viewer !== defender) {
      acts.innerHTML = `<div class="note">In attesa che ${esc(state.players[defender].name)} scelga se bloccare.</div>`;
      return;
    }
    const opts = E.blockOptions(state, defender);
    acts.innerHTML = `
      <h4>Blocco</h4>
      <div class="note"><b>${esc(def(atk).name)}</b> (ATK ${E.atkOf(atk)}) ti attacca.<br>
      ${opts.mandatory.length ? 'Hai Entità in <b>Difesa</b>: devi bloccare con una di loro (evidenziate).' : 'Puoi bloccare con un\'Entità evidenziata oppure subire il danno.'}<br>
      Prima di decidere puoi attivare Fenditure o Collassi (clicca la carta).</div>
      <div class="row">
        ${ui.selected && blockChoices().includes(ui.selected)
          ? btn(`Blocca con ${esc(def(state.cards[ui.selected]).name)}`, { type: 'block', player: defender, blocker: ui.selected }, { cls: 'primary' })
          : ''}
        ${btn(`Non bloccare (subisci ${E.atkOf(atk)})`, { type: 'block', player: defender, blocker: null }, { cls: 'danger' })}</div>
      ${ui.selected && state.cards[ui.selected] ? cardActions(state.cards[ui.selected]) : ''}`;
  }

  // Elenco delle azioni possibili su una carta.
  function cardActions(c) {
    const d = def(c);
    const me = ui.viewer;
    const mine = c.ctrl === me || c.owner === me;
    const parts = [];
    const group = (title, buttons) => { if (buttons.length) parts.push(`<h4>${title}</h4><div class="row">${buttons.join('')}</div>`); };

    if (!visible(c)) {
      group('Carta coperta', moveButtons(c));
      return parts.join('');
    }

    if (c.zone === 'hand' && mine) {
      const main = [];
      if (d.kind === 'Entità') {
        const needs = (d.level || 0) >= 5;
        // Motivo per cui lo Schieramento non è possibile, a prescindere dalle Offerte.
        const blocked = normalSummonBlocker(c);
        const opt = (extra) => Object.assign(blocked ? { disabledWhy: blocked } : {}, extra);
        main.push(needs
          ? btn('Schiera (Offerte…)', null, opt({ run: () => startTributes(c, false), cls: 'primary' }))
          : btn('Schiera in Attacco', { type: 'normalSummon', player: me, uid: c.uid }, { cls: 'primary' }));
        main.push(needs
          ? btn('Schiera coperta (Offerte…)', null, opt({ run: () => startTributes(c, true) }))
          : btn('Schiera coperta', { type: 'normalSummon', player: me, uid: c.uid, set: true }));
        if (blocked) main.push(`<div class="why">⚠ ${esc(blocked)}</div>`);
      }
      if (d.kind === 'Suprema') main.push(btn('Richiama nella Zona Suprema', { type: 'specialSummon', player: me, uid: c.uid }, { cls: 'primary' }));
      if (d.kind === 'Sigillo') main.push(btn('Attiva', { type: 'activate', player: me, uid: c.uid }, { cls: 'primary' }));
      if (d.kind === 'Collasso') main.push(btn('Attiva dalla mano (costo extra)', { type: 'activate', player: me, uid: c.uid }));
      if (['Sigillo', 'Fenditura', 'Collasso'].includes(d.kind)) main.push(btn('Copri', { type: 'setST', player: me, uid: c.uid }));
      group('Gioca', main);
      if (d.kind === 'Entità') {
        group('Richiamo (per effetto)', [
          btn('In Attacco', { type: 'specialSummon', player: me, uid: c.uid, pos: 'atk' }),
          btn('In Difesa', { type: 'specialSummon', player: me, uid: c.uid, pos: 'def' }),
          btn('Coperta in Difesa', { type: 'specialSummon', player: me, uid: c.uid, pos: 'def', faceDown: true }),
        ]);
      }
    }

    if (['monster', 'suprema'].includes(c.zone)) {
      const field = [];
      if (c.ctrl === me) {
        if (state.phase === 'battle') field.push(c.zone === 'suprema'
          ? btn('Attacca (scegli bersaglio)', null, { run: () => startAttackTarget(c), cls: 'primary' })
          : btn('Attacca', { type: 'attack', player: me, attacker: c.uid }, { cls: 'primary' }));
        if (c.faceUp) field.push(btn('Cambia posizione', { type: 'changePos', player: me, uid: c.uid }));
        else field.push(btn('Scopri (in Attacco)', { type: 'flipSummon', player: me, uid: c.uid }));
        field.push(btn('Annuncia effetto', { type: 'announce', player: me, uid: c.uid }));
      }
      group('Sul campo', field);
      group('Modifica ATK', [-500, -100, 100, 500].map((v) => btn(`${v > 0 ? '+' : ''}${v}`, { type: 'stat', player: me, uid: c.uid, atk: v }, { cls: 'small' })));
      group('Modifica DEF', [-500, -100, 100, 500].map((v) => btn(`${v > 0 ? '+' : ''}${v}`, { type: 'stat', player: me, uid: c.uid, def: v }, { cls: 'small' })));
    }

    if (c.zone === 'st' && c.ctrl === me) {
      const st = [];
      if (!c.faceUp) st.push(btn('Attiva', { type: 'activate', player: me, uid: c.uid }, { cls: 'primary' }));
      st.push(btn('Risolta → Rovine', { type: 'move', player: me, uid: c.uid, to: 'gy' }));
      group('Sigillo / Fenditura', st);
    }
    if (c.zone === 'territory') {
      group('Territorio', [btn('Annuncia effetto', { type: 'announce', player: me, uid: c.uid })]);
      const pool = state.territoryPool || [];
      if (pool.length) {
        group('Cambia Territorio (per effetto, es. Sovrano Senza Mondo)', pool.map((t) =>
          btn(`→ ${esc(DATA.cards[t.id].name)} <span class="note">(di ${esc(state.players[t.owner].name)})</span>`, { type: 'changeTerritory', player: me, territoryId: t.id })));
      }
    }

    if (['monster', 'suprema', 'st', 'territory'].includes(c.zone)) {
      group('Segnalini', [btn('+1', { type: 'counter', player: me, uid: c.uid, delta: 1 }, { cls: 'small' }), btn('−1', { type: 'counter', player: me, uid: c.uid, delta: -1 }, { cls: 'small' })]);
    }

    if (['gy', 'exile', 'deck'].includes(c.zone) && d.kind !== 'Token' && ['Entità', 'Suprema'].includes(d.kind)) {
      group('Richiamo (per effetto)', d.kind === 'Suprema'
        ? [btn('Nella Zona Suprema', { type: 'specialSummon', player: c.owner, uid: c.uid })]
        : [btn('In Attacco', { type: 'specialSummon', player: c.owner, uid: c.uid, pos: 'atk' }), btn('In Difesa', { type: 'specialSummon', player: c.owner, uid: c.uid, pos: 'def' })]);
    }
    group('Sposta (per effetto)', moveButtons(c));
    return parts.join('') || '<div class="note">Nessuna azione disponibile.</div>';
  }

  function moveButtons(c) {
    const me = ui.viewer;
    const opts = [['hand', 'In mano'], ['gy', c.zone === 'hand' ? 'Scarta' : (['monster', 'suprema'].includes(c.zone) ? 'Distruggi → Rovine' : 'Rovine')], ['exile', 'Manda nel Vuoto'], ['deckTop', 'In cima al mazzo'], ['deckBottom', 'In fondo al mazzo']];
    return opts.filter(([to]) => !(to === c.zone || (to.startsWith('deck') && c.zone === 'deck')))
      .map(([to, label]) => btn(label, { type: 'move', player: me, uid: c.uid, to }, { cls: 'small' }));
  }

  // Errore dello Schieramento che NON dipende dalle Offerte scelte (fase, turno, già usata...).
  function normalSummonBlocker(c) {
    const err = can({ type: 'normalSummon', player: ui.viewer, uid: c.uid, tributes: [] });
    if (!err || /offert/i.test(err)) return null;
    return err;
  }

  function startTributes(c, set) {
    const blocked = normalSummonBlocker(c);
    if (blocked) { toast(blocked); return; }
    const options = state.players[ui.viewer].monsters.filter(Boolean);
    if (!options.length) { toast('Non hai Entità da offrire nelle zone Entità.'); return; }
    ui.mode = { kind: 'tributes', uid: c.uid, set, chosen: [], options };
    render();
  }

  function startAttackTarget(c) {
    const foe = 1 - ui.viewer;
    const p = state.players[foe];
    const options = p.monsters.filter(Boolean).concat(p.suprema ? [p.suprema] : []);
    const err = can({ type: 'attack', player: ui.viewer, attacker: c.uid, target: options[0] });
    if (!options.length) { toast('La Suprema non può attaccare direttamente e l\'avversario non ha Entità.'); return; }
    if (err) { toast(err); return; }
    ui.mode = { kind: 'attackTarget', attacker: c.uid, options };
    render();
  }

  // ---------- finestre ----------
  function renderOverlay() {
    const el = $('#overlay');
    el.classList.toggle('opaque', ui.pass !== null);
    if (ui.pass !== null) {
      const name = state.players[ui.pass].name;
      const why = state.battle
        ? `${esc(state.players[1 - state.battle.defender].name)} ti sta attaccando: scegli se bloccare.`
        : state.phase === 'setup' ? 'Devi scegliere chi inizia.'
        : (ui.pass === state.active ? 'È il tuo turno.' : 'Tocca a te guardare lo schermo.');
      el.innerHTML = `<div class="modal pass"><h2>Passa il PC a ${esc(name)}</h2><p>${why}</p>
        <button class="primary" data-act="takeover">Sono ${esc(name)}: mostra la mia mano</button></div>`;
      el.hidden = false;
      return;
    }
    if (!ui.modal && state.phase === 'setup') { el.hidden = false; el.innerHTML = chooseFirstModal(); return; }
    if (!ui.modal) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    if (ui.modal.kind === 'pile') el.innerHTML = pileModal();
    else if (ui.modal.kind === 'start') el.innerHTML = startModal();
    else if (ui.modal.kind === 'rules') el.innerHTML = rulesModal();
    else if (ui.modal.kind === 'online') el.innerHTML = onlineModal();
    else if (ui.modal.kind === 'feedback') el.innerHTML = feedbackModal();
  }

  function chooseFirstModal() {
    const t = state.cards[E.territoryOf(state)];
    const d = DATA.cards[t.id];
    const chooser = state.players[state.chooser];
    const owner = state.players[t.owner];
    const card = `<div class="card" style="background-image:url('${esc(d.image)}');width:180px;height:252px;flex:none" data-zoom="${t.uid}" title="${esc(d.name)}"></div>`;
    const info = `<p>È uscito <b>${esc(d.name)}</b>, il Territorio di <b>${esc(owner.name)}</b>: vale per entrambi.</p>
      <p class="note">Il campo favorisce ${esc(owner.name)}, quindi ${esc(chooser.name)} sceglie chi inizia. Chi inizia non pesca e non attacca al primo turno.</p>`;
    const mine = !ui.online || ui.online.seat === state.chooser;
    const actions = mine && ui.viewer === state.chooser
      ? `<button class="primary" data-act="chooseFirst" data-first="${state.chooser}">Inizio io (${esc(chooser.name)})</button>
         <button class="primary" data-act="chooseFirst" data-first="${t.owner}">Inizia ${esc(owner.name)}</button>`
      : `<p>⏳ ${esc(chooser.name)} sta scegliendo chi inizia…</p>`;
    return `<div class="modal"><h2>Chi inizia?</h2>
      <div style="display:flex;gap:18px;align-items:flex-start">${card}<div>${info}<div class="footer" style="justify-content:flex-start">${actions}</div></div></div></div>`;
  }

  function deckOptions(sel) {
    refreshCustomDecks();
    const decks = Object.entries(DATA.decks).filter(([k]) => !k.startsWith('remote:'));
    const option = ([k, d]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(d.name)}</option>`;
    const builtIn = decks.filter(([k]) => !k.startsWith(DK.CUSTOM_PREFIX)).map(option).join('');
    const custom = decks.filter(([k]) => k.startsWith(DK.CUSTOM_PREFIX)).map(option).join('');
    return `<optgroup label="Mazzi di prova">${builtIn}</optgroup>` + (custom ? `<optgroup label="I miei mazzi">${custom}</optgroup>` : '');
  }

  function onlineModal() {
    const o = ui.online;
    let savedName = '';
    try { savedName = localStorage.getItem('shattered-online-name') || ''; } catch (_) { /* ignora */ }
    if (!o) {
      return `<div class="modal"><h2>Gioca online</h2>
        <p class="note">Gioca con un amico che sta da un'altra parte: uno crea la partita e manda il codice, l'altro si unisce. Serve internet.</p>
        <div class="form">
          <label>Il tuo nome</label><span><input id="on-name" value="${esc(savedName)}" placeholder="Come ti vede l'avversario"></span>
          <label>Il tuo mazzo</label><span><select id="on-deck">${deckOptions(Object.keys(DATA.decks)[0])}</select></span>
        </div>
        <div class="online-choices">
          <div class="online-box"><h3>Crea una partita</h3><p class="note">Ottieni un codice da mandare al tuo amico. Il tuo PC farà da arbitro: tienilo acceso.</p>
            <button class="primary" data-act="onlineHost">Crea partita</button></div>
          <div class="online-box"><h3>Unisciti</h3><p class="note">Scrivi il codice che ti ha mandato il tuo amico.</p>
            <input id="on-code" placeholder="Es. K7QF2M" maxlength="8" style="text-transform:uppercase;width:140px"> <button class="primary" data-act="onlineJoin">Unisciti</button></div>
        </div>
        <p class="note">Si gioca tra amici, con fiducia: i dati della partita arrivano su entrambi i PC.</p>
        <div class="footer"><button data-act="${state ? 'closeModal' : 'new'}">Indietro</button></div></div>`;
    }
    const err = o.error ? `<div class="why" style="margin:10px 0">⚠ ${esc(o.error)}</div>` : '';
    if (o.role === 'host') {
      const body = o.code
        ? `<p>Manda questo codice al tuo amico:</p><div class="online-code">${esc(o.code)}</div>
           <p class="note">Lui deve aprire l'app, cliccare <b>Gioca online</b> → <b>Unisciti</b> e scrivere il codice. La partita parte da sola quando si collega.</p>
           <p>${o.status === 'connected' ? '✔ Collegato: avvio della partita…' : '⏳ In attesa del tuo amico…'}</p>`
        : '<p>⏳ Creo la partita…</p>';
      return `<div class="modal"><h2>Partita online</h2>${body}${err}
        <div class="footer"><button class="danger" data-act="leaveOnline">Annulla</button></div></div>`;
    }
    return `<div class="modal"><h2>Partita online</h2>
      <p>${o.status === 'connected' ? '✔ Collegato: aspetto la partita…' : `⏳ Mi collego alla partita ${esc(o.code || '')}…`}</p>${err}
      <div class="footer"><button class="danger" data-act="leaveOnline">Annulla</button></div></div>`;
  }

  function feedbackModal() {
    const names = [...new Set(Object.values(DATA.cards).map((d) => d.name))].sort((a, b) => a.localeCompare(b));
    const list = names.map((n) => `<option value="${esc(n)}">`).join('');
    const votes = [1, 2, 3, 4, 5].map((v) => `<label class="vote"><input type="radio" name="fb-voto" value="${v}"> ${v}</label>`).join('');
    const winner = state.winner !== null && state.winner !== undefined ? `Ha vinto <b>${esc(state.players[state.winner].name)}</b>. ` : '';
    return `<div class="modal"><h2>Com'è andata?</h2>
      <p>${winner}Qualche risposta veloce aiuta a migliorare il gioco. È anonima e tutto è facoltativo.</p>
      <datalist id="fb-cards">${list}</datalist>
      <div class="form">
        <label>Carta più forte</label><span><input id="fb-forte" list="fb-cards" placeholder="Scrivi o scegli una carta" style="width:100%"></span>
        <label>Carta più inutile</label><span><input id="fb-inutile" list="fb-cards" placeholder="Scrivi o scegli una carta" style="width:100%"></span>
        <label>Voto alla partita</label><span class="votes">${votes} <span class="note">1 = noiosa, 5 = bellissima</span></span>
        <label>Come hai conosciuto il gioco?</label><span><select id="fb-fonte">
          <option value="">—</option>
          <option>Me l'ha mandato chi l'ha creato</option>
          <option>Gruppo Telegram</option>
          <option>Un amico</option>
          <option>Altro</option></select></span>
        <label>Commento</label><span><textarea id="fb-commento" rows="3" maxlength="500" placeholder="Facoltativo: cosa ti è piaciuto, cosa cambieresti" style="width:100%"></textarea></span>
      </div>
      <div class="footer"><button data-act="skipFeedback">Salta</button>
        <button class="primary" data-act="sendFeedback">Invia</button></div></div>`;
  }

  function submitFeedback() {
    const voto = document.querySelector('input[name="fb-voto"]:checked');
    const answers = {
      forte: $('#fb-forte').value.trim(),
      inutile: $('#fb-inutile').value.trim(),
      voto: voto ? voto.value : '',
      fonte: $('#fb-fonte').value,
      commento: $('#fb-commento').value.trim(),
    };
    ui.modal = null;
    render();
    if (!Object.values(answers).some(Boolean)) return;
    ST.sendFeedback(answers).then((ok) => toast(ok ? 'Grazie! Commento inviato.' : 'Non sono riuscito a inviare il commento (serve internet).', ok));
  }

  function pileModal() {
    actionRegistry = actionRegistry || [];
    const { player, zone } = ui.modal;
    const p = state.players[player];
    const names = { deck: 'Mazzo', gy: 'Rovine', exile: 'Vuoto' };
    let uids = p[zone].slice().reverse();
    if (zone === 'deck') uids.sort((a, b) => def(state.cards[a]).name.localeCompare(def(state.cards[b]).name));
    const items = uids.map((u) => {
      const c = state.cards[u];
      const d = def(c);
      const btns = [];
      if (['Entità', 'Suprema'].includes(d.kind)) {
        btns.push(btn(d.kind === 'Suprema' ? 'Richiama (Suprema)' : 'Richiama Att.', { type: 'specialSummon', player: c.owner, uid: u, pos: 'atk' }, { cls: 'small', run: () => { if (dispatch({ type: 'specialSummon', player: c.owner, uid: u, pos: 'atk' })) closeModalIfEmpty(); } }));
        if (d.kind === 'Entità') btns.push(btn('Richiama Dif.', { type: 'specialSummon', player: c.owner, uid: u, pos: 'def' }, { cls: 'small', run: () => { dispatch({ type: 'specialSummon', player: c.owner, uid: u, pos: 'def' }); } }));
      }
      for (const [to, label] of [['hand', 'In mano'], ['gy', 'Rovine'], ['exile', 'Vuoto'], ['deckTop', 'Cima mazzo'], ['deckBottom', 'Fondo mazzo']]) {
        if (to === zone || (to.startsWith('deck') && zone === 'deck')) continue;
        btns.push(btn(label, { type: 'move', player: ui.viewer, uid: u, to }, { cls: 'small' }));
      }
      return `<div class="pile-item">${`<div class="card" style="background-image:url('${esc(d.image)}')" data-zoom="${u}" title="${esc(d.name)}"></div>`}<div class="row">${btns.join('')}</div></div>`;
    }).join('');
    const warn = zone === 'deck' ? '<p class="note">Stai guardando il mazzo (solo per effetti di ricerca). Ricorda di mescolarlo dopo.</p>' : '';
    return `<div class="modal"><h2>${names[zone]} di ${esc(p.name)} (${uids.length})</h2>${warn}
      <div class="grid">${items || '<p>Vuoto.</p>'}</div>
      <div class="footer">${zone === 'deck' ? btn('Mescola e chiudi', { type: 'shuffleDeck', player, target: player }, { run: () => { ui.modal = null; dispatch({ type: 'shuffleDeck', player, target: player }); } }) : ''}
      ${btn('Chiudi', null, { cls: 'primary', run: () => { ui.modal = null; render(); } })}</div></div>`;
  }
  function closeModalIfEmpty() { /* la finestra resta aperta per altre azioni */ }

  function startModal() {
    refreshCustomDecks();
    const decks = Object.entries(DATA.decks);
    const option = (sel) => ([k, d]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(d.name)}</option>`;
    const opts = (sel) => {
      const builtIn = decks.filter(([k]) => !k.startsWith(DK.CUSTOM_PREFIX)).map(option(sel)).join('');
      const custom = decks.filter(([k]) => k.startsWith(DK.CUSTOM_PREFIX)).map(option(sel)).join('');
      return `<optgroup label="Mazzi di prova">${builtIn}</optgroup>`
        + (custom ? `<optgroup label="I miei mazzi">${custom}</optgroup>` : '');
    };
    // Di default: Eroi al Giocatore 1, Cattivi al Giocatore 2 (se esistono).
    decks.sort(([a], [b]) => (a.startsWith('eroi') ? -1 : b.startsWith('eroi') ? 1 : 0));
    const hasSave = !!localStorage.getItem(SAVE_KEY) && state;
    return `<div class="modal"><h2>Nuova partita</h2>
      <div class="form">
        <label>Giocatore 1</label><span><input id="n0" value="Giocatore 1"> <select id="d0">${opts(decks[0][0])}</select></span>
        <label>Giocatore 2</label><span><input id="n1" value="Giocatore 2"> <select id="d1">${opts(decks[1] ? decks[1][0] : decks[0][0])}</select></span>
        <label>Modalità</label><span><select id="mode">
          <option value="cpu">Contro la CPU (Facile) · Giocatore 2 = CPU</option>
          <option value="hotseat">Stesso PC, mani nascoste (si passa il PC)</option>
          <option value="free">Vista libera (vedi tutto: per provare da solo)</option></select></span>
        <label>Seme (facoltativo)</label><span><input id="seed" placeholder="casuale"> <span class="note">stesso seme = stesso mescolamento</span></span>
      </div>
      <p class="note">Vuoi un mazzo tuo? <a href="deckbuilder.html" style="color:var(--gold)">Apri il costruttore di mazzi</a>: i mazzi validi compaiono qui sotto "I miei mazzi".</p>
      <p class="note">Automatico: preparazione, fasi, pescata, Schieramento e Offerte, Suprema, coperture, attacchi, blocchi, danni, vittoria.
      Manuale: gli effetti delle carte (usa i pulsanti Sposta, Modifica ATK/DEF, Segnalini, Token, LP).</p>
      <div class="footer">${hasSave ? '<button data-act="closeModal">Torna alla partita</button>' : ''}
        <button data-act="online">🌐 Gioca online…</button>
        <button class="primary" data-act="start">Inizia</button></div></div>`;
  }

  function rulesModal() {
    return `<div class="modal rules"><h2>Regole rapide</h2>
      <h3>Territorio</h3>Ognuno porta 3 Territori: si mescolano tutti e 6 e se ne estrae 1, che vale per entrambi. Chi non l'ha portato sceglie chi inizia. Gli altri 5 restano a lato del campo, per le carte che cambiano Territorio.
      <h3>Turno</h3>Pescata → Preparazione → Principale 1 → Battaglia → Principale 2 → Fine. Chi inizia non pesca e non attacca al primo turno. Mano massima 7, controllata a fine turno (modificabile con − / + accanto a "Mano", es. Biblioteca Infinita: 5).
      <h3>Schierare e Richiamare</h3>1 Schieramento per turno: lo Schieramento con Offerta conta come quello del turno, quindi le Entità da offrire devono essere già in campo. Lv 1–4: nessuna Offerta · Lv 5–6: 1 Offerta · Lv 7+: almeno 2 Offerte con somma dei livelli ≥ al livello. Si Richiama solo per effetto.
      <h3>Battaglia</h3>Attacchi il giocatore: chi difende sceglie se bloccare. Le Entità in Difesa devono bloccare per prime. Ogni Entità attacca e blocca 1 volta per turno. Danni: ATK contro ATK, il più debole è distrutto e il suo controllore subisce la differenza; ATK contro DEF, nessun danno a chi difende.
      <h3>Suprema</h3>Zona dedicata, massimo 3 ingressi per partita. Sceglie il bersaglio, non può essere bloccata, non attacca direttamente. In battaglia la distrugge solo un'altra Suprema (il danno al giocatore resta).
      <h3>Catena</h3>Normale (solo nel tuo turno) · Rapida (Fenditure, Sigilli Rapidi) · Collasso (a un Collasso risponde solo un altro Collasso). Le carte coperte si attivano dal turno dopo.
      <h3>Nell'app</h3>Gli effetti delle carte li applicate voi con i pulsanti. "Annulla" torna indietro di un'azione. La partita si salva da sola nel browser.
      <div class="footer"><button class="primary" data-act="closeModal">Chiudi</button></div></div>`;
  }

  function startGame() {
    const seedText = $('#seed').value.trim();
    const seed = seedText ? Array.from(seedText).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) : (Math.random() * 2 ** 32) >>> 0;
    const mode = $('#mode').value;
    const vsCpu = mode === 'cpu' && CPU;
    const names = [$('#n0').value.trim() || 'Giocatore 1', vsCpu ? 'CPU' : ($('#n1').value.trim() || 'Giocatore 2')];
    state = E.newGame({ decks: [$('#d0').value, $('#d1').value], names, seed });
    history = [];
    resetGameFlags();
    cancelCpu();
    ST.event(vsCpu ? 'partita-cpu' : 'partita-locale');
    ui.cpu = vsCpu ? { seat: 1, level: 'facile', fast: false, seen: state.eventSeq || 0 } : null;
    ui.cpuWait = null;
    ui.hotseat = mode !== 'free';          // contro la CPU la sua mano resta nascosta
    ui.modal = null; ui.mode = null; ui.selected = null;
    if (ui.cpu) {
      ui.viewer = 0; ui.pass = null;
      $('#toast').hidden = true;
      afterChange();
      return;
    }
    ui.viewer = state.active;
    ui.pass = ui.hotseat ? state.active : null;
    $('#toast').hidden = true;
    save();
    render();
  }

  // ---------- eventi ----------
  document.addEventListener('click', (ev) => {
    const run = ev.target.closest('[data-run]');
    if (run) { const fn = actionRegistry[+run.dataset.run]; if (fn) fn(); return; }

    const act = ev.target.closest('[data-act]');
    if (act) return onAct(act.dataset.act, act);

    const hl = ev.target.closest('[data-hl]');
    if (hl) {
      const target = +hl.dataset.player;
      const value = E.handLimitOf(state.players[target]) + (+hl.dataset.hl);
      return dispatch({ type: 'handLimit', player: ui.viewer, target, value });
    }

    const lp = ev.target.closest('[data-lp]');
    if (lp) return dispatch({ type: 'lp', player: ui.viewer, target: +lp.dataset.player, delta: +lp.dataset.lp });

    const pile = ev.target.closest('[data-pile]');
    if (pile) {
      ui.modal = { kind: 'pile', player: +pile.dataset.player, zone: pile.dataset.pile };
      return render();
    }

    const zoom = ev.target.closest('[data-zoom]');
    if (zoom) { ui.selected = zoom.dataset.zoom; ui.modal = null; return render(); }

    const cardEl = ev.target.closest('[data-uid]');
    if (cardEl) return onCard(cardEl.dataset.uid);
  });

  document.addEventListener('dblclick', (ev) => {
    const el = ev.target.closest('[data-uid], [data-zoom]');
    if (el) zoomCard(el.dataset.uid || el.dataset.zoom);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.target.matches('input') && ev.key === 'Enter' && ev.target.dataset.lpInput !== undefined) {
      const v = parseInt(ev.target.value, 10);
      if (v) dispatch({ type: 'lp', player: ui.viewer, target: +ev.target.dataset.lpInput, delta: v });
    }
    if (ev.key === 'Escape') {
      if (zoomOpen()) { closeZoom(); return; }
      if (!ui.mode && !ui.modal) ui.selected = null;     // Esc chiude anche l'anteprima
      ui.mode = null; if (ui.modal && state) ui.modal = null; render();
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z' && !ev.target.matches('input')) { ev.preventDefault(); undo(); }
  });

  function onCard(uid) {
    const c = state.cards[uid];
    if (!c) return;
    if (ui.mode && ui.mode.kind === 'tributes' && ui.mode.options.includes(uid)) {
      const ch = ui.mode.chosen;
      ui.mode.chosen = ch.includes(uid) ? ch.filter((u) => u !== uid) : ch.concat(uid);
      return render();
    }
    if (ui.mode && ui.mode.kind === 'attackTarget' && ui.mode.options.includes(uid)) {
      return dispatch({ type: 'attack', player: ui.viewer, attacker: ui.mode.attacker, target: uid });
    }
    ui.selected = uid;
    render();
  }

  function onAct(name, el) {
    switch (name) {
      case 'next': return dispatch({ type: 'nextPhase', player: state.active });
      case 'endturn': return dispatch({ type: 'endTurn', player: ui.viewer });
      case 'online': ui.modal = { kind: 'online' }; return render();
      case 'cpuContinue': return cpuContinue();
      case 'zoomCard': return zoomCard(ui.selected);
      case 'closePreview': ui.selected = null; return render();
      case 'cpuFast':
        if (ui.cpu) { ui.cpu.fast = !ui.cpu.fast; save(); }
        return render();
      case 'onlineHost': return startOnline('host');
      case 'onlineJoin': return startOnline('guest');
      case 'leaveOnline':
        if (ui.online && ui.online.started && !confirm('Uscire dalla partita online?')) return;
        return leaveOnline();
      case 'undo': return undo();
      case 'view':
        ui.hotseat = !ui.hotseat;
        ui.pass = null; ui.viewer = desiredViewer();
        save(); return render();
      case 'rules': ui.modal = { kind: 'rules' }; return render();
      case 'new': cancelCpu(); ui.modal = { kind: 'start' }; return render();
      case 'closeModal': ui.modal = null; render(); return scheduleCpu();
      case 'sendFeedback': return submitFeedback();
      case 'skipFeedback': ui.modal = null; return render();
      case 'start': return startGame();
      case 'chooseFirst': return dispatch({ type: 'chooseFirst', player: ui.viewer, first: +el.dataset.first });
      case 'takeover': ui.viewer = ui.pass; ui.pass = null; ui.selected = null; save(); return render();
      case 'draw': return dispatch({ type: 'draw', player: +el.dataset.player });
      case 'shuffle': return dispatch({ type: 'shuffleDeck', player: +el.dataset.player, target: +el.dataset.player });
      case 'token': return dispatch({ type: 'token', player: +el.dataset.player, tokenId: el.dataset.token, pos: 'def' });
    }
  }

  // ---------- avvio ----------
  function boot() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (saved && saved.state && saved.state.version === E.STATE_VERSION) {
        state = saved.state;
        ui.hotseat = saved.hotseat;
        ui.wasOver = state.phase === 'over';
        ui.cpu = saved.cpu && CPU ? saved.cpu : null;
        if (ui.cpu && ui.cpu.seen === undefined) ui.cpu.seen = state.eventSeq || 0;
        if (ui.cpu) {
          ui.viewer = 1 - ui.cpu.seat;
          render();
          scheduleCpu();
          toast('Partita contro la CPU ripresa dal salvataggio. "Nuova partita" per ricominciare.', true);
          return;
        }
        ui.viewer = desiredViewer();
        if (ui.hotseat && state.phase !== 'over') ui.pass = ui.viewer;
        render();
        toast('Partita ripresa dal salvataggio. "Nuova partita" per ricominciare.', true);
        return;
      }
    } catch (_) { /* salvataggio illeggibile: si riparte */ }
    // Nessuna partita: mostra la finestra di avvio sopra un tavolo vuoto.
    state = E.newGame({ decks: Object.keys(DATA.decks).slice(0, 2).concat(Object.keys(DATA.decks)).slice(0, 2), seed: 1 });
    ui.modal = { kind: 'start' };
    render();
    state = null;
    $('#overlay').hidden = false;
    $('#overlay').innerHTML = startModal();
  }
  boot();
})();
