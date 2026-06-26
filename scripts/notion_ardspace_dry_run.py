from __future__ import annotations

import csv
import json
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CSV = next((ROOT / "Notion").rglob("*_all.csv"))
OUT_DIR = ROOT / "Notion" / "_dry_run"


STATUS_MAP = {
    "PENDING": "todo",
    "PROGRESS": "doing",
    "DONE": "archived",
    "DROPPED": "archived",
    "HOLD": "archived",
}

SECRET_PATTERNS = [
    re.compile(r"GOCSPX-[A-Za-z0-9_-]+"),
    re.compile(r"sk-[A-Za-z0-9_-]{16,}"),
    re.compile(r"api[_-]?key", re.I),
    re.compile(r"client[_-]?secret", re.I),
    re.compile(r"password", re.I),
    re.compile(r"token", re.I),
]


def parse_date(value: str) -> str | None:
    value = (value or "").strip()
    if not value:
        return None
    try:
        return datetime.strptime(value, "%B %d, %Y").date().isoformat()
    except ValueError:
        return None


def parse_int(value: str) -> int:
    text = (value or "").strip().replace("%", "")
    if not text:
        return 0
    try:
        return int(float(text))
    except ValueError:
        return 0


def notion_slug_from_ref(value: str) -> str:
    if not value:
        return ""
    match = re.search(r"\(([^)]+\.md)\)", value)
    target = unquote(match.group(1) if match else value)
    return Path(target).stem


def row_slug(row: dict[str, str]) -> str:
    title = row.get("Name", "").strip()
    return title


def find_markdown(markdowns: list[Path], title: str) -> Path | None:
    needle = title.lower()
    candidates = [p for p in markdowns if needle in p.stem.lower()]
    if candidates:
        return sorted(candidates, key=lambda p: len(p.name))[0]
    return None


def markdown_body(path: Path | None) -> str:
    if not path or not path.exists():
        return ""
    text = path.read_text(encoding="utf-8", errors="replace")
    lines = text.splitlines()
    body_start = 0
    for i, line in enumerate(lines[:30]):
        if not line.strip():
            body_start = i + 1
            break
    return "\n".join(lines[body_start:]).strip()


def has_secret(text: str) -> bool:
    return any(pattern.search(text or "") for pattern in SECRET_PATTERNS)


def notes_for(row: dict[str, str], body: str, md_path: Path | None) -> str:
    chunks = []
    for key in ["Context", "Type", "Sub-Type", "Hypothesis", "Tweak"]:
        value = (row.get(key) or "").strip()
        if value:
            chunks.append(f"{key}: {value}")
    if md_path:
        chunks.append(f"Notion markdown: {md_path.relative_to(ROOT)}")
    if body:
        chunks.append("\n--- Notion body ---\n" + body)
    return "\n".join(chunks).strip()


def target_kind(row: dict[str, str], has_parent: bool) -> str:
    notion_type = (row.get("Type") or "").strip()
    if has_parent:
        return "task"
    if notion_type == "Project":
        return "project"
    return "activity"


