"""Genera il regolamento di ShatteredTCG in PDF (docs/Regolamento_ShatteredTCG.pdf).

Uso (dalla cartella del progetto):
    python tools/build_rulebook.py

Richiede reportlab (pip install reportlab). Usa le immagini già generate:
output/cards/*.png e output/campo.png.
"""

from __future__ import annotations

from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Image, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "Regolamento_ShatteredTCG.pdf"
CARDS = ROOT / "output" / "cards"
VERSION = "Versione 0.1 · regolamento di prova · dicembre 2026"

GOLD = colors.HexColor("#A8861A")
DARK = colors.HexColor("#1F232B")
SOFT = colors.HexColor("#F4EEDC")
LINE = colors.HexColor("#C9BFA3")

# ---------- font (Arial di Windows: copre tutti i simboli usati) ----------
FONT_DIR = Path("C:/Windows/Fonts")
try:
    pdfmetrics.registerFont(TTFont("Body", str(FONT_DIR / "arial.ttf")))
    pdfmetrics.registerFont(TTFont("Body-Bold", str(FONT_DIR / "arialbd.ttf")))
    pdfmetrics.registerFont(TTFont("Body-Italic", str(FONT_DIR / "ariali.ttf")))
    pdfmetrics.registerFont(TTFont("Body-BoldItalic", str(FONT_DIR / "arialbi.ttf")))
    from reportlab.pdfbase.pdfmetrics import registerFontFamily
    registerFontFamily("Body", normal="Body", bold="Body-Bold", italic="Body-Italic", boldItalic="Body-BoldItalic")
    BODY, BOLD = "Body", "Body-Bold"
except Exception:  # fuori da Windows: font standard
    BODY, BOLD = "Helvetica", "Helvetica-Bold"

S = {
    "title": ParagraphStyle("title", fontName=BOLD, fontSize=34, leading=40, alignment=TA_CENTER, textColor=GOLD),
    "subtitle": ParagraphStyle("subtitle", fontName=BODY, fontSize=14, leading=20, alignment=TA_CENTER, textColor=DARK),
    "h1": ParagraphStyle("h1", fontName=BOLD, fontSize=19, leading=24, textColor=GOLD, spaceBefore=6, spaceAfter=8, keepWithNext=1),
    "h2": ParagraphStyle("h2", fontName=BOLD, fontSize=13, leading=17, textColor=DARK, spaceBefore=9, spaceAfter=4, keepWithNext=1),
    "body": ParagraphStyle("body", fontName=BODY, fontSize=10.3, leading=14.6, spaceAfter=5),
    "bullet": ParagraphStyle("bullet", fontName=BODY, fontSize=10.3, leading=14.2, leftIndent=14, bulletIndent=3, spaceAfter=2),
    "small": ParagraphStyle("small", fontName=BODY, fontSize=8.8, leading=12, textColor=colors.HexColor("#555555")),
    "cell": ParagraphStyle("cell", fontName=BODY, fontSize=9.4, leading=12.5),
    "cellb": ParagraphStyle("cellb", fontName=BOLD, fontSize=9.4, leading=12.5),
    "box": ParagraphStyle("box", fontName=BODY, fontSize=10, leading=14),
    "caption": ParagraphStyle("caption", fontName=BODY, fontSize=8.8, leading=11.5, alignment=TA_CENTER, textColor=colors.HexColor("#555555")),
}

story: list = []


def h1(t):
    story.append(Paragraph(t, S["h1"]))


def h2(t):
    story.append(Paragraph(t, S["h2"]))


def p(t):
    story.append(Paragraph(t, S["body"]))


def bullets(items):
    for it in items:
        story.append(Paragraph(it, S["bullet"], bulletText="•"))
    story.append(Spacer(1, 3))


def numbered(items):
    for i, it in enumerate(items, 1):
        story.append(Paragraph(it, S["bullet"], bulletText=f"{i}."))
    story.append(Spacer(1, 3))


