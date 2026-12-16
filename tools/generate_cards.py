"""Genera le immagini segnaposto delle carte a partire da cards/cards.csv.

Uso (dalla cartella del progetto):
    python tools/generate_cards.py              # tutte le carte
    python tools/generate_cards.py EROE-001     # solo alcune carte, per id

Il CSV usa ';' come separatore (si apre bene in Excel italiano).
Nel campo 'testo', la sequenza \\n separa i paragrafi.
Output: output/cards/<id>.png (750x1050 px = 63x88 mm a ~300 dpi).
Se esiste cards/art/<id>.png (o .jpg), è usata come illustrazione al posto del segnaposto.
Richiede Pillow:  pip install pillow
"""

from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "cards" / "cards.csv"
OUT_DIR = ROOT / "output" / "cards"
ART_DIR = ROOT / "cards" / "art"
ART_EXTS = (".png", ".jpg", ".jpeg", ".webp")

W, H = 750, 1050
MARGIN = 28

# Tipi di carta. Il CSV usa i nomi nuovi; quelli vecchi (Mostro, Magia…) sono ancora accettati.
OLD_KINDS = {"Mostro": "Entità", "Magia": "Sigillo", "Trappola": "Fenditura", "Contro": "Collasso"}
MONSTER_KINDS = ("Entità", "Suprema", "Token")
TYPE_LABEL = {"Suprema": "Entità Suprema"}
SUBTYPE_LABEL = {"Rapida": "Rapido"}          # "Sigillo Rapido"

# Cornici: le Entità hanno il colore del loro elemento; le altre carte un colore proprio.
ELEMENT_FRAMES = {
    "Fuoco": "#B5432E",
    "Acqua": "#2C5FA8",
    "Terra": "#7E5A34",
    "Aria": "#3F9563",
    "Luce": "#EDD86A",
    "Oscurità": "#56397E",
}
NO_ELEMENT_FRAME = "#8A8478"
FRAME_COLORS = {
    "Sigillo": "#CFC9BC",      # neutro chiaro
    "Fenditura": "#43464E",    # neutro scuro
    "Collasso": "#141417",     # nero inchiostro (con finiture argento)
    "Territorio": "#8B7351",   # pietra antica / mappa
}
GOLD = "#C9A227"
GOLD_LIGHT = "#FFF3B0"
SILVER = "#C8CDD6"
ATTRIBUTE_COLORS = {
    "Fuoco": "#D8432E",
    "Acqua": "#2E6FD8",
    "Terra": "#8A5A2B",
    "Aria": "#5FBF7A",
    "Luce": "#F2CF3A",
    "Oscurità": "#4B2D6E",
}
ATTRIBUTE_ABBR = {
    "Fuoco": "Fu", "Acqua": "Ac", "Terra": "Te", "Aria": "Ar", "Luce": "Lu", "Oscurità": "Os",
    "Tutti": "Tu", "A scelta": "?",
}
LABELS = ("Richiamo", "Resurrezione", "Costo")

FONT_DIR = Path("C:/Windows/Fonts")


