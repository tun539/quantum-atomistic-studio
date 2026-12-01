"""Fast atomistic ML catalogue parser, inverted-index builder, and multi-format exporter."""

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

TAGS: dict[str, str] = {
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
        ch = line[pos]
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return line[start:pos], line[pos + 1 :].strip()
    raise ValueError("Unclosed primary Markdown link")


def _clean(text: str) -> str:
    return " ".join(html.unescape(re.sub(r"<br\s*/?>", " ", text, flags=re.IGNORECASE)).split())


def source_kind(url: str) -> str:
    host = (urlsplit(url).hostname or "").lower()
    if host in {"github.com", "gitlab.com", "bitbucket.org"}:
        return "Code repository"
    if host == "huggingface.co":
        return "Model hub"
    if any(
        host == site or host.endswith("." + site)
        for site in ("arxiv.org", "doi.org", "acs.org", "nature.com", "wiley.com", "scitation.org", "science.org")
    ):
        return "Paper or DOI"
    return "Project or other source"


def parse_catalog(text: str) -> list[dict]:
    """Parse upstream Markdown catalogue while retaining exact line-level provenance."""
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
        match = BULLET_RE.match(line)
        if match:
            try:
                url, rest = _primary_link(line, match.end())
                parts = urlsplit(url)
                if parts.scheme not in ("https", "http") or not parts.hostname or re.search(r"\s", url):
                    raise ValueError("Expected an HTTP(S) source URL")
            except ValueError as exc:
                raise ValueError(f"catalog source line {line_no}: {exc}") from exc
            current = {
                "name": match[1].strip(),
                "url": url,
                "line": line_no,
                "category": category or "Recently updated",
                "section": section,
                "parts": [rest],
            }
            mentions.append(current)
        elif re.match(r"^\s*[-*]\s+", line):
            raise ValueError(f"catalog source line {line_no}: expected a linked catalogue entry")
        elif current and line.strip() and not line.lstrip().startswith("<!--"):
            current["parts"].append(line.strip())

    records: dict[str, dict] = {}
    for m in mentions:
        name, url = m["name"], m["url"]
        key = name.casefold() + "\n" + url.rstrip("/")
        rec = records.setdefault(
            key,
            {
                "id": hashlib.sha256(key.encode()).hexdigest()[:16],
                "name": name,
                "url": url,
                "kind": source_kind(url),
                "categories": [],
                "mentions": [],
            },
        )
        desc = _clean(" ".join(m.pop("parts")))
        if not desc:
            raise ValueError(f"Missing description at catalog source line {m['line']}")
        m["description"] = desc
        rec["mentions"].append(m)
        if m["category"] not in rec["categories"]:
            rec["categories"].append(m["category"])

    if not records:
        raise ValueError("No catalogue entries found")

    for rec in records.values():
        rec["description"] = " ".join(dict.fromkeys(m["description"] for m in rec["mentions"]))
        searchable = rec["name"] + " " + rec["description"]
        rec["tags"] = [tag for tag, pat in TAGS.items() if re.search(pat, searchable, re.IGNORECASE)]

    return sorted(records.values(), key=lambda r: (r["name"].casefold(), r["url"]))


def build_inverted_index(records: list[dict]) -> dict[str, list[int]]:
    """Build compact token -> sorted record index postings for sub-ms exact/prefix queries."""
    index: dict[str, list[int]] = {}
    for idx, rec in enumerate(records):
        blob = " ".join(
            [
                rec["name"],
                rec["description"],
                rec["kind"],
                *rec["categories"],
                *rec["tags"],
                *(m["section"] for m in rec["mentions"]),
            ]
        ).casefold()
        for tok in set(TOKEN_RE.findall(blob)):
            if len(tok) >= 2:
                index.setdefault(tok, []).append(idx)
    return index


def select_records(
    records: list[dict],
    query: str = "",
    category: str | None = None,
    tag: str | None = None,
    kind: str | None = None,
    inverted_index: dict[str, list[int]] | None = None,
) -> list[dict]:
    """Filter records via inverted index intersection when available, falling back cleanly."""
    terms = [t for t in query.casefold().split() if t]
    candidates: list[dict]
    if terms and inverted_index is not None:
        matched_ids: set[int] | None = None
        for term in terms:
            hits: set[int] = set()
            for tok, ids in inverted_index.items():
                if term in tok:
                    hits.update(ids)
            matched_ids = hits if matched_ids is None else (matched_ids & hits)
            if not matched_ids:
                return []
        candidates = [records[i] for i in sorted(matched_ids)]
    else:
        candidates = records

    out = []
    for rec in candidates:
        if category and category not in rec["categories"]:
            continue
        if tag and tag not in rec["tags"]:
            continue
        if kind and kind != rec["kind"]:
            continue
        if terms and inverted_index is None:
            blob = " ".join(
                [rec["name"], rec["description"], rec["url"], rec["kind"], *rec["categories"], *rec["tags"]]
            ).casefold()
            if not all(t in blob for t in terms):
                continue
        out.append(rec)
    return out


def csv_text(records: list[dict]) -> str:
    buf = io.StringIO(newline="")
    writer = csv.DictWriter(buf, fieldnames=CSV_FIELDS, lineterminator="\n")
    writer.writeheader()
    for rec in records:
        row = {k: rec[k] for k in ("id", "name", "url", "kind", "description")}
        row.update(
            categories=" | ".join(rec["categories"]),
            tags=" | ".join(rec["tags"]),
            lines=" | ".join(str(m["line"]) for m in rec["mentions"]),
        )
        writer.writerow({k: ("'" + v if v.lstrip().startswith(("=", "+", "-", "@")) else v) for k, v in row.items()})
    return buf.getvalue()


def bibtex_text(records: list[dict]) -> str:
    """Emit clean BibTeX entries for citation-ready shortlists."""
    entries = []
    for rec in records:
        slug = re.sub(r"[^a-z0-9]+", "_", rec["name"].lower()).strip("_") or rec["id"]
        cats = ", ".join(rec["categories"])
        desc = rec["description"].replace("{", "").replace("}", "")
        entries.append(
            f"@misc{{qas_{slug}_{rec['id'][:6]},\n"
            f"  title = {{{rec['name']}}},\n"
            f"  howpublished = {{\\url{{{rec['url']}}}}},\n"
            f"  note = {{{cats} — {desc[:180]}}}\n"
            f"}}"
        )
    return "\n\n".join(entries) + ("\n" if entries else "")


def agent_compact(records: list[dict], limit: int = 8) -> dict:
    """Return ultra-low-token JSON summary (typically <120 tokens per query)."""
    sliced = records[:limit]
    return {
        "total_matches": len(records),
        "returned": len(sliced),
        "items": [
            {
                "id": r["id"],
                "name": r["name"],
                "kind": r["kind"],
                "categories": r["categories"],
                "tags": r["tags"],
                "url": r["url"],
                "line": r["mentions"][0]["line"],
            }
            for r in sliced
        ],
    }


def build_catalog_bundle(source_path: Path, revision: str = "local") -> dict:
    """Parse catalog markdown and return complete indexed JSON bundle."""
    raw = source_path.read_bytes()
    records = parse_catalog(raw.decode("utf-8"))
    index = build_inverted_index(records)
    return {
        "schema": "qas-catalog/2",
        "revision": revision,
        "source_sha256": hashlib.sha256(raw).hexdigest(),
        "count": len(records),
        "records": records,
        "index": index,
    }


def compact_json(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
