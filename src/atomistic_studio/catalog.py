"""Fast catalogue parser, inverted index, and CSV/BibTeX/agent exporter."""

from __future__ import annotations

import csv
import hashlib
import html
import io
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
BULLET, TOK = re.compile(r"^\s*[-*]\s+\[([^\]]+)\]\("), re.compile(r"[a-z0-9][a-z0-9+/.-]*")
TAGS = {"energy": r"\benerg(?:y|ies)\b", "forces": r"\bforces?\b", "stress": r"\bstress(?:es)?\b", "electron density": r"\b(?:electron|electronic|charge) densit(?:y|ies)\b", "dynamics": r"\b(?:molecular dynamics|MD|dynamics|trajector(?:y|ies))\b", "equivariance": r"\bequivariant|E\(3\)|SE\(3\)\b", "periodic": r"\b(?:periodic|crystals?|crystalline|materials?)\b", "QM/MM": r"\bQM/MM\b", "uMLIP": r"\b(?:universal|foundation model|pretrained|UMA|MACE|MatterSim|SevenNet|Orb|CHGNet|M3GNet)\b", "quantum-hardware": r"\b(?:wavefunction|Schr[oö]dinger|quantum|DFT|Hamiltonian|orbital)\b"}
PAPERS = ("arxiv.org", "doi.org", "acs.org", "nature.com", "wiley.com", "scitation.org", "science.org")


def _link(line: str, s: int) -> tuple[str, str]:
    d = 1
    for i in range(s, len(line)):
        d += (line[i] == "(") - (line[i] == ")")
        if d == 0:
            return line[s:i], line[i + 1 :].strip()
    raise ValueError("Unclosed link")


def source_kind(url: str) -> str:
    h = (urlsplit(url).hostname or "").lower()
    if h in {"github.com", "gitlab.com", "bitbucket.org"}:
        return "Code repository"
    return "Model hub" if h == "huggingface.co" else ("Paper or DOI" if any(h == s or h.endswith("." + s) for s in PAPERS) else "Project or other source")


def parse_catalog(text: str) -> list[dict]:
    cat, sec, cur, recs, ms = "", "", None, {}, []
    for ln, line in enumerate(text.splitlines(), 1):
        if line.startswith(("## ", "### ")):
            cat, sec, cur = (line[3:].strip(), "", None) if line.startswith("## ") else (cat, line[4:].strip(), None)
        elif not cat and sec != "Recently added or updated models":
            continue
        elif m := BULLET.match(line):
            u, rest = _link(line, m.end())
            p = urlsplit(u)
            if p.scheme not in ("https", "http") or not p.hostname or re.search(r"\s", u):
                raise ValueError(f"line {ln}: Expected HTTP(S) URL")
            cur = {"name": m[1].strip(), "url": u, "line": ln, "category": cat or "Recently updated", "section": sec, "parts": [rest]}
            ms.append(cur)
        elif re.match(r"^\s*[-*]\s+", line):
            raise ValueError(f"line {ln}: expected link")
        elif cur and line.strip() and not line.lstrip().startswith("<!--"):
            cur["parts"].append(line.strip())

    for m in ms:
        k = m["name"].casefold() + "\n" + m["url"].rstrip("/")
        rec = recs.setdefault(k, {"id": hashlib.sha256(k.encode()).hexdigest()[:16], "name": m["name"], "url": m["url"], "kind": source_kind(m["url"]), "categories": [], "mentions": []})
        desc = " ".join(html.unescape(re.sub(r"<br\s*/?>", " ", " ".join(m.pop("parts")), flags=re.I)).split())
        if not desc:
            raise ValueError(f"Missing desc line {m['line']}")
        m["description"] = desc
        rec["mentions"].append(m)
        if m["category"] not in rec["categories"]:
            rec["categories"].append(m["category"])

    if not recs:
        raise ValueError("No entries found")
    for r in recs.values():
        r["description"] = " ".join(dict.fromkeys(m["description"] for m in r["mentions"]))
        r["tags"] = [t for t, pat in TAGS.items() if re.search(pat, r["name"] + " " + r["description"], re.I)]
    return sorted(recs.values(), key=lambda r: (r["name"].casefold(), r["url"]))


def build_inverted_index(records: list[dict]) -> dict[str, list[int]]:
    idx: dict[str, list[int]] = {}
    for i, r in enumerate(records):
        for tk in set(TOK.findall(" ".join([r["name"], r["description"], r["kind"], *r["categories"], *r["tags"], *(m["section"] for m in r["mentions"])]).casefold())):
            if len(tk) >= 2:
                idx.setdefault(tk, []).append(i)
    return idx


def select_records(records: list[dict], query: str = "", category: str | None = None, tag: str | None = None, kind: str | None = None, inverted_index: dict[str, list[int]] | None = None) -> list[dict]:
    terms, pool = query.casefold().split(), records
    if terms and inverted_index is not None:
        ids: set[int] | None = None
        for tm in terms:
            hits = {i for tk, arr in inverted_index.items() if tm in tk for i in arr}
            ids = hits if ids is None else (ids & hits)
            if not ids:
                return []
        pool = [records[i] for i in sorted(ids)]
    return [r for r in pool if (not category or category in r["categories"]) and (not tag or tag in r["tags"]) and (not kind or kind == r["kind"]) and (inverted_index is not None or all(t in " ".join([r["name"], r["description"], r["url"], r["kind"], *r["categories"], *r["tags"]]).casefold() for t in terms))]


def csv_text(records: list[dict]) -> str:
    buf = io.StringIO(newline="")
    w = csv.DictWriter(buf, fieldnames=["id", "name", "categories", "tags", "kind", "url", "description", "lines"], lineterminator="\n")
    w.writeheader()
    for r in records:
        row = {**{k: r[k] for k in ("id", "name", "url", "kind", "description")}, "categories": " | ".join(r["categories"]), "tags": " | ".join(r["tags"]), "lines": " | ".join(str(m["line"]) for m in r["mentions"])}
        w.writerow({k: ("'" + v if v.lstrip().startswith(("=", "+", "-", "@")) else v) for k, v in row.items()})
    return buf.getvalue()


def bibtex_text(records: list[dict]) -> str:
    return "\n\n".join(f"@misc{{qas_{re.sub(r'[^a-z0-9]+', '_', r['name'].lower()).strip('_') or r['id']}_{r['id'][:6]},\n  title={{{r['name']}}},\n  howpublished={{\\url{{{r['url']}}}}},\n  note={{{', '.join(r['categories'])} — {r['description'][:150].replace('{', '').replace('}', '')}}}\n}}" for r in records) + ("\n" if records else "")


def agent_compact(records: list[dict], limit: int = 8) -> dict:
    return {"total": len(records), "items": [{"id": r["id"], "name": r["name"], "kind": r["kind"], "cats": r["categories"], "tags": r["tags"], "url": r["url"], "line": r["mentions"][0]["line"]} for r in records[:limit]]}


def build_catalog_bundle(source_path: Path, revision: str = "local") -> dict:
    raw = source_path.read_bytes()
    recs = parse_catalog(raw.decode("utf-8"))
    return {"schema": "qas-catalog/2", "revision": revision, "source_sha256": hashlib.sha256(raw).hexdigest(), "count": len(recs), "records": recs, "index": build_inverted_index(recs)}


def compact_json(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
