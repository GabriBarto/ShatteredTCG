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

FRAME_COLORS = {
    "Mostro": "#C9853A",
    "Suprema": "#C9A227",
    "Magia": "#1E9C8C",
    "Trappola": "#A0306E",
    "Contro": "#5B2A86",
    "Territorio": "#3C7A3C",
    "Token": "#8A8A8A",
}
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
LABELS = ("Evocazione", "Resurrezione", "Costo")
TYPE_LABEL = {"Suprema": "Creatura Suprema"}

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


def render(card: dict, art: Image.Image | None = None, saved_art: bool = True) -> Image.Image:
    """Disegna la carta.

    art: illustrazione da usare; se manca e saved_art è vero, si cerca in cards/art/.
    """
    kind = card["tipo_carta"]
    is_monster = kind in ("Mostro", "Suprema", "Token")
    frame = FRAME_COLORS.get(kind, "#777777")

    img = Image.new("RGB", (W, H), "#111111")
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((8, 8, W - 8, H - 8), radius=26, fill=frame)
    if kind == "Suprema":
        draw.rounded_rectangle((16, 16, W - 16, H - 16), radius=22, outline="#FFF3B0", width=4)

    # Barra del nome + attributo
    name_box = (MARGIN, 30, W - MARGIN, 100)
    draw.rounded_rectangle(name_box, radius=10, fill="#F4EEDC", outline="#222222", width=2)
    attr = card.get("attributo", "").strip()
    badge_r = 26
    name_right = name_box[2] - 14
    if attr:
        cx, cy = name_box[2] - 14 - badge_r, (name_box[1] + name_box[3]) // 2
        draw.ellipse((cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r),
                     fill=ATTRIBUTE_COLORS.get(attr, "#999999"), outline="#222222", width=2)
        initial = ATTRIBUTE_ABBR.get(attr, attr[:2])
        f = font("bold", 22)
        draw.text((cx, cy), initial, font=f, fill="#111111" if attr == "Luce" else "#FFFFFF", anchor="mm")
        name_right = cx - badge_r - 10
    name_font = fit_font(draw, card["nome"], "bold", 38, 18, name_right - name_box[0] - 18)
    draw.text((name_box[0] + 16, (name_box[1] + name_box[3]) // 2), card["nome"],
              font=name_font, fill="#111111", anchor="lm")

    # Riga livello / etichetta
    y = 108
    if kind == "Suprema":
        draw.text((MARGIN + 4, y + 18), "CREATURA SUPREMA", font=font("bold", 24), fill="#FFF3B0", anchor="lm")
    if is_monster and card.get("livello"):
        draw.text((W - MARGIN - 4, y + 18), f"Livello {card['livello']}", font=font("bold", 26),
                  fill="#111111", anchor="rm")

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

    # Riga del tipo
    parts = []
    if is_monster:
        parts.append(card.get("tipo_mostro") or "")
        if card.get("servitore", "").lower() in ("si", "sì", "yes", "true", "1"):
            parts.append("Servitore")
        parts.append(TYPE_LABEL.get(kind, kind))
    else:
        subtype = (card.get("sottotipo") or "").strip()
        parts.append(f"{TYPE_LABEL.get(kind, kind)} {subtype}".strip())
    if card.get("archetipo"):
        parts.append(card["archetipo"])
    type_line = "[" + " / ".join(p for p in parts if p) + "]"
    draw.text((MARGIN + 14, 590), type_line, font=fit_font(draw, type_line, "bold", 26, 16, W - 2 * MARGIN - 28),
              fill="#111111", anchor="lm")

    # Riquadro del testo
    text_box = (MARGIN + 6, 615, W - MARGIN - 6, 955 if is_monster else 1000)
    draw.rectangle(text_box, fill="#F4EEDC", outline="#222222", width=2)
    text = card.get("testo", "").replace("\\n", "\n")
    draw_text_box(draw, text_box, text, card.get("flavor", "").strip())

    # Statistiche
    if is_monster:
        stats = f"ATK {card.get('atk') or '?'} / DEF {card.get('def') or '?'}"
        draw.text((W - MARGIN - 10, 985), stats, font=font("bold", 30), fill="#111111", anchor="rm")

    # Piè di pagina: id e rarità
    footer = f"{card['id']} · {card.get('rarita', '')}".strip(" ·")
    draw.text((MARGIN + 10, H - 30), footer, font=font("regular", 18), fill="#111111", anchor="lm")
    if card.get("espansione"):
        draw.text((W - MARGIN - 10, H - 30), card["espansione"], font=font("bold", 18), fill="#111111", anchor="rm")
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
