/* ShatteredTCG — impostazioni da compilare a mano (vedi docs/guida_app.md, "Statistiche e commenti").
   Se un valore è vuoto, la funzione corrispondente resta spenta e l'app funziona lo stesso. */
window.SHATTERED_CONFIG = {
  // Codice del sito GoatCounter: per https://shatteredtcg.goatcounter.com scrivi 'shatteredtcg'.
  goatcounter: '',

  // Modulo di fine partita (Google Form).
  // action: l'indirizzo del modulo che finisce con /formResponse
  // fields: il codice "entry.123456789" di ogni domanda
  feedbackForm: {
    action: '',
    fields: {
      forte: '',      // Carta più forte
      inutile: '',    // Carta più inutile
      voto: '',       // Voto da 1 a 5
      fonte: '',      // Come hai conosciuto il gioco?
      commento: '',   // Commento libero
    },
  },
};
