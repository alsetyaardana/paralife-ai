from __future__ import annotations

import json
import os
from datetime import date
from pathlib import Path

from app.database import SessionLocal
from app.models import Activity, Category


PREVIEW_PATH = Path(os.environ.get("WORKSPACE_ACTIVITIES_PREVIEW", "/tmp/workspace_activities_preview.json"))
RESULT_PATH = Path(os.environ.get("WORKSPACE_ACTIVITIES_RESULT", "/tmp/workspace_activities_commit_result.json"))
CATEGORY_NAME = "Notion Archive"


def parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        return None


def source_marker(item: dict) -> str:
    return f"- Source row: {item['source_row']}"


def main() -> None:
    if not PREVIEW_PATH.exists():
        raise SystemExit(f"Preview JSON not found: {PREVIEW_PATH}")
    preview = json.loads(PREVIEW_PATH.read_text(encoding="utf-8"))

    db = SessionLocal()
    created = 0
    skipped_duplicate = 0
    skipped_not_ready = []
    secret_skipped = []
    try:
        category = (
            db.query(Category)
            .filter(Category.module == "workspace", Category.name == CATEGORY_NAME)
            .one_or_none()
        )
        if category is None:
            category = Category(module="workspace", name=CATEGORY_NAME, color="#A0AEC0", sort_order=999)
            db.add(category)
            db.flush()

        for item in preview:
            if not item.get("commit_ready"):
                reasons = str(item.get("review_reason") or "")
                row = {
                    "source_row": item.get("source_row"),
                    "title": item.get("title"),
                    "review_reason": reasons,
                    "markdown_file": item.get("markdown_file"),
                }
                skipped_not_ready.append(row)
                if "possible_secret" in reasons:
                    secret_skipped.append(row)
                continue

            marker = source_marker(item)
            duplicate = (
                db.query(Activity)
                .filter(Activity.module == "workspace", Activity.notes.contains(marker))
                .first()
            )
            if duplicate:
                skipped_duplicate += 1
                continue

            db.add(
                Activity(
                    module="workspace",
                    category_id=category.id,
                    activity_type=item.get("activity_type") or "general_task",
                    title=(item.get("title") or "").strip()[:240],
                    notes=item.get("notes") or "",
                    outcome="",
                    quadrant=item.get("quadrant") or "Q2",
                    status="archived",
                    timebox_date=parse_date(item.get("timebox_date")),
                    timebox_start=None,
                    timebox_end=None,
                    estimate_minutes=max(0, int(item.get("estimate_minutes") or 0)),
                    actual_minutes=max(0, int(item.get("actual_minutes") or 0)),
                )
            )
            created += 1

        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    result = {
        "preview_path": str(PREVIEW_PATH),
        "category": CATEGORY_NAME,
        "created": created,
        "skipped_duplicate": skipped_duplicate,
        "skipped_not_ready": len(skipped_not_ready),
        "secret_skipped": secret_skipped,
        "skipped_not_ready_items": skipped_not_ready,
    }
    RESULT_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
