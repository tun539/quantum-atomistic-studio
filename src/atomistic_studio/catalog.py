"""Fast catalogue parser, inverted-index builder, and BibTeX/CSV/agent exporter."""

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
BULLET_RE = re.compile(r"^\s*[-*]\s+\[([^\]]+)\]\(")
TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+/.-]*")
TAGS = {
    "energy": r"\benerg(?:y|ies)\b",
    "forces": r"\bforces?\b",
    "stress": r"\bstress(?:es)?\b",
    "electron density": r"\b(?:electron|electronic|charge) densit(?:y|ies)\b",
    "dynamics": r"\b(?:molecular dynamics|MD|dynamics|trajector(?:y|ies))\b",
    "equivariance": r"\bequivariant|E\(3\)|SE\(3\)\b",
    "periodic": r"\b(?:periodic|crystals?|crystalline|materials?)\b",
    "QM/MM": r"\bQM/MM\b",
    "uMLIP": r"\b(?:universal|foundation model|pretrained|UMA|MACE|MatterSim|SevenNet|Orb|CHGNet|M3GNet)\b",
    "quantum-hardware": r"\b(?:wavefunction|Schr[oö]dinger|quantum|DFT|Hamiltonian|orbital)\b",
}
CSV_FIELDS = ["id", "name", "categories", "tags", "kind", "url", "description", "lines"]


def _primary_link(line: str, start: int) -> tuple[str, str]:
    depth = 1
    for pos in range(start, len(line)):
        depth += (line[pos] == "(") - (line[pos] == ")")
        if depth == 0:
            return line[start:pos], line[pos + 1 :].strip()
    raise ValueError("Unclosed primary Markdown link")


def source_kind(url: str) -> str:
    host = (urlsplit(url).hostname or "").lower()
    if host in {"github.com", "gitlab.com", "bitbucket.org"}:
        return "Code repository"
    if host == "huggingface.co":
        return "Model hub"
    if any(host == s or host.endswith("." + s) for s in ("arxiv.org", "doi.org", "acs.org", "nature.com", "wiley.com", "scitation.org", "science.org")):
        return "Paper or DOI"
    return "Project or other source"


def parse_catalog(text: str) -> list[dict]:
    category = section = ""
    current: dict | None = None
    mentions: list[dict] = []
    for line_no, line in enumerate(text.splitlines(), 1):
        if line.startswith("## "):
            category, section, current = line[3:].strip(), "", None
            continue
        if line.startswith("### "):
            section, current = line[4:].strip(), None
            continue
        if not category and section != "Recently added or updated models":
            continue
        if m := BULLET_RE.match(line):
            try:
                url, rest = _primary_link(line, m.end())
                parts = urlsplit(url)
                if parts.scheme not in ("https", "http") or not parts.hostname or re.search(r"\s", url):
                    raise ValueError("Expected HTTP(S) URL")
            except ValueError as exc:
                raise ValueError(f"catalog line {line_no}: {exc}") from exc
            current = {"name": m[1].strip(), "url": url, "line": line_no, "category": category or "Recently updated", "section": section, "parts": [rest]}
            mentions.append(current)
        elif re.match(r"^\s*[-*]\s+", line):
            raise ValueError(f"catalog line {line_no}: expected linked entry")
        elif current and line.strip() and not line.lstrip().startswith("<!--"):
            current["parts"].append(line.strip())

    records: dict[str, dict] = {}
    for m in mentions:
        key = m["name"].casefold() + "\n" + m["url"].rstrip("/")
        rec = records.setdefault(key, {"id": hashlib.sha256(key.encode()).hexdigest()[:16], "name": m["name"], "url": m["url"], "kind": source_kind(m["url"]), "categories": [], "mentions": []})
        desc = " ".join(html.unescape(re.sub(r"<br\s*/?>", " ", " ".join(m.pop("parts")), flags=re.IGNORECASE)).split())
        if not desc:
            raise ValueError(f"Missing description at line {m['line']}")
        m["description"] = desc
        rec["mentions"].append(m)
        if m["category"] not in rec["categories"]:
            rec["categories"].append(m["category"])

    if not records:
        raise ValueError("No catalogue entries found")
    for rec in records.values():
        rec["description"] = " ".join(dict.fromkeys(m["description"] for m in rec["mentions"]))
        searchable = rec["name"] + " " + rec["description"]
        rec["tags"] = [t for t, pat in TAGS.items() if re.search(pat, searchable, re.IGNORECASE)]
    return sorted(records.values(), key=lambda r: (r["name"].casefold(), r["url"]))


