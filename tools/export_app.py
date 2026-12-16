"""Esporta carte e mazzi per l'app di test (app/data.js).

Uso (dalla cartella del progetto):
    python tools/export_app.py

Legge cards/cards.csv e decks/*.txt e scrive app/data.js, che l'app carica
direttamente (funziona anche aprendo app/index.html con doppio clic).
Le immagini sono quelle di output/cards/ (rigenerale con generate_cards.py).
"""

from __future__ import annotations

import csv
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_deck as bd  # noqa: E402
import generate_cards as gc  # noqa: E402


def image_url(card_id: str) -> str:
    """Percorso dell'immagine con un'impronta del file (?v=...).

    Quando la carta cambia, cambia l'impronta: il browser scarica l'immagine nuova
    invece di usare quella vecchia salvata in cache.
    """
    path = gc.ROOT / "output" / "cards" / f"{card_id}.png"
    version = hashlib.md5(path.read_bytes()).hexdigest()[:8] if path.exists() else "0"
    return f"../output/cards/{card_id}.png?v={version}"

OUT = gc.ROOT / "app" / "data.js"
AUTO_PATH = gc.ROOT / "cards" / "effetti_auto.json"
AUTO = json.loads(AUTO_PATH.read_text(encoding="utf-8"))["carte"] if AUTO_PATH.exists() else {}


def text_hash(text: str) -> str:
    """Impronta del testo di una carta (stessa formula di cards/effetti_auto.json)."""
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:12]
LORE_SRC = gc.ROOT / "cards" / "lore.json"
LORE_OUT = gc.ROOT / "app" / "lore.js"


def write_lore(cards: dict) -> None:
    """Scrive app/lore.js (pagina "Il Multiverso") da cards/lore.json, con i percorsi delle immagini."""
    if not LORE_SRC.exists():
        return
    lore = json.loads(LORE_SRC.read_text(encoding="utf-8"))
    for entry in lore.get("entries", []):
        card = cards.get(entry.get("card") or "")
        entry["image"] = card["image"] if card else ""
        entry["cardName"] = card["name"] if card else ""
    for chron in lore.get("chronicles", []):
        chron["url"] = f"../docs/lore/{chron.get('file', '')}"
    LORE_OUT.write_text(
        "// Generato da tools/export_app.py da cards/lore.json: modificalo dallo Studio.\n"
        "window.SHATTERED_LORE = " + json.dumps(lore, ensure_ascii=False, indent=1) + ";\n",
        encoding="utf-8",
    )


def to_int(value: str) -> int | None:
    value = (value or "").strip()
    return int(value) if value.lstrip("-").isdigit() else None


def main() -> int:
    with gc.CSV_PATH.open(encoding="utf-8-sig", newline="") as fh:
        rows = list(csv.DictReader(fh, delimiter=";"))

    cards = {}
    for r in rows:
        cards[r["id"]] = {
            "id": r["id"],
            "name": r["nome"],
            "kind": r["tipo_carta"],
            "set": r.get("espansione", "").strip(),
            "subtype": r.get("sottotipo", "").strip(),
            "archetype": r["archetipo"].strip(),
            "servant": r["servitore"].strip().lower() in ("si", "sì", "yes", "true", "1"),
            "attribute": r["attributo"].strip(),
            "type": r["tipo_mostro"].strip(),
            "level": to_int(r["livello"]),
            "atk": to_int(r["atk"]),
            "def": to_int(r["def"]),
            "text": r["testo"].replace("\\n", "\n"),
            "flavor": r["flavor"].strip(),
            "image": image_url(r["id"]),
            # Effetto automatico (CPU): solo se il testo è ancora quello per cui è stato programmato.
            "auto": AUTO.get(r["id"]) == text_hash(r["testo"]),
        }

    decks = {}
    for path in sorted((gc.ROOT / "decks").glob("*.txt")):
        sections = bd.parse_deck(path)
        errors = bd.validate(sections, {r["id"]: r for r in rows})
        if errors:
            # Un mazzo in lavorazione (es. dallo Studio) non blocca l'app: resta fuori finché non è valido.
            print(f"SALTATO {path.name} (non valido): " + "; ".join(errors))
            continue
        title = path.read_text(encoding="utf-8").splitlines()[0].lstrip("# ").strip()
        decks[path.stem] = {
            "name": title,
            "main": [cid for cid, n in sections["mazzo"].items() for _ in range(n)],
            "territories": list(sections["territori"]),
            "tokens": list(sections["token"]),
        }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "// Generato da tools/export_app.py: non modificare a mano.\n"
        "window.SHATTERED_DATA = "
        + json.dumps({"cards": cards, "decks": decks}, ensure_ascii=False, indent=1)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Scritto {OUT.relative_to(gc.ROOT)}: {len(cards)} carte, {len(decks)} mazzi")
    write_lore(cards)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