def font(style: str, size: int) -> ImageFont.FreeTypeFont:
    names = {"regular": "arial.ttf", "bold": "arialbd.ttf", "italic": "ariali.ttf"}
    candidates = [FONT_DIR / names[style], Path(names[style])]
    for path in candidates:
        try:
            return ImageFont.truetype(str(path), size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def text_width(draw: ImageDraw.ImageDraw, text: str, f: ImageFont.FreeTypeFont) -> float:
    return draw.textlength(text, font=f)


def fit_font(draw, text, style, max_size, min_size, max_width):
    size = max_size
    while size > min_size and text_width(draw, text, font(style, size)) > max_width:
        size -= 1
    return font(style, size)


def layout_paragraphs(draw, paragraphs, size, max_width):
    """Divide i paragrafi in righe. Ogni riga è una lista di (parola, font)."""
    reg, bold = font("regular", size), font("bold", size)
    space = text_width(draw, " ", reg)
    lines = []
    for para in paragraphs:
        words = []
        match = re.match(r"^(%s):\s*(.*)$" % "|".join(LABELS), para)
        if match:
            words.append((match.group(1) + ":", bold))
            rest = match.group(2)
        else:
            rest = para
        words += [(w, reg) for w in rest.split()]

        line, width = [], 0.0
        for word, f in words:
            w = text_width(draw, word, f)
            needed = w if not line else width + space + w
            if line and needed > max_width:
                lines.append(line)
                line, width = [(word, f)], w
            else:
                line.append((word, f))
                width = needed
        lines.append(line)
        lines.append(None)  # spazio tra paragrafi
    if lines and lines[-1] is None:
        lines.pop()
    return lines, space


def draw_text_box(draw, box, text, flavor):
    x0, y0, x1, y1 = box
    pad = 16
    max_width = x1 - x0 - 2 * pad
    max_height = y1 - y0 - 2 * pad
    paragraphs = [p.strip() for p in text.split("\n") if p.strip()]

    for size in range(26, 12, -1):
        lines, space = layout_paragraphs(draw, paragraphs, size, max_width)
        line_h = int(size * 1.25)
        gap = int(size * 0.5)
        flavor_h = 0
        if flavor:
            flavor_lines, _ = layout_paragraphs(draw, [flavor], size - 2, max_width)
            flavor_h = len(flavor_lines) * int((size - 2) * 1.25) + gap
        height = sum(gap if ln is None else line_h for ln in lines) + flavor_h
        if height <= max_height:
            break

    y = y0 + pad
    for line in lines:
        if line is None:
            y += gap
            continue
        x = x0 + pad
        for word, f in line:
            draw.text((x, y), word, font=f, fill="#111111")
            x += text_width(draw, word, f) + space
        y += line_h

    if flavor:
        italic = font("italic", size - 2)
        fy = y1 - pad - flavor_h + gap
        draw.line((x0 + pad, fy - gap // 2, x1 - pad, fy - gap // 2), fill="#9a8f78", width=1)
        for line in layout_paragraphs(draw, [flavor], size - 2, max_width)[0]:
            if line is None:
                continue
            draw.text((x0 + pad, fy), " ".join(w for w, _ in line), font=italic, fill="#444444")
            fy += int((size - 2) * 1.25)


def art_path(card_id: str) -> Path | None:
    """L'illustrazione caricata per la carta, se c'è."""
    for ext in ART_EXTS:
        path = ART_DIR / f"{card_id}{ext}"
        if path.exists():
            return path
    return None


def cover(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Ridimensiona e ritaglia al centro l'immagine per riempire tutto il riquadro."""
    w, h = size
    scale = max(w / img.width, h / img.height)
    resized = img.convert("RGB").resize((max(w, round(img.width * scale)), max(h, round(img.height * scale))), Image.LANCZOS)
    left, top = (resized.width - w) // 2, (resized.height - h) // 2
    return resized.crop((left, top, left + w, top + h))


def kind_of(card: dict) -> str:
    kind = card.get("tipo_carta", "")
    return OLD_KINDS.get(kind, kind)


def hex_rgb(color: str) -> tuple[int, int, int]:
    color = color.lstrip("#")
    return tuple(int(color[i:i + 2], 16) for i in (0, 2, 4))


def mix(a: str, b: str, t: float) -> str:
    ra, rb = hex_rgb(a), hex_rgb(b)
    return "#%02X%02X%02X" % tuple(round(x + (y - x) * t) for x, y in zip(ra, rb))


def frame_color(kind: str, attr: str) -> str:
    if kind in MONSTER_KINDS:
        base = ELEMENT_FRAMES.get(attr)
        if kind == "Suprema" and not base and attr != "Tutti":
            return GOLD                                  # Suprema senza elemento: tutta d'oro
        base = base or NO_ELEMENT_FRAME
        return mix(base, "#B8B8B8", 0.55) if kind == "Token" else base   # Token: colore sbiadito
    return FRAME_COLORS.get(kind, "#777777")


def ink_for(color: str) -> str:
    """Colore del testo scritto direttamente sulla cornice: scuro sulle cornici chiare, chiaro sulle scure."""
    r, g, b = hex_rgb(color)
    return "#111111" if (0.299 * r + 0.587 * g + 0.114 * b) > 150 else "#F6F2E8"


def stroke_for(ink: str) -> dict:
    return {"stroke_width": 2, "stroke_fill": "#111111"} if ink != "#111111" else {}


def badge_fill(kind: str, frame: str) -> str:
    return {"Sigillo": "#8C8574", "Fenditura": "#2A2C31", "Collasso": "#000000", "Territorio": "#5E4C33"}.get(kind, mix(frame, "#000000", 0.35))


def paint_frame(img: Image.Image, kind: str, attr: str, frame: str) -> None:
    draw = ImageDraw.Draw(img)
    outer = (8, 8, W - 8, H - 8)
    if kind in MONSTER_KINDS and attr == "Tutti":
        # Entità di tutti gli elementi: cornice sfumata con i 6 colori
        colors = list(ELEMENT_FRAMES.values())
        if kind == "Token":
            colors = [mix(c, "#B8B8B8", 0.55) for c in colors]
        grad = Image.new("RGB", (W, H))
        gd = ImageDraw.Draw(grad)
        seg = (H - 1) / (len(colors) - 1)
        for y in range(H):
            i = min(int(y / seg), len(colors) - 2)
            gd.line((0, y, W, y), fill=mix(colors[i], colors[i + 1], (y - i * seg) / seg))
        mask = Image.new("L", (W, H), 0)
        ImageDraw.Draw(mask).rounded_rectangle(outer, radius=26, fill=255)
        img.paste(grad, (0, 0), mask)
    else:
        draw.rounded_rectangle(outer, radius=26, fill=frame)
    if kind == "Territorio":
        # Pietra antica / mappa: un reticolo leggero e un doppio filo chiaro
        line = mix(frame, "#000000", 0.18)
        for x in range(8, W - 8, 46):
            draw.line((x, 14, x, H - 14), fill=line, width=1)
        for y in range(8, H - 8, 46):
            draw.line((14, y, W - 14, y), fill=line, width=1)
        draw.rounded_rectangle((14, 14, W - 14, H - 14), radius=22, outline="#E6D8B8", width=3)
        draw.rounded_rectangle((20, 20, W - 20, H - 20), radius=18, outline="#E6D8B8", width=1)
    elif kind == "Collasso":
        draw.rounded_rectangle((14, 14, W - 14, H - 14), radius=22, outline=SILVER, width=4)
        draw.rounded_rectangle((21, 21, W - 21, H - 21), radius=18, outline="#6E737C", width=1)
    elif kind == "Suprema":
        draw.rounded_rectangle((14, 14, W - 14, H - 14), radius=22, outline=GOLD, width=6)
        draw.rounded_rectangle((22, 22, W - 22, H - 22), radius=18, outline=GOLD_LIGHT, width=2)
    elif kind == "Token":
        for x in range(30, W - 30, 28):                 # bordo tratteggiato
            draw.line((x, 15, x + 14, 15), fill="#EEEEEE", width=3)
            draw.line((x, H - 15, x + 14, H - 15), fill="#EEEEEE", width=3)


def draw_icon(draw: ImageDraw.ImageDraw, kind: str, cx: int, cy: int, size: int, color: str) -> None:
    """Icona del tipo di carta, disegnata in un quadrato di lato size centrato in (cx, cy)."""
    s = size / 2
    w = max(2, round(size / 11))
    if kind in ("Entità", "Token"):
        pts = [(cx, cy - s), (cx + s * 0.75, cy), (cx, cy + s), (cx - s * 0.75, cy)]
        draw.polygon(pts, outline=color, width=w)
        if kind == "Entità":
            r = s * 0.22
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)
    elif kind == "Suprema":
        pts = [(cx - s, cy + s * 0.6), (cx - s, cy - s * 0.4), (cx - s * 0.5, cy + s * 0.05), (cx, cy - s * 0.75),
               (cx + s * 0.5, cy + s * 0.05), (cx + s, cy - s * 0.4), (cx + s, cy + s * 0.6)]
        draw.polygon(pts, fill=color)
    elif kind == "Sigillo":
        draw.ellipse((cx - s, cy - s, cx + s, cy + s), outline=color, width=w)
        r = s * 0.45
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color, width=w)
        for dx, dy in ((0, -1), (0.87, 0.5), (-0.87, 0.5)):
            draw.line((cx + dx * r, cy + dy * r, cx + dx * s, cy + dy * s), fill=color, width=w)
    elif kind == "Fenditura":
        pts = [(cx - s * 0.2, cy - s), (cx + s * 0.25, cy - s * 0.35), (cx - s * 0.25, cy + s * 0.05),
               (cx + s * 0.3, cy + s * 0.55), (cx - s * 0.05, cy + s)]
        draw.line(pts, fill=color, width=w + 1, joint="curve")
    elif kind == "Collasso":
        draw.ellipse((cx - s, cy - s, cx + s, cy + s), outline=color, width=w)
        for dx, dy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            draw.line((cx + dx * s * 0.62, cy + dy * s * 0.62, cx + dx * s * 0.15, cy + dy * s * 0.15), fill=color, width=w)
        r = s * 0.12
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)
    elif kind == "Territorio":
        draw.polygon([(cx - s, cy + s * 0.7), (cx - s * 0.25, cy - s * 0.6), (cx + s * 0.25, cy + s * 0.7)], outline=color, width=w)
        draw.polygon([(cx - s * 0.1, cy + s * 0.7), (cx + s * 0.5, cy - s * 0.2), (cx + s, cy + s * 0.7)], outline=color, width=w)


def render(card: dict, art: Image.Image | None = None, saved_art: bool = True) -> Image.Image:
    """Disegna la carta.

    art: illustrazione da usare; se manca e saved_art è vero, si cerca in cards/art/.
    """
    kind = kind_of(card)
    is_monster = kind in MONSTER_KINDS
    attr = card.get("attributo", "").strip()
    frame = frame_color(kind, attr)
    ink = ink_for(frame)

    img = Image.new("RGB", (W, H), "#111111")
    paint_frame(img, kind, attr, frame)
    draw = ImageDraw.Draw(img)

    # Barra del nome: a destra l'elemento (Entità) o l'icona del tipo (le altre carte)
    name_box = (MARGIN, 30, W - MARGIN, 100)
    draw.rounded_rectangle(name_box, radius=10, fill="#F4EEDC", outline="#222222", width=2)
    badge_r = 26
    cx, cy = name_box[2] - 14 - badge_r, (name_box[1] + name_box[3]) // 2
    if is_monster and attr:
        if attr == "Tutti":
            for i, color in enumerate(ELEMENT_FRAMES.values()):
                draw.pieslice((cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r), i * 60 - 90, i * 60 - 30, fill=color)
            draw.ellipse((cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r), outline="#222222", width=2)
        else:
            draw.ellipse((cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r),
                         fill=ATTRIBUTE_COLORS.get(attr, "#999999"), outline="#222222", width=2)
        initial = ATTRIBUTE_ABBR.get(attr, attr[:2])
        draw.text((cx, cy), initial, font=font("bold", 22), fill="#111111" if attr == "Luce" else "#FFFFFF",
                  anchor="mm", stroke_width=2 if attr == "Tutti" else 0, stroke_fill="#111111")
    else:
        draw.ellipse((cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r), fill=badge_fill(kind, frame),
                     outline="#222222", width=2)
        draw_icon(draw, kind, cx, cy, 30, "#FFFFFF")
    name_right = cx - badge_r - 10
    name_font = fit_font(draw, card["nome"], "bold", 38, 18, name_right - name_box[0] - 18)
    draw.text((name_box[0] + 16, (name_box[1] + name_box[3]) // 2), card["nome"],
              font=name_font, fill="#111111", anchor="lm")

    # Riga livello / etichetta
    y = 108
    if kind == "Suprema":
        draw.text((MARGIN + 4, y + 18), "ENTITÀ SUPREMA", font=font("bold", 24), fill=GOLD_LIGHT, anchor="lm",
                  stroke_width=2, stroke_fill="#3A2C05")
    if is_monster and card.get("livello"):
        draw.text((W - MARGIN - 4, y + 18), f"Livello {card['livello']}", font=font("bold", 26),
                  fill=ink, anchor="rm", **stroke_for(ink))

    # Riquadro illustrazione (immagine caricata o segnaposto)
    box = (MARGIN + 12, 150, W - MARGIN - 12, 560)
    if art is None and saved_art and card.get("id"):
        path = art_path(card["id"])
        if path:
            with Image.open(path) as loaded:
                art = loaded.copy()
    if art is not None:
        img.paste(cover(art, (box[2] - box[0], box[3] - box[1])), (box[0], box[1]))
        draw.rectangle(box, outline="#111111", width=3)
    else:
        draw.rectangle(box, fill="#2A2A2A", outline="#111111", width=3)
        cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
        draw.text((cx, cy - 22), card.get("archetipo") or "Generica", font=font("bold", 40), fill="#DDDDDD", anchor="mm")
        draw.text((cx, cy + 26), "[ illustrazione ]", font=font("italic", 26), fill="#999999", anchor="mm")

    # Riga del tipo, con l'icona del tipo davanti
    parts = []
    if is_monster:
        parts.append(card.get("tipo_mostro") or "")
        if card.get("servitore", "").lower() in ("si", "sì", "yes", "true", "1"):
            parts.append("Servitore")
        parts.append(TYPE_LABEL.get(kind, kind))
    else:
        subtype = SUBTYPE_LABEL.get((card.get("sottotipo") or "").strip(), (card.get("sottotipo") or "").strip())
        parts.append(f"{TYPE_LABEL.get(kind, kind)} {subtype}".strip())
    if card.get("archetipo"):
        parts.append(card["archetipo"])
    type_line = "[" + " / ".join(p for p in parts if p) + "]"
    draw_icon(draw, kind, MARGIN + 26, 590, 26, ink)
    draw.text((MARGIN + 48, 590), type_line, font=fit_font(draw, type_line, "bold", 26, 16, W - 2 * MARGIN - 62),
              fill=ink, anchor="lm", **stroke_for(ink))

    # Riquadro del testo
    text_box = (MARGIN + 6, 615, W - MARGIN - 6, 955 if is_monster else 1000)
    draw.rectangle(text_box, fill="#F4EEDC", outline="#222222", width=2)
    text = card.get("testo", "").replace("\\n", "\n")
    draw_text_box(draw, text_box, text, card.get("flavor", "").strip())

    # Statistiche
    if is_monster:
        stats = f"ATK {card.get('atk') or '?'} / DEF {card.get('def') or '?'}"
        draw.text((W - MARGIN - 10, 985), stats, font=font("bold", 30), fill=ink, anchor="rm", **stroke_for(ink))

    # Piè di pagina: id, rarità ed espansione
    footer = f"{card['id']} · {card.get('rarita', '')}".strip(" ·")
    draw.text((MARGIN + 10, H - 30), footer, font=font("regular", 18), fill=ink, anchor="lm")
    if card.get("espansione"):
        draw.text((W - MARGIN - 10, H - 30), card["espansione"], font=font("bold", 18), fill=ink, anchor="rm")
    return img


def main(argv: list[str]) -> int:
    with CSV_PATH.open(encoding="utf-8-sig", newline="") as fh:
        cards = list(csv.DictReader(fh, delimiter=";"))
    wanted = set(argv)
    if wanted:
        cards = [c for c in cards if c["id"] in wanted]
        missing = wanted - {c["id"] for c in cards}
        if missing:
            print("Id non trovati:", ", ".join(sorted(missing)))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for card in cards:
        path = OUT_DIR / f"{card['id']}.png"
        render(card).save(path, dpi=(300, 300))
        print("Creata", path.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
