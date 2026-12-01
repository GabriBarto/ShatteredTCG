/*
 * ShatteredTCG — collegamento online tra due browser (WebRTC tramite PeerJS).
 * Chi crea la partita ("host") fa da arbitro: applica le regole e manda lo stato
 * all'altro ("ospite"), che manda solo le sue azioni. Non serve un server nostro:
 * il servizio gratuito di PeerJS serve solo a far "incontrare" i due browser.
 */
(function (root) {
  'use strict';

  const PREFIX = 'shattered-tcg-';
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // niente 0/O, 1/I

  function newCode() {
    let c = '';
    for (let i = 0; i < 6; i++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    return c;
  }

  function ensurePeer() {
    if (!root.Peer) throw new Error('La parte online non si è caricata: serve una connessione a internet. Ricarica la pagina.');
  }

  const ERRORS = {
    'peer-unavailable': 'Codice non trovato: controlla di averlo scritto bene e che il tuo amico abbia la partita aperta.',
    'network': 'Problema di rete: controlla la connessione a internet.',
    'server-error': 'Il servizio di collegamento non risponde. Riprova tra poco.',
    'browser-incompatible': 'Questo browser non supporta il gioco online: usa Chrome, Edge o Firefox aggiornati.',
  };
  const explain = (err) => ERRORS[err && err.type] || (err && err.message) || 'Errore di collegamento.';

  // Crea una partita. events: { onStatus(status, detail), onMessage(msg) }
  function host(events, tries = 0) {
    ensurePeer();
    const code = newCode();
    const peer = new root.Peer(PREFIX + code);
    let conn = null;
    const api = {
      role: 'host',
      code,
      send(msg) { if (conn && conn.open) conn.send(msg); },
      close() { try { peer.destroy(); } catch (_) { /* già chiuso */ } },
      get connected() { return !!(conn && conn.open); },
    };
    peer.on('open', () => events.onStatus('waiting', code));
    peer.on('connection', (c) => {
      if (conn && conn.open) { c.on('open', () => { c.send({ t: 'error', message: 'La partita ha già due giocatori.' }); setTimeout(() => c.close(), 500); }); return; }
      conn = c;
      c.on('open', () => events.onStatus('connected'));
      c.on('data', (msg) => events.onMessage(msg));
      c.on('close', () => events.onStatus('disconnected'));
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (_) { /* ignora */ } });
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id' && tries < 3) {   // codice già usato da qualcun altro: ne genero un altro
        peer.destroy();
        const again = host(events, tries + 1);
        Object.assign(api, again);
        return;
      }
      events.onStatus('error', explain(err));
    });
    return api;
  }

  // Si unisce alla partita con il codice dell'amico.
  function join(code, events) {
    ensurePeer();
    const clean = String(code).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 6) throw new Error('Il codice ha 6 caratteri (lettere e numeri).');
    const peer = new root.Peer();
    let conn = null;
    const api = {
      role: 'guest',
      code: clean,
      send(msg) { if (conn && conn.open) conn.send(msg); },
      close() { try { peer.destroy(); } catch (_) { /* già chiuso */ } },
      get connected() { return !!(conn && conn.open); },
    };
    peer.on('open', () => {
      events.onStatus('connecting');
      conn = peer.connect(PREFIX + clean, { reliable: true });
      conn.on('open', () => events.onStatus('connected'));
      conn.on('data', (msg) => events.onMessage(msg));
      conn.on('close', () => events.onStatus('disconnected'));
    });
    peer.on('error', (err) => events.onStatus('error', explain(err)));
    return api;
  }

  root.ShatteredNet = { host, join };
})(window);
