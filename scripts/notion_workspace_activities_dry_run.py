from __future__ import annotations

import csv
import json
import re
import zipfile
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote


ROOT = Path(__file__).resolve().parents[1]
BACKUP_ROOT = ROOT / "Notion" / "Backup Workspace" / "Notion-Workspace-Alindra-Backup"
ZIP_PATH = BACKUP_ROOT / "ExportBlock-9ea4bec4-3b4b-4853-9cd5-4efa2d715fc0-Part-1.zip"
CSV_NAME = "DB_WORKTASK 1fa3ba538d5f804ba2e1ef6a291af92e_all.csv"
OUT_DIR = ROOT / "Notion" / "_dry_run"

SECRET_PATTERNS = [
    re.compile(r"GOCSPX-[A-Za-z0-9_-]+"),
    re.compile(r"sk-[A-Za-z0-9_-]{16,}"),
    re.compile(r"api[_-]?key", re.I),
    re.compile(r"client[_-]?secret", re.I),
    re.compile(r"password", re.I),
    re.compile(r"token", re.I),
    re.compile(r"bearer\s+[A-Za-z0-9._-]+", re.I),
]

ACTIVITY_TYPE_MAP = {
    "MEETING": "customer_meeting",
    "EVENT": "event",
    "LEARNING": "training",
    "PRODUCT TRAINING (NS)": "training",
    "PRODUCT UPDATE (NS)": "product_update",
    "LABORATORY": "other",
    "POC": "general_task",
    "WORKS": "general_task",
    "SIZING": "general_task",
    "SIZING(C)": "general_task",
    "SIZING(R)": "general_task",
    "SIZING, SIZING(C)": "general_task",
    "SIZING, SIZING(R)": "general_task",
    "UNKNOWN": "other",
}


def clean(value: str | None) -> str:
    return (value or "").strip()