def main() -> None:
    csv_path = DEFAULT_CSV
    notion_root = csv_path.parent
    markdowns = list(notion_root.rglob("*.md"))
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))

    projects_by_title = {
        row_slug(row): None
        for row in rows
        if target_kind(row, bool((row.get("Parent item") or "").strip())) == "project"
    }

    preview = []
    warnings = []
    for index, row in enumerate(rows, start=1):
        title = (row.get("Name") or "").strip()
        parent_ref = (row.get("Parent item") or "").strip()
        kind = target_kind(row, bool(parent_ref))
        md_path = find_markdown(markdowns, title)
        body = markdown_body(md_path)
        sensitive = has_secret(body) or has_secret(row.get("Hypothesis", "")) or has_secret(row.get("Tweak", ""))
        if sensitive:
            warnings.append({"row": index, "title": title, "reason": "possible_secret", "markdown": str(md_path.relative_to(ROOT)) if md_path else ""})
        status = STATUS_MAP.get((row.get("Status") or "").strip(), "todo")
        date_value = parse_date(row.get("Deadline") or "") or parse_date(row.get("Date") or "")
        item = {
            "source_row": index,
            "source_title": title,
            "target_kind": kind,
            "module": "ardspace",
            "status": status,
            "title": title,
            "notes": notes_for(row, "" if sensitive else body, md_path),
            "notion": {
                "context": row.get("Context", ""),
                "type": row.get("Type", ""),
                "sub_type": row.get("Sub-Type", ""),
                "status": row.get("Status", ""),
                "date": row.get("Date", ""),
                "deadline": row.get("Deadline", ""),
                "parent": parent_ref,
                "has_markdown": bool(md_path),
                "sensitive_body_skipped": sensitive,
            },
        }
        if kind == "project":
            item.update({
                "name": title,
                "description": item["notes"],
                "deadline": date_value,
                "progress": parse_int(row.get("Progress", "")),
            })
        elif kind == "task":
            parent_title = re.sub(r"\s*\(.+\)$", "", parent_ref).strip()
            item.update({
                "parent_project_title": parent_title,
                "timebox_date": date_value,
                "estimate_minutes": parse_int(row.get("Time Estimation", "")),
                "actual_minutes": parse_int(row.get("Time Actual", "")),
                "progress": parse_int(row.get("Progress", "")),
                "quadrant": "Q2",
            })
        else:
            item.update({
                "activity_type": "general_task",
                "timebox_date": date_value,
                "estimate_minutes": parse_int(row.get("Time Estimation", "")),
                "actual_minutes": parse_int(row.get("Time Actual", "")),
                "quadrant": "Q2",
            })
        preview.append(item)

    summary = {
        "csv": str(csv_path.relative_to(ROOT)),
        "rows": len(rows),
        "targets": Counter(item["target_kind"] for item in preview),
        "statuses": Counter(item["status"] for item in preview),
        "notion_types": Counter(item["notion"]["type"] or "(blank)" for item in preview),
        "warnings": len(warnings),
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    json_path = OUT_DIR / "notion_ardspace_import_preview.json"
    csv_out = OUT_DIR / "notion_ardspace_import_preview.csv"
    warnings_path = OUT_DIR / "notion_ardspace_import_warnings.json"
    summary_path = OUT_DIR / "notion_ardspace_import_summary.json"

    json_path.write_text(json.dumps(preview, ensure_ascii=False, indent=2), encoding="utf-8")
    warnings_path.write_text(json.dumps(warnings, ensure_ascii=False, indent=2), encoding="utf-8")
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2, default=dict), encoding="utf-8")

    with csv_out.open("w", encoding="utf-8", newline="") as handle:
        fields = ["source_row", "target_kind", "status", "title", "parent_project_title", "timebox_date", "estimate_minutes", "actual_minutes", "notion_type", "notion_context", "sensitive_body_skipped"]
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for item in preview:
            writer.writerow({
                "source_row": item["source_row"],
                "target_kind": item["target_kind"],
                "status": item["status"],
                "title": item["title"],
                "parent_project_title": item.get("parent_project_title", ""),
                "timebox_date": item.get("timebox_date") or item.get("deadline") or "",
                "estimate_minutes": item.get("estimate_minutes", ""),
                "actual_minutes": item.get("actual_minutes", ""),
                "notion_type": item["notion"]["type"],
                "notion_context": item["notion"]["context"],
                "sensitive_body_skipped": item["notion"]["sensitive_body_skipped"],
            })

    print(json.dumps(summary, ensure_ascii=False, indent=2, default=dict))
    print("\nWrote:")
    print(json_path)
    print(csv_out)
    print(warnings_path)
    print(summary_path)


if __name__ == "__main__":
    main()
