/* ShatteredTCG — disegna la pagina "Il Multiverso" a partire dai dati (app/lore.js).
   Usato dalla pagina stessa e dall'anteprima dello Studio.
   Testo: una riga vuota (o un a capo) separa i paragrafi; **grassetto** e *corsivo*. */
(function () {
  'use strict';

  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const inline = (t) => esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>');
  const paragraphs = (t) => String(t || '').split(/\n+/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${inline(p)}</p>`).join('');

  function renderLore(data, root) {
    const d = data || {};
    let lastWorld = null;
    const entries = (d.entries || []).map((e) => {
      const world = e.world && e.world !== lastWorld ? `<div class="world">${esc(e.world)}</div>` : '';
      lastWorld = e.world || lastWorld;
      const img = e.image ? `<img src="${esc(e.image)}" alt="${esc(e.cardName || e.title)}">` : '';
      return `${world}<h3>${esc(e.title)}</h3>
        <div class="story${img ? '' : ' no-img'}"><div>
          ${paragraphs(e.text)}
          ${e.quote ? `<blockquote>${inline(e.quote)}</blockquote>` : ''}
          ${e.places ? `<p class="places">${inline(e.places)}</p>` : ''}
        </div>${img}</div>`;
    }).join('');
    const chronicles = (d.chronicles || []).length
      ? d.chronicles.map((c) => `<li><a href="${esc(c.url || c.file)}" target="_blank">📜 ${esc(c.title)}<small>${esc(c.description || '')}</small></a></li>`).join('')
      : `<li class="places">${esc(d.chroniclesEmpty || '')}</li>`;
    root.innerHTML = `
      <h1>${esc(d.title)}</h1>
      ${d.tagline ? `<p class="tagline">${inline(d.tagline)}</p>` : ''}
      ${paragraphs(d.intro)}
      ${entries ? `<h2>${esc(d.worldsTitle || 'I mondi')}</h2>${entries}` : ''}
      <h2>${esc(d.chroniclesTitle || 'Cronache')}</h2>
      ${paragraphs(d.chroniclesIntro)}
      <ul class="pdfs">${chronicles}</ul>`;
  }

  window.renderLore = renderLore;
})();
