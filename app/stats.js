/* ShatteredTCG — statistiche anonime (GoatCounter) e modulo di commento (Google Form).
   Niente cookie, niente dati personali: si contano solo visite e partite.
   Da dove arriva il giocatore: il link può avere ?da=telegram, ?da=amici…
   La prima etichetta vista resta salvata nel browser; senza etichetta vale "esterno". */
(function () {
  'use strict';

  const CFG = window.SHATTERED_CONFIG || {};
  const SOURCE_KEY = 'shattered-fonte';

  function clean(tag) {
    return String(tag || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
  }

  // Fonte del giocatore: la prima etichetta ?da= vista su questo browser.
  let source = 'esterno';
  try {
    const fromUrl = clean(new URLSearchParams(location.search).get('da'));
    const saved = clean(localStorage.getItem(SOURCE_KEY));
    source = saved || fromUrl || 'esterno';
    if (!saved && fromUrl) localStorage.setItem(SOURCE_KEY, fromUrl);
  } catch (_) { /* localStorage non disponibile: resta "esterno" */ }

  // ---------- GoatCounter ----------
  const queue = [];
  let ready = false;

  function flush() {
    if (!ready || !window.goatcounter || !window.goatcounter.count) return;
    while (queue.length) window.goatcounter.count(queue.shift());
  }

  if (CFG.goatcounter) {
    const page = location.pathname.split('/').pop() || 'index.html';
    queue.push({ path: `pagina/${page}/${source}`, title: `Pagina ${page} (da: ${source})` });
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.dataset.goatcounter = `https://${clean(CFG.goatcounter)}.goatcounter.com/count`;
    s.dataset.goatcounterSettings = JSON.stringify({ no_onload: true });
    s.onload = () => { ready = true; flush(); };
    document.head.appendChild(s);
  }

  // Conta un evento, es. event('partita-finita') → "partita-finita/telegram".
  function event(name) {
    if (!CFG.goatcounter) return;
    queue.push({ path: `${name}/${source}`, title: `${name} (da: ${source})`, event: true });
    flush();
  }

  // ---------- modulo di commento ----------
  const form = CFG.feedbackForm || {};
  const feedbackEnabled = () => !!(form.action && form.fields);

  // answers: { forte, inutile, voto, fonte, commento }
  function sendFeedback(answers) {
    if (!feedbackEnabled()) return Promise.resolve(false);
    const body = new URLSearchParams();
    for (const [key, entry] of Object.entries(form.fields)) {
      if (entry && answers[key] !== undefined && answers[key] !== '') body.append(entry, String(answers[key]).slice(0, 500));
    }
    event('commento-inviato');
    // Google Form non permette di leggere la risposta (no-cors): se la richiesta parte, la consideriamo inviata.
    return fetch(form.action, { method: 'POST', mode: 'no-cors', body }).then(() => true, () => false);
  }

  window.ShatteredStats = { source: () => source, event, feedbackEnabled, sendFeedback };
})();
