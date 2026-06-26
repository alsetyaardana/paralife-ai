from __future__ import annotations

import base64
import csv
import json
import mimetypes
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote


ROOT = Path("Notion/Backup Ardnotes/ExportBlock-51ce709a-be7e-42e0-812f-8c953c221f06-Part-1/Ardnotes")
CSV_PATH = ROOT / "DB_ARDNOTES 2db3ba538d5f80ecb605fa12bdc8b13a_all.csv"
MD_DIR = ROOT / "DB_ARDNOTES"
OUT_DIR = Path("Notion/_dry_run")
PREVIEW_PATH = OUT_DIR / "notion_ardnotes_import_preview.json"
SUMMARY_PATH = OUT_DIR / "notion_ardnotes_import_summary.json"
WARNINGS_PATH = OUT_DIR / "notion_ardnotes_import_warnings.json"

CATEGORY_COLORS = {
    "Insight & Journal": "#ED8936",
    "Journal": "#F6AD55",
    "Method & Productivity": "#63B3ED",
    "AI & Automation": "#A0AEC0",
}
SECRET_HINTS = ("password", "secret", "token", "api key", "apikey", "credential", "private key")


def parse_date(value: str | None) -> str:
    if not value:
        return datetime.today().date().isoformat()
    value = value.strip()
    for fmt in ("%B %d, %Y", "%b %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    return datetime.today().date().isoformat()


def slugify(value: str) -> str:
    value = value.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or "note"


def note_status(value: str | None) -> str:
    value = (value or "").strip().lower()
    if value == "published":
        return "ready"
    if value == "archived":
        return "archived"
    return "draft"


def entry_type(category: str, status: str) -> str:
    cat = category.lower()
    stat = status.lower()
    if "journal" in cat and stat == "diary":
        return "diary"
    if "automation" in cat or "productivity" in cat:
        return "technical"
    if "insight" in cat:
        return "insight"
    return "journal"


def read_rows() -> list[dict]:
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def markdown_title(path: Path) -> str:
    with path.open("r", encoding="utf-8-sig") as handle:
        for line in handle:
            if line.startswith("# "):
                return line[2:].strip()
    return path.stem


def markdown_by_title() -> dict[str, Path]:
    return {markdown_title(path): path for path in MD_DIR.glob("*.md")}


def strip_notion_header(text: str, title: str) -> str:
    lines = text.replace("\r\n", "\n").split("\n")
    if lines and lines[0].strip() == f"# {title}".strip():
        lines = lines[1:]
    while lines and not lines[0].strip():
        lines = lines[1:]
    idx = 0
    while idx < len(lines):
        line = lines[idx]
        if not line.strip():
            idx += 1
            break
        if re.match(r"^[A-Za-z][A-Za-z /&_-]*:\s*", line):
            idx += 1
            continue
        break
    return "\n".join(lines[idx:]).strip()


def attachments_for(content: str, md_path: Path) -> list[dict]:
    attachments = []
    for match in re.finditer(r"!\[([^\]]*)\]\(([^)]+)\)", content):
        raw_target = match.group(2).split("#", 1)[0]
        target = unquote(raw_target)
        if re.match(r"^[a-z]+://", target):
            continue
        file_path = (md_path.parent / target).resolve()
        try:
            file_path.relative_to(md_path.parent.resolve())
        except ValueError:
            continue
        if not file_path.exists() or not file_path.is_file():
            continue
        mime_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        attachments.append(
            {
                "markdown_target": match.group(2),
                "original_name": file_path.name,
                "mime_type": mime_type,
                "data_b64": base64.b64encode(file_path.read_bytes()).decode("ascii"),
            }
        )
    return attachments


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rows = read_rows()
    md_map = markdown_by_title()
    slug_counts: Counter[str] = Counter()
    preview = []
    warnings = []

    for row in rows:
        title = (row.get("Title") or "Untitled").strip()
        category = (row.get("Category") or "Uncategorized").strip() or "Uncategorized"
        status_raw = (row.get("Status") or "").strip()
        slug_base = slugify(title)
        slug_counts[slug_base] += 1
        slug = slug_base if slug_counts[slug_base] == 1 else f"{slug_base}-{slug_counts[slug_base]}"
        md_path = md_map.get(title)
        raw_content = md_path.read_text(encoding="utf-8-sig") if md_path else ""
        content = strip_notion_header(raw_content, title) if raw_content else ""
        attachments = attachments_for(content, md_path) if md_path else []

        lower_blob = f"{title}\n{row.get('Keyword') or ''}\n{content[:1200]}".lower()
        sensitive = any(hint in lower_blob for hint in SECRET_HINTS)
        if sensitive:
            warnings.append({"title": title, "reason": "possible secret wording", "slug": slug})

        preview.append(
            {
                "title": title,
                "slug": slug,
                "category": category,
                "category_color": CATEGORY_COLORS.get(category, "#ED8936"),
                "entry_type": entry_type(category, status_raw),
                "status": note_status(status_raw),
                "visibility": "internal",
                "note_date": parse_date(row.get("Date")),
                "keywords": "" if (row.get("Keyword") or "").strip() == "-" else (row.get("Keyword") or "").strip(),
                "content": content,
                "source": {
                    "notion_status": status_raw,
                    "notion_visibility": (row.get("Visibility") or "").strip(),
                    "markdown_file": str(md_path) if md_path else "",
                },
                "attachments": attachments,
                "sensitive_body_skipped": False,
            }
        )

    summary = {
        "csv": str(CSV_PATH),
        "rows": len(rows),
        "notes": len(preview),
        "categories": dict(Counter(item["category"] for item in preview)),
        "statuses": dict(Counter(item["status"] for item in preview)),
        "entry_types": dict(Counter(item["entry_type"] for item in preview)),
        "attachments": sum(len(item["attachments"]) for item in preview),
        "warnings": len(warnings),
    }
    PREVIEW_PATH.write_text(json.dumps(preview, indent=2, ensure_ascii=False), encoding="utf-8")
    SUMMARY_PATH.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    WARNINGS_PATH.write_text(json.dumps(warnings, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    if warnings:
        print("Warnings written to", WARNINGS_PATH)


if __name__ == "__main__":
    main()