def build_inverted_index(records: list[dict]) -> dict[str, list[int]]:
    index: dict[str, list[int]] = {}
    for idx, rec in enumerate(records):
        blob = " ".join([rec["name"], rec["description"], rec["kind"], *rec["categories"], *rec["tags"], *(m["section"] for m in rec["mentions"])]).casefold()
        for tok in set(TOKEN_RE.findall(blob)):
            if len(tok) >= 2:
                index.setdefault(tok, []).append(idx)
    return index


def select_records(records: list[dict], query: str = "", category: str | None = None, tag: str | None = None, kind: str | None = None, inverted_index: dict[str, list[int]] | None = None) -> list[dict]:
    terms = [t for t in query.casefold().split() if t]
    if terms and inverted_index is not None:
        matched: set[int] | None = None
        for term in terms:
            hits = {i for tok, ids in inverted_index.items() if term in tok for i in ids}
            matched = hits if matched is None else (matched & hits)
            if not matched:
                return []
        pool = [records[i] for i in sorted(matched)]
    else:
        pool = records
    out = []
    for r in pool:
        if (category and category not in r["categories"]) or (tag and tag not in r["tags"]) or (kind and kind != r["kind"]):
            continue
        if terms and inverted_index is None:
            blob = " ".join([r["name"], r["description"], r["url"], r["kind"], *r["categories"], *r["tags"]]).casefold()
            if not all(t in blob for t in terms):
                continue
        out.append(r)
    return out


def csv_text(records: list[dict]) -> str:
    buf = io.StringIO(newline="")
    w = csv.DictWriter(buf, fieldnames=CSV_FIELDS, lineterminator="\n")
    w.writeheader()
    for r in records:
        row = {k: r[k] for k in ("id", "name", "url", "kind", "description")}
        row.update(categories=" | ".join(r["categories"]), tags=" | ".join(r["tags"]), lines=" | ".join(str(m["line"]) for m in r["mentions"]))
        w.writerow({k: ("'" + v if v.lstrip().startswith(("=", "+", "-", "@")) else v) for k, v in row.items()})
    return buf.getvalue()


def bibtex_text(records: list[dict]) -> str:
    return "\n\n".join(
        f"@misc{{qas_{re.sub(r'[^a-z0-9]+', '_', r['name'].lower()).strip('_') or r['id']}_{r['id'][:6]},\n"
        f"  title={{{r['name']}}},\n  howpublished={{\\url{{{r['url']}}}}},\n"
        f"  note={{{', '.join(r['categories'])} — {r['description'][:160].replace('{', '').replace('}', '')}}}\n}}"
        for r in records
    ) + ("\n" if records else "")


def agent_compact(records: list[dict], limit: int = 8) -> dict:
    return {
        "total": len(records),
        "items": [{"id": r["id"], "name": r["name"], "kind": r["kind"], "cats": r["categories"], "tags": r["tags"], "url": r["url"], "line": r["mentions"][0]["line"]} for r in records[:limit]],
    }


def build_catalog_bundle(source_path: Path, revision: str = "local") -> dict:
    raw = source_path.read_bytes()
    records = parse_catalog(raw.decode("utf-8"))
    return {"schema": "qas-catalog/2", "revision": revision, "source_sha256": hashlib.sha256(raw).hexdigest(), "count": len(records), "records": records, "index": build_inverted_index(records)}


def compact_json(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