def table(rows, widths, header=True):
    data = [[Paragraph(str(c), S["cellb"] if (header and r == 0) else S["cell"]) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("GRID", (0, 0), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style.append(("BACKGROUND", (0, 0), (-1, 0), SOFT))
    t.setStyle(TableStyle(style))
    # Le tabelle brevi non si spezzano tra due pagine e restano insieme al titolo che le precede.
    head = []
    while story and isinstance(story[-1], Paragraph) and story[-1].style.name in ("h1", "h2"):
        head.insert(0, story.pop())
    story.append(KeepTogether(head + [t, Spacer(1, 7)]) if len(rows) <= 10 else KeepTogether(head + [t]))
    if len(rows) > 10:
        story.append(Spacer(1, 7))


def box(title, text):
    content = [Paragraph(f"<b>{title}</b>", S["box"]), Spacer(1, 2), Paragraph(text, S["box"])]
    t = Table([[content]], colWidths=[170 * mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), SOFT), ("BOX", (0, 0), (-1, -1), 1, GOLD),
        ("LEFTPADDING", (0, 0), (-1, -1), 9), ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.append(KeepTogether([t, Spacer(1, 8)]))


def image(path, width_mm, caption=None):
    if not Path(path).exists():
        return
    from PIL import Image as PILImage
    w, h = PILImage.open(path).size
    img = Image(str(path), width=width_mm * mm, height=width_mm * mm * h / w)
    parts = [img]
    if caption:
        parts += [Spacer(1, 3), Paragraph(caption, S["caption"])]
    story.append(KeepTogether(parts + [Spacer(1, 8)]))


def cards_row(ids, width_mm=40):
    imgs = []
    for cid in ids:
        path = CARDS / f"{cid}.png"
        if path.exists():
            imgs.append(Image(str(path), width=width_mm * mm, height=width_mm * mm * 1050 / 750))
    if imgs:
        t = Table([imgs], colWidths=[(width_mm + 4) * mm] * len(imgs))
        t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER")]))
        story.append(t)
        story.append(Spacer(1, 6))


# =====================================================================
# Copertina
# =====================================================================
story += [Spacer(1, 40 * mm), Paragraph("SHATTERED", S["title"]), Spacer(1, 4),
          Paragraph("gioco di carte collezionabili", S["subtitle"]), Spacer(1, 3),
          Paragraph("<b>Regolamento</b>", S["subtitle"]), Spacer(1, 14 * mm)]
cards_row(["EROE-001", "CATT-001", "ELEM-001"], 48)
story += [Spacer(1, 12 * mm), Paragraph("Il Multiverso si sta frantumando. Scegli il tuo frammento, richiama la tua Entità Suprema e difendi i suoi Servitori.", S["subtitle"]),
          Spacer(1, 30 * mm), Paragraph(VERSION, S["caption"]), PageBreak()]

# =====================================================================
h1("1. Il gioco in breve")
p("<b>ShatteredTCG</b> è un gioco di carte per <b>2 giocatori</b>. Ognuno ha un mazzo costruito prima della partita, "
  "gioca su un <b>Territorio</b> estratto a caso e può contare su un'<b>Entità Suprema</b>, la carta più potente del suo mazzo.")
bullets([
    "<b>Obiettivo:</b> portare a <b>0</b> i Punti Vita (LP) dell'avversario, che partono da <b>6000</b>.",
    "<b>Durata:</b> 12–30 minuti a partita.",
    "<b>Due novità rispetto ad altri giochi di carte:</b> il <b>Territorio</b>, diverso a ogni partita, e l'<b>Entità Suprema</b>, che in battaglia può essere distrutta solo da un'altra Suprema.",
])
box("La storia", "I mondi del Multiverso si stanno spezzando e i loro frammenti — i <b>Territori</b> — collidono tra loro. "
    "Ogni giocatore è un <b>Esploratore</b>, inviato dall'Entità Suprema del suo mondo per proteggere i suoi <b>Servitori</b>. "
    "Chi gioca senza Suprema è un <b>esploratore libero</b>: nessuno lo ha mandato, nessuno lo ferma.")

h1("2. Cosa serve")
table([
    ["Componente", "Quantità e note"],
    ["Mazzo principale", "Da <b>45 a 70</b> carte."],
    ["Pool di Territori", "<b>3</b> Territori diversi, tenuti a parte (non nel mazzo)."],
    ["Token", "Le carte Token che i tuoi effetti possono creare (es. Token Cittadino)."],
    ["Side deck", "<b>15</b> carte, solo nella modalità Al meglio di 3."],
    ["Altro", "Dei <b>segnalini</b> e qualcosa per segnare i Punti Vita."],
], [45 * mm, 125 * mm])

h1("3. Costruire il mazzo")
bullets([
    "Massimo <b>3 copie</b> di ogni carta (conta il nome).",
    "<b>Entità Suprema</b>: facoltativa. Se la metti, <b>un solo nome</b> e al massimo <b>2 copie</b>.",
    "<b>Collassi</b>: al massimo <b>2 nomi diversi</b> (3 copie ciascuno).",
    "<b>Territori</b>: esattamente <b>3, diversi</b>, nel pool. Territori e Token non vanno nel mazzo principale.",
    "Puoi mescolare archetipi diversi e carte generiche, ma le sinergie migliori sono dentro lo stesso archetipo.",
])

# =====================================================================
story.append(PageBreak())
h1("4. Le carte")
table([
    ["Tipo", "Cos'è"],
    ["Entità", "Combatte. Ha Livello, ATK (attacco), DEF (difesa), Elemento e Tipo. Alcune hanno la parola chiave <b>Servitore</b>."],
    ["Entità Suprema", "L'Entità più forte del mazzo. Ha una zona tutta sua e regole speciali (capitolo 10)."],
    ["Sigillo", "<b>Normale</b>: si gioca solo nel tuo turno. <b>Rapido</b>: in qualsiasi momento, anche in risposta."],
    ["Fenditura", "Va prima <b>coperta</b>; si attiva dal turno successivo, anche nel turno avversario."],
    ["Collasso", "Un tipo a sé: <b>nega</b> qualcosa. Si attiva in risposta; dopo un Collasso può rispondere solo un altro Collasso."],
    ["Territorio", "Il frammento su cui si gioca: <b>uno solo</b> per partita, condiviso. I suoi effetti valgono per <b>entrambi</b> i giocatori."],
    ["Token", "Entità creata da un effetto. Se lascia il campo, scompare."],
], [38 * mm, 132 * mm])
h2("Gli elementi")
p("Ogni Entità ha uno dei <b>6 elementi</b>, indicato nel cerchio in alto a destra: "
  "<b>Fu</b> Fuoco · <b>Ac</b> Acqua · <b>Te</b> Terra · <b>Ar</b> Aria · <b>Lu</b> Luce · <b>Os</b> Oscurità.")
h2("Esempi")
cards_row(["EROE-002", "CATT-015", "EROE-T01"], 50)
story.append(Paragraph("Un Servitore (Scudiero dell'Alba), una Fenditura (Rete d'Ombra) e un Territorio (Metropoli Sospesa).", S["caption"]))

# =====================================================================
story.append(PageBreak())
h1("5. Il campo")
p("Ogni giocatore ha davanti a sé:")
bullets([
    "<b>5 zone Entità</b> e <b>5 zone Sigillo/Fenditura</b> (ci vanno anche i Collassi);",
    "<b>1 Zona Suprema</b>;",
    "il <b>Mazzo</b>, le <b>Rovine</b> (carte usate o distrutte, scoperte) e il <b>Vuoto</b> (carte rimosse dal gioco).",
])
p("Al <b>centro del tavolo</b>, tra i due lati, c'è la <b>zona Territorio condivisa</b>: il Territorio è uno solo e vale per entrambi.")
image(ROOT / "output" / "campo.png", 150, "Il campo: in basso il tuo lato, in alto quello dell'avversario, al centro il Territorio condiviso.")

h1("6. Preparare la partita")
numbered([
    "Ognuno mescola il proprio mazzo.",
    "Si mescolano a faccia in giù i <b>6 Territori</b> dei due giocatori (3 a testa) e se ne gira <b>uno</b>: è il Territorio di <b>entrambi</b>. Gli altri 5 restano scoperti a lato del campo.",
    "<b>Chi inizia:</b> se è uscito un tuo Territorio, sceglie l'avversario; se è uscito uno suo, scegli tu. Il campo favorisce chi l'ha portato, la scelta compensa.",
    "Ognuno pesca <b>5 carte</b>. Si parte con <b>6000 LP</b>.",
])

# =====================================================================
h1("7. Il turno")
table([
    ["Fase", "Cosa succede"],
    ["1. Pescata", "Peschi 1 carta. <b>Chi inizia non pesca al primo turno.</b>"],
    ["2. Preparazione", "Si risolvono gli effetti \"all'inizio del turno\"; i Territori creano i loro Token."],
    ["3. Principale 1", "Schieri Entità, giochi e copri Sigilli, Fenditure e Collassi, cambi le posizioni."],
    ["4. Battaglia", "Le tue Entità attaccano (capitolo 9). <b>Chi inizia non attacca al primo turno.</b>"],
    ["5. Principale 2", "Come la Principale 1."],
    ["6. Fine", "Se hai più carte del <b>limite di mano (7)</b>, scarti fino al limite. Poi tocca all'avversario."],
], [38 * mm, 132 * mm])
p("Il limite di mano si controlla <b>solo a fine turno</b>: durante il turno puoi avere più carte. Alcuni effetti lo cambiano (es. <i>Biblioteca Infinita</i>: 5).")

# =====================================================================
h1("8. Schierare e Richiamare le Entità")
h2("Schieramento")
p("Una volta per turno, nella tua Fase Principale, puoi Schierare un'Entità dalla mano: <b>scoperta in Attacco</b> oppure <b>coperta in Difesa</b>.")
table([
    ["Livello dell'Entità", "Cosa serve"],
    ["1 – 4", "Nessuna Offerta."],
    ["5 – 6", "<b>1 Offerta</b>: mandi nelle Rovine 1 tua Entità in campo."],
    ["7 o più", "<b>Almeno 2 Offerte</b>, con la <b>somma dei loro livelli</b> pari o superiore al livello dell'Entità."],
], [45 * mm, 125 * mm])
box("Importante", "Lo Schieramento con Offerta <b>è</b> lo Schieramento del turno. Non puoi Schierare un'Entità e offrirla nello stesso turno per "
    "Schierarne una più forte: le Entità da offrire devono essere già in campo (da un turno precedente, da un Richiamo o come Token).")
h2("Richiamo")
p("Avviene <b>solo tramite effetti</b> delle carte e non ha limiti per turno. L'effetto dice da dove arriva l'Entità (mano, Rovine, Mazzo, Vuoto).")
h2("Posizioni")
bullets([
    "<b>Attacco</b> (carta dritta): può attaccare. <b>Difesa</b> (carta girata di lato): usa la DEF quando blocca.",
    "Una volta per turno puoi <b>cambiare posizione</b> a un'Entità, ma non nel turno in cui è entrata in campo.",
    "Un'Entità <b>coperta</b> in Difesa si gira scoperta in Attacco con lo <b>Scoprimento</b> (conta come il suo cambio di posizione del turno), oppure si scopre quando blocca.",
])

h1("9. La Battaglia")
p("Nella Fase di Battaglia ogni tua Entità <b>scoperta in Attacco</b> può attaccare <b>una volta</b>.")
numbered([
    "<b>Attacchi il giocatore</b>, non un'Entità.",
    "<b>Chi difende sceglie se bloccare</b> e con quale sua Entità. Le Entità in <b>Difesa devono bloccare per prime</b>, finché ce ne sono disponibili; "
    "il blocco con le Entità in Attacco è facoltativo. Ogni Entità blocca <b>una volta per turno</b>.",
    "Prima di decidere, chi difende può attivare Fenditure, Sigilli Rapidi e Collassi.",
    "Si calcolano i danni.",
])
table([
    ["Situazione", "Risultato"],
    ["Nessun blocco", "Il difensore perde LP pari all'ATK dell'attaccante."],
    ["ATK contro ATK", "Il più debole è distrutto e il suo controllore perde la differenza. In parità sono distrutti entrambi, nessun danno."],
    ["ATK contro DEF", "Se l'ATK è più alto, il bloccante è distrutto senza danni. Se è più basso, l'attaccante perde la differenza in LP. Se sono uguali, non succede nulla."],
], [40 * mm, 130 * mm])

# =====================================================================
story.append(PageBreak())
h1("10. L'Entità Suprema")
cards_row(["EROE-001", "GEN-024"], 50)
h2("Richiamarla")
bullets([
    "Non si Schiera: <b>la carta stessa dice come si Richiama</b>, di solito offrendo i suoi <b>Servitori</b>.",
    "Va nella <b>Zona Suprema</b>, non in una zona Entità. Non puoi averne due in campo.",
    "Non può essere offerta né coperta.",
])
h2("In battaglia")
bullets([
    "<b>Sceglie il bersaglio</b>: attacca direttamente un'Entità avversaria e <b>non può essere bloccata</b>.",
    "<b>Non può attaccare direttamente</b> il giocatore. Può bloccare.",
    "<b>In battaglia la distrugge solo un'altra Entità Suprema.</b> Se perde contro un'Entità normale non è distrutta, "
    "ma il suo controllore <b>subisce comunque il danno</b>. Tra due Supreme alla pari, sono distrutte entrambe.",
    "Gli <b>effetti</b> delle carte (distruggi, rimanda in mano, manda nel Vuoto…) funzionano normalmente su di lei.",
])
h2("Resurrezione")
bullets([
    "Ogni Suprema ha la sua condizione di <b>Resurrezione</b>, scritta sulla carta: si resuscita <b>solo tramite i Servitori</b>.",
    "Può entrare in campo al massimo <b>3 volte per partita</b> (il primo Richiamo + 2 resurrezioni), qualunque copia tu usi.",
    "Se è stata <b>mandata nel Vuoto</b>, torna solo con i Servitori che lo dicono espressamente (es. Robo-Sentinella M-7).",
])

h1("11. Servitori, Territori, Token")
h2("Servitori")
p("È una <b>parola chiave</b> di alcune Entità. I Servitori cercano, Richiamano e resuscitano la Suprema. I Token non sono mai Servitori.")
h2("Territori")
bullets([
    "In campo c'è <b>un solo Territorio</b>, e i suoi effetti valgono per <b>entrambi</b> i giocatori.",
    "Gli effetti premiano uno <b>stile di gioco</b> (difesa, Fenditure, Risonanza…): chi ha portato il Territorio di solito ne approfitta di più, ma anche l'avversario può usarlo.",
    "Un effetto [1/turno] del Territorio lo può usare <b>ogni giocatore</b>, una volta nel proprio turno.",
    "Il Territorio resta in campo per tutta la partita: solo poche carte rare lo cambiano con uno dei 5 a lato del campo (es. <i>Sovrano Senza Mondo</i>).",
])
h2("Token")
p("Sono Entità create dagli effetti (es. Token Cittadino, Token Larva, Token Scintilla). Si possono offrire. Se lasciano il campo, scompaiono.")
h2("Risonanza (Elementali)")
p("La <b>Risonanza</b> è il numero di <b>elementi diversi</b> tra le Entità che controlli (da 0 a 6). Le carte Elementali la usano come soglia "
  "(\"<i>Risonanza 3:</i> …\") o come moltiplicatore.")

# =====================================================================
h1("12. Sigilli, Fenditure, Collassi e la catena")
p("Quando una carta o un effetto si attiva, l'avversario può <b>rispondere</b>. Le risposte formano una <b>catena</b>, "
  "che si risolve <b>dall'ultima carta alla prima</b>. Non c'è un limite alla lunghezza della catena.")
table([
    ["Velocità", "Carte", "Quando"],
    ["1 · Normale", "Sigilli Normali, effetti delle Entità", "Solo nel tuo turno, mai in risposta."],
    ["2 · Rapida", "Fenditure, Sigilli Rapidi, effetti con [Rapido]", "In qualsiasi momento, anche in risposta."],
    ["3 · Collasso", "Collassi", "In risposta; a un Collasso risponde solo un altro Collasso."],
], [32 * mm, 62 * mm, 76 * mm])
bullets([
    "Le Fenditure e i Sigilli Rapidi <b>coperti</b> si attivano solo <b>dal turno successivo</b>.",
    "Le Fenditure non si attivano dalla mano.",
    "I Collassi si possono attivare anche <b>dalla mano</b>, pagando il costo aggiuntivo scritto sulla carta.",
])

h1("13. Vincere e perdere")
bullets([
    "Vinci quando i <b>LP dell'avversario</b> scendono a <b>0</b>.",
    "Perdi se devi <b>pescare</b> e il tuo <b>mazzo è vuoto</b>.",
    "Alcune carte rarissime offrono <b>condizioni di vittoria alternative</b>.",
])
h2("Al meglio di 3")
bullets([
    "Tra una partita e l'altra puoi scambiare carte con il tuo <b>side deck</b> (15 carte).",
    "Il Territorio estratto in una partita <b>non può uscire</b> nella partita successiva.",
])

h1("14. Come leggere i testi delle carte")
table([
    ["Dicitura", "Significato"],
    ["[1/turno]", "L'effetto si usa al massimo una volta per turno."],
    ["[1/partita]", "L'effetto si usa al massimo una volta per partita."],
    ["Rapido", "L'effetto ha velocità 2: si può usare anche nel turno avversario, in risposta."],
    ["Costo:", "Quello che paghi per attivare la carta (LP, scarti, Offerte, carte mandate nel Vuoto). Si paga anche se poi l'effetto viene negato."],
    ["Richiamo:", "Come si mette in campo questa carta (Entità Supreme)."],
    ["Resurrezione:", "Come si riporta in campo la Suprema dalle Rovine."],
    ["un avversario", "Uno qualsiasi dei tuoi avversari (pensato anche per il 2 contro 2)."],
], [38 * mm, 132 * mm])

h1("Appendice · 2 contro 2 (sperimentale)")
p("Punti Vita separati; la squadra perde quando cadono entrambi i giocatori. Turni alternati (A1 → B1 → A2 → B2), ognuno con il proprio campo. "
  "Si può attaccare qualsiasi avversario e le Fenditure possono proteggere l'alleato. Il Territorio è uno solo, estratto dai 12 dei quattro giocatori; sceglie chi inizia la squadra che non l'ha portato.")

p("<i>" + VERSION + " · Le regole possono cambiare dopo i test.</i>")


def on_page(canvas, doc):
    if doc.page == 1:
        return
    canvas.saveState()
    canvas.setFont(BODY, 8)
    canvas.setFillColor(colors.HexColor("#777777"))
    canvas.drawString(20 * mm, 12 * mm, "ShatteredTCG · Regolamento")
    canvas.drawRightString(190 * mm, 12 * mm, f"{doc.page}")
    canvas.setStrokeColor(LINE)
    canvas.line(20 * mm, 16 * mm, 190 * mm, 16 * mm)
    canvas.restoreState()


def main() -> int:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=22 * mm,
                            title="ShatteredTCG — Regolamento", author="ShatteredTCG", subject="Regolamento del gioco")
    doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
    print(f"Creato {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