def normalize(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()


def parse_date(value: str) -> tuple[str | None, str | None]:
    text = clean(value)
    if not text:
        return None, None
    if "→" in text or "->" in text:
        return None, "date_range_needs_review"
    try:
        return datetime.strptime(text, "%B %d, %Y").date().isoformat(), None
    except ValueError:
        return None, "unparsed_date"


def parse_int(value: str | None) -> int:
    text = clean(value).replace("%", "")
    if not text:
        return 0
    try:
        return int(float(text))
    except ValueError:
        return 0


def ref_title(value: str | None) -> str:
    return re.sub(r"\s*\(.+\)$", "", clean(value)).strip()


def ref_markdown_name(value: str | None) -> str:
    match = re.search(r"\(([^)]+\.md)\)", clean(value))
    return unquote(match.group(1)) if match else ""


def has_secret(text: str) -> bool:
    return any(pattern.search(text or "") for pattern in SECRET_PATTERNS)


def markdown_entries(zip_file: zipfile.ZipFile) -> list[str]:
    return [name for name in zip_file.namelist() if name.lower().endswith(".md")]


def markdown_body(zip_file: zipfile.ZipFile, name: str) -> str:
    if not name:
        return ""
    try:
        text = zip_file.read(name).decode("utf-8-sig", errors="replace")
    except KeyError:
        return ""
    lines = text.splitlines()
    body_start = 0
    for index, line in enumerate(lines[:30]):
        if not line.strip():
            body_start = index + 1
            break
    return "\n".join(lines[body_start:]).strip()


def find_markdown(zip_file: zipfile.ZipFile, entries: list[str], title: str, row: dict[str, str]) -> str:
    title_norm = normalize(title)
    for field in ["Parent item", "Sub-item", "Opti"]:
        candidate = ref_markdown_name(row.get(field))
        if candidate:
            exact = next((entry for entry in entries if entry.endswith(candidate)), "")
            if exact and normalize(Path(exact).stem).startswith(title_norm[:32]):
                return exact
    candidates = [entry for entry in entries if title_norm and title_norm in normalize(Path(entry).stem)]
    if candidates:
        return sorted(candidates, key=len)[0]
    return ""


def activity_type(raw_type: str) -> str:
    return ACTIVITY_TYPE_MAP.get(clean(raw_type).upper(), "general_task")


def notes_for(row: dict[str, str], body: str, md_path: str) -> str:
    chunks = [
        "## Notion Workspace Metadata",
        f"- Source row: {row['_source_row']}",
        f"- Activity Type: {clean(row.get('Activity Type')) or '-'}",
        f"- Notion Status: {clean(row.get('Status')) or '-'}",
        f"- Date: {clean(row.get('Date')) or '-'}",
        f"- Deadline: {clean(row.get('Deadline')) or '-'}",
        f"- Priority: {clean(row.get('Priority')) or '-'}",
        f"- Opti: {ref_title(row.get('Opti')) or '-'}",
        f"- Parent item: {ref_title(row.get('Parent item')) or '-'}",
        f"- Sub-item: {clean(row.get('Sub-item')) or '-'}",
    ]
    if md_path:
        chunks.append(f"- Notion markdown: {md_path}")
    if body:
        chunks.extend(["", "## Notion Body", body])
    return "\n".join(chunks).strip()


def main() -> None:
    if not ZIP_PATH.exists():
        raise SystemExit(f"Workspace backup zip not found: {ZIP_PATH}")

    preview: list[dict] = []
    warnings: list[dict] = []
    source_statuses: Counter[str] = Counter()
    duplicate_keys: Counter[str] = Counter()

    with zipfile.ZipFile(ZIP_PATH) as zip_file:
        rows = list(csv.DictReader(zip_file.read(CSV_NAME).decode("utf-8-sig", errors="replace").splitlines()))
        entries = markdown_entries(zip_file)
        done_rows = []
        for index, row in enumerate(rows, start=1):
            row["_source_row"] = str(index)
            source_statuses[clean(row.get("Status")) or "(blank)"] += 1
            if clean(row.get("Status")).upper() == "DONE":
                done_rows.append(row)

        for row in done_rows:
            title = clean(row.get("DESCRIPTION"))
            raw_date = clean(row.get("Deadline")) or clean(row.get("Date"))
            timebox_date, date_warning = parse_date(raw_date)
            md_path = find_markdown(zip_file, entries, title, row)
            body = markdown_body(zip_file, md_path)
            sensitive = has_secret(body) or any(has_secret(row.get(field, "")) for field in ["DESCRIPTION", "Opti", "Parent item", "Sub-item"])
            warning_reasons = []
            if not title:
                warning_reasons.append("missing_description")
            if date_warning:
                warning_reasons.append(date_warning)
            if sensitive:
                warning_reasons.append("possible_secret_body_skipped")

            key = normalize("|".join([title, clean(row.get("Date")), clean(row.get("Activity Type"))]))
            duplicate_keys[key] += 1
            item = {
                "source_row": int(row["_source_row"]),
                "source_status": clean(row.get("Status")),
                "target_kind": "activity",
                "target_status": "archived",
                "module": "workspace",
                "title": title,
                "activity_type": activity_type(row.get("Activity Type", "")),
                "source_activity_type": clean(row.get("Activity Type")),
                "timebox_date": timebox_date,
                "source_date": clean(row.get("Date")),
                "source_deadline": clean(row.get("Deadline")),
                "estimate_minutes": parse_int(row.get("Time Estimation")),
                "actual_minutes": parse_int(row.get("Time Actual")),
                "quadrant": "Q2",
                "opti": ref_title(row.get("Opti")),
                "parent_item": ref_title(row.get("Parent item")),
                "sub_item": clean(row.get("Sub-item")),
                "priority": clean(row.get("Priority")),
                "markdown_file": md_path,
                "markdown_found": bool(md_path),
                "notes": notes_for(row, "" if sensitive else body, md_path),
                "commit_ready": bool(title) and not sensitive,
                "needs_review": bool(warning_reasons),
                "review_reason": ", ".join(warning_reasons),
                "duplicate_candidate": False,
            }
            if warning_reasons:
                warnings.append({
                    "source_row": item["source_row"],
                    "title": title,
                    "reasons": warning_reasons,
                    "markdown_file": md_path,
                })
            preview.append(item)

    for item in preview:
        key = normalize("|".join([item["title"], item["source_date"], item["source_activity_type"]]))
        item["duplicate_candidate"] = duplicate_keys[key] > 1
        if item["duplicate_candidate"]:
            item["needs_review"] = True
            item["review_reason"] = ", ".join(filter(None, [item["review_reason"], "duplicate_in_source"]))

    summary = {
        "source_zip": str(ZIP_PATH.relative_to(ROOT)),
        "source_csv": CSV_NAME,
        "source_rows": sum(source_statuses.values()),
        "source_statuses": dict(source_statuses),
        "done_rows": len(preview),
        "commit_ready": sum(1 for item in preview if item["commit_ready"]),
        "needs_review": sum(1 for item in preview if item["needs_review"]),
        "markdown_found": sum(1 for item in preview if item["markdown_found"]),
        "activity_types": dict(Counter(item["activity_type"] for item in preview)),
        "warnings": len(warnings),
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    json_path = OUT_DIR / "workspace_activities_preview.json"
    csv_path = OUT_DIR / "workspace_activities_preview.csv"
    warnings_path = OUT_DIR / "workspace_activities_warnings.json"
    summary_path = OUT_DIR / "workspace_activities_summary.json"

    json_path.write_text(json.dumps(preview, ensure_ascii=False, indent=2), encoding="utf-8")
    warnings_path.write_text(json.dumps(warnings, ensure_ascii=False, indent=2), encoding="utf-8")
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    fields = [
        "source_row", "title", "source_activity_type", "activity_type", "target_status", "source_date",
        "source_deadline", "timebox_date", "estimate_minutes", "actual_minutes", "opti", "parent_item",
        "markdown_found", "duplicate_candidate", "commit_ready", "needs_review", "review_reason",
    ]
    with csv_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for item in preview:
            writer.writerow({field: item.get(field, "") for field in fields})

    print(json.dumps(summary, ensure_ascii=False, indent=2))
    print("\nWrote:")
    print(json_path)
    print(csv_path)
    print(warnings_path)
    print(summary_path)


if __name__ == "__main__":
    main()
