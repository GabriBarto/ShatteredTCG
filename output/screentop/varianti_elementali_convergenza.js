// Componente "Mazzo Elementali": servono 52 varianti (Variant 1 ... Variant 52).
// Selezionale tutte, clicca Update, incolla questo testo e salva.
// Le prime 45 sono il mazzo; le ultime 7 sono Territori e Token.
//
//    1: ELEM-001 Avatar della Convergenza
//    2: ELEM-001 Avatar della Convergenza
//    3: ELEM-002 Salamandra di Brace
//    4: ELEM-002 Salamandra di Brace
//    5: ELEM-002 Salamandra di Brace
//    6: ELEM-003 Ondina delle Maree
//    7: ELEM-003 Ondina delle Maree
//    8: ELEM-003 Ondina delle Maree
//    9: ELEM-004 Gnomo delle Radici
//   10: ELEM-004 Gnomo delle Radici
//   11: ELEM-004 Gnomo delle Radici
//   12: ELEM-005 Silfide del Vento
//   13: ELEM-005 Silfide del Vento
//   14: ELEM-005 Silfide del Vento
//   15: ELEM-006 Fuoco Fatuo
//   16: ELEM-006 Fuoco Fatuo
//   17: ELEM-006 Fuoco Fatuo
//   18: ELEM-007 Ombra del Vuoto
//   19: ELEM-008 Fenice Ardente
//   20: ELEM-008 Fenice Ardente
//   21: ELEM-009 Leviatano Abissale
//   22: ELEM-010 Behemoth di Granito
//   23: ELEM-010 Behemoth di Granito
//   24: ELEM-011 Grifone delle Tempeste
//   25: ELEM-011 Grifone delle Tempeste
//   26: ELEM-012 Serafino Prismatico
//   27: ELEM-012 Serafino Prismatico
//   28: ELEM-013 Spettro dell'Eclisse
//   29: ELEM-013 Spettro dell'Eclisse
//   30: ELEM-014 Convergenza Elementale
//   31: ELEM-014 Convergenza Elementale
//   32: ELEM-014 Convergenza Elementale
//   33: ELEM-015 Eruzione
//   34: ELEM-015 Eruzione
//   35: ELEM-016 Marea Rigenerante
//   36: ELEM-016 Marea Rigenerante
//   37: ELEM-017 Ciclo degli Elementi
//   38: ELEM-018 Prisma
//   39: ELEM-019 Muro di Pietra Viva
//   40: ELEM-019 Muro di Pietra Viva
//   41: ELEM-020 Vortice Reciproco
//   42: ELEM-021 Esplosione Elementale
//   43: ELEM-021 Esplosione Elementale
//   44: ELEM-022 Equilibrio Spezzato
//   45: ELEM-022 Equilibrio Spezzato
//   46: ELEM-T01 Santuario dei Sei Venti   <- Territorio/Token
//   47: ELEM-T02 Vulcano Sommerso   <- Territorio/Token
//   48: GEN-T03 Cuore dell'Eclisse   <- Territorio/Token
//   49: ELEM-TK1 Token Scintilla   <- Territorio/Token
//   50: ELEM-TK1 Token Scintilla   <- Territorio/Token
//   51: ELEM-TK1 Token Scintilla   <- Territorio/Token
//   52: ELEM-TK1 Token Scintilla   <- Territorio/Token

export default function(variant, index) {
  return {
    frontAsset: "Mazzo Elementali",
    frontAssetIndex: index,
    backAsset: "Mazzo Elementali",
    backAssetIndex: 53,
  };
}
