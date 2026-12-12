#!/usr/bin/env python3
"""Build /mandarin/decks.json from the Anki decks in _mandarin/decks/.

Usage:  python3 _dev/build-mandarin.py

Reads every *.apkg in _mandarin/decks/ (bridge deck first, then weeks in
filename order), pulls the notes out of its collection, and writes
mandarin/decks.json for /mandarin/ to load. A new week = drop its .apkg in
_mandarin/decks/, rerun, commit both.

Needs: pip install pypinyin   (pinyin for example sentences; optional)
"""
import json, os, re, sqlite3, sys, tempfile, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DECKS = os.path.join(ROOT, "_mandarin", "decks")
OUT = os.path.join(ROOT, "mandarin", "decks.json")

try:
    from pypinyin import pinyin, Style
    def to_pinyin(s):
        out, buf = [], ""
        for ch in s:
            if re.match(r"[一-鿿]", ch):
                buf += ch
            else:
                if buf:
                    out.append(" ".join(x[0] for x in pinyin(buf, style=Style.TONE)))
                    buf = ""
                out.append(ch)
        if buf:
            out.append(" ".join(x[0] for x in pinyin(buf, style=Style.TONE)))
        return "".join(out).replace("。", ".").replace("，", ", ").replace("？", "?").replace("！", "!")
except ImportError:
    def to_pinyin(s):
        return ""

CJK = re.compile(r"[一-鿿]+")


def clean(s):
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    return s.replace("&nbsp;", " ").strip()


def mandarin_to_say(kind, front, back):
    """Pick the Mandarin text worth reading aloud for a bridge card."""
    if kind == "drill":
        m = re.search(r":\s*([一-鿿]+)", front)
        return m.group(1) if m else ""
    if kind == "rule":
        lines = back.split("\n")[1:]
        return "，".join(w for l in lines for w in CJK.findall(l))
    first = back.split("(")[0]
    return "，".join(CJK.findall(first))


def read_apkg(path):
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(path) as z:
            name = "collection.anki21" if "collection.anki21" in z.namelist() else "collection.anki2"
            z.extract(name, tmp)
        db = sqlite3.connect(os.path.join(tmp, name))
        models = json.loads(db.execute("select models from col").fetchone()[0])
        decks = json.loads(db.execute("select decks from col").fetchone()[0])
        deck_names = [d["name"] for d in decks.values() if d["name"] != "Default"]
        title = deck_names[0].split("::")[-1] if deck_names else os.path.basename(path)
        rows = db.execute("select guid, mid, flds from notes order by id").fetchall()
        db.close()

    cards, kind = [], "vocab"
    for guid, mid, flds in rows:
        names = [f["name"] for f in models[str(mid)]["flds"]]
        f = dict(zip(names, [clean(x) for x in flds.split("\x1f")]))
        if "Hanzi" in f:
            ex = f.get("Example", "")
            cards.append({"id": guid, "h": f["Hanzi"], "p": f.get("Pinyin", ""),
                          "e": f.get("English", ""), "c": f.get("Cantonese", ""),
                          "x": ex, "xp": to_pinyin(ex) if ex else ""})
        else:
            kind = "bridge"
            k = f.get("Kind", "card")
            cards.append({"id": guid, "k": k, "f": f.get("Front", ""), "b": f.get("Back", ""),
                          "say": mandarin_to_say(k, f.get("Front", ""), f.get("Back", ""))})
    slug = re.sub(r"[^a-z0-9]+", "-", os.path.splitext(os.path.basename(path))[0].lower()).strip("-")
    return {"id": slug, "title": title, "kind": kind, "cards": cards}


def main():
    files = sorted(f for f in os.listdir(DECKS) if f.endswith(".apkg"))
    files.sort(key=lambda f: (not f.startswith("bridge"), f))
    data = [read_apkg(os.path.join(DECKS, f)) for f in files]
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
        fh.write("\n")
    for d in data:
        print(f"{d['title']}: {len(d['cards'])} cards ({d['kind']})")
    print("wrote", os.path.relpath(OUT, ROOT))
    if to_pinyin("你") == "":
        print("note: pypinyin not installed, so example sentences have no pinyin", file=sys.stderr)


if __name__ == "__main__":
    main()
