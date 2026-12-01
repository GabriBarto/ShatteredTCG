"""Genera l'immagine del campo da usare come sfondo su PlayingCards.io.

Uso (dalla cartella del progetto):
    python tools/generate_board.py

Output: output/campo.png (2400x1920). La metà inferiore è il tuo campo,
quella superiore (capovolta) è il campo dell'avversario. Al centro c'è la zona
del Territorio, unica e condivisa dai due giocatori.
"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_cards as gc  # noqa: E402

W = 2400
HALF = 800
CENTER = 320  # striscia centrale con il Territorio condiviso
H = 2 * HALF + CENTER
ZW, ZH = 180, 250  # zona = proporzioni di una carta

COLORS = {
    "Mostro": "#C9853A",
    "Suprema": "#C9A227",
    "Magia/Trappola": "#A0306E",
    "Territorio": "#3C7A3C",
    "Mazzo": "#8A8A8A",
    "Cimitero": "#8A8A8A",
    "Esilio": "#8A8A8A",
}

# (etichetta, colore, x, y) per la metà del giocatore (origine in alto a sinistra della metà)
ZONES = [("Suprema", "Suprema", 190, 60)]
ZONES += [(f"Mostro {i + 1}", "Mostro", 560 + i * 240, 60) for i in range(5)]
ZONES += [(f"Magia / Trappola {i + 1}", "Magia/Trappola", 560 + i * 240, 360) for i in range(5)]
ZONES += [("Cimitero", "Cimitero", 1880, 60), ("Esilio", "Esilio", 2100, 60), ("Mazzo", "Mazzo", 2100, 360)]


def player_half() -> Image.Image:
    img = Image.new("RGB", (W, HALF), "#23262E")
    draw = ImageDraw.Draw(img)
    label_font = gc.font("bold", 24)
    for label, kind, x, y in ZONES:
        color = COLORS[kind]
        draw.rounded_rectangle((x, y, x + ZW, y + ZH), radius=14, outline=color, width=5)
        draw.rounded_rectangle((x + 8, y + 8, x + ZW - 8, y + ZH - 8), radius=10, fill="#2C303A")
        words = label.split(" / ") if "/" in label else label.rsplit(" ", 1) if label[-1].isdigit() else [label]
        ty = y + ZH // 2 - (len(words) - 1) * 16
        for i, word in enumerate(words):
            draw.text((x + ZW // 2, ty + i * 32), word, font=label_font, fill=color, anchor="mm")
    # Promemoria a sinistra della fila Magia/Trappola
    notes = ["Punti Vita: 6000", "Mano: max 7", "Tributi Lv7+: somma"]
    for i, note in enumerate(notes):
        draw.text((80, 400 + i * 44), note, font=gc.font("regular", 28), fill="#9AA0AA")
    return img


def main() -> int:
    board = Image.new("RGB", (W, H), "#1A1C22")
    half = player_half()
    board.paste(half.rotate(180), (0, 0))
    board.paste(half, (0, HALF + CENTER))
    draw = ImageDraw.Draw(board)
    # Zona del Territorio condiviso, al centro del tavolo
    mid = HALF + CENTER // 2
    x0, y0 = W // 2 - ZW // 2, mid - ZH // 2
    draw.line((0, mid, x0 - 60, mid), fill="#C9A227", width=4)
    draw.line((x0 + ZW + 60, mid, W, mid), fill="#C9A227", width=4)
    color = COLORS["Territorio"]
    draw.rounded_rectangle((x0, y0, x0 + ZW, y0 + ZH), radius=14, outline=color, width=5)
    draw.rounded_rectangle((x0 + 8, y0 + 8, x0 + ZW - 8, y0 + ZH - 8), radius=10, fill="#2C303A")
    draw.text((x0 + ZW // 2, mid), "Territorio", font=gc.font("bold", 24), fill=color, anchor="mm")
    draw.text((x0 + ZW + 80, mid - 74), "Territorio condiviso:", font=gc.font("regular", 26), fill="#9AA0AA", anchor="lm")
    draw.text((x0 + ZW + 80, mid - 38), "vale per entrambi i giocatori", font=gc.font("regular", 26), fill="#9AA0AA", anchor="lm")
    out = gc.ROOT / "output" / "campo.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    board.save(out)
    print("Creato", out.relative_to(gc.ROOT))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
