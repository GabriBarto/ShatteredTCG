"""Studio di ShatteredTCG: crea e modifica carte, espansioni e Structure Deck.

Uso (dalla cartella del progetto):
    python tools/studio.py

Si apre il browser su http://127.0.0.1:8770. Lo Studio esiste solo sul tuo PC:
ascolta solo su 127.0.0.1, quindi nessun altro può usarlo. Salva direttamente in
cards/cards.csv, cards/espansioni.csv, cards/art/ e decks/, rigenera l'immagine
della carta e app/data.js. Per pubblicare sul sito: commit e push.
Chiudi lo Studio con Ctrl + C.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import re
import subprocess
import sys
import threading
import urllib.request
import webbrowser
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_deck as bd  # noqa: E402
import export_app as ea  # noqa: E402
import generate_cards as gc  # noqa: E402

ROOT = gc.ROOT
SETS_CSV = ROOT / "cards" / "espansioni.csv"
DECKS_DIR = ROOT / "decks"
HOST, PORT = "127.0.0.1", 8770

KINDS = ["Entità", "Suprema", "Sigillo", "Fenditura", "Collasso", "Territorio", "Token"]
MONSTER_KINDS = ("Entità", "Suprema", "Token")
ATTRIBUTES = ["Fuoco", "Acqua", "Terra", "Aria", "Luce", "Oscurità", "Tutti", "A scelta"]
RARITIES = ["Comune", "Rara", "Super", "Ultra"]
SUBTYPES = {"Sigillo": ["Normale", "Rapido"]}
SET_HEADER = ["sigla", "nome", "descrizione", "uscita"]
MAX_ART_BYTES = 12 * 1024 * 1024

LOCK = threading.Lock()


class StudioError(Exception):
    """Errore da mostrare nello Studio."""


# ---------- file ----------
def read_csv(path: Path) -> tuple[list[str], list[dict]]:
    with path.open(encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh, delimiter=";")
        return list(reader.fieldnames or []), list(reader)


def write_csv(path: Path, header: list[str], rows: list[dict]) -> None:
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=header, delimiter=";", lineterminator="\n", extrasaction="ignore")
    writer.writeheader()
    writer.writerows(rows)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(out.getvalue(), encoding="utf-8", newline="")
    tmp.replace(path)


def load_cards() -> tuple[list[str], list[dict]]:
    return read_csv(gc.CSV_PATH)


def load_sets() -> list[dict]:
    if not SETS_CSV.exists():
        return []
    return read_csv(SETS_CSV)[1]


def deck_paths() -> list[Path]:
    return sorted(DECKS_DIR.glob("*.txt"))


def load_decks(cards: dict[str, dict]) -> list[dict]:
    decks = []
    for path in deck_paths():
        try:
            sections = bd.parse_deck(path)
            errors = bd.validate(sections, cards)
        except ValueError as e:
            sections, errors = {"mazzo": Counter(), "territori": Counter(), "token": Counter()}, [str(e)]
        first = path.read_text(encoding="utf-8").splitlines()[:1]
        name = first[0].lstrip("# ").strip() if first else path.stem
        decks.append({
            "key": path.stem, "name": name,
            "sections": {k: dict(v) for k, v in sections.items()},
            "errors": errors,
        })
    return decks


def regenerate_app() -> None:
    """Riscrive app/data.js (carte e mazzi per l'app)."""
    ea.main()


def save_card_image(row: dict) -> None:
    gc.OUT_DIR.mkdir(parents=True, exist_ok=True)
    gc.render(row).save(gc.OUT_DIR / f"{row['id']}.png", dpi=(300, 300))


# ---------- carte ----------
def to_text(value) -> str:
    return str(value if value is not None else "").strip()


def auto_state(row: dict) -> str:
    """Effetto automatico (CPU): 'ok', 'cambiato' (testo diverso da quello programmato) o '' (nessuno)."""
    expected = ea.AUTO.get(row["id"])
    if not expected:
        return ""
    return "ok" if ea.text_hash(row.get("testo", "")) == expected else "cambiato"


def card_for_client(row: dict) -> dict:
    out = dict(row)
    out["auto"] = auto_state(row)
    out["testo"] = row.get("testo", "").replace("\\n", "\n")
    out["hasArt"] = gc.art_path(row["id"]) is not None
    return out


def prefix_for(archetype: str, rows: list[dict]) -> str:
    """Prefisso degli id: quello già usato dall'archetipo, oppure uno nuovo dal nome."""
    if not archetype:
        return "GEN"
    for r in rows:
        if r.get("archetipo", "").strip().lower() == archetype.lower() and "-" in r["id"]:
            return r["id"].split("-", 1)[0]
    letters = re.sub(r"[^A-Z]", "", archetype.upper().replace("À", "A").replace("È", "E").replace("Ì", "I").replace("Ò", "O").replace("Ù", "U"))
    return (letters[:4] or "NUOV")


def next_id(prefix: str, kind: str, rows: list[dict]) -> str:
    ids = {r["id"] for r in rows}
    if kind == "Territorio":
        pattern, fmt = re.compile(rf"^{re.escape(prefix)}-T(\d+)$"), "{p}-T{n:02d}"
    elif kind == "Token":
        pattern, fmt = re.compile(rf"^{re.escape(prefix)}-TK(\d+)$"), "{p}-TK{n}"
    else:
        pattern, fmt = re.compile(rf"^{re.escape(prefix)}-(\d+)$"), "{p}-{n:03d}"
    used = [int(m.group(1)) for i in ids if (m := pattern.match(i))]
    n = max(used, default=0) + 1
    while fmt.format(p=prefix, n=n) in ids:
        n += 1
    return fmt.format(p=prefix, n=n)


def clean_card(data: dict, sets: list[dict]) -> dict:
    """Controlla i campi arrivati dallo Studio e li porta nel formato del CSV."""
    kind = to_text(data.get("tipo_carta"))
    if kind not in KINDS:
        raise StudioError("Scegli il tipo di carta.")
    name = re.sub(r"\s+", " ", to_text(data.get("nome")))
    if not name:
        raise StudioError("La carta deve avere un nome.")
    if len(name) > 60:
        raise StudioError("Il nome è troppo lungo (massimo 60 caratteri).")
    sigla = to_text(data.get("espansione"))
    if sigla not in {s["sigla"] for s in sets}:
        raise StudioError("Scegli un'espansione (creala prima nella scheda Espansioni).")
    rarity = to_text(data.get("rarita")) or "Comune"
    if rarity not in RARITIES:
        raise StudioError("Rarità non valida.")
    fase = to_text(data.get("fase"))
    if fase and not fase.isdigit():
        raise StudioError("La fase deve essere un numero (è solo una nota interna).")

    text = to_text(data.get("testo")).replace("\r\n", "\n").replace("\r", "\n")
    text = "\\n".join(line.strip() for line in text.split("\n") if line.strip())
    flavor = re.sub(r"\s+", " ", to_text(data.get("flavor")))
    row = {
        "fase": fase, "espansione": sigla, "nome": name, "tipo_carta": kind,
        "sottotipo": "", "archetipo": re.sub(r"\s+", " ", to_text(data.get("archetipo"))),
        "servitore": "", "attributo": "", "tipo_mostro": "", "livello": "", "atk": "", "def": "",
        "testo": text, "flavor": flavor, "rarita": rarity,
    }
    if kind in SUBTYPES:
        sub = to_text(data.get("sottotipo")) or SUBTYPES[kind][0]
        if sub not in SUBTYPES[kind]:
            raise StudioError(f"Sottotipo non valido per {kind}.")
        row["sottotipo"] = sub
    if kind in MONSTER_KINDS:
        attr = to_text(data.get("attributo"))
        if attr and attr not in ATTRIBUTES:
            raise StudioError("Elemento non valido.")
        level = to_text(data.get("livello"))
        if not (level.isdigit() and 1 <= int(level) <= 15):
            raise StudioError("Il livello deve essere un numero da 1 a 15.")
        for key, label in (("atk", "ATK"), ("def", "DEF")):
            value = to_text(data.get(key))
            if value != "?" and not (value.isdigit() and int(value) <= 99999):
                raise StudioError(f"{label} deve essere un numero (oppure ?).")
            row[key] = value
        row.update({
            "attributo": attr, "livello": level,
            "tipo_mostro": re.sub(r"\s+", " ", to_text(data.get("tipo_mostro"))),
            "servitore": "si" if data.get("servitore") in (True, "si", "sì", "true", "1") else "no",
        })
    elif kind == "Territorio":
        row["servitore"] = "no"
    return row


def decode_art(data_url: str) -> Image.Image:
    match = re.match(r"^data:image/(png|jpe?g|webp);base64,(.+)$", data_url, re.S)
    if not match:
        raise StudioError("L'illustrazione deve essere un'immagine PNG, JPG o WEBP.")
    raw = base64.b64decode(match.group(2))
    if len(raw) > MAX_ART_BYTES:
        raise StudioError("L'illustrazione è troppo grande (massimo 12 MB).")
    try:
        img = Image.open(io.BytesIO(raw))
        img.load()
    except Exception as e:  # noqa: BLE001
        raise StudioError("Non riesco a leggere l'immagine.") from e
    return img


def remove_art(card_id: str) -> None:
    for ext in gc.ART_EXTS:
        (gc.ART_DIR / f"{card_id}{ext}").unlink(missing_ok=True)


def save_art(card_id: str, img: Image.Image) -> None:
    remove_art(card_id)
    gc.ART_DIR.mkdir(parents=True, exist_ok=True)
    img = img.convert("RGB")
    img.thumbnail((1400, 1400), Image.LANCZOS)   # basta e avanza per il riquadro della carta
    img.save(gc.ART_DIR / f"{card_id}.jpg", quality=90)


def decks_using(card_id: str) -> list[str]:
    names = []
    for path in deck_paths():
        try:
            sections = bd.parse_deck(path)
        except ValueError:
            continue
        if any(card_id in counter for counter in sections.values()):
            names.append(path.stem)
    return names


# ---------- mazzi ----------
def slug(text: str) -> str:
    table = str.maketrans("àèéìòù", "aeeiou")
    s = re.sub(r"[^a-z0-9]+", "_", text.lower().translate(table)).strip("_")
    return s[:40] or "mazzo"


def sections_from(data: dict) -> dict[str, Counter]:
    sections = {}
    for key in ("mazzo", "territori", "token"):
        counter = Counter()
        for card_id, n in (data.get(key) or {}).items():
            n = int(n)
            if n > 0:
                counter[str(card_id)] = n
        sections[key] = counter
    return sections


def deck_text(name: str, sections: dict[str, Counter], cards: dict[str, dict]) -> str:
    lines = [f"# {name}", "# Formato: <copie> <id>  (il resto della riga è solo un promemoria)", ""]
    order = {k: i for i, k in enumerate(KINDS)}
    for key in ("mazzo", "territori", "token"):
        lines.append(f"[{key}]")
        items = sorted(sections[key].items(),
                       key=lambda kv: (order.get(cards.get(kv[0], {}).get("tipo_carta"), 9), cards.get(kv[0], {}).get("nome", kv[0])))
        for card_id, n in items:
            card = cards.get(card_id, {})
            note = card.get("nome", "")
            if card.get("tipo_carta") == "Suprema":
                note += " (Suprema)"
            lines.append(f"{n} {card_id:<9} {note}".rstrip())
        lines.append("")
    return "\n".join(lines)


# ---------- API ----------
def api_state() -> dict:
    header, rows = load_cards()
    cards = {r["id"]: r for r in rows}
    sets = load_sets()
    counts = Counter(r.get("espansione", "") for r in rows)
    return {
        "cards": [card_for_client(r) for r in rows],
        "sets": [dict(s, count=counts.get(s["sigla"], 0)) for s in sets],
        "decks": load_decks(cards),
        "options": {
            "kinds": KINDS, "attributes": ATTRIBUTES, "rarities": RARITIES, "subtypes": SUBTYPES,
            "archetypes": sorted({r["archetipo"] for r in rows if r["archetipo"]}),
            "monsterTypes": sorted({r["tipo_mostro"] for r in rows if r["tipo_mostro"]}),
        },
    }


def api_preview(body: dict) -> bytes:
    sets = load_sets()
    card = dict(body.get("card") or {})
    if not to_text(card.get("nome")):
        card["nome"] = "Nome della carta"      # l'anteprima si vede anche prima di scrivere il nome
    row = clean_card(card, sets)
    row["id"] = to_text(body.get("id")) or "NUOVA"
    art_value = body.get("art")
    art = decode_art(art_value) if isinstance(art_value, str) and art_value.startswith("data:") else None
    img = gc.render(row, art=art, saved_art=art_value != "remove")
    buf = io.BytesIO()
    img.resize((375, 525), Image.LANCZOS).save(buf, format="PNG")
    return buf.getvalue()


def api_save_card(body: dict) -> dict:
    header, rows = load_cards()
    sets = load_sets()
    row = clean_card(body.get("card") or {}, sets)
    original = to_text(body.get("originalId"))
    if original:
        current = next((r for r in rows if r["id"] == original), None)
        if current is None:
            raise StudioError(f"La carta {original} non esiste più.")
        current.update(row)
        row = current
    else:
        row["id"] = next_id(prefix_for(row["archetipo"], rows), row["tipo_carta"], rows)
        rows.append(row)
    art_value = body.get("art")
    if art_value == "remove":
        remove_art(row["id"])
    elif isinstance(art_value, str) and art_value.startswith("data:"):
        save_art(row["id"], decode_art(art_value))
    write_csv(gc.CSV_PATH, header, rows)
    save_card_image(row)
    regenerate_app()
    warning = ""
    if auto_state(row) == "cambiato":
        warning = ("Questa carta ha un effetto automatico usato dalla CPU e il testo è cambiato: "
                   "la CPU non userà più il suo effetto finché non viene aggiornato (chiedi a Claude).")
    return {"id": row["id"], "warning": warning}


def api_delete_card(body: dict) -> dict:
    card_id = to_text(body.get("id"))
    used = decks_using(card_id)
    if used:
        raise StudioError(f"La carta è usata nei mazzi: {', '.join(used)}. Toglila prima da lì.")
    header, rows = load_cards()
    left = [r for r in rows if r["id"] != card_id]
    if len(left) == len(rows):
        raise StudioError("Carta non trovata.")
    write_csv(gc.CSV_PATH, header, left)
    remove_art(card_id)
    (gc.OUT_DIR / f"{card_id}.png").unlink(missing_ok=True)
    regenerate_app()
    return {"ok": True}


def api_save_set(body: dict) -> dict:
    sigla = to_text(body.get("sigla")).upper()
    if not re.fullmatch(r"[A-Z0-9]{2,6}", sigla):
        raise StudioError("La sigla deve avere da 2 a 6 lettere o numeri (es. SB, ESP1).")
    nome = re.sub(r"\s+", " ", to_text(body.get("nome")))
    if not nome:
        raise StudioError("L'espansione deve avere un nome.")
    sets = load_sets()
    original = to_text(body.get("originalSigla"))
    if sigla != original and any(s["sigla"] == sigla for s in sets):
        raise StudioError(f"Esiste già un'espansione con sigla {sigla}.")
    entry = {"sigla": sigla, "nome": nome, "descrizione": re.sub(r"\s+", " ", to_text(body.get("descrizione"))),
             "uscita": to_text(body.get("uscita"))}
    if original:
        target = next((s for s in sets if s["sigla"] == original), None)
        if target is None:
            raise StudioError("Espansione non trovata.")
        target.update(entry)
    else:
        sets.append(entry)
    write_csv(SETS_CSV, SET_HEADER, sets)
    if original and original != sigla:   # la sigla è stampata sulle carte: aggiorna anche quelle
        header, rows = load_cards()
        changed = [r for r in rows if r.get("espansione") == original]
        for r in changed:
            r["espansione"] = sigla
        write_csv(gc.CSV_PATH, header, rows)
        for r in changed:
            save_card_image(r)
        regenerate_app()
    return {"sigla": sigla}


def api_delete_set(body: dict) -> dict:
    sigla = to_text(body.get("sigla"))
    _, rows = load_cards()
    n = sum(1 for r in rows if r.get("espansione") == sigla)
    if n:
        raise StudioError(f"L'espansione contiene ancora {n} carte: spostale o eliminale prima.")
    sets = [s for s in load_sets() if s["sigla"] != sigla]
    write_csv(SETS_CSV, SET_HEADER, sets)
    return {"ok": True}


def api_validate_deck(body: dict) -> dict:
    _, rows = load_cards()
    return {"errors": bd.validate(sections_from(body.get("sections") or {}), {r["id"]: r for r in rows})}


def api_save_deck(body: dict) -> dict:
    name = re.sub(r"\s+", " ", to_text(body.get("name")))
    if not name:
        raise StudioError("Il mazzo deve avere un nome.")
    _, rows = load_cards()
    cards = {r["id"]: r for r in rows}
    sections = sections_from(body.get("sections") or {})
    unknown = [i for s in sections.values() for i in s if i not in cards]
    if unknown:
        raise StudioError(f"Carte sconosciute: {', '.join(unknown)}")
    original = to_text(body.get("originalKey"))
    key = original or slug(name)
    if not original:
        base, n = key, 2
        while (DECKS_DIR / f"{key}.txt").exists():
            key, n = f"{base}_{n}", n + 1
    (DECKS_DIR / f"{key}.txt").write_text(deck_text(name, sections, cards), encoding="utf-8")
    regenerate_app()
    return {"key": key, "errors": bd.validate(sections, cards)}


def api_delete_deck(body: dict) -> dict:
    key = to_text(body.get("key"))
    path = DECKS_DIR / f"{key}.txt"
    if not re.fullmatch(r"[a-z0-9_]+", key) or not path.exists():
        raise StudioError("Mazzo non trovato.")
    path.unlink()
    regenerate_app()
    return {"ok": True}


# ---------- pagina "Il Multiverso" ----------
LORE_JSON = ROOT / "cards" / "lore.json"
LORE_PDF_DIR = ROOT / "docs" / "lore"
MAX_PDF_BYTES = 25 * 1024 * 1024


def lore_text(value, limit: int, multiline: bool = False) -> str:
    text = to_text(value).replace("\r\n", "\n").replace("\r", "\n")
    if multiline:
        text = re.sub(r"\n{3,}", "\n\n", "\n".join(line.rstrip() for line in text.split("\n")))
    else:
        text = re.sub(r"\s+", " ", text)
    if len(text) > limit:
        raise StudioError(f"Un testo è troppo lungo (massimo {limit} caratteri).")
    return text.strip()


def pdf_files() -> list[str]:
    return sorted(p.name for p in LORE_PDF_DIR.glob("*.pdf")) if LORE_PDF_DIR.exists() else []


def api_lore() -> dict:
    lore = json.loads(LORE_JSON.read_text(encoding="utf-8")) if LORE_JSON.exists() else {}
    return {"lore": lore, "pdfs": pdf_files()}


def api_save_lore(body: dict) -> dict:
    src = body.get("lore") or {}
    _, rows = load_cards()
    ids = {r["id"] for r in rows}
    pdfs = set(pdf_files())
    lore = {
        "title": lore_text(src.get("title"), 120),
        "tagline": lore_text(src.get("tagline"), 300),
        "intro": lore_text(src.get("intro"), 8000, True),
        "worldsTitle": lore_text(src.get("worldsTitle"), 80),
        "entries": [],
        "chroniclesTitle": lore_text(src.get("chroniclesTitle"), 80),
        "chroniclesIntro": lore_text(src.get("chroniclesIntro"), 2000, True),
        "chroniclesEmpty": lore_text(src.get("chroniclesEmpty"), 200),
        "chronicles": [],
    }
    if not lore["title"]:
        raise StudioError("La pagina deve avere un titolo.")
    for e in src.get("entries") or []:
        entry = {
            "world": lore_text(e.get("world"), 80), "title": lore_text(e.get("title"), 120),
            "text": lore_text(e.get("text"), 8000, True), "quote": lore_text(e.get("quote"), 400),
            "places": lore_text(e.get("places"), 400), "card": lore_text(e.get("card"), 20),
        }
        if not entry["title"]:
            raise StudioError("Ogni racconto deve avere un titolo.")
        if entry["card"] and entry["card"] not in ids:
            raise StudioError(f"La carta {entry['card']} (in \"{entry['title']}\") non esiste.")
        lore["entries"].append(entry)
    for c in src.get("chronicles") or []:
        chron = {"title": lore_text(c.get("title"), 120), "description": lore_text(c.get("description"), 400),
                 "file": lore_text(c.get("file"), 120)}
        if not chron["title"]:
            raise StudioError("Ogni cronaca deve avere un titolo.")
        if chron["file"] not in pdfs:
            raise StudioError(f"Carica il PDF della cronaca \"{chron['title']}\".")
        lore["chronicles"].append(chron)
    LORE_JSON.write_text(json.dumps(lore, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    regenerate_app()
    return {"ok": True}


def api_upload_pdf(body: dict) -> dict:
    match = re.match(r"^data:application/pdf;base64,(.+)$", to_text(body.get("data")), re.S)
    if not match:
        raise StudioError("Il file deve essere un PDF.")
    raw = base64.b64decode(match.group(1))
    if len(raw) > MAX_PDF_BYTES:
        raise StudioError("Il PDF è troppo grande (massimo 25 MB).")
    if not raw.startswith(b"%PDF"):
        raise StudioError("Il file non sembra un PDF valido.")
    LORE_PDF_DIR.mkdir(parents=True, exist_ok=True)
    stem = slug(Path(to_text(body.get("name")) or "cronaca").stem)
    name, n = f"{stem}.pdf", 2
    while (LORE_PDF_DIR / name).exists():
        name, n = f"{stem}_{n}.pdf", n + 1
    (LORE_PDF_DIR / name).write_bytes(raw)
    return {"file": name}


def api_delete_pdf(body: dict) -> dict:
    name = to_text(body.get("file"))
    if not re.fullmatch(r"[a-z0-9_]+\.pdf", name):
        raise StudioError("File non valido.")
    used = [c.get("title") for c in api_lore()["lore"].get("chronicles", []) if c.get("file") == name]
    if used:
        raise StudioError(f"Il PDF è ancora usato dalla cronaca \"{used[0]}\": toglila e salva prima.")
    (LORE_PDF_DIR / name).unlink(missing_ok=True)
    return {"ok": True}


# ---------- pubblicazione (commit e push) ----------
PAGES_BRANCH = "app/online"          # il branch da cui GitHub Pages pubblica il sito
SITE_URL = "https://gabribarto.github.io/ShatteredTCG/app/"
# Solo i file che lo Studio gestisce: altre modifiche in corso nel progetto non vengono pubblicate.
PUBLISH_PATHS = ["cards", "decks", "app/data.js", "app/lore.js", "output/cards", "output/decks", "docs/lore"]


def git(*args: str, check: bool = True) -> str:
    res = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and res.returncode != 0:
        raise StudioError((res.stderr or res.stdout).strip().splitlines()[-1] if (res.stderr or res.stdout).strip() else "Errore di git.")
    return res.stdout


def changed_files(paths: list[str] | None = None) -> list[dict]:
    out = git("status", "--porcelain", "-uall", "--", *(paths or []))
    files = []
    for line in out.splitlines():
        code, name = line[:2], line[3:].strip().strip('"')
        files.append({"file": name, "state": "nuovo" if "?" in code or "A" in code else "eliminato" if "D" in code else "modificato"})
    return files


def api_publish_status() -> dict:
    try:
        branch = git("rev-parse", "--abbrev-ref", "HEAD").strip()
    except StudioError:
        return {"available": False, "reason": "Il progetto non è un repository Git."}
    studio = changed_files(PUBLISH_PATHS)
    names = {f["file"] for f in studio}
    others = [f for f in changed_files() if f["file"] not in names]
    ahead = git("rev-list", "--count", "@{u}..HEAD", check=False).strip()
    return {
        "available": True, "branch": branch, "pagesBranch": PAGES_BRANCH, "files": studio,
        "others": others, "ahead": int(ahead) if ahead.isdigit() else 0, "site": SITE_URL,
    }


def api_publish(body: dict) -> dict:
    status = api_publish_status()
    if not status["available"]:
        raise StudioError(status["reason"])
    if status["branch"] != PAGES_BRANCH:
        raise StudioError(f"Sei sul branch \"{status['branch']}\": il sito si pubblica da \"{PAGES_BRANCH}\".")
    if not status["files"] and not status["ahead"]:
        raise StudioError("Non c'è niente di nuovo da pubblicare.")
    message = re.sub(r"\s+", " ", to_text(body.get("message"))) or "Studio: aggiornamenti"
    if status["files"]:
        git("add", "-A", "--", *PUBLISH_PATHS)
        git("commit", "-m", message, "--", *PUBLISH_PATHS)
    # --autostash: le altre modifiche in corso nel progetto (non dello Studio) restano dove sono.
    pull = subprocess.run(["git", "pull", "--rebase", "--autostash", "-q"], cwd=ROOT, capture_output=True,
                          text=True, encoding="utf-8", errors="replace")
    if pull.returncode != 0:
        git("rebase", "--abort", check=False)
        detail = (pull.stderr or pull.stdout).strip().splitlines()
        raise StudioError("Il commit è fatto, ma non riesco ad allinearmi con GitHub"
                          + (f" ({detail[-1]})" if detail else "") + ". Chiedi aiuto a Claude prima di riprovare.")
    git("push")
    return {"commit": git("rev-parse", "--short", "HEAD").strip(), "site": SITE_URL}


def api_site_status() -> dict:
    """Stato della pubblicazione su GitHub Pages per l'ultimo commit (dall'API pubblica di GitHub)."""
    remote = git("remote", "get-url", "origin", check=False).strip()
    m = re.search(r"github\.com[:/]([^/]+)/([^/.]+)", remote)
    if not m:
        return {"state": "unknown"}
    head = git("rev-parse", "HEAD").strip()
    url = f"https://api.github.com/repos/{m.group(1)}/{m.group(2)}/actions/runs?per_page=5"
    try:
        req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "shattered-studio"})
        with urllib.request.urlopen(req, timeout=10) as res:
            runs = json.load(res).get("workflow_runs", [])
    except Exception:  # noqa: BLE001
        return {"state": "unknown"}
    run = next((r for r in runs if r.get("head_sha") == head), None)
    if not run:
        return {"state": "waiting"}
    if run.get("status") != "completed":
        return {"state": "running"}
    return {"state": "done" if run.get("conclusion") == "success" else "failed"}


ROUTES = {
    "/api/publish": api_publish,
    "/api/lore": api_save_lore,
    "/api/lore/pdf": api_upload_pdf,
    "/api/lore/pdf/delete": api_delete_pdf,
    "/api/preview": api_preview,
    "/api/card": api_save_card,
    "/api/card/delete": api_delete_card,
    "/api/set": api_save_set,
    "/api/set/delete": api_delete_set,
    "/api/deck": api_save_deck,
    "/api/deck/validate": api_validate_deck,
    "/api/deck/delete": api_delete_deck,
}


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):  # niente righe di log a ogni immagine
        pass

    def send_json(self, data, status=200):
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        path = urlparse(self.path).path
        if path in ("/", "/studio", "/studio/"):
            self.send_response(302)
            self.send_header("Location", "/tools/studio/index.html")
            self.end_headers()
            return
        if path == "/api/state":
            with LOCK:
                return self.send_json(api_state())
        if path == "/api/lore":
            with LOCK:
                return self.send_json(api_lore())
        if path == "/api/publish":
            with LOCK:
                try:
                    return self.send_json(api_publish_status())
                except StudioError as e:
                    return self.send_json({"available": False, "reason": str(e)})
        if path == "/api/publish/site":
            return self.send_json(api_site_status())
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        route = ROUTES.get(path)
        if not route:
            return self.send_json({"error": "Indirizzo sconosciuto."}, 404)
        # Accetta richieste solo dalla pagina dello Studio stesso.
        origin = self.headers.get("Origin")
        if origin and origin not in (f"http://{HOST}:{PORT}", f"http://localhost:{PORT}"):
            return self.send_json({"error": "Richiesta non permessa."}, 403)
        try:
            length = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(length) or b"{}")
            with LOCK:
                result = route(body)
        except StudioError as e:
            return self.send_json({"error": str(e)}, 400)
        except Exception as e:  # noqa: BLE001
            return self.send_json({"error": f"Errore inatteso: {e}"}, 500)
        if isinstance(result, bytes):
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(result)))
            self.end_headers()
            self.wfile.write(result)
        else:
            self.send_json(result)


class StudioServer(ThreadingHTTPServer):
    # Su Windows il riuso dell'indirizzo farebbe partire due Studi sulla stessa porta.
    allow_reuse_address = False


def main() -> int:
    global PORT
    if "--port" in sys.argv:
        PORT = int(sys.argv[sys.argv.index("--port") + 1])
    try:
        server = StudioServer((HOST, PORT), partial(Handler, directory=str(ROOT)))
    except OSError:
        print(f"Lo Studio è già aperto (porta {PORT} occupata): usa quello, oppure chiudilo con Ctrl + C e riavvialo.")
        return 1
    url = f"http://{HOST}:{PORT}/"
    print(f"Studio aperto su {url}  (chiudi con Ctrl + C)")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStudio chiuso.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
