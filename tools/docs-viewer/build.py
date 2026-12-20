"""Build the single-page docs viewer for this project.

Usage: python tools/docs-viewer/build.py <output.html>

Reads every markdown file under docs/, plus SVG diagrams under
docs/design/diagrams/, and embeds them as JSON into template.html.
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
TEMPLATE = Path(__file__).with_name("template.html")

# Fase 1 steps, in order. Files may not exist yet; the overview shows them as pending.
PHASE1 = [
    ("01", "Requirements"),
    ("02", "Estimasi beban"),
    ("03", "Arsitektur umum"),
    ("04", "Database design"),
    ("05", "API design"),
    ("06", "Scalability & performance"),
    ("07", "Reliability & availability"),
    ("08", "Security"),
    ("09", "Trade-off analysis"),
    ("10", "Deployment & maintenance"),
    ("11", "Diagram"),
]


def status_of(text):
    m = re.search(r"^Status:\s*(.+)$", text, re.M)
    return m.group(1).strip() if m else ""


def title_of(text, fallback):
    m = re.search(r"^#\s+(.+)$", text, re.M)
    return m.group(1).strip() if m else fallback


def group_of(rel):
    if rel.startswith("design/diagrams") or rel == "design/11-diagrams.md":
        return "Diagram"
    if rel.startswith("design/"):
        return "Desain (Fase 1)"
    if rel.startswith("implementation/logs/") or "review" in rel:
        return "Log dan tinjauan"
    if rel.startswith("implementation/"):
        return "Rencana implementasi (Fase 2)"
    return "Umum"


def main():
    out = Path(sys.argv[1])
    docs = []
    for p in sorted(DOCS.rglob("*.md")):
        rel = p.relative_to(DOCS).as_posix()
        text = p.read_text(encoding="utf-8")
        docs.append({
            "id": re.sub(r"[^a-z0-9]+", "-", rel.lower().removesuffix(".md")).strip("-"),
            "path": "docs/" + rel,
            "group": group_of(rel),
            "title": title_of(text, p.stem),
            "status": status_of(text),
            "md": text,
        })
    svgs = {}
    ddir = DOCS / "design" / "diagrams"
    if ddir.exists():
        for s in sorted(ddir.glob("*.svg")):
            svgs[s.name] = s.read_text(encoding="utf-8")

    phase1 = []
    for num, name in PHASE1:
        d = next((d for d in docs if d["path"].startswith(f"docs/design/{num}-")), None)
        phase1.append({"num": num, "name": name, "id": d["id"] if d else None,
                       "status": d["status"] if d else ""})

    phase2 = []
    readme = DOCS / "implementation" / "README.md"
    if readme.exists():
        for line in readme.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\|\s*(\d{2})\s*\|\s*\[([^\]]+)\]\(([^)]+)\)\s*\|[^|]*\|\s*([^|]+?)\s*\|", line)
            if m:
                num, name, href, status = m.groups()
                d = next((d for d in docs if d["path"] == "docs/implementation/" + href), None)
                phase2.append({"num": num, "name": name, "id": d["id"] if d else None, "status": status})

    data = {"built": date.today().isoformat(), "docs": docs, "svgs": svgs, "phase1": phase1, "phase2": phase2}
    payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    html = TEMPLATE.read_text(encoding="utf-8").replace("__DATA__", payload)
    out.write_text(html, encoding="utf-8")
    print(f"{len(docs)} dokumen, {len(svgs)} diagram -> {out}")


if __name__ == "__main__":
    main()
