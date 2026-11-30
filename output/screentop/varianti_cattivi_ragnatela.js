// Componente "Mazzo Cattivi": servono 52 varianti (Variant 1 ... Variant 52).
// Selezionale tutte, clicca Update, incolla questo testo e salva.
// Le prime 45 sono il mazzo; le ultime 7 sono Territori e Token.
//
//    1: CATT-001 Kraken Sovrano, Signore delle Trame
//    2: CATT-001 Kraken Sovrano, Signore delle Trame
//    3: CATT-002 Ratto Informatore
//    4: CATT-002 Ratto Informatore
//    5: CATT-002 Ratto Informatore
//    6: CATT-003 Ragno Tessitore d'Inganni
//    7: CATT-003 Ragno Tessitore d'Inganni
//    8: CATT-003 Ragno Tessitore d'Inganni
//    9: CATT-004 Imp delle Fiamme Nere
//   10: CATT-004 Imp delle Fiamme Nere
//   11: CATT-004 Imp delle Fiamme Nere
//   12: CATT-005 Parassita Xenomorfo
//   13: CATT-005 Parassita Xenomorfo
//   14: CATT-006 Scorpione Carceriere
//   15: CATT-006 Scorpione Carceriere
//   16: CATT-007 Drone Spia Corrotto
//   17: CATT-008 Squalo d'Abisso
//   18: CATT-008 Squalo d'Abisso
//   19: CATT-008 Squalo d'Abisso
//   20: CATT-009 Mantide Sicaria
//   21: CATT-009 Mantide Sicaria
//   22: CATT-010 Demone dalla Maschera Dorata
//   23: CATT-011 Alieno Divoratore di Stelle
//   24: CATT-012 Robo-Despota X-0
//   25: CATT-013 Piano Diabolico
//   26: CATT-013 Piano Diabolico
//   27: CATT-013 Piano Diabolico
//   28: CATT-014 Covo Segreto
//   29: CATT-014 Covo Segreto
//   30: CATT-015 Rete d'Ombra
//   31: CATT-015 Rete d'Ombra
//   32: CATT-015 Rete d'Ombra
//   33: CATT-017 Imboscata
//   34: CATT-017 Imboscata
//   35: CATT-018 Fossa dell'Abisso
//   36: CATT-018 Fossa dell'Abisso
//   37: CATT-019 Specchio Ingannatore
//   38: CATT-019 Specchio Ingannatore
//   39: CATT-020 Sussurro Corruttore
//   40: CATT-020 Sussurro Corruttore
//   41: CATT-021 Patto di Sangue
//   42: CATT-021 Patto di Sangue
//   43: CATT-016 Ostaggio
//   44: CATT-022 Tradimento
//   45: CATT-022 Tradimento
//   46: CATT-T01 Prigione Orbitale   <- Territorio/Token
//   47: CATT-T02 Pianeta Alveare   <- Territorio/Token
//   48: GEN-T01 Crocevia del Multiverso   <- Territorio/Token
//   49: CATT-TK1 Token Larva   <- Territorio/Token
//   50: CATT-TK1 Token Larva   <- Territorio/Token
//   51: CATT-TK1 Token Larva   <- Territorio/Token
//   52: CATT-TK1 Token Larva   <- Territorio/Token

export default function(variant, index) {
  return {
    frontAsset: "Mazzo Cattivi",
    frontAssetIndex: index,
    backAsset: "Mazzo Cattivi",
    backAssetIndex: 53,
  };
}
