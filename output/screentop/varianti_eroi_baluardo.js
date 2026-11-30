// Componente "Mazzo Eroi": servono 52 varianti (Variant 1 ... Variant 52).
// Selezionale tutte, clicca Update, incolla questo testo e salva.
// Le prime 45 sono il mazzo; le ultime 7 sono Territori e Token.
//
//    1: EROE-001 Titano Solare, Ultimo Baluardo
//    2: EROE-001 Titano Solare, Ultimo Baluardo
//    3: EROE-002 Scudiero dell'Alba
//    4: EROE-002 Scudiero dell'Alba
//    5: EROE-002 Scudiero dell'Alba
//    6: EROE-003 Falco Vigilante
//    7: EROE-003 Falco Vigilante
//    8: EROE-003 Falco Vigilante
//    9: EROE-004 Golem Custode del Viale
//   10: EROE-004 Golem Custode del Viale
//   11: EROE-005 Volpe Tessiluce
//   12: EROE-005 Volpe Tessiluce
//   13: EROE-006 Leone di Cromo
//   14: EROE-006 Leone di Cromo
//   15: EROE-007 Robo-Sentinella M-7
//   16: EROE-008 Tartaruga Bastione
//   17: EROE-008 Tartaruga Bastione
//   18: EROE-008 Tartaruga Bastione
//   19: EROE-010 Gufo Archivista
//   20: EROE-010 Gufo Archivista
//   21: EROE-010 Gufo Archivista
//   22: EROE-009 Pantera d'Argento
//   23: EROE-009 Pantera d'Argento
//   24: EROE-011 Rinoceronte Ariete
//   25: EROE-011 Rinoceronte Ariete
//   26: EROE-012 Ape Soccorritrice
//   27: EROE-012 Ape Soccorritrice
//   28: EROE-013 Drago di Vetro Prismatico
//   29: EROE-014 Colosso Aurora
//   30: EROE-015 Chiamata all'Alba
//   31: EROE-015 Chiamata all'Alba
//   32: EROE-015 Chiamata all'Alba
//   33: EROE-016 Evacuazione Eroica
//   34: EROE-016 Evacuazione Eroica
//   35: EROE-017 Giuramento del Baluardo
//   36: EROE-017 Giuramento del Baluardo
//   37: EROE-018 Ritorno all'Alba
//   38: EROE-018 Ritorno all'Alba
//   39: EROE-019 Muro di Luce
//   40: EROE-019 Muro di Luce
//   41: EROE-020 Contrattacco Eroico
//   42: EROE-020 Contrattacco Eroico
//   43: EROE-021 Ultima Linea
//   44: EROE-022 Veto della Giustizia
//   45: EROE-022 Veto della Giustizia
//   46: EROE-T01 Metropoli Sospesa   <- Territorio/Token
//   47: EROE-T02 Osservatorio Celeste   <- Territorio/Token
//   48: GEN-T02 Rovine Fratturate   <- Territorio/Token
//   49: EROE-TK1 Token Cittadino   <- Territorio/Token
//   50: EROE-TK1 Token Cittadino   <- Territorio/Token
//   51: EROE-TK1 Token Cittadino   <- Territorio/Token
//   52: EROE-TK1 Token Cittadino   <- Territorio/Token

export default function(variant, index) {
  return {
    frontAsset: "Mazzo Eroi",
    frontAssetIndex: index,
    backAsset: "Mazzo Eroi",
    backAssetIndex: 53,
  };
}
