"""Controlla una lista di mazzo e prepara le immagini da caricare su PlayingCards.io.

Uso (dalla cartella del progetto):
    python tools/build_deck.py decks/eroi_baluardo.txt
    python tools/build_deck.py decks/*.txt

Formato della lista: sezioni [mazzo], [territori], [token]; ogni riga è
"<copie> <id> ..." (il resto della riga è un promemoria). '#' inizia un commento.

Output in output/decks/<nome-lista>/:
    mazzo/      un'immagine per OGNI copia (es. 45 file per un mazzo da 45)
    territori/  i 3 Territori del pool
    token/      le copie dei Token
    retro.jpg   il dorso delle carte
Le immagini sono JPG 500x700, più leggere da caricare.
"""

from __future__ import annotations

import csv
import sys
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_cards as gc  # noqa: E402

ROOT = gc.ROOT
EXPORT_SIZE = (500, 700)

DECK_MIN, DECK_MAX = 45, 70
MAX_COPIES = 3
MAX_SUPREMA_COPIES = 2
MAX_CONTRO_NAMES = 2
TERRITORY_POOL = 3


def load_cards() -> dict[str, dict]:
    with gc.CSV_PATH.open(encoding="utf-8-sig", newline="") as fh:
        return {row["id"]: row for row in csv.DictReader(fh, delimiter=";")}


def parse_deck(path: Path) -> dict[str, Counter]:
    sections: dict[str, Counter] = {"mazzo": Counter(), "territori": Counter(), "token": Counter()}
    current = None
    for n, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        if line.startswith("[") and line.endswith("]"):
            current = line[1:-1].strip().lower()
            if current not in sections:
                raise ValueError(f"{path.name}:{n}: sezione sconosciuta [{current}]")
            continue
        if current is None:
            raise ValueError(f"{path.name}:{n}: riga fuori da una sezione")
        parts = line.split()
        if len(parts) < 2 or not parts[0].isdigit():
            raise ValueError(f"{path.name}:{n}: formato atteso '<copie> <id>'")
        sections[current][parts[1]] += int(parts[0])
    return sections


def validate(sections: dict[str, Counter], cards: dict[str, dict]) -> list[str]:
    errors = []
    for section, counter in sections.items():
        for card_id in counter:
            if card_id not in cards:
                errors.append(f"[{section}] id sconosciuto: {card_id}")
    if errors:
        return errors

    deck = sections["mazzo"]
    total = sum(deck.values())
    if not DECK_MIN <= total <= DECK_MAX:
        errors.append(f"il mazzo ha {total} carte (servono {DECK_MIN}-{DECK_MAX})")

    names = Counter()
    for card_id, n in deck.items():
        names[cards[card_id]["nome"]] += n
        kind = cards[card_id]["tipo_carta"]
        if kind in ("Territorio", "Token"):
            errors.append(f"{card_id} è un {kind}: va nella sua sezione, non nel mazzo")
    for name, n in names.items():
        if n > MAX_COPIES:
            errors.append(f"{name}: {n} copie (massimo {MAX_COPIES})")

    supreme = {cards[i]["nome"]: n for i, n in deck.items() if cards[i]["tipo_carta"] == "Suprema"}
    if len(supreme) > 1:
        errors.append(f"più di una Creatura Suprema: {', '.join(supreme)}")
    for name, n in supreme.items():
        if n > MAX_SUPREMA_COPIES:
            errors.append(f"{name}: {n} copie (massimo {MAX_SUPREMA_COPIES} per la Suprema)")

    contro = {cards[i]["nome"] for i in deck if cards[i]["tipo_carta"] == "Contro"}
    if len(contro) > MAX_CONTRO_NAMES:
        errors.append(f"{len(contro)} carte Contro diverse (massimo {MAX_CONTRO_NAMES})")

    territories = sections["territori"]
    if sum(territories.values()) != TERRITORY_POOL or any(n != 1 for n in territories.values()):
        errors.append(f"il pool deve avere {TERRITORY_POOL} Territori diversi")
    for card_id in territories:
        if cards[card_id]["tipo_carta"] != "Territorio":
            errors.append(f"{card_id} non è un Territorio")
    return errors


def card_image(card: dict) -> Image.Image:
    path = gc.OUT_DIR / f"{card['id']}.png"
    img = Image.open(path) if path.exists() else gc.render(card)
    return img.convert("RGB").resize(EXPORT_SIZE, Image.LANCZOS)


def card_back() -> Image.Image:
    img = Image.new("RGB", (gc.W, gc.H), "#111111")
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((8, 8, gc.W - 8, gc.H - 8), radius=26, fill="#1F1B3A")
    draw.rounded_rectangle((40, 40, gc.W - 40, gc.H - 40), radius=18, outline="#C9A227", width=6)
    cx, cy = gc.W // 2, gc.H // 2
    # Un "frammento" stilizzato: rombo spezzato
    draw.polygon([(cx, cy - 220), (cx + 150, cy), (cx, cy + 220), (cx - 150, cy)], outline="#C9A227", width=6)
    draw.line([(cx - 60, cy - 130), (cx + 40, cy + 10), (cx - 20, cy + 140)], fill="#C9A227", width=5)
    draw.text((cx, cy + 300), "SHATTERED", font=gc.font("bold", 56), fill="#C9A227", anchor="mm")
    return img.resize(EXPORT_SIZE, Image.LANCZOS)


def export(deck_path: Path, sections: dict[str, Counter], cards: dict[str, dict]) -> Path:
    out = ROOT / "output" / "decks" / deck_path.stem
    for sub in ("mazzo", "territori", "token"):
        folder = out / sub
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("*.jpg"):
            old.unlink()
    counter = 0
    for section, folder in (("mazzo", "mazzo"), ("territori", "territori"), ("token", "token")):
        for card_id, n in sections[section].items():
            img = card_image(cards[card_id])
            for copy in range(1, n + 1):
                counter += 1
                name = f"{counter:03d}_{card_id}_{copy}.jpg" if n > 1 else f"{counter:03d}_{card_id}.jpg"
                img.save(out / folder / name, quality=90)
    card_back().save(out / "retro.jpg", quality=90)
    return out


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 1
    cards = load_cards()
    failed = False
    for arg in argv:
        path = Path(arg)
        sections = parse_deck(path)
        errors = validate(sections, cards)
        if errors:
            failed = True
            print(f"ERRORE {path.name}:")
            for e in errors:
                print("   -", e)
            continue
        out = export(path, sections, cards)
        print(f"OK {path.name}: {sum(sections['mazzo'].values())} carte, "
              f"{len(sections['territori'])} Territori, {sum(sections['token'].values())} Token "
              f"-> {out.relative_to(ROOT)}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
