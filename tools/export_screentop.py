"""Prepara tutto il necessario per giocare su Screentop.gg.

Uso (dalla cartella del progetto):
    python tools/export_screentop.py

Per ogni lista in decks/*.txt crea un foglio con TUTTE le copie del mazzo
(prima le carte del mazzo, poi Territori e Token, infine il dorso), così su
Screentop basta "Select All → Create" dal Chest per avere il mazzo completo.

Output in output/screentop/:
    mazzo_<lista>.jpg       foglio delle carte del mazzo (10 colonne)
    varianti_<lista>.js     script da incollare in "Update" delle varianti
    campo.jpg               il campo (1x1)
    lp_migliaia.png         contatore punti vita: 0..15 migliaia
    lp_centinaia.png        contatore punti vita: 000..950 (passi da 50)
    moneta.png              dado a 2 facce: Testa / Croce
    info.txt                righe/colonne di ogni foglio e numeri utili

La guida è in docs/guida_screentop.md.
"""

from __future__ import annotations

import csv
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_deck as bd  # noqa: E402
import generate_cards as gc  # noqa: E402

OUT = gc.ROOT / "output" / "screentop"
CELL = (300, 420)  # proporzioni 5:7 come le carte
COLUMNS = 10


def load_cards() -> dict[str, dict]:
    with gc.CSV_PATH.open(encoding="utf-8-sig", newline="") as fh:
        return {r["id"]: r for r in csv.DictReader(fh, delimiter=";")}


def sheet(images: list[Image.Image], path: Path) -> tuple[int, int]:
    n_rows = math.ceil(len(images) / COLUMNS)
    img = Image.new("RGB", (COLUMNS * CELL[0], n_rows * CELL[1]), "#000000")
    for i, card in enumerate(images):
        img.paste(card.resize(CELL, Image.LANCZOS), ((i % COLUMNS) * CELL[0], (i // COLUMNS) * CELL[1]))
    img.save(path, quality=90)
    return n_rows, COLUMNS


def number_sheet(labels: list[str], path: Path, cols: int, cell=(240, 120), fill="#F4EEDC") -> tuple[int, int]:
    n_rows = math.ceil(len(labels) / cols)
    img = Image.new("RGB", (cols * cell[0], n_rows * cell[1]), "#1A1C22")
    draw = ImageDraw.Draw(img)
    for i, label in enumerate(labels):
        f = gc.fit_font(draw, label, "bold", int(cell[1] * 0.55), 10, cell[0] - 40)
        x, y = (i % cols) * cell[0], (i // cols) * cell[1]
        draw.rounded_rectangle((x + 4, y + 4, x + cell[0] - 4, y + cell[1] - 4), radius=14, fill=fill)
        draw.text((x + cell[0] // 2, y + cell[1] // 2), label, font=f, fill="#111111", anchor="mm")
    img.save(path)
    return n_rows, cols


def asset_name(stem: str) -> str:
    return "Mazzo " + stem.split("_")[0].capitalize()


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*"):
        old.unlink()
    cards = load_cards()
    info = ["ASSET da creare (Assets > New asset). Il NOME deve essere identico.", ""]

    back = bd.card_back()
    for deck_path in sorted((gc.ROOT / "decks").glob("*.txt")):
        sections = bd.parse_deck(deck_path)
        errors = bd.validate(sections, cards)
        if errors:
            print(f"ERRORE {deck_path.name}: " + "; ".join(errors))
            return 1
        deck_ids = [cid for cid, n in sections["mazzo"].items() for _ in range(n)]
        extra_ids = [cid for sec in ("territori", "token") for cid, n in sections[sec].items() for _ in range(n)]
        ids = deck_ids + extra_ids
        images = [bd.card_image(cards[cid]) for cid in ids] + [back]
        rows, cols = sheet(images, OUT / f"mazzo_{deck_path.stem}.jpg")
        name = asset_name(deck_path.stem)
        back_index = len(ids) + 1

        legend = "\n".join(
            f"//   {i:>2}: {cid} {cards[cid]['nome']}" + ("   <- Territorio/Token" if i > len(deck_ids) else "")
            for i, cid in enumerate(ids, 1)
        )
        (OUT / f"varianti_{deck_path.stem}.js").write_text(
            f"// Componente \"{name}\": servono {len(ids)} varianti (Variant 1 ... Variant {len(ids)}).\n"
            "// Selezionale tutte, clicca Update, incolla questo testo e salva.\n"
            f"// Le prime {len(deck_ids)} sono il mazzo; le ultime {len(extra_ids)} sono Territori e Token.\n"
            f"//\n{legend}\n\n"
            "export default function(variant, index) {\n"
            "  return {\n"
            f'    frontAsset: "{name}",\n'
            "    frontAssetIndex: index,\n"
            f'    backAsset: "{name}",\n'
            f"    backAssetIndex: {back_index},\n"
            "  };\n"
            "}\n",
            encoding="utf-8",
        )
        info.append(f"  {name:<14} mazzo_{deck_path.stem}.jpg   Rows {rows}  Columns {cols}   "
                    f"({len(deck_ids)} mazzo + {len(extra_ids)} Territori/Token, dorso = cella {back_index})")

    board = gc.ROOT / "output" / "campo.png"
    if not board.exists():
        import generate_board
        generate_board.main()
    Image.open(board).convert("RGB").save(OUT / "campo.jpg", quality=90)
    th = number_sheet([str(n) for n in range(16)], OUT / "lp_migliaia.png", cols=4)
    hu = number_sheet([f"{n:03d}" for n in range(0, 1000, 50)], OUT / "lp_centinaia.png", cols=5)
    number_sheet(["Testa", "Croce"], OUT / "moneta.png", cols=2, cell=(300, 300), fill="#C9A227")

    info += [
        f"  {'Campo':<14} campo.jpg            Rows 1  Columns 1",
        f"  {'LP Migliaia':<14} lp_migliaia.png      Rows {th[0]}  Columns {th[1]}   (16 valori: 0..15)",
        f"  {'LP Centinaia':<14} lp_centinaia.png     Rows {hu[0]}  Columns {hu[1]}   (20 valori: 000..950)",
        f"  {'Moneta':<14} moneta.png           Rows 1  Columns 2",
    ]
    (OUT / "info.txt").write_text("\n".join(info) + "\n", encoding="utf-8")
    print("\n".join(info))
    print(f"\nFile in {OUT.relative_to(gc.ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
